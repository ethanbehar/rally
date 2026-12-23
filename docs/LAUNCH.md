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

**This guide is for a Windows PC and an iPhone. You don't need a Mac.** Expo builds the iPhone app on
its own Macs in the cloud; you test in your browser and on your own phone.

**Do this first, today:** developer.apple.com/programs → **Enroll** ($99/year, use your own Apple ID).
Apple can take up to two days to approve, and you need it before the app can go on your phone. Everything
through Part 4a works while you wait.

---

## Part 1 — Your PC (15 min)

1. Install **Node** from nodejs.org (the LTS button; click Next through the installer).
2. Install **Git** from git-scm.com (defaults are fine).
3. Open **PowerShell** (Start menu → type "powershell") and run these one at a time:
   ```powershell
   npm install -g eas-cli
   cd $HOME\Documents
   git clone https://github.com/ethanbehar/rally.git
   cd rally
   ```
   If the repo is still empty on GitHub, unzip `rally-app.zip` into Documents instead and `cd` into it.

Every command in this guide is typed in PowerShell, from inside the `rally` folder unless it says otherwise.

## Part 2 — Supabase: database, sign-in, chat, photos (30 min)

1. supabase.com → **New project**. Name `rally`, pick a strong database password (save it), region
   East US. Wait about two minutes.
2. **Project Settings → API**: copy *Project URL* → `SUPABASE_URL`, *anon public* key →
   `SUPABASE_ANON_KEY`. The ref is the part of the URL before `.supabase.co` → `SUPABASE_REF`.
3. In PowerShell, inside `rally`:
   ```powershell
   npx supabase login
   npx supabase link --project-ref SUPABASE_REF      # asks for the database password
   npx supabase db push --remote                     # creates every table and rule (older versions: --linked)
   ```
4. Add RPI as the first school: Supabase → **SQL Editor** → paste the contents of
   `supabase/seed.sql` → **Run**.
5. **Only school emails can sign up:** Authentication → **Hooks** → *Before User Created* → enable →
   type *Postgres* → schema `public` → function `hook_before_user_created` → save.
   **Not** the *Send Email* hook: that one replaces email sending, and no codes go out.
