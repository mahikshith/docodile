# Turning on "Connect Gmail"

Docodile Invoices can send an invoice from the person's own Gmail with the PDF attached. It stays hidden until the app has a Google client ID. Getting one is free and takes about ten minutes. Only the owner of the Google account can do it.

1. Open [Google Cloud Console](https://console.cloud.google.com/) and make a **new project** called "Docodile Invoices". Do not use the project of another app: people would see that app's name when they sign in. If you plan to use Firebase, make the project in Firebase instead; it is the same kind of project and appears in both places.
2. Search for **Gmail API** and press **Enable**.
3. Open **Google Auth Platform** and press **Get started**. App name "Docodile Invoices", your support email, audience **External**, your contact email.
4. Under **Data access**, add two scopes: `.../auth/userinfo.email` and `.../auth/gmail.send`. Do not add others: sending is all the app asks for.
5. Under **Audience**, add your own Gmail address as a test user. Only test users can sign in until you press **Publish app**.
6. Under **Clients**, press **Create client**, type **Web application**. Under *Authorised JavaScript origins* add `https://mahikshith.github.io` (no path, no slash at the end). No redirect address is needed.
7. Copy the **client ID**. It ends in `.apps.googleusercontent.com` and is not a secret. There is also a client secret: never put that in the app or send it to anyone.
8. Put the ID in `invoices/src/index.html`, in `<meta name="google-client" content="">`.

## Before more than 100 people use it

`gmail.send` is a permission Google calls sensitive. Until Google has checked the app, people see an "unverified app" warning, and only 100 can ever connect. The check is free. Google says it usually takes about 10 working days and asks for:

- a home page and a privacy policy on a domain you own and have confirmed in Google Search Console (a domain of your own is the safe choice; Google's pages don't say whether a github.io address is accepted);
- a short video of signing in and sending an invoice;
- a sentence on why sending is needed.

Sources: [unverified apps](https://support.google.com/cloud/answer/7454865), [what the check asks for](https://support.google.com/cloud/answer/13464321), [how long it takes](https://support.google.com/cloud/answer/13463817).

## How it works

`invoices/src/gmail.js`. Google's own sign-in script is loaded when the person presses "Connect Gmail", or later when they open "Email it" with Gmail connected. The key it returns lasts an hour and is kept in memory only; the address is kept in the app's settings. The message goes from the device to Gmail, with no server in between. If the connection drops before Gmail answers, the app says to look under Sent first, so nobody sends twice by accident. The Android app doesn't use this: it opens the mail app with the PDF attached.

Tested with Google's side played by the test (`Connect Gmail and send…` in `tests/browser/extras.mjs`). Google's real script opens its window under the app's security rules. A real sign-in and a real email need the client ID.
