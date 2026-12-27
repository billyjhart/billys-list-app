# Billy's List App

Shared lists for friends and family. Invite only, with a public demo at https://billyjhart.me/billys-list-app/?demo that needs no account. Runs on GitHub Pages, with Firebase's free plan for sign-in and data.

## Set up Firebase

**Steps 1 to 5 were done for this project on December 27, 2026.** They're kept here in case you ever need to redo them. The code for the old app is on the `old-app` branch.

Use a computer. Open https://console.firebase.google.com and pick **billys-list-app-project**. Stay on the free Spark plan. No payment card is needed.

1. **Create the database.** Go to Firestore Database > Create database. Choose Standard edition, keep the name `(default)`, pick a US location, and start in **production mode**.
2. **Publish the rules.** In Firestore, open the Rules tab. Replace everything there with the contents of `firestore.rules`, then select Publish.
3. **Make yourself the admin.** In Firestore, open the Data tab and select Start collection.
   - Collection ID: `invites`
   - Document ID: the email you'll sign in with, all lower case
   - Add one field. Name: `admin`, type: **boolean**, value: `true`
4. **Check sign-in.** In Authentication > Sign-in method, make sure Google and Email/Password are both on.
5. **Approve the web address.** In Authentication > Settings > Authorized domains, make sure `billyjhart.me` is listed. Add it if not.

The old app's Realtime Database is no longer used. Its rules expired on April 7, 2026, so nobody can read or change it from an app.

Then open the app and sign in. To let someone in, use Settings > People who can use the app. The app doesn't send emails, so text them the link.

## Put it on a phone

Open the app in Safari, then Share > Add to Home Screen. On Android, use Chrome's menu > Install app.

## If something goes wrong

| You see | Do this |
|---|---|
| "This web address isn't approved yet" | Step 5 |
| "Can't open the lists" | Steps 1 and 2 |
| "You're not on the list yet" | Step 3. Check the spelling, and that the document name is lower case |
| "Couldn't reach Google's sign-in service" | Turn off ad blockers for the site, or try mobile data |

## How it works

- `index.html`, `css/`, `js/`: the app. No build step, so editing a file and pushing it is all it takes.
- `js/store-firebase.js`: everything that talks to Firebase. `js/store-demo.js` is the pretend version behind the public demo at `?demo`. The demo never loads Firebase, and it resets on reload.
- `firestore.rules`: who can see and change what. This is the real lock on the data. If you change it, publish it again in the console.
- `vendor/firebase.js`: Firebase 13.5.1, bundled so the app opens offline.
- `sw.js`: offline support.
- `tests/rules.mjs`: permission checks. Run with `node tests/rules.mjs`.

Each list is one Firestore document with its items inside. Everyone on a list shares that same document. The settings in `js/config.js` are meant to be public.
