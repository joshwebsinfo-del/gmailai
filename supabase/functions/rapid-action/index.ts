import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'

type GoogleTokenResponse = {
  access_token?: string
  refresh_token?: string
  expires_in?: number
  expires_at?: number
  token_type?: string
  scope?: string
}

type GoogleUserInfo = {
  email?: string
  email_verified?: boolean
}

async function hashState(state: string) {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(state))
  return Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, '0')).join('')
}

function encodeBase64(bytes: Uint8Array) {
  let binary = ''
  for (const byte of bytes) binary += String.fromCharCode(byte)
  return btoa(binary)
}

function decodeBase64(value: string) {
  const binary = atob(value)
  return Uint8Array.from(binary, character => character.charCodeAt(0))
}

async function encryptTokens(tokens: GoogleTokenResponse, encryptionKey: string) {
  const rawKey = decodeBase64(encryptionKey)
  if (rawKey.byteLength !== 32) throw new Error('GMAIL_TOKEN_ENCRYPTION_KEY must decode to 32 bytes')

  const key = await crypto.subtle.importKey('raw', rawKey, { name: 'AES-GCM' }, false, ['encrypt'])
  const iv = crypto.getRandomValues(new Uint8Array(12))
  const encrypted = new Uint8Array(await crypto.subtle.encrypt(
    { name: 'AES-GCM', iv },
    key,
    new TextEncoder().encode(JSON.stringify(tokens)),
  ))
  return `${encodeBase64(iv)}.${encodeBase64(encrypted)}`
}

function redirectToApp(appBaseUrl: string, status: 'connected'|'error', reason?: string) {
  const destination = new URL('/', appBaseUrl)
  destination.searchParams.set('gmail', status)
  if (reason) destination.searchParams.set('reason', reason)
  destination.hash = '/gmail'
  return Response.redirect(destination.toString(), 303)
}

Deno.serve(async req => {
  const appBaseUrl = Deno.env.get('APP_BASE_URL')
  if (!appBaseUrl) return new Response('Gmail OAuth callback is not configured', { status: 503 })
  if (req.method !== 'GET') return new Response('Method not allowed', { status: 405 })

  const requestUrl = new URL(req.url)
  const code = requestUrl.searchParams.get('code')
  const state = requestUrl.searchParams.get('state')
  if (!state) return redirectToApp(appBaseUrl, 'error', 'invalid_state')

  const supabaseUrl = Deno.env.get('SUPABASE_URL')
  const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')
  if (!supabaseUrl || !serviceRoleKey) {
    console.error('Gmail OAuth callback is missing Supabase server configuration')
    return redirectToApp(appBaseUrl, 'error', 'server_config')
  }

  const admin = createClient(supabaseUrl, serviceRoleKey)
  const stateHash = await hashState(state)
  const { data: savedState, error: stateError } = await admin
    .from('gmail_oauth_states')
    .delete()
    .eq('state_hash', stateHash)
    .select('user_id, expires_at')
    .maybeSingle()
  if (stateError || !savedState || Date.parse(savedState.expires_at) <= Date.now()) {
    if (stateError) console.error('Unable to validate Gmail OAuth state:', stateError.message)
    return redirectToApp(appBaseUrl, 'error', 'invalid_state')
  }

  if (requestUrl.searchParams.has('error') || !code) {
    return redirectToApp(appBaseUrl, 'error', 'authorization_cancelled')
  }

  const googleClientId = Deno.env.get('GOOGLE_CLIENT_ID')
  const googleClientSecret = Deno.env.get('GOOGLE_CLIENT_SECRET')
  const encryptionKey = Deno.env.get('GMAIL_TOKEN_ENCRYPTION_KEY')
  if (!googleClientId || !googleClientSecret || !encryptionKey) {
    console.error('Gmail OAuth callback is missing Google or encryption configuration')
    return redirectToApp(appBaseUrl, 'error', 'server_config')
  }

  const callbackUrl = `${supabaseUrl.replace(/\/$/, '')}/functions/v1/rapid-action`
  try {
    const tokenResponse = await fetch('https://oauth2.googleapis.com/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        code,
        client_id: googleClientId,
        client_secret: googleClientSecret,
        redirect_uri: callbackUrl,
        grant_type: 'authorization_code',
      }),
    })
    if (!tokenResponse.ok) {
      console.error('Google token exchange failed with status:', tokenResponse.status)
      return redirectToApp(appBaseUrl, 'error', 'token_exchange')
    }

    const tokens: GoogleTokenResponse = await tokenResponse.json()
    if (!tokens.access_token || !tokens.refresh_token) {
      console.error('Google OAuth did not return the required access and refresh tokens')
      return redirectToApp(appBaseUrl, 'error', 'refresh_token_missing')
    }
    tokens.expires_at = Date.now() + (tokens.expires_in ?? 3600) * 1000

    const profileResponse = await fetch('https://openidconnect.googleapis.com/v1/userinfo', {
      headers: { Authorization: `Bearer ${tokens.access_token}` },
    })
    if (!profileResponse.ok) {
      console.error('Google user profile lookup failed with status:', profileResponse.status)
      return redirectToApp(appBaseUrl, 'error', 'profile_lookup')
    }

    const profile: GoogleUserInfo = await profileResponse.json()
    if (!profile.email || profile.email_verified !== true) {
      console.error('Google did not return a verified Gmail address')
      return redirectToApp(appBaseUrl, 'error', 'email_unverified')
    }

    const encryptedTokens = await encryptTokens(tokens, encryptionKey)
    const { error: storeError } = await admin.rpc('store_gmail_oauth_connection', {
      p_user_id: savedState.user_id,
      p_gmail_address: profile.email,
      p_encrypted_tokens: encryptedTokens,
    })
    if (storeError) {
      console.error('Unable to store encrypted Gmail credentials:', storeError.message)
      return redirectToApp(appBaseUrl, 'error', 'storage')
    }

    return redirectToApp(appBaseUrl, 'connected')
  } catch (error) {
    console.error('Gmail OAuth callback failed:', error instanceof Error ? error.message : 'Unknown error')
    return redirectToApp(appBaseUrl, 'error', 'oauth_failed')
  }
})
