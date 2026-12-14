# JoshWebs AI Mail Assistant

React, TypeScript and Tailwind foundation for a Gmail email-intelligence SaaS.

## Run locally

```powershell
npm install
npm run dev
```

Create `.env.local` beside `package.json` with the public Supabase client settings:

```env
VITE_SUPABASE_URL=https://your-project-id.supabase.co
VITE_SUPABASE_ANON_KEY=your-publishable-or-anon-key
```

Vite only exposes variables prefixed with `VITE_` to browser code. Use only the Supabase URL and public anon/publishable key here. The service-role key and all OAuth, n8n, and Groq secrets must stay in server-side secret storage. Restart the dev server after changing environment values.

## Supabase

Apply `supabase/migrations/202612140001_initial_schema.sql` in the Supabase SQL editor or using the Supabase CLI. It creates profiles, Gmail connections, analyses, deadlines, opportunities, jobs and usage settings with Row Level Security.

> **Production caution:** This is the app's starter schema, not a verified schema for an existing n8n workflow. Do not apply these migrations to a production project until its current tables and the n8n workflow's expected database/webhook contract have been compared. Applying the initial schema is suitable only for a fresh database or after that compatibility review.

## Analysis Edge Function

Deploy `supabase/functions/analyze-email`. Configure these values as Supabase Edge Function secrets:

- `SUPABASE_URL`
- `SUPABASE_ANON_KEY`
- `SUPABASE_SERVICE_ROLE_KEY`
- `N8N_ANALYZE_WEBHOOK_URL`
- `N8N_WEBHOOK_SECRET`

The function validates the authenticated Supabase session and Gmail connection, creates an analysis job and sends an authenticated asynchronous request to n8n.

## Google OAuth

The Gmail connection uses separate, server-side Google OAuth rather than the Google sign-in button. Apply `supabase/migrations/202612140002_gmail_oauth.sql`, then deploy both `gmail-oauth-start` and `gmail-oauth-callback` Edge Functions.

Configure these Edge Function secrets (or use `supabase/functions/.env.local` for local function serving):

- `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`
- `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`
- `APP_BASE_URL` (for local testing, `http://127.0.0.1:5173`)
- `GMAIL_TOKEN_ENCRYPTION_KEY` (base64-encoded 32-byte key)

The OAuth redirect URI to add in Google Cloud is `https://<project-ref>.supabase.co/functions/v1/gmail-oauth-callback`. Request read-only Gmail access only. The callback validates and consumes a one-time OAuth state, exchanges the code server-side, encrypts the access/refresh tokens using AES-GCM, and stores them in a table with RLS enabled and no client policies. The browser never receives the Google tokens or client secret.

Generate a new encryption key locally with `node -e "console.log(require('crypto').randomBytes(32).toString('base64'))"` and store it as a Supabase Edge Function secret. In Google Cloud, add the Gmail test account to the OAuth consent screen's test users until the app has the required verification. Previously exposed Google credentials should be rotated before testing.

For local Edge Function testing, copy `supabase/functions/.env.example` to `supabase/functions/.env.local`, fill it with fresh server-side credentials, and run `supabase functions serve --env-file supabase/functions/.env.local`. Do not copy these values into the root Vite `.env.local`.

## n8n

Configure a production webhook for analysis jobs. Verify `X-Webhook-Secret`, obtain the user's Gmail token from secure server-side storage, call Groq from n8n, and return results through a protected callback associated with the authenticated user ID.

`.env.example` contains placeholders only. Do not copy real credentials into that file or commit either `.env.local` file.
