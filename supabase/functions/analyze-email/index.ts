import { createClient, type SupabaseClient } from 'https://esm.sh/@supabase/supabase-js@2'

declare const EdgeRuntime: {
  waitUntil(promise: Promise<unknown>): void
}

type Database = {
  public: {
    Tables: {
      gmail_credentials: {
        Row: { user_id: string; encrypted_tokens: string; updated_at: string }
        Insert: { user_id: string; encrypted_tokens: string; updated_at?: string }
        Update: { encrypted_tokens?: string; updated_at?: string }
        Relationships: []
      }
      gmail_connections: {
        Row: { id: string; user_id: string; gmail_address: string | null; connection_status: string }
        Insert: { id?: string; user_id: string; gmail_address?: string | null; connection_status?: string }
        Update: { gmail_address?: string | null; connection_status?: string }
        Relationships: []
      }
      analysis_jobs: {
        Row: { id: string; user_id: string; status: string; error_message: string | null; created_at: string; completed_at: string | null }
        Insert: { id?: string; user_id: string; status?: string; error_message?: string | null; created_at?: string }
        Update: { status?: string; error_message?: string | null; completed_at?: string | null }
        Relationships: []
      }
    }
    Views: Record<string, never>
    Functions: Record<string, never>
    Enums: Record<string, never>
    CompositeTypes: Record<string, never>
  }
}

type GoogleTokenResponse = {
  access_token?: string
  refresh_token?: string
  expires_in?: number
  expires_at?: number
  token_type?: string
  scope?: string
}

type GmailHeader = {
  name?: string
  value?: string
}

type GmailPart = {
  mimeType?: string
  filename?: string
  body?: {
    data?: string
  }
  parts?: GmailPart[]
}

type GmailMessage = {
  id?: string
  threadId?: string
  snippet?: string
  internalDate?: string
  payload?: {
    headers?: GmailHeader[]
    parts?: GmailPart[]
    body?: {
      data?: string
    }
  }
}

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

function decodeBase64(value: string) {
  const normalized = value.replace(/-/g, '+').replace(/_/g, '/')
  const padded = normalized.padEnd(Math.ceil(normalized.length / 4) * 4, '=')
  const binary = atob(padded)
  return Uint8Array.from(binary, character => character.charCodeAt(0))
}

async function decryptTokens(encryptedTokens: string, encryptionKey: string) {
  const [ivValue, ciphertextValue] = encryptedTokens.split('.')
  if (!ivValue || !ciphertextValue) throw new Error('Stored Gmail credentials are invalid')

  const rawKey = decodeBase64(encryptionKey)
  if (rawKey.byteLength !== 32) throw new Error('GMAIL_TOKEN_ENCRYPTION_KEY must decode to 32 bytes')

  const key = await crypto.subtle.importKey('raw', rawKey, { name: 'AES-GCM' }, false, ['decrypt'])
  const decrypted = await crypto.subtle.decrypt(
    { name: 'AES-GCM', iv: decodeBase64(ivValue) },
    key,
    decodeBase64(ciphertextValue),
  )
  return JSON.parse(new TextDecoder().decode(decrypted)) as GoogleTokenResponse
}

function encodeBase64(bytes: Uint8Array) {
  let binary = ''
  for (const byte of bytes) binary += String.fromCharCode(byte)
  return btoa(binary)
}

async function encryptTokens(tokens: GoogleTokenResponse, encryptionKey: string) {
  const rawKey = decodeBase64(encryptionKey)
  if (rawKey.byteLength !== 32) throw new Error('GMAIL_TOKEN_ENCRYPTION_KEY must decode to 32 bytes')

  const key = await crypto.subtle.importKey('raw', rawKey, { name: 'AES-GCM' }, false, ['encrypt'])
  const iv = crypto.getRandomValues(new Uint8Array(12))
  const encrypted = await crypto.subtle.encrypt(
    { name: 'AES-GCM', iv },
    key,
    new TextEncoder().encode(JSON.stringify(tokens)),
  )
  return `${encodeBase64(iv)}.${encodeBase64(new Uint8Array(encrypted))}`
}

