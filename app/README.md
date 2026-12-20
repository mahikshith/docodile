# Docodile Android app

The website's own files, packed into an Android app with [Capacitor](https://capacitorjs.com/) (MIT). Every tool works offline from the first launch, because the engines are inside the app. Nothing is uploaded.

## Try a test copy

1. Open the repository's **Actions** tab on GitHub and pick the latest **Android app** run.
2. Under **Artifacts**, download **docodile-test-app** and unzip it.
3. Copy `app-debug.apk` to an Android phone and open it. The phone asks to allow installing from that app (Files or Chrome) once.

Files the app saves go to **Documents › Docodile** on the phone, and a bar at the bottom offers **Share** (Drive, WhatsApp, Gmail and so on).

## What the app shows

The app has its own phone screens (`ui/`), with the website's engines doing the work. Four places at the bottom:

- **Home**: a big Scan button, Open a file, six quick tools, and the last 8 files made.
- **Tools**: every tool in the app, in five groups (Scan, PDF, Convert, Images, Invoices), with search.
- **Files**: what the app saved in Documents › Docodile, newest first or by type. Tap for a preview; the ⋮ menu has Open, Share, Do more, Rename and Delete.
- **Settings**: light or dark, the privacy facts, help, licences.

A short welcome (three slides) shows on the first launch.

**Tools with their own app screen (10):** Scan pages (live camera with page finding), Images to PDF, Sign a PDF, Merge, Split, Compress a PDF, Word to PDF, PDF to Word, Compress images, and an entry screen for the Invoice maker (which then opens the site's invoice page). They call the same engine modules as the website (`conv-pdf.js`, `scan.js`, `convert.js` and so on), never a copy.

**The other tools (26)** open the website's own tool page (`site.html#tool`) under an app bar with a back button. A file picked in the app is handed to that page.

The list lives in one place, `web/app-tools.js` (plain data). Change it there; `scripts/check-app.mjs` fails if a title doesn't match a tool card on the site.

- The phone's back button closes a sheet first, then goes back a screen, then leaves the app from Home.
- "More tools on the website" (Tools and Settings) opens the full site in the phone's browser.

**Share into the app.** In another app (Files, Gmail, WhatsApp, the gallery), tap **Share › Docodile** on a PDF, photo, Word, Excel, PowerPoint or CSV file, or **Open with › Docodile** on a PDF. The app opens a sheet with the file's likely jobs, the app's own screens first. Up to 50 files and 500 MB at once. The app copies the file into its own cache, reads it, and deletes the copy.

## How it is put together

| Part | What it does |
|---|---|
| `scripts/copy-site.mjs` | Builds `www/`: the app (`ui/index.html`) at `index.html` and its files in `ui/`; the website's page as `site.html`, marked as the app (`<html data-app="android">`) with the files from `web/`; the Capacitor licences; an empty offline worker. |
| `ui/` | The app's screens. Plain ES modules, no framework, no build step, the website's CSP. `main.js` starts it; `nav.js` (routes and back), `kit.js` (sheets, snackbars, ripples, haptics, view transitions), `screens.js` (Home, Tools, Files, Settings, welcome), `jobs.js` (the tool screens), `scanner.js`, `sign.js`, `store.js` (Documents › Docodile, recent files, thumbnails), `incoming.js` (files shared into the app), `icons.svg` (icons and croc drawings), `app.css` (Material 3 tokens, springs, light and dark). |
| `web/app-bridge.js` | On `site.html`: a phone's web view ignores download links. This catches every file the site saves, writes it to Documents › Docodile, and shows the Saved bar with Share. |
| `web/app-site.js` | On `site.html`: the app bar with back, keeping pages to the app's tools, and loading a file handed over from the app. |
| `web/app-tools.js` | The app's tools by group, which have their own screen, and the quick tools. |
| `web/app.css` | On `site.html`: hides the website's landing page, menu and footer; the app bar and Saved bar; the app's green. |
| `android/…/SharedFilesPlugin.java` | Copies shared files into the app's cache and hands them to the page (`getShared`, `clear`, and a `shared` event while the app is open). |
| `android/…/MainActivity.java` | Starts that plugin, and makes the back button go back a page before it closes the app. The app's screens use history entries, so this one rule covers sheets, screens and leaving. |
| `android/…/AndroidManifest.xml` | Tells Android the app takes shared PDFs, photos, Office files and CSV, and opens PDFs. Asks for the camera (the live scanner); a phone without one can still install. |
| `scripts/check-app.mjs` | Tries the app's pages in Chromium with the phone parts faked (below). |
| `scripts/make-icons.mjs` | Draws the launcher icons and splash screens from `website/dist/mark.svg`. |
| `android/` | The Android project Capacitor made. Its copy of the site (`assets/public`) is not kept in git. |
| `.github/workflows/android.yml` | Builds `app-debug.apk` on GitHub for every change. |

Nothing in `web/` or `ui/` runs on the website: `ui/` is only in the app, and each file in `web/` checks for `data-app="android"` or the phone first. The site has one small hook for the app, `limitJobs` in `actions.js`, which the website never calls.

## Check the pages without a phone

```sh
cd app
npm run copy-site
node scripts/check-app.mjs [folder for screenshots]
```

It needs Playwright (set `PLAYWRIGHT=/path/to/playwright/index.mjs` if it isn't installed in `app/`). With the phone parts faked (files, share, haptics, system bars, shared files) and Chromium's fake camera, it runs every app screen on real files (merge, compress, split, Word to PDF and back, images to PDF, compress images, sign, a two-page scan), the Files screen, back order, search, a site tool in app chrome, files shared into the app, three phone sizes in light and dark with reduced motion, and that the website still shows its landing page. It fails on any console error or CSP violation. The Android parts (sharing, saving, the back button) can only be tried on a phone or emulator.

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