6. **Sign-in by 6-digit code:** Authentication → **Sign In / Providers → Email**: turn **on** "Email
   OTP", set **Email OTP Length to 6** (it may default to 8), and turn **off** "Confirm email". Then Authentication → **Emails → Templates →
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
5. Give the keys to the backend. In PowerShell, inside `rally`:
   ```powershell
   copy supabase\functions\.env.example supabase\functions\.env
   notepad supabase\functions\.env
   ```
   Fill in: `STRIPE_SECRET_KEY` = STRIPE_SK, `STRIPE_WEBHOOK_SECRET` = STRIPE_WHSEC,
   `RALLY_WEBHOOK_SECRET` = RALLY_SECRET, `APP_URL` = `https://DOMAIN`. Save, then:
   ```powershell
   npx supabase secrets set --env-file supabase/functions/.env
   npx supabase functions deploy payments cash-out verify stripe-webhook push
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

### Still to do with Stripe: paying for a booked service by card (added Dec 22)

Bookings can already be paid from a rally balance: the money is held, the provider is paid a day after the appointment
(or when the person who booked taps "it happened"), a cancelled booking gives it back, and rally keeps 10% (at least 50
cents) from the provider's side. What is missing is paying by card when the balance is short:

1. A payment for `services.price_cents` at booking time (a PaymentIntent, like the task hold), which on success adds
   the amount to the booker's ledger and then calls `book_slot(slot, note, true)`.
2. A refund to the card, instead of to the balance, when a card-paid booking is cancelled.
3. Providers need a connected Stripe account to move a balance out (the same payout path tasks use).

### Class spots at local businesses, and ticket fees (added Dec 22)

Class spots (`/classes`, migration 322) work end to end today, but only a rally balance can pay for one, and a
business is sent its money by hand. Three things to build once Stripe is live:

1. Paying for a spot by card: a PaymentIntent for `biz_classes.price_cents`, which on success adds the amount to the
   student's ledger and then calls `book_class(session)`. A refund inside the 24-hour rule goes back to the card.
2. Paying the business: each business gets a Stripe Connect account (their page at `/biz/<key>` is where they'd link
   it), and what `biz_owed()` reports is transferred after each class. Until then a mod sends it (Venmo, a check) and
   taps "mark money sent" on `/biz-admin`, which is what the business sees under "sent to you".
3. Student-run paid events: when a club sells tickets by card, rally's fee is `ticket_fee_cents(amount)`, 3% + 50
   cents, which only covers Stripe. Tickets are paid outside rally today (Venmo, the bursar), so nothing charges it yet.

## Part 4a — See the app in your browser (15 min)

```powershell
cd app
copy .env.example .env
notepad .env
```
Fill in `EXPO_PUBLIC_SUPABASE_URL`, `EXPO_PUBLIC_SUPABASE_ANON_KEY`, `EXPO_PUBLIC_STRIPE_PUBLISHABLE_KEY`
(STRIPE_PK), `EXPO_PUBLIC_DOMAIN` (DOMAIN), `IOS_BUNDLE_ID` (BUNDLE_ID). Leave `APPLE_TEAM_ID` for later.

```powershell
npm install
npx expo install --fix
npx expo start --web       # opens Rally in your browser
```

This is the first time the screens run for real, so expect some errors. Copy the red text, paste it to
Claude, and it gets fixed. In the browser the map is a placeholder and the card sheet doesn't open;
those are tested on the phone in 4b. Sign-up, the feed, chat, orgs, events and settings all work here.

## Part 4b — Put it on your iPhone (30 min, after Apple approves you)

1. On the iPhone: Settings → Privacy & Security → **Developer Mode** → on (the phone restarts). If the
   switch isn't there yet, it appears after step 3.
2. Register the phone. In PowerShell, inside `rally\app`:
   ```powershell
   eas login                 # make a free account at expo.dev first
   eas build:configure
   eas device:create         # sign in with your Apple ID, then scan the QR code with the iPhone camera
   ```
   On the phone, tap through to install the profile it offers (Settings → Profile Downloaded → Install).
3. Build the test version (10–20 minutes in the free queue):
   ```powershell
   eas build --platform ios --profile development
   ```
   Say **yes** each time it offers to create certificates or profiles. When it finishes it shows a QR
   code; scan it with the iPhone camera and tap **Install**.
4. Start the app's live connection from your PC:
   ```powershell
   npx expo start --dev-client --tunnel
   ```
   Open **Rally** on the phone and scan the QR code shown in PowerShell. (`--tunnel` makes it work on
   campus Wi-Fi, which usually blocks devices from seeing each other.)

From here, code changes show up on the phone in a second or two with no rebuild. You only repeat
step 3 when a new native piece is added (Claude will say so). To add a friend's iPhone as a tester
before TestFlight, run `eas device:create` again, send them the link, and rebuild.

**Make yourself the admin** (after you've signed up, in the browser or on the phone, with your RPI email). Supabase → SQL Editor:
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

1. You enrolled at the start. Wait for Apple's approval email before continuing.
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
   ```powershell
   cd app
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
   - Screenshots: take them on your iPhone (side button + volume up) and send them to your PC. Apple
     wants the 6.9" size (1320 × 2868); if your phone is a different size, ask Claude to resize them.
10. **Submit for review.** Apple checks these, and they're already built: delete account in settings,
    report and block on people and content, a reason shown for each permission, and payments for
    real-world tasks through Stripe (allowed; in-app purchase is only for digital goods).

## Part 7 — Running it day to day

- **Moderation:** Settings → moderation. Dismiss, remove, or remove-and-pause. Undo a pause in the SQL
  Editor with `select mod_unsuspend('USER_ID');` (as an admin in the app) or by clearing
  `profiles.suspended_at`.
- **New orgs** wait for you in the same screen; approving one announces it in the feed.
- **Another school:** `insert into schools (name, short_name, email_domains) values ('…', '…', '{school.edu}');`
- **After any database change:** `npx supabase db push --remote`, then
  `npx supabase gen types typescript --linked > app/src/lib/database.types.ts`.
- **After any database change, regenerate types with `npx supabase` as above.** The rule tests in
  `supabase/tests/` need a local Postgres; Claude runs them for you.