async function getAccessToken(
  admin: SupabaseClient<Database>,
  userId: string,
  encryptionKey: string,
) {
  const { data: credential, error } = await admin
    .from('gmail_credentials')
    .select('encrypted_tokens')
    .eq('user_id', userId)
    .maybeSingle()
  if (error || !credential) throw new Error('Gmail credentials are unavailable')

  const tokens = await decryptTokens(credential.encrypted_tokens, encryptionKey)
  if (!tokens.access_token || !tokens.refresh_token) throw new Error('Stored Gmail credentials are incomplete')
  if ((tokens.expires_at ?? 0) > Date.now() + 60_000) return tokens.access_token

  const googleClientId = Deno.env.get('GOOGLE_CLIENT_ID')
  const googleClientSecret = Deno.env.get('GOOGLE_CLIENT_SECRET')
  if (!googleClientId || !googleClientSecret) throw new Error('Google OAuth is not configured')

  const response = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      client_id: googleClientId,
      client_secret: googleClientSecret,
      refresh_token: tokens.refresh_token,
      grant_type: 'refresh_token',
    }),
  })
  if (!response.ok) throw new Error('Unable to refresh Gmail authorization')

  const refreshed = await response.json() as GoogleTokenResponse
  if (!refreshed.access_token) throw new Error('Google did not return a refreshed access token')

  const updatedTokens: GoogleTokenResponse = {
    ...tokens,
    ...refreshed,
    refresh_token: refreshed.refresh_token ?? tokens.refresh_token,
    expires_at: Date.now() + (refreshed.expires_in ?? 3600) * 1000,
  }
  const encryptedTokens = await encryptTokens(updatedTokens, encryptionKey)
  const { error: updateError } = await admin
    .from('gmail_credentials')
    .update({ encrypted_tokens: encryptedTokens, updated_at: new Date().toISOString() })
    .eq('user_id', userId)
  if (updateError) throw new Error('Unable to update Gmail authorization')

  return updatedTokens.access_token!
}

function headerValue(message: GmailMessage, name: string) {
  return message.payload?.headers?.find(header => header.name?.toLowerCase() === name.toLowerCase())?.value ?? null
}

function findBody(part?: GmailPart): string {
  if (!part) return ''
  if (part.mimeType === 'text/plain' && part.body?.data) {
    return new TextDecoder().decode(decodeBase64(part.body.data))
  }
  for (const child of part.parts ?? []) {
    const body = findBody(child)
    if (body) return body
  }
  return ''
}

function hasAttachments(part?: GmailPart): boolean {
  if (!part) return false
  if (part.filename && part.filename.length > 0) return true
  return (part.parts ?? []).some(hasAttachments)
}

function toEmailInput(message: GmailMessage) {
  const receivedAt = message.internalDate
    ? new Date(Number(message.internalDate)).toISOString()
    : null
  const body = (findBody(message.payload) || message.snippet || '').slice(0, 20_000)
  return {
    message_id: message.id ?? '',
    thread_id: message.threadId ?? '',
    subject: headerValue(message, 'Subject'),
    sender: headerValue(message, 'From'),
    received_at: receivedAt,
    body,
    has_attachments: hasAttachments(message.payload),
  }
}

async function fetchRecentEmails(accessToken: string) {
  const listResponse = await fetch(
    'https://gmail.googleapis.com/gmail/v1/users/me/messages?maxResults=10&labelIds=INBOX',
    { headers: { Authorization: `Bearer ${accessToken}` } },
  )
  if (!listResponse.ok) {
    const errorBody = await listResponse.text()
    console.error('Gmail messages list failed:', listResponse.status, errorBody)
    throw new Error('Unable to read Gmail messages')
  }

  const list = await listResponse.json() as { messages?: Array<{ id?: string }> }
  const messages = await Promise.all((list.messages ?? []).slice(0, 10).map(async item => {
    if (!item.id) return null
    const response = await fetch(
      `https://gmail.googleapis.com/gmail/v1/users/me/messages/${item.id}?format=full`,
      { headers: { Authorization: `Bearer ${accessToken}` } },
    )
    if (!response.ok) {
      const errorBody = await response.text()
      console.error('Gmail message fetch failed:', response.status, errorBody)
      throw new Error('Unable to read a Gmail message')
    }
    return response.json() as Promise<GmailMessage>
  }))
  return messages.filter((message): message is GmailMessage => Boolean(message)).map(toEmailInput)
}

