# JoshWebs AI Mail Assistant

React, TypeScript and Tailwind foundation for a Gmail email-intelligence SaaS.

## Run locally

```powershell
npm install
npm run dev
```

## Deploy the frontend to Render

The root `render.yaml` configures a Render static site. In Render, choose **New -> Blueprint**, connect `joshwebsinfo-del/gmailai`, and deploy the `main` branch. When prompted, set `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` from your local `.env.local`; use only the Supabase URL and public anon/publishable key. Do not add a service-role key, Google client secret, or other server secrets to Render's frontend environment.

After Render gives you the site URL:

1. In Supabase Authentication URL settings, set the Site URL to the Render URL and add `https://<your-render-host>/**` to the redirect URL allow list.
2. Set the Supabase Edge Function secret `APP_BASE_URL` to the Render URL, then redeploy the Gmail OAuth functions if they are already deployed.
3. Keep Google's authorized redirect URI pointed at `https://<project-ref>.supabase.co/functions/v1/rapid-action`. Render hosts only the frontend; the Supabase Edge Functions and n8n workflow must also be deployed and configured for Gmail/analysis to work.

Create `.env.local` beside `package.json` with the public Supabase client settings:

```env
VITE_SUPABASE_URL=https://your-project-id.supabase.co
VITE_SUPABASE_ANON_KEY=your-publishable-or-anon-key
```

Vite only exposes variables prefixed with `VITE_` to browser code. Use only the Supabase URL and public anon/publishable key here. The service-role key and all OAuth, n8n, and Groq secrets must stay in server-side secret storage. Restart the dev server after changing environment values.

## Supabase

For a fresh Supabase project only, apply `supabase/migrations/202612140001_initial_schema.sql` in the Supabase SQL editor or using the Supabase CLI. It creates profiles, Gmail connections, analyses, deadlines, opportunities, jobs and usage settings with Row Level Security.

> **Production caution:** The initial schema is not a verified schema for an existing n8n workflow. Do not apply it to production until the current tables and n8n database/webhook contract have been compared. The Gmail OAuth migration creates its dedicated `gmail_connections` table if missing and leaves the existing email/workflow tables unchanged, but first verify that an existing `gmail_connections` table (if any) has compatible columns.

The production dashboard reads analyses from `email_intelligence`, deadlines from `email_deadlines`, and opportunities from `email_opportunities`. On an existing project, apply `202612140003_analysis_jobs.sql` to add the app-owned `analysis_jobs` table; it does not alter the n8n tables. Do not apply the initial schema just to fix missing dashboard tables.

## Analysis Edge Function

Deploy `supabase/functions/analyze-email`. Configure these values as Supabase Edge Function secrets:

- `SUPABASE_URL`
- `SUPABASE_ANON_KEY`
- `SUPABASE_SERVICE_ROLE_KEY`
- `N8N_ANALYZE_WEBHOOK_URL`
- `N8N_WEBHOOK_SECRET`

The function validates the authenticated Supabase session and Gmail connection, creates an analysis job and sends an authenticated asynchronous request to n8n.

## Google OAuth

The Gmail connection uses separate, server-side Google OAuth rather than the Google sign-in button. Apply `supabase/migrations/202612140002_gmail_oauth.sql`, then deploy the start handler at `/functions/v1/rapid-processor` and the callback handler at `/functions/v1/rapid-action`. The repository folder names now match those production URLs, so manual Dashboard edits are not the deployment source of truth.

Configure these Edge Function secrets (or use `supabase/functions/.env.local` for local function serving):

- `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`
- `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`
- `APP_BASE_URL` (for local testing, `http://127.0.0.1:5173`)
- `GMAIL_TOKEN_ENCRYPTION_KEY` (base64-encoded 32-byte key)

The OAuth redirect URI to add in Google Cloud is `https://<project-ref>.supabase.co/functions/v1/rapid-action`. Set the Edge Function secret `APP_BASE_URL` to the exact Render origin; the `rapid-processor` start handler must answer preflight `OPTIONS` requests with that origin in `Access-Control-Allow-Origin`. Request read-only Gmail access only. The callback validates and consumes a one-time OAuth state, exchanges the code server-side, encrypts the access/refresh tokens using AES-GCM, and stores them in a table with RLS enabled and no client policies. The browser never receives the Google tokens or client secret.

For repeatable deployments, add `SUPABASE_ACCESS_TOKEN`, `GOOGLE_CLIENT_SECRET`, `GMAIL_TOKEN_ENCRYPTION_KE`, and `N8N_WEBHOOK_SECRET` as GitHub Actions secrets. The workflow copies the existing `GMAIL_TOKEN_ENCRYPTION_KE` value to Supabase under the correctly named `GMAIL_TOKEN_ENCRYPTION_KEY` secret. The project reference is intentionally fixed to `wjhxrjxxykdepbjodwvw`. Pushing changes under `supabase/functions/**` or the additive Gmail migrations to `main` applies the safe migrations, deploys `rapid-processor`, `rapid-action`, and `analyze-email`, sets the OAuth and n8n secrets, and rejects the deployment if the start function does not return the expected CORS preflight response. The callback remains JWT-disabled through `supabase/config.toml`; the start function remains JWT-protected.

Generate a new encryption key locally with `node -e "console.log(require('crypto').randomBytes(32).toString('base64'))"` and store it as a Supabase Edge Function secret. In Google Cloud, add the Gmail test account to the OAuth consent screen's test users until the app has the required verification. Previously exposed Google credentials should be rotated before testing.

For local Edge Function testing, copy `supabase/functions/.env.example` to `supabase/functions/.env.local`, fill it with fresh server-side credentials, and run `supabase functions serve --env-file supabase/functions/.env.local`. Do not copy these values into the root Vite `.env.local`.

## n8n

Configure a production webhook for analysis jobs. Verify `X-Webhook-Secret`, obtain the user's Gmail token from secure server-side storage, call Groq from n8n, and return results through a protected callback associated with the authenticated user ID.

`.env.example` contains placeholders only. Do not copy real credentials into that file or commit either `.env.local` file.
