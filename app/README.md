# Docodile Android app

The website's own files, packed into an Android app with [Capacitor](https://capacitorjs.com/) (MIT). Every tool works offline from the first launch, because the engines are inside the app. Nothing is uploaded.

## Try a test copy

1. Open the repository's **Actions** tab on GitHub and pick the latest **Android app** run.
2. Under **Artifacts**, download **docodile-test-app** and unzip it.
3. Copy `app-debug.apk` to an Android phone and open it. The phone asks to allow installing from that app (Files or Chrome) once.

Files the app saves go to **Documents › Docodile** on the phone, and a bar at the bottom offers **Share** (Drive, WhatsApp, Gmail and so on).

## What the app shows

The app is a focused version of the site: five tabs at the bottom, each a short list of tools.

| Tab | Tools |
|---|---|
| Scan | Scan pages with your phone, Read text from scans, Images to PDF, Straighten crooked scans, Make a QR code, Read a QR code |
| PDF (opens first) | PDF editor, Sign, Fill in a form, Merge, Split, Reorder and rotate, Compress, Add or remove a password, Black out private info, Page numbers, Watermark, PDF to images, Metadata wiper |
| Convert | Word, Excel and PowerPoint to PDF, PDF to Word, PDF to Excel, Convert any file, Convert images, WebP to JPG |
| Images | Compress, Resize, Crop, Blur part of a photo, Convert images, Metadata wiper |
| Invoices | Invoice, Quote and Receipt maker, Invoices to Excel |

The list lives in one place, `web/app-tools.js`. Change it there; `scripts/check-app.mjs` fails if a title doesn't match a tool card on the site.

- The tab bar shows only on the tab pages. A tool page has the whole screen, like most phone apps, so its main button at the bottom never sits on top of the tabs.
- The phone's back button goes back a page, and leaves the app from a tab.
- Search finds only the app's tools, plus **Find more tools on the website**, which opens the full site in the phone's browser.
- The website's landing page, menu and footer are hidden. Help, Privacy and the Log are at the foot of every tab.

**Share into the app.** In another app (Files, Gmail, WhatsApp, the gallery), tap **Share › Docodile** on a PDF, photo, Word, Excel, PowerPoint or CSV file, or **Open with › Docodile** on a PDF. The app opens on "What do you want to do?" with the file's likely jobs, the same as dropping a file on the website. Up to 50 files and 500 MB at once. The app copies the file into its own cache, reads it, and deletes the copy.

## How it is put together

| Part | What it does |
|---|---|
| `scripts/copy-site.mjs` | Copies `website/dist` into `www/`, marks the page as the app (`<html data-app="android">`), adds the app files below, and swaps the offline worker for an empty one (the app doesn't need it). |
| `web/app-bridge.js` | A phone's web view ignores download links. This catches every file the site saves, writes it to Documents › Docodile, and shows the Saved bar with Share. |
| `web/app-home.js` | The tabs, the app's search, back buttons, hiding tools that aren't in the app, and files shared into the app. |
| `web/app-tools.js` | The five tabs and their tools. |
| `web/app.css` | The Saved bar, the tabs, and hiding the website's landing page, menu and footer. |
| `android/…/SharedFilesPlugin.java` | Copies shared files into the app's cache and hands them to the page (`getShared`, `clear`, and a `shared` event while the app is open). |
| `android/…/MainActivity.java` | Starts that plugin, and makes the back button go back a page before it closes the app. |
| `android/…/AndroidManifest.xml` | Tells Android the app takes shared PDFs, photos, Office files and CSV, and opens PDFs. |
| `scripts/check-app.mjs` | Tries the app's pages in Chromium with the phone parts faked (below). |
| `scripts/make-icons.mjs` | Draws the launcher icons and splash screens from `website/dist/mark.svg`. |
| `android/` | The Android project Capacitor made. Its copy of the site (`assets/public`) is not kept in git. |
| `.github/workflows/android.yml` | Builds `app-debug.apk` on GitHub for every change. |

Nothing in `web/` runs on the website: each file checks for `data-app="android"` or the phone first. The site has one small hook for the app, `limitJobs` in `actions.js`, which the website never calls.

## Check the pages without a phone

```sh
cd app
npm run copy-site
node scripts/check-app.mjs [folder for screenshots]
```

It needs Playwright (set `PLAYWRIGHT=/path/to/playwright/index.mjs` if it isn't installed in `app/`). It checks each tab's list, back, search, a shared PDF going through a job to a saved file, a small phone in dark mode, and that the website still shows its landing page. The Android parts (sharing, saving, the back button) can only be tried on a phone or emulator.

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