Deno.serve(async req => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders })
  if (req.method !== 'POST') return jsonResponse({ error: 'Method not allowed' }, 405)

  const origin = req.headers.get('origin')
  if (origin && origin !== appOrigin) return jsonResponse({ error: 'Origin not allowed' }, 403)

  const authHeader = req.headers.get('Authorization')
  if (!authHeader) return jsonResponse({ error: 'Authentication required' }, 401)

  const supabaseUrl = Deno.env.get('SUPABASE_URL')
  const supabaseAnonKey = Deno.env.get('SUPABASE_ANON_KEY')
  const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')
  const encryptionKey = Deno.env.get('GMAIL_TOKEN_ENCRYPTION_KEY')
  const webhookUrl = Deno.env.get('N8N_ANALYZE_WEBHOOK_URL')
  const webhookSecret = Deno.env.get('N8N_WEBHOOK_SECRET')
  if (!supabaseUrl || !supabaseAnonKey || !serviceRoleKey || !encryptionKey) {
    return jsonResponse({ error: 'Gmail analysis is not configured on the server' }, 503)
  }
  if (!webhookUrl || webhookUrl.includes('placeholder') || !webhookSecret) {
    return jsonResponse({ error: 'n8n integration is not configured' }, 503)
  }

  const supabase = createClient<Database>(supabaseUrl, supabaseAnonKey, {
    global: { headers: { Authorization: authHeader } },
  })
  const { data: { user }, error: authError } = await supabase.auth.getUser()
  if (authError || !user) return jsonResponse({ error: 'Invalid session' }, 401)

  const { data: connection, error: connectionError } = await supabase
    .from('gmail_connections')
    .select('id, gmail_address, connection_status')
    .eq('user_id', user.id)
    .eq('connection_status', 'connected')
    .maybeSingle()
  if (connectionError || !connection) {
    return jsonResponse({ error: 'Gmail is not connected' }, 409)
  }

  const admin = createClient<Database>(supabaseUrl, serviceRoleKey)
  try {
    const accessToken = await getAccessToken(admin, user.id, encryptionKey)
    const emails = await fetchRecentEmails(accessToken)
    if (emails.length === 0) return jsonResponse({ error: 'No inbox messages were found' }, 404)

    const { data: job, error: jobError } = await admin
      .from('analysis_jobs')
      .insert({ user_id: user.id, status: 'queued' })
      .select('id')
      .single()
    if (jobError || !job) throw new Error('Unable to create analysis job')

    const requestId = crypto.randomUUID()
    const webhookRequest = fetch(webhookUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Webhook-Secret': webhookSecret },
      body: JSON.stringify({
        request_id: requestId,
        job_id: job.id,
        user_id: user.id,
        gmail_address: connection.gmail_address,
        emails,
      }),
    }).then(async response => {
      if (!response.ok) {
        const responseText = await response.text()
        console.error('n8n webhook rejected the job:', response.status, responseText)
        await admin
          .from('analysis_jobs')
          .update({ status: 'failed', error_message: 'n8n webhook rejected the job' })
          .eq('id', job.id)
        return
      }

      await admin
        .from('analysis_jobs')
        .update({ status: 'completed', completed_at: new Date().toISOString() })
        .eq('id', job.id)
    }).catch(async error => {
      console.error('n8n webhook request failed:', error instanceof Error ? error.message : 'Unknown error')
      await admin
        .from('analysis_jobs')
        .update({ status: 'failed', error_message: 'n8n webhook request failed' })
        .eq('id', job.id)
    })
    EdgeRuntime.waitUntil(webhookRequest)

    return jsonResponse({
      job_id: job.id,
      request_id: requestId,
      status: 'processing',
      email_count: emails.length,
    }, 202)
  } catch (error) {
    console.error('Gmail analysis failed:', error instanceof Error ? error.message : 'Unknown error')
    return jsonResponse({ error: 'Unable to analyse Gmail messages' }, 500)
  }
})
