import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders })
  if (req.method !== 'POST') return new Response('Method not allowed', { status: 405, headers: corsHeaders })

  const authHeader = req.headers.get('Authorization')
  if (!authHeader) return new Response(JSON.stringify({ error: 'Authentication required' }), { status: 401, headers: corsHeaders })

  const supabase = createClient(
    Deno.env.get('SUPABASE_URL')!,
    Deno.env.get('SUPABASE_ANON_KEY')!,
    { global: { headers: { Authorization: authHeader } } },
  )
  const { data: { user }, error: authError } = await supabase.auth.getUser()
  if (authError || !user) return new Response(JSON.stringify({ error: 'Invalid session' }), { status: 401, headers: corsHeaders })

  const { data: connection } = await supabase
    .from('gmail_connections')
    .select('id, gmail_address, connection_status')
    .eq('user_id', user.id)
    .eq('connection_status', 'connected')
    .maybeSingle()

  if (!connection) return new Response(JSON.stringify({ error: 'Gmail is not connected' }), { status: 409, headers: corsHeaders })

  const webhookUrl = Deno.env.get('N8N_ANALYZE_WEBHOOK_URL')
  const webhookSecret = Deno.env.get('N8N_WEBHOOK_SECRET')
  if (!webhookUrl || webhookUrl.includes('placeholder') || !webhookSecret) {
    return new Response(JSON.stringify({ error: 'n8n integration is not configured' }), { status: 503, headers: corsHeaders })
  }

  const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!)
  const { data: job, error: jobError } = await admin
    .from('analysis_jobs')
    .insert({ user_id: user.id, status: 'queued' })
    .select('id')
    .single()
  if (jobError) return new Response(JSON.stringify({ error: 'Unable to create analysis job' }), { status: 500, headers: corsHeaders })

  const webhookResponse = await fetch(webhookUrl, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-Webhook-Secret': webhookSecret },
    body: JSON.stringify({ job_id: job.id, user_id: user.id, gmail_address: connection.gmail_address }),
  })
  if (!webhookResponse.ok) {
    await admin.from('analysis_jobs').update({ status: 'failed', error_message: 'n8n webhook rejected the job' }).eq('id', job.id)
    return new Response(JSON.stringify({ error: 'n8n webhook rejected the job' }), { status: 502, headers: corsHeaders })
  }

  await admin.from('analysis_jobs').update({ status: 'processing' }).eq('id', job.id)
  return new Response(JSON.stringify({ job_id: job.id, status: 'processing' }), {
    status: 202,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  })
})
