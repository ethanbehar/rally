#!/bin/bash
cd "$(dirname "$0")/../../app" && export NO_PROXY= no_proxy= EXPO_NO_TELEMETRY=1 CI=1 EXPO_PUBLIC_SUPABASE_URL=https://fvxtnzuaihvntkzqzkko.supabase.co EXPO_PUBLIC_SUPABASE_ANON_KEY=sb_publishable_ydGPvQjL7scFF7nfoS2OuA_77e3mOOz EXPO_PUBLIC_DOMAIN=rallyu.app EXPO_PUBLIC_STRIPE_PUBLISHABLE_KEY=pk_test_x
timeout 500 npx expo export --platform web 2>&1 | grep -i "error\|unable\|Exported" | head -8
# Expo 58 leaves the start-up scripts out of exported pages; this adds them (see app/scripts/inject-entry.js)
node scripts/inject-entry.js
