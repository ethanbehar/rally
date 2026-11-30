# Launching Rally — every step, in order

You do these once. Each step says where to click and what to paste. Words in `CAPS` are values you
fill in. Dashboards rename menus now and then; if a label is slightly different, pick the closest one.

**Cost:** Apple Developer $99/year. Supabase, Vercel, Expo and Stripe are free to start (Stripe takes a
cut per payment; ID checks cost about $1.50 each).

**Keep a note open** called "rally keys" and paste each value in as you get it:

```
DOMAIN            = (the domain you bought, e.g. rallycampus.app — no https://)
SUPABASE_URL      =
SUPABASE_ANON_KEY =
SUPABASE_REF      = (the random id in the Supabase URL)
STRIPE_PK         = pk_test_...
STRIPE_SK         = sk_test_...
STRIPE_WHSEC      = whsec_...
RALLY_SECRET      = (make up a long random string, 40+ characters)
APPLE_TEAM_ID     =
BUNDLE_ID         = com.YOURDOMAIN.rally   (your domain backwards + .rally)
```

Maps need nothing: on iPhone the app uses Apple Maps, which is built in and needs no key.

---

## Part 1 — Your Mac (15 min)

1. Install **Xcode** from the Mac App Store. Open it once and accept the license.
2. Install **Homebrew**: paste the command from brew.sh into Terminal.
3. In Terminal:
   ```bash
   brew install node supabase/tap/supabase
   npm install -g eas-cli
   git clone https://github.com/ethanbehar/rally.git
   cd rally
   ```

## Part 2 — Supabase: database, sign-in, chat, photos (30 min)

1. supabase.com → **New project**. Name `rally`, pick a strong database password (save it), region
   East US. Wait about two minutes.
2. **Project Settings → API**: copy *Project URL* → `SUPABASE_URL`, *anon public* key →
   `SUPABASE_ANON_KEY`. The ref is the part of the URL before `.supabase.co` → `SUPABASE_REF`.
3. In Terminal, inside `rally/`:
   ```bash
   supabase login
   supabase link --project-ref SUPABASE_REF      # asks for the database password
   supabase db push                              # creates every table and rule
   ```
4. Add RPI as the first school: Supabase → **SQL Editor** → paste the contents of
   `supabase/seed.sql` → **Run**.
5. **Only school emails can sign up:** Authentication → **Hooks** → *Before User Created* → enable →
   type *Postgres* → schema `public` → function `hook_before_user_created` → save.
6. **Sign-in by 6-digit code:** Authentication → **Sign In / Providers → Email**: turn **on** "Email
   OTP", length **6**, and turn **off** "Confirm email". Then Authentication → **Emails → Templates →
   Magic Link** and replace the body with:
   ```html
   <h2>Your Rally code</h2><p style="font-size:28px;letter-spacing:4px"><b>{{ .Token }}</b></p>
   <p>It works for 10 minutes. If you didn't ask for this, ignore it.</p>
   ```
