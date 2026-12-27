# Turning on "Log in with Google"

Docodile Invoices can keep a copy of everything in the person's own Google Drive, so it comes back after a lost phone or a removed app. The login stays hidden until the app has a Google client ID. Getting one is free and takes about 15 minutes. Only the owner of the Google account can do it.

## The website

1. Open [Google Cloud Console](https://console.cloud.google.com/) and make a **new project** called "Docodile Invoices". Do not use the project of a game or another app: people would see that name when they log in. A new project in the same Firebase account is fine; Firebase itself is not needed.
2. Search for **Google Drive API** and press **Enable**.
3. Open **Google Auth Platform** and press **Get started**. App name "Docodile Invoices", your support email, audience **External**, your contact email.
4. Under **Data access**, add two scopes: `.../auth/drive.appdata` and `.../auth/userinfo.email`. Do not add others. Google counts both as non-sensitive, so its long check for sensitive permissions does not apply.
5. Under **Clients**, press **Create client**, type **Web application**. Under *Authorised JavaScript origins* add `https://mahikshith.github.io` (no path, no slash at the end). No redirect address is needed.
6. Copy the **client ID**. It ends in `.apps.googleusercontent.com` and is not a secret. There is also a client secret: never put that in the app or send it to anyone.
7. Put the ID in `invoices/src/index.html`, in `<meta name="google-client" content="">`.
8. Under **Audience**, add your own address as a test user and try it. Press **Publish app** when everyone may log in.

## The Android app

The app needs the ID from step 7 as well, because that is what shows the button. Google also has to know the app by its name and its signing key.

1. In Google Cloud Console, open **Cloud Shell** (the `>_` button at the top) and make a key for the test copies:

   ```
   keytool -genkeypair -keystore invoices-test.jks -storepass android -keypass android -alias androiddebugkey -keyalg RSA -keysize 2048 -validity 10000 -dname "CN=Docodile Invoices test"
   keytool -list -v -keystore invoices-test.jks -storepass android | grep SHA1
   base64 -w0 invoices-test.jks; echo
   ```

2. Under **Clients** in the same project, create a client of type **Android**: package name `com.docodile.invoices`, and the SHA-1 from the second command.
3. On GitHub, in the repository's **Settings › Secrets and variables › Actions**, add a secret named `INVOICES_TEST_KEY` with the long line from the third command. This repository is public, so the key must never be put in a file in it.
4. Run **Docodile Invoices, Android app** under Actions. Its summary shows the SHA-1; it must match step 2. With the same key each time, a new test copy also installs over the old one.

The Play Store signs the app with another key. When it is there, add one more Android client with the SHA-1 from Play Console.

## How it works

| Part | What it does |
|---|---|
| `invoices/src/google.js` | Gets the key from Google. On the web, Google's own script is loaded when the button is pressed; in the Android app the phone does it (`GooglePlugin.java`). The key lasts an hour and is kept in memory only. |
| `invoices/src/drive.js` | One zipped file in the app's hidden folder. `PLACE` is the only part that knows Drive, so another cloud (iCloud, for an iPhone app) needs the same four jobs: list, read, write, remove. |
| `lib.merge` in `invoices/src/library.js` | Brings two devices together. The newest of each thing wins, and what was deleted stays deleted. |
| `invoices/src/account.js` | What the person sees. |

- There is no server of ours, and nobody but the person can read the copy.
- Google deletes the hidden folder when the person removes the app under "Manage apps" in Drive. Logging out therefore never takes the permission away.
- A copy that can't be read, or that a newer version of the app made, is never written over.
- On the website a browser can't renew the hour by itself, so the person presses "Save" now and then. Doing without that needs a server.

Sources: [hidden app folder](https://developers.google.com/workspace/drive/api/guides/appdata), [Drive permissions](https://developers.google.com/workspace/drive/api/guides/api-specific-auth), [login on the web](https://developers.google.com/identity/oauth2/web/guides/use-token-model), [login on Android](https://developer.android.com/identity/authorization).

Tested with Google's side played by the tests (`invoices/tests/browser/login.mjs`, `invoices/phone/scripts/check.mjs`). A real login needs the client ID.
