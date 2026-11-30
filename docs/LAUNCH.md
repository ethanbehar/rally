# Launching Rally

Do these in order. Anything in `CAPS` is something you fill in. Budget: Apple developer account
$99/year; Supabase and Vercel are free to start; Stripe charges per transaction.

---

## 1. Accounts you need

| Account | Why | Link |
|---|---|---|
| Apple Developer Program | publish to the App Store | developer.apple.com/programs |
| Expo (EAS) | builds the iPhone app in the cloud and submits it | expo.dev |
| Supabase | database, sign-in codes, chat, photos | supabase.com |
| Stripe | holding task money, payouts, ID checks | stripe.com |
| Vercel (or Netlify/Cloudflare Pages) | hosts the website on your domain | vercel.com |
| GitHub | keeps the code; Vercel deploys from it | github.com |

You also need a Mac with Xcode for running the app locally (EAS can build without one, but testing is much easier with it).

## 2. Backend (Supabase)

1. Create a project. Note the **Project URL**, **anon key** and **service role key** (Settings → API).
2. Install the CLI: `brew install supabase/tap/supabase`, then in `rally-app/`:
   ```bash
   supabase link --project-ref YOUR_PROJECT_REF
   supabase db push              # runs everything in supabase/migrations
   psql "$(supabase db url)" -f supabase/seed.sql   # adds RPI; add more schools later
   ```
3. **School-email only sign-up:** Authentication → Hooks → *Before User Created* → Postgres function
   `public.hook_before_user_created`. (Also in `supabase/config.toml` for local dev.)
4. **Sign-in by code:** Authentication → Email → turn on Email OTP, code length 6. Edit the email
   template so it shows `{{ .Token }}` (the 6-digit code) instead of a magic link. Set up custom SMTP
   (Resend, Postmark…) so codes come from `no-reply@YOUR_DOMAIN` and don't hit spam.
5. **Functions:**
   ```bash
   cp supabase/functions/.env.example supabase/functions/.env   # fill in
   supabase secrets set --env-file supabase/functions/.env
   supabase functions deploy payments cash-out verify stripe-webhook push
   ```
6. **Database webhooks** (Database → Webhooks), each with header `x-rally-secret: RALLY_WEBHOOK_SECRET`:
   - `notifications` INSERT → `https://YOUR_PROJECT.supabase.co/functions/v1/push`
   - `tasks` UPDATE → `https://YOUR_PROJECT.supabase.co/functions/v1/payments` (the function charges the
     held card when a task completes and releases the hold when it's cancelled)
7. **Auto-confirm:** the migration schedules `auto_confirm_due_tasks()` every 5 minutes with pg_cron.
   Check Database → Cron that `rally-auto-confirm` exists.
8. **App Store review account:** add the reviewer email you'll give Apple:
   `insert into review_accounts (email, school_id) select 'appreview@YOUR_DOMAIN', id from schools where short_name = 'RPI';`

## 3. Payments (Stripe)

1. Activate your Stripe account (business details, bank account).
2. Turn on **Connect** (Express accounts) — students get paid out through it.
3. Turn on **Identity** — this is the ID + selfie check behind the verified mark.
4. Developers → Webhooks → add endpoint `https://YOUR_PROJECT.supabase.co/functions/v1/stripe-webhook`
   with events: `payment_intent.amount_capturable_updated`, `payment_intent.canceled`,
   `account.updated`, `identity.verification_session.verified`,
   `identity.verification_session.requires_input`. Put its signing secret in `STRIPE_WEBHOOK_SECRET`.
5. Keys: secret key → functions `.env`; publishable key → `app/.env`.
6. Apple Pay (optional, recommended): create a Merchant ID `merchant.YOUR_BUNDLE_ID` in your Apple
   developer account and add it in Stripe → Settings → Payment methods → Apple Pay.

> Money rules to check with an accountant/lawyer before real money moves: Stripe's terms for
> marketplaces, whether you charge a fee (the code currently takes none), and 1099-K reporting for
> students who earn over the threshold (Stripe Connect handles the forms).

## 4. The app (Expo)

```bash
cd app
cp .env.example .env     # Supabase URL + anon key, Stripe publishable key, YOUR_DOMAIN, bundle id, team id
npm install && npx expo install --fix
npx expo run:ios         # first run builds the native app (a few minutes)
```

- Sign in with your own school email, go through onboarding, post a task from a second account
  (a second simulator or a friend) and run it start to finish.
- Replace `assets/icon.png` (1024×1024, no transparency) and `assets/splash.png` with your real logo.

## 5. The website on your domain

1. Push `rally-app` to a GitHub repo. In Vercel: New Project → import → **Root directory `app`**.
   `vercel.json` already sets the build (`expo export --platform web`) and link rewrites.
2. Add environment variables in Vercel (same `EXPO_PUBLIC_*` values as `.env`).
3. Vercel → Domains → add `YOUR_DOMAIN`, then at your domain registrar set the DNS records Vercel shows
   (an `A` record for the root and a `CNAME` for `www`).
4. Universal links (so `YOUR_DOMAIN/e/...` opens the app): edit
   `public/.well-known/apple-app-site-association` — replace `APPLE_TEAM_ID` and the bundle id — and
   redeploy. Check it at `https://YOUR_DOMAIN/.well-known/apple-app-site-association`.
5. Supabase → Authentication → URL configuration: Site URL `https://YOUR_DOMAIN`, redirect URLs
   `https://YOUR_DOMAIN/**` and `rally://**`.

What the website has: a landing page, public event pages for share links (`/e/<id>`, poster info
only), privacy, terms, support, and the full app for signed-in students on desktop.

## 6. App Store

1. `npm i -g eas-cli && eas login && eas build:configure`
2. App Store Connect → My Apps → **+** → new app with your bundle id. Put its numeric id in `eas.json`.
3. `eas build --platform ios --profile production` then `eas submit --platform ios`.
4. TestFlight: install on your phone and a few friends' phones first. Fix what breaks.
5. Fill in the listing:
   - **Privacy policy URL:** `https://YOUR_DOMAIN/privacy` · **Support URL:** `https://YOUR_DOMAIN/support`
   - **App Privacy** labels: Contact info (email), Name, Photos, Precise location, User content,
     Identifiers (user id), Purchases/financial info (via Stripe). Linked to the user; not used for tracking.
   - **Age rating:** 17+ is safest for an app with user chat and location (or 12+ with
     moderation answers — Apple's questionnaire decides).
   - **Sign-in required:** give the review account email from step 2.8 and explain sign-in is by
     6-digit email code. Apple reviewers can't receive your codes, so either (a) use an inbox you can
     read and reply to the reviewer's note with the code during review, or (b) set that account's
     OTP via Supabase's test OTP setting (Auth → Providers → Email → "Test OTPs") so a fixed code works.
6. Things Apple checks for an app like this (already built in): in-app account deletion
   (Settings → delete account), report and block on users and content, location permission
   explanations, and no paid digital content (tasks are real-world services, so Stripe is allowed
   instead of in-app purchase).

## 7. After launch

- Watch the `reports` table daily (or build the moderation screen listed in STATUS.md).
- Add schools: `insert into schools (name, short_name, email_domains) values (...)`.
- Regenerate types after schema changes: `npx supabase gen types typescript --linked > app/src/lib/database.types.ts`.
