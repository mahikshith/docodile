# Docodile Android app

The website's own files, packed into an Android app with [Capacitor](https://capacitorjs.com/) (MIT). Every tool works offline from the first launch, because the engines are inside the app. Nothing is uploaded.

## Try a test copy

1. Open the repository's **Actions** tab on GitHub and pick the latest **Android app** run.
2. Under **Artifacts**, download **docodile-test-app** and unzip it.
3. Copy `app-debug.apk` to an Android phone and open it. The phone asks to allow installing from that app (Files or Chrome) once.

Files the app saves go to **Documents › Docodile** on the phone, and a bar at the bottom offers **Share** (Drive, WhatsApp, Gmail and so on).

## How it is put together

| Part | What it does |
|---|---|
| `scripts/copy-site.mjs` | Copies `website/dist` into `www/`, adds the two app files below, and swaps the offline worker for an empty one (the app doesn't need it). |
| `web/app-bridge.js` | A phone's web view ignores download links. This catches every file the site saves, writes it to Documents › Docodile, and shows the Saved bar with Share. Only runs inside the app. |
| `web/app.css` | The Saved bar. |
| `scripts/make-icons.mjs` | Draws the launcher icons and splash screens from `website/dist/mark.svg`. |
| `android/` | The Android project Capacitor made. Its copy of the site (`assets/public`) is not kept in git. |
| `.github/workflows/android.yml` | Builds `app-debug.apk` on GitHub for every change. |

## Build it yourself

Needs Node 24, JDK 21 and the Android SDK (Android Studio installs it).

```sh
cd app
npm ci
npm run sync            # copy the site in and update the Android project
cd android && ./gradlew assembleDebug
```

## Before the Play Store

- **App id** `com.docodile.app` is permanent once uploaded. Change it in `capacitor.config.json` and `android/app/build.gradle` before the first upload if another is wanted.
- **Signing:** the Play Store copy is an `.aab` signed with an upload key that the owner creates and keeps. It is not built yet.
- **Target:** Android 17 (API 37) from Capacitor 9, above Google Play's API 36 minimum.
