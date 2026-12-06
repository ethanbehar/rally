# Getting Rally onto Android

The project already builds for Android from the same code (package name `app.rallyu.rally`). Nobody has run that
build yet, so expect a round of fixes the first time, the same way the iPhone build needs its TestFlight pass.
Do this after the iPhone version is through TestFlight, so you are only chasing one phone's problems at a time.

## One-time setup
1. Make a Google Play developer account at play.google.com/console ($25, once). Use the Sidetask LLC details.
   Google checks the business; it can take a few days.
2. In the Play Console, create the app: name "Rally", free, app (not a game).

## Build it
On the computer where you ran the iPhone build, in the `app` folder:

    eas build --platform android --profile production

The first time it asks to make a signing key. Say yes and let Expo keep it. It gives you a link to an `.aab` file
when it finishes (about 15 minutes).

## Test it before anyone else sees it
1. Play Console → Testing → Internal testing → create a release → upload the `.aab`.
2. Add your own Google account (and a friend with an Android phone) as testers, and open the opt-in link on the phone.
3. Go through the same list as the iPhone pass: sign in, home, post an event, the map, a chat, notifications,
   paying dues, the daily drop. Write down anything that looks or acts wrong.

## What Android needs that the iPhone didn't
- **Notifications**: a Firebase project and its `google-services.json` (console.firebase.google.com → add an Android
  app with the package name above). `eas credentials` walks through uploading the key Expo needs. Without it the app
  works but nothing buzzes.
- **Maps**: the map uses Apple's on iPhone. On Android it falls back to the web map; check it and say if it feels slow.
- **Store listing**: screenshots from an Android phone (at least 2), a 512px icon, a 1024×500 banner, the short and
  long descriptions (reuse the App Store ones), and the privacy policy link (rallyu.app/privacy).
- **Data safety form**: Play's version of Apple's privacy labels. Answer it from the same list: account info,
  location (only while sharing), photos, contacts (hashed, optional), messages, and the student id number for
  club payments.
- **Account deletion link**: Play asks for a web address where someone can delete their account: rallyu.app/delete-account.
- **New personal accounts** must run a closed test with 12 testers for 14 days before going public. A business
  (organization) account, which Sidetask LLC qualifies for, skips that.

## Until then
The website works on Android phones today. The join page can say so: "on Android? use rallyu.app for now."
