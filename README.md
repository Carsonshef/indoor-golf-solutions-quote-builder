# Indoor Golf Solutions Quote Builder

GitHub Pages serves a public customer questionnaire and a protected, shared operator workspace. Supabase stores project data and private room photos. Edge Functions validate public intake, protect Gmail credentials, and send approved proposals.

## Shared Projects dashboard

Every approved, active owner and operator sees the same projects, customer answers, private room photos, notes, and statuses. There is no intake routing, claiming, or project assignment. Existing project records are preserved; the retired assignment column is removed during the SQL migration.

`/customer/` remains public and opens the full questionnaire with no account, invitation, token, or email preapproval. A browser draft keeps one submission UUID for retries. The public Edge Function rate-limits by hashed IP and inserts at most one **Needs review** project for that UUID. It works whether or not any teammate has connected Gmail.

Browser roles have no direct `projects`, `user_mailboxes`, `app_settings`, or rate-limit-table access. Active team accounts get shared project/photo access through RLS. Public intake writes only through the service-role Edge Function.

## Connections

Every active owner or operator has a personal **Gmail** card in **Connections**. They can connect, test, replace, and disconnect their own Gmail or Google Workspace mailbox, including one that differs from their Quote Builder login. The UI links to [Google App Passwords](https://myaccount.google.com/apppasswords) and explains that Google 2-Step Verification is required.

The same screen includes the shared **OpenAI** room-concept connector. Owners can connect, replace, test, or remove it; operators see only whether it is available and the configured model. No account can read the OpenAI key.

The app verifies `smtp.gmail.com:465` over TLS from the hosted Edge Function before saving a connection. Each dedicated Google App Password is AES-GCM encrypted with `MAILBOX_ENCRYPTION_KEY`, an Edge Function secret. Browser responses never contain a password, and only the signed-in mailbox owner can invoke it. Proposal sends resolve the mailbox from the server-side caller, set both `From` and `Reply-To` to that address, and show it before confirmation. A project is marked **Sent** before SMTP delivery starts; if SMTP delivery is uncertain it remains Sent, preventing an automatic duplicate email.

## Roles

- **Owner:** shared project access, owner-only app-wide OpenAI management in Connections, and their own Gmail connection.
- **Operator:** shared project access, OpenAI availability, and their own Gmail connection after the owner approves their profile.
- **Customer:** public questionnaire access only. Optional room photos are private to active teammates after submission.

## Supabase rollout (run in this order)

1. Confirm at least two approved active team profiles for the two-account smoke test. Email/password auth and Anonymous Sign-ins must remain enabled. Add the production Pages URL `https://carsonshef.github.io/indoor-golf-solutions-quote-builder/` and `http://localhost:3000/` to Supabase Auth Redirect URLs. In Supabase Auth email templates, keep the confirmation/recovery link pointed at `{{ .ConfirmationURL }}`. The app recognizes both `type=recovery` and `type=invite` links and presents a password-selection screen after Supabase verifies the link.
2. In Supabase SQL Editor, run [`supabase/schema.sql`](supabase/schema.sql). This removes assignment filtering, enables shared team access, preserves project records, creates encrypted-mailbox storage, and keeps public intake idempotency/rate limiting.
3. Create a 32-byte server encryption key and store it only as an Edge Function secret:

   ```text
   openssl rand -base64 32
   supabase secrets set MAILBOX_ENCRYPTION_KEY="PASTE_THE_GENERATED_VALUE"
   ```

   Do not reuse the Supabase publishable key, service-role key, a Gmail App Password, or an OpenAI key for this value. Keep the secret stable: rotating it without re-encrypting mailbox records requires each user to reconnect Gmail.
4. Link and deploy the functions:

   ```text
   supabase login
   supabase link --project-ref YOUR_PROJECT_REF
   supabase functions deploy submit-questionnaire --no-verify-jwt
   supabase functions deploy room-concept
   supabase functions deploy my-email
   supabase functions deploy send-proposal
   supabase functions deploy settings
   supabase functions delete send-questionnaire
   ```

   `submit-questionnaire` intentionally allows public invocation but performs server validation, uses service-role database writes only, and has a basic 5-per-10-minute IP-hash limiter. `my-email`, `send-proposal`, `room-concept`, and `settings` validate the caller server-side. Active owners and operators may read OpenAI availability; only owners may change or test it.
5. Sign in as each approved teammate. Under **Connections > Gmail**, enable Google 2-Step Verification, create a dedicated App Password at the linked Google page, connect the mailbox, and use **Send test to myself**. Do not put App Passwords in GitHub, browser storage, `.env` files committed to the repo, or Settings.

### Account recovery and invitations

The sign-in screen's **Forgot password?** link sends Supabase's password-recovery email to the address entered in the live form. An administrator can also use **Authentication > Users > Invite user** in Supabase. In either case, the recipient follows the verified email link and chooses a password in the app; the existing profile's approval and role are not changed. A teammate can use **Sign out** before testing a fresh password login—an existing browser session is displayed with its signed-in email and is not evidence that a new password worked.

## GitHub Pages rollout

1. In GitHub, set **Settings > Pages > Source** to **GitHub Actions**.
2. Add Actions secrets `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` only.
3. Push `master`. The static build supplies the repository base path; the public URL is `https://Carsonshef.github.io/indoor-golf-solutions-quote-builder/customer/`.

## Required live smoke test

1. Use two browser profiles with two approved active accounts. Both must see the same existing project list, answers, notes, statuses, and private photos.
2. Edit and save a project as account A, then refresh account B and confirm the new revision/data appears. Both accounts must be able to work on it.
3. Submit a complete no-photo public questionnaire and confirm both accounts see one shared **Needs review** project. Retry the same saved public draft and confirm no second project exists.
4. Connect a different Gmail/Workspace mailbox for each account. Confirm each receives its own test email, an account cannot see or use the other account's mailbox, and each proposal confirmation displays the current account's sender/reply-to address.
5. For one approved proposal, send from account A and confirm Gmail shows A as sender/reply-to. Repeat with a different approved project from account B. Do not retry if delivery is uncertain; confirm the project is held at **Sent**.

## Local checks

```text
npm ci
npx tsc --noEmit
npm test
npm run build
```
