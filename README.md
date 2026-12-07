# Indoor Golf Solutions Quote Builder

Static customer intake and protected operator workspace for indoor-golf simulator planning. GitHub Pages hosts the website; Supabase provides the database, authentication, private room-image storage, AI image generation, and approved-email actions.

```text
GitHub repository → GitHub Pages static site
                       ↓
Supabase → Postgres • magic-link operator auth • private Storage • Edge Functions
                                      ↓
                         OpenAI (image concept) and Resend (approved email)
```

No secret is stored in GitHub source or sent to a customer browser. The only browser values are the Supabase project URL and publishable key. OpenAI, Resend, and Supabase service-role keys are configured as Supabase Edge Function secrets.

## One-time setup

1. Create a Supabase project. In **Authentication**, enable Email (magic link) and Anonymous Sign-ins. Add the final Pages URL and local URL to Auth redirect URLs.
2. In the Supabase SQL Editor, run [`supabase/schema.sql`](supabase/schema.sql).
3. Sign in once through the operator page with the business owner's email. In Supabase Auth, copy that user UUID, then run the final commented `profiles` command in `schema.sql` to make it the **owner**. The owner can invite any number of operators from the new **Team** screen.
4. Set Supabase Edge Function secrets:

   ```text
   OPENAI_API_KEY=...
   OPENAI_VISION_MODEL=gpt-6.2-astra
   RESEND_API_KEY=...
   EMAIL_FROM=Indoor Golf Solutions <quotes@yourdomain.com>
   APP_URL=https://carsonshef.github.io/indoor-golf-solutions-quote-builder
   ```

5. Deploy the five functions from the Supabase CLI:

   ```text
   supabase functions deploy room-concept
   supabase functions deploy send-proposal
   supabase functions deploy invite-operator
   supabase functions deploy send-questionnaire
   supabase functions deploy submit-questionnaire
   ```

6. In GitHub repository **Settings → Secrets and variables → Actions**, add:

   ```text
   NEXT_PUBLIC_SUPABASE_URL=https://your-project.supabase.co
   NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=...
   ```

7. In GitHub **Settings → Pages**, set Source to **GitHub Actions**. Push to `master`; the included workflow publishes the `out/` static build. The first address is normally `https://carsonshef.github.io/indoor-golf-solutions-quote-builder/` until a custom domain is connected.

## Local verification

```text
npm ci
npm run build
npm test
```

Copy `.env.example` to `.env.local` only for the two public Supabase browser values. Do not put OpenAI, Resend, Gmail, or service-role keys there.

## Operator workflow

1. The owner invites each sales operator by email from **Team**.
2. Each operator sends a customer a private, 30-day, single-use questionnaire link.
3. The completed response is assigned to the sending operator; owners can see all projects.
4. The assigned operator reviews responses, chooses a setup, and approves/retries any visual.
5. Only the assigned operator or owner can send the final proposal.

Room concepts are visual planning aids only; they never verify room fit, installation, safety, or final pricing.
