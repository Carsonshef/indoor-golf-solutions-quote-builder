# Indoor Golf Solutions Quote Builder

GitHub Pages serves a static public questionnaire and a protected operator workspace. Supabase stores projects and private room photos; Edge Functions perform the server-side work.

No secret is stored in GitHub or sent to a browser. The site needs only the Supabase URL and publishable key. OpenAI and Resend keys are saved privately by the owner in `app_settings`, which browser roles cannot read.

## Public questionnaire

`/customer/` is the public, full questionnaire. It requires no account, invitation, token, or approved email address. Old URLs with `?invite=...` deliberately open the same public form, so previously emailed links remain usable.

The form keeps its browser draft until a successful submit. It creates one UUID submission ID and reuses it on retries, so a double-click or a timed-out request cannot create multiple projects. A submit calls `submit-questionnaire` once; that function validates the request and invokes the server-only `submit_public_questionnaire` database function.

The owner sets an active owner/operator profile UUID in **Settings > Intake routing**. If that setting is empty, submission is permitted only where there is exactly one active owner; that owner receives the project. Browser code never supplies an operator ID. New projects are assigned to that person with status **Needs review**.

## Roles

- **Owner:** signs in, sees every project, manages Settings, and selects public-intake routing.
- **Operator / extra owner:** signs in after the owner activates and assigns their profile. Operators see their assigned projects.
- **Customer:** opens `/customer/`, completes the form, and may optionally create a room concept with an anonymous photo-upload session. There is no customer account UI.

## Deploy Supabase

1. In Supabase Authentication, enable Email/password sign-in and **Anonymous sign-ins**. Add the production Pages URL and `http://localhost:3000/` to Redirect URLs.
2. In SQL Editor, run [`supabase/schema.sql`](supabase/schema.sql). It preserves existing customer records, removes anonymous browser write policies from `projects`, adds idempotency/rate-limit storage, and retains the old invite data for history.
3. Ensure at least one active owner profile exists (the commented bootstrap block at the end of `schema.sql` shows the SQL). If there is more than one active owner, sign in as an owner and set **Settings > Intake routing** to an active owner or operator profile UUID before accepting public submissions.
4. Log in with the Supabase CLI, link the project, then deploy the active functions:

   ```text
   supabase login
   supabase link --project-ref YOUR_PROJECT_REF
   supabase functions deploy submit-questionnaire --no-verify-jwt
   supabase functions deploy room-concept
   supabase functions deploy send-proposal
   supabase functions deploy settings
   ```

   `submit-questionnaire` is intentionally public (`--no-verify-jwt`): it uses only the service role internally, validates its body, hashes the request IP for a 5-per-10-minute basic rate limit, and does not expose project-table access to browsers. `room-concept`, `send-proposal`, and `settings` continue to require their existing signed-in roles.
5. In **Settings**, enter the Resend/OpenAI values as needed and save the intake operator. Test the integrations from that screen.

## Deploy GitHub Pages

1. In GitHub, set **Settings > Pages > Source** to **GitHub Actions**.
2. Add Actions secrets `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`.
3. Push `master`. The Pages workflow builds with the repository base path, so the copy action generates `https://Carsonshef.github.io/indoor-golf-solutions-quote-builder/customer/` rather than a root-relative URL.
4. After Pages publishes, open that exact URL in an incognito window. A legacy URL with any `?invite=...` suffix must open the same form.

## Production smoke test

1. In an incognito window, open the bare `/customer/` URL. Confirm the first questionnaire step appears without sign-in or a private-link notice.
2. Submit a complete no-photo intake. Confirm it succeeds and an assigned operator sees exactly one **Needs review** project.
3. Temporarily block the `submit-questionnaire` request in browser DevTools, submit, then reload. Confirm the typed draft remains and retry succeeds after unblocking.
4. In DevTools, throttle the response or submit twice with the same browser draft/submission ID. Confirm only one project exists and its assigned operator can open it.

## Local checks

```text
npm ci
npx tsc --noEmit
npm test
npm run build
```
