# Indoor Golf Solutions Quote Builder

Static customer questionnaire and protected operator workspace for indoor-golf simulator planning. GitHub Pages hosts the website; Supabase provides the database, sign-in, private room photos and the Edge Functions.

```text
GitHub Pages (static site) → Supabase: Postgres • email/password sign-in • private Storage • Edge Functions
                                                        ↓
                                     OpenAI (optional room concept) and Resend (approved email)
```

No secret is stored in GitHub or sent to a browser. The site only knows the Supabase URL and publishable key. The owner pastes the OpenAI and Resend keys on the **Settings** screen; they are saved in a private table (`app_settings`) that only Edge Functions can read.

## Roles

- **Owner**: signs in, sees every project and manages Settings.
- **Operator / extra owner**: creates their own account with **Create account** on the sign-in page. It has no access until the owner runs `update public.profiles set role = 'operator' (or 'owner'), active = true where email = '...';` in the Supabase SQL Editor. Operators see only the customers they sent a questionnaire to.
- **Customer**: needs no account. Fills in the private questionnaire link an operator emailed.

## One-time setup

1. Supabase → Authentication → Providers → Email: enable it and turn off "Confirm email". Add the site URL and `http://localhost:3000/` to the redirect URLs. Enable Anonymous Sign-ins (used for customer photo uploads).
2. Supabase → SQL Editor: run [`supabase/schema.sql`](supabase/schema.sql). It is safe to re-run.
3. Make the owner: set the owner's password and role (see the commented block at the end of `schema.sql`).
4. Deploy the five functions in `supabase/functions` (`settings`, `room-concept`, `send-questionnaire`, `submit-questionnaire`, plus `send-proposal`). In the dashboard: Edge Functions → Deploy a new function → paste the file. Or with the CLI: `supabase functions deploy <name>`.
5. GitHub → Settings → Secrets and variables → Actions: add `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`. Settings → Pages → Source: GitHub Actions. Pushing to `master` publishes the site.
6. Sign in as owner → **Settings**: paste the Resend key, sender address and (optionally) OpenAI key and model, then use the test buttons.

## Safety rules built in

- A proposal is emailed only from a saved, operator-approved setup, only when the project is "Ready for customer", and only once (duplicate clicks and retries are blocked).
- Room photos are private. Only the uploader, the owner, or the assigned operator can read them.
- Questionnaire links are single-use and expire after 30 days.

## Local checks

```text
npm ci
npm run build
npm test
```
