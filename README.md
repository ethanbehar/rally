# Rally

Campus app: events, orgs and their chats, friends on the map, pins, and paid tasks between students.
One codebase builds the **iPhone app** and the **website** (Expo), backed by **Supabase** (database,
sign-in, realtime chat, file storage) and **Stripe** (task payments, payouts, ID verification).

```
rally-app/
  app/                    Expo app (iOS + web)
    app/                  screens (file = route, expo-router)
    src/components/       shared UI (cards, chat, step bar, pin selector, sheets)
    src/lib/              api calls, task flow, formatting, theme, location, push
    src/hooks/            data hooks (React Query + realtime)
    public/.well-known/   universal links file for your domain
  supabase/
    migrations/           database: tables, security rules, actions (tested)
    functions/            server code: payments, cash-out, verify, stripe webhook, push
    tests/                end-to-end rule tests (run.sh)
  docs/
    LAUNCH.md             step by step: accounts → backend → app → website → App Store
    STATUS.md             what's built, what's left, and notes for the next person
```

## Quick start (on your Mac)

```bash
cd app
cp .env.example .env              # fill in after setting up Supabase + Stripe (docs/LAUNCH.md)
npm install
npx expo install --fix            # lines up package versions with your Expo SDK
npm test                          # task-flow + formatting tests
npx expo run:ios                  # builds and opens on the simulator / your plugged-in iPhone
```

Database tests (needs Postgres locally): `supabase/tests/run.sh`.

Full launch steps are in **docs/LAUNCH.md**.
