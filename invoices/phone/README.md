# Docodile Invoices, Android app

The web app's own files (`invoices/src` and the shared engines), packed with [Capacitor](https://capacitorjs.com/) (MIT). Every part, the bill reader included, is inside the app, so it works with no internet from the first launch. Nothing is uploaded, unless the person logs in to keep a copy in their own Google Drive.

## Try a test copy

1. On GitHub, open **Actions**, then the latest **Docodile Invoices, Android app** run.
2. Under **Artifacts**, download **docodile-invoices-test-app** and unzip it.
3. Copy `app-debug.apk` to an Android phone (8 or newer) and open it. The phone asks once to allow installing.

## What the phone adds

- **Saving** goes to Documents › Docodile Invoices, with a Share button.
- **Email it** opens the mail app with the address, subject, message and PDF in place (`MailPlugin.java`). **Message it** opens the phone's share sheet with the PDF and the words.
- **Log in with Google** uses the accounts on the phone (`GooglePlugin.java`) and renews by itself. It needs the setup in [`docs/google-login.md`](../../docs/google-login.md).
- **Reminders** (Settings): on the day an invoice falls due, a week later if it is unpaid, and when a repeating invoice should go out. The phone keeps them; no server is involved.
- **Share a bill** (PDF, photo or e-invoice) from Gmail, WhatsApp or Files to the app and it opens in the reader.
- The **back button** closes a sheet, then steps back a screen, then leaves from Home.

## Where things are

| Part | What it does |
|---|---|
| `scripts/pack.mjs` | Builds `www/`: the web app with `web/` added, no offline worker. |
| `web/phone.js` | Everything in the list above. It runs before the app and gives it `docodilePhone`; the app asks for that in `save.js`, `saving.js`, `settings.js` and `reformat.js`. |
| `web/notices.js` | Which reminders to keep, at most 60. |
| `scripts/check.mjs` | `npm run check`: runs the pages in Chromium with the phone's side faked. |
| `scripts/make-icons.mjs` | Draws the icons and splash screens from `src/mark.svg`. |
| `android/` | The Android project. `SharedFilesPlugin.java` takes files from other apps; `MainActivity.java` handles the back button. |

Android's own copy to a Google account is off, so moving to a new phone needs the Google login or the backup file from Settings.

## Before the Play Store

- `com.docodile.invoices` can't change after the first upload.
- Needs a Play developer account, a signing key kept by the owner, and a signed `.aab`.
- The store signs the app with a key of its own: add that key's SHA-1 (Play Console, App integrity) as one more Android client in Google.
- Google Play asks apps with accounts for a way to delete the account's data, in the app ("Delete the copy" in Settings) and on a web page.
- Personal accounts need a closed test with at least 12 testers for 14 days.
