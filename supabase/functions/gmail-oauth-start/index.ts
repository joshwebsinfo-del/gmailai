import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'

const appBaseUrl = Deno.env.get('APP_BASE_URL') ?? ''
const appOrigin = appBaseUrl ? new URL(appBaseUrl).origin : ''
const corsHeaders = {
  'Access-Control-Allow-Origin': appOrigin,
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}

function jsonResponse(body: object, status: number) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  })
}

async function hashState(state: string) {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(state))
  return Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, '0')).join('')
}

Deno.serve(async req => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders })
  if (req.method !== 'POST') return jsonResponse({ error: 'Method not allowed' }, 405)

  const origin = req.headers.get('origin')
  if (origin && origin !== appOrigin) return jsonResponse({ error: 'Origin not allowed' }, 403)

  const supabaseUrl = Deno.env.get('SUPABASE_URL')
  const supabaseAnonKey = Deno.env.get('SUPABASE_ANON_KEY')
  const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')
  const googleClientId = Deno.env.get('GOOGLE_CLIENT_ID')
  const redirectBase = Deno.env.get('APP_BASE_URL')
  if (!supabaseUrl || !supabaseAnonKey || !serviceRoleKey || !googleClientId || !redirectBase) {
    return jsonResponse({ error: 'Gmail OAuth is not configured on the server' }, 503)
  }

  const authorization = req.headers.get('Authorization')
  if (!authorization) return jsonResponse({ error: 'Authentication required' }, 401)

  const userClient = createClient(supabaseUrl, supabaseAnonKey, {
    global: { headers: { Authorization: authorization } },
  })
  const { data: { user }, error: authError } = await userClient.auth.getUser()
  if (authError || !user) return jsonResponse({ error: 'Invalid session' }, 401)

  const admin = createClient(supabaseUrl, serviceRoleKey)
  const { error: cleanupError } = await admin
    .from('gmail_oauth_states')
    .delete()
    .lt('expires_at', new Date().toISOString())
  if (cleanupError) {
    console.error('Unable to clean expired Gmail OAuth states:', cleanupError.message)
    return jsonResponse({ error: 'Unable to start Gmail authorization' }, 500)
  }

  const stateBytes = crypto.getRandomValues(new Uint8Array(32))
  const state = Array.from(stateBytes, byte => byte.toString(16).padStart(2, '0')).join('')
  const stateHash = await hashState(state)
  const expiresAt = new Date(Date.now() + 10 * 60 * 1000).toISOString()
  const { error: stateError } = await admin
    .from('gmail_oauth_states')
    .insert({ state_hash: stateHash, user_id: user.id, expires_at: expiresAt })
  if (stateError) {
    console.error('Unable to store Gmail OAuth state:', stateError.message)
    return jsonResponse({ error: 'Unable to start Gmail authorization' }, 500)
  }

  const callbackUrl = `${supabaseUrl.replace(/\/$/, '')}/functions/v1/gmail-oauth-callback`
  const authorizationUrl = new URL('https://accounts.google.com/o/oauth2/v2/auth')
  authorizationUrl.search = new URLSearchParams({
    client_id: googleClientId,
    redirect_uri: callbackUrl,
    response_type: 'code',
    scope: 'openid email profile https://www.googleapis.com/auth/gmail.readonly',
    access_type: 'offline',
    prompt: 'consent',
    include_granted_scopes: 'true',
    state,
  }).toString()

  return jsonResponse({ authorization_url: authorizationUrl.toString() }, 200)
})