7. **Email that actually arrives** (Supabase's built-in sender is limited to a few emails an hour):
   make a free account at resend.com → **Domains → Add** your `DOMAIN` → add the DNS records it shows
   at your domain registrar → **API Keys → Create**. Then Supabase → Authentication → **Emails → SMTP
   Settings** → enable custom SMTP: host `smtp.resend.com`, port `465`, user `resend`, password = the
   Resend API key, sender `no-reply@DOMAIN`, name `Rally`.
8. **Check the timers:** Database → **Cron** (enable the integration if asked). You should see
   `rally-auto-confirm` and `rally-graduate`. If they're missing, enable **pg_cron** under Database →
   Extensions and run in the SQL Editor:
   ```sql
   select cron.schedule('rally-auto-confirm', '*/5 * * * *', 'select public.auto_confirm_due_tasks()');
   select cron.schedule('rally-graduate', '15 9 * * *', 'select public.graduate_class()');
   ```

## Part 3 — Stripe: holding task money, payouts, ID checks (30 min)

Do all of this in **test mode** first (toggle at the top of the Stripe dashboard).

1. stripe.com → create an account. **Developers → API keys**: copy *Publishable key* → `STRIPE_PK`,
   *Secret key* → `STRIPE_SK`.
2. **Connect** (this pays students): left menu → Connect → **Get started** → choose *Platform or
   marketplace* → payouts to **Express** accounts. In Connect → Settings → Branding, set the name to Rally.
3. **Identity** (the ID + selfie check): left menu → More → **Identity** → Get started → accept.
4. **Webhook:** Developers → Webhooks → **Add endpoint**
   - URL: `https://SUPABASE_REF.supabase.co/functions/v1/stripe-webhook`
   - Events: `payment_intent.amount_capturable_updated`, `payment_intent.canceled`, `account.updated`,
     `identity.verification_session.verified`, `identity.verification_session.requires_input`
   - After saving, click **Reveal signing secret** → `STRIPE_WHSEC`.
5. Give the keys to the backend. In Terminal, inside `rally/`:
   ```bash
   cp supabase/functions/.env.example supabase/functions/.env
   open -e supabase/functions/.env
   ```
   Fill in: `STRIPE_SECRET_KEY` = STRIPE_SK, `STRIPE_WEBHOOK_SECRET` = STRIPE_WHSEC,
   `RALLY_WEBHOOK_SECRET` = RALLY_SECRET, `APP_URL` = `https://DOMAIN`. Save, then:
   ```bash
   supabase secrets set --env-file supabase/functions/.env
   supabase functions deploy payments cash-out verify stripe-webhook push
   ```
6. **Two database webhooks** (Supabase → Database → **Webhooks → Create**; enable if asked). For both:
   method POST, add HTTP header `x-rally-secret` = RALLY_SECRET.
   - Name `push` · table `notifications` · event **Insert** · URL
     `https://SUPABASE_REF.supabase.co/functions/v1/push`
   - Name `task-payments` · table `tasks` · event **Update** · URL
     `https://SUPABASE_REF.supabase.co/functions/v1/payments`
7. **Going live later:** finish Stripe's business details and bank account, switch off test mode,
   repeat steps 1, 4 and 5 with the live keys, and put the live publishable key in the app (Part 4).

> Before real money moves, read Stripe's rules for marketplaces and decide whether Rally takes a fee
> (it takes none now). I'm not a lawyer or accountant; a short call with one is worth it here.

## Part 4 — Run the app on your Mac (20 min)

```bash
cd app
cp .env.example .env
open -e .env
```
Fill in `EXPO_PUBLIC_SUPABASE_URL`, `EXPO_PUBLIC_SUPABASE_ANON_KEY`, `EXPO_PUBLIC_STRIPE_PUBLISHABLE_KEY`
(STRIPE_PK), `EXPO_PUBLIC_DOMAIN` (DOMAIN), `IOS_BUNDLE_ID` (BUNDLE_ID). Leave `APPLE_TEAM_ID` for Part 6.

```bash
npm install
npx expo install --fix
npx expo run:ios          # first time takes several minutes; the simulator opens with Rally
```

This is the first time the screens run for real, so expect some errors. Paste them to Claude and
they get fixed quickly — see STATUS.md.

**Make yourself the admin** (after you've signed up in the app with your RPI email). Supabase → SQL Editor:
```sql
insert into admins (user_id) select id from profiles where school_email = 'YOU@rpi.edu';
```
Settings in the app now shows **moderation**: reports, and new orgs waiting for approval.

**Try a full task:** a task needs two people. Sign up a friend (or a second RPI address), post a
task from one, pay with Stripe's test card `4242 4242 4242 4242` (any future date, any CVC), claim it
from the other, and run it to "confirm & pay".

## Part 5 — The website on your domain (20 min)

1. vercel.com → sign in with GitHub → **Add New → Project** → import `ethanbehar/rally`.
2. **Root Directory:** `app`. Leave the rest (the repo's `vercel.json` sets the build).
3. **Environment Variables:** add the four `EXPO_PUBLIC_...` values from `app/.env`. Deploy.
4. Project → **Settings → Domains** → add `DOMAIN` and `www.DOMAIN`. Vercel shows two DNS records;
   add them where you bought the domain (an `A` record for `@` and a `CNAME` for `www`). Wait until
   Vercel shows both as valid.
5. Supabase → Authentication → **URL Configuration**: Site URL `https://DOMAIN`; Redirect URLs
   `https://DOMAIN/**` and `rally://**`.

The site has the landing page, share pages for events (`DOMAIN/e/...`), privacy, terms, support, and
the whole app for signed-in students on a laptop.

## Part 6 — Apple and the App Store (1–2 hours, plus Apple's review)

1. developer.apple.com/programs → **Enroll** ($99). Approval takes up to two days.
2. developer.apple.com/account → **Membership details** → copy *Team ID* → `APPLE_TEAM_ID`. Put it in
   `app/.env`.
3. Make share links open the app: edit `app/public/.well-known/apple-app-site-association` and replace
   both `APPLE_TEAM_ID.com.yourdomain.rally` with `APPLE_TEAM_ID.BUNDLE_ID`. Commit and push; Vercel
   redeploys. Check `https://DOMAIN/.well-known/apple-app-site-association` loads.
4. **Apple Pay** (optional): developer.apple.com → Certificates, IDs & Profiles → Identifiers → **+**
   → Merchant IDs → `merchant.BUNDLE_ID`. Then Stripe → Settings → Payment methods → Apple Pay → add it.
5. appstoreconnect.apple.com → **Apps → +  → New App**: iOS, name "Rally" (add a word if taken), bundle
   id BUNDLE_ID (create it when prompted), SKU `rally`. Open the app's **App Information** and copy the
   numeric *Apple ID* into `app/eas.json` in place of `YOUR_APP_STORE_CONNECT_APP_ID`.
6. Build and upload:
   ```bash
   cd app
   eas login
   eas build:configure
   eas build --platform ios --profile production     # say yes when it offers to create certificates
   eas submit --platform ios --latest
   ```
7. **TestFlight** (in App Store Connect): add yourself and a few friends as testers. Use it for a
   week. Fix what breaks before you submit.
8. **A sign-in for Apple's reviewer.** Supabase SQL Editor:
   ```sql
   insert into review_accounts (email, school_id) select 'appreview@DOMAIN', id from schools where short_name = 'RPI';
   ```
   Then Authentication → Sign In / Providers → Email → **Test OTPs**: add `appreview@DOMAIN` with code
   `123456`. In App Store Connect → App Review Information: username `appreview@DOMAIN`, password
   `123456`, and the note "Sign-in is by emailed code. Enter the email, then the code 123456."
9. Fill in the listing:
   - Privacy Policy URL `https://DOMAIN/privacy` · Support URL `https://DOMAIN/support`
   - **App Privacy:** Contact info (email), Name, Photos, Precise location, User content, Identifiers,
     Financial info. All "linked to you", none "used for tracking".
   - **Age rating:** answer the questionnaire honestly; user-generated content and location usually land
     on 17+ (or 13+/16+ under Apple's newer ratings).
   - Screenshots: 6.9" iPhone. Take them from the simulator with ⌘S.
10. **Submit for review.** Apple checks these, and they're already built: delete account in settings,
    report and block on people and content, a reason shown for each permission, and payments for
    real-world tasks through Stripe (allowed; in-app purchase is only for digital goods).

## Part 7 — Running it day to day

- **Moderation:** Settings → moderation. Dismiss, remove, or remove-and-pause. Undo a pause in the SQL
  Editor with `select mod_unsuspend('USER_ID');` (as an admin in the app) or by clearing
  `profiles.suspended_at`.
- **New orgs** wait for you in the same screen; approving one announces it in the feed.
- **Another school:** `insert into schools (name, short_name, email_domains) values ('…', '…', '{school.edu}');`
- **After any database change:** `supabase db push`, then
  `npx supabase gen types typescript --linked > app/src/lib/database.types.ts`.
- **Testing the rules locally:** `supabase/tests/run.sh` (needs a local Postgres).
