# Docodile: pricing, money and growth plan

December 2026. A plan, not a built feature: nothing here charges anyone yet. Prices of other services were read from public pages in December 2026 and should be checked again before launch.

## The short version

1. **Keep every on-device tool free, with no daily limits, no watermark and no sign-up.** That is the reason to pick Docodile over Smallpdf (2 tasks a day free) or Adobe (no free tier after a trial). It also costs us almost nothing to run, because the work happens on the visitor's own device.
2. **Charge only for things that cost us money to provide:** work done on a server (the API, the remote connector for claude.ai and Claude Duet, hosted AI, sync between devices) and work done for organisations (a self-hosted copy, support, paperwork for their security reviews).
3. **No tracking ads, ever.** They would load other companies' scripts into the page and break the one promise the whole product rests on.
4. **Sell the apps once, not monthly.** Phone and desktop apps work offline, so a one-time unlock fits better than a subscription.
5. **Grow through search and trust,** not ad spend: one clear page per job, an open codebase people can check, and listings where people look for alternatives and for AI connectors.

## Who uses it and what they need

| Who | Typical jobs | What makes them trust and pay |
|---|---|---|
| Students | Merge and compress PDFs, Word to PDF, citations, résumés, scans to text | Free, fast, works on a school laptop, nothing to install |
| Freelancers and small shops | Invoices, quotes, receipts, e-invoices, invoices to Excel, signing | Professional output, no watermark, files stay private, Excel and accounting exports |
| Office workers | PDF editing, conversions, redaction, metadata cleanup | Allowed by IT, no uploads, works offline |
| Organisations (schools, firms, councils, clinics) | Everything above, for many people | Proof that nothing leaves the device, a copy they can host, a contract, support |
| Developers and AI users | Conversions from code or from Claude | A local connector now; an API with clear prices later |

## What competitors charge

| Service | Free | Paid |
|---|---|---|
| Smallpdf | 2 tasks a day, 5 MB, ads | Pro about $15 a month |
| iLovePDF | Generous size limits, ads | Premium about $4 a month billed yearly ($48 a year) |
| Sejda | Hourly and page caps | $7.50 a month, $63 a year, or $5 for a week |
| PDF24 | Free, ad-funded | None |
| Adobe Acrobat | 7-day trial | Standard and Pro, regional prices |

Source: the WPS comparison page, December 2026. The pattern: free tiers are deliberately annoying to push people to pay. Our pitch is the opposite, and it holds because our costs do not grow with use.

## How Docodile makes money

### 1. Free tier (now, forever)

Every tool that runs in the browser: all conversions, PDF editor, invoices, citations, résumé builder, OCR, image and audio tools, the local AI connector. No caps, no watermark, no account.

What it costs us: GitHub Pages hosting (free today). A custom domain is about $10 to $20 a year.

### 2. Supporters (soon, no server needed)

A "Support Docodile" link in the footer and on the About page to GitHub Sponsors (and Buy Me a Coffee or Ko-fi for people without GitHub). It is a plain link: no script on our pages. Suggested tiers: $3, $5 and $10 a month, or one-off amounts. Supporters are thanked by name on a page only if they opt in.

Honest expectation: small (tens to low hundreds of dollars a month) until traffic is large. Its real value is a signal that the project is alive.

### 3. Apps: one-time unlock (after the site settles)

Each section can become its own Android app (later iOS, Windows, macOS) that works fully offline, plus one all-in-one app.

- **Free app:** the same tools as the website.
- **Pro unlock, one payment:** things only an app can do well. Batch jobs on whole folders, a "watch this folder" mode, share-sheet actions ("Convert to PDF" from any app), home-screen widgets, scanning with the camera with edge detection, saving straight to the phone's files.
- **Suggested prices:** $4.99 per single app, $9.99 for the all-in-one, with local prices in lower-income countries (Google Play sets these per country; India around ₹199 and ₹399).

Which tools can stand on their own (strongest first, based on search demand in our earlier research):

| App | Why it works alone | Who pays |
|---|---|---|
| **Invoice maker** (invoices, quotes, receipts, e-invoices, invoices to Excel, Xero and QuickBooks exports) | Business owners search for this constantly, and e-invoicing laws in Germany and France push them to new tools | Freelancers, small shops |
| **PDF editor** (edit text, sign, fill, redact, merge, compress) | The most common paid PDF need | Office workers, everyone |
| **Scan to PDF and text** (camera, OCR in seven languages) | Phones are where paper gets scanned | Students, small offices |
| **Résumé builder** (with job match and LaTeX) | Clear job, clear moment of need | Job seekers |
| **Citation generator** | Students need it for every essay | Students |
| **File converter** | Wide but crowded; best as part of the all-in-one | Everyone |
| **Image and audio tools** | Useful, but many free rivals; keep in the all-in-one | Creators |

### 4. Server features: Docodile Pro (needs a server and login, later)

Only once there is a server. Each item names why it needs one:

- **Remote connector** for claude.ai, Claude Duet, ChatGPT and other AI apps that only accept connectors on the web (files sent for one job, deleted straight after).
- **Hosted AI help** (rewrite, summarise, extract fields from messy invoices) for people who don't have their own AI key. People with their own key keep using it free in the browser, as decided on 4 November 2026.
- **Sync** of drafts, invoice clients and résumé versions between devices, end-to-end encrypted so we cannot read them.
- **Hard scans** that need bigger OCR models than a browser can run.

Suggested price: **$4 a month or $36 a year**, with local prices (for example ₹149 a month in India). One plan, no tiers to compare. A 14-day refund, no trial that needs a card.

### 5. API (needs a server, later)

The same engines over HTTP with an API key. A draft of the endpoints is in [api/openapi.yaml](../api/openapi.yaml) and the design in [connectors.md](connectors.md).

What others charge for 1,000 conversions: ConvertAPI about $35 (Developer plan), Zamzar about $50 ($25 for 500), CloudConvert about $8 to $9 for 1,000 credits (office and PDF jobs often take 2 to 4 credits each), Converterer $9.99 for 2,500. (Source: the Converterer comparison page, December 2026; it is written by one of the vendors, so check each vendor's own page.)

Suggested Docodile API prices:

| Plan | Price | Jobs a month | Extra jobs |
|---|---|---|---|
| Free | $0 | 100 | none |
| Starter | $9 a month | 3,000 | $0.004 each |
| Growth | $29 a month | 12,000 | $0.003 each |
| Scale | $99 a month | 50,000 | $0.002 each |
| Organisation | from $299 a month | custom, own region, contract | |

One job is one file in and its results out. Heavy jobs (OCR of a scan, a PDF over 50 pages) count as 2. Files are never kept after the job. The local connector stays free forever: it uses the person's own computer.

Why these numbers: our engines are light (most jobs take well under a second of server time), so we can sit below ConvertAPI and Zamzar and near the cheapest, while keeping a margin on small cloud machines. Re-check against real server costs once a prototype runs.

### 6. Organisations (when the first one asks)

What organisations need before they approve a tool: proof that data stays put, a contract, someone to call, and the ability to lock things down.

- **Self-hosted copy:** the site is static files, so a firm can host it on its own network. We sell a licence with signed releases, a settings file (turn off the DOI and ISBN look-ups, pick which tools show, add the firm's logo), and an update feed.
- **Paperwork:** the security audit, a list of every library and its licence (SBOM), a data-flow page ("nothing leaves the device"), a filled-in standard security questionnaire.
- **Suggested prices:** Team $199 a year up to 50 people; Organisation $999 a year up to 500; Enterprise by quote (support times, invoices, custom builds). Schools and charities at half price.

## Ads: the honest answer

| Option | Money | Privacy | Verdict |
|---|---|---|---|
| Google AdSense and similar | Highest, but needs their scripts and cookies on our pages | Breaks "nothing leaves your device", needs a cookie banner, and our security policy would have to allow their servers | **No** |
| Privacy-friendly networks (EthicalAds, Carbon) | About $2.50 per 1,000 page views in Europe and North America (EthicalAds' own figure), and EthicalAds asks for 50,000 page views a month | No tracking, but still a script from another site | **Not now** |
| One sponsor card we host ourselves | Fixed monthly fee from one sponsor, an image and a link served from our own site | No outside request at all | **Maybe, later**, only on the homepage and Use cases, never inside a tool or on a result |

At 100,000 page views a month, a privacy-friendly network would bring roughly $250 a month. A single paying app user per day brings more. Ads are not worth the trust they cost.

## Login and accounts (plan only)

- Never needed for the free tools. A person who never signs in loses nothing.
- Needed only for Pro, the API keys, sync and organisation admin.
- Sign-in with **passkeys** first (no password to leak), email link as a fallback; Google and Microsoft sign-in for organisations.
- Store the least possible: an email address, the plan, API keys (hashed). Synced files encrypted on the device before upload.
- Choice to make later: build it ourselves (more work, full control) or use a provider such as Clerk, Supabase Auth or Auth0 (quicker; another company in the data path). Recommendation: a provider at first, picked for passkey support and EU data hosting.
- Payments through a "merchant of record" (Paddle or Lemon Squeezy) so sales tax and VAT are handled worldwide; Razorpay too if many Indian buyers want UPI.

## Marketing

### What to say

One line: **"The file toolkit that can't see your files."** Every message ties back to three proofs: it runs on your device, there is no account, and anyone can check the code.

### Where people will find us

1. **Search.** One page per job ("Word to PDF without uploading", "Merge PDFs offline", "Invoice maker no sign-up", "XRechnung generator free"). The site already has a page per tool; each needs a unique title, a one-line answer and a short how-to. Use Google Search Console (nothing added to our pages) to see which searches bring people.
2. **Alternative lists.** AlternativeTo (as an alternative to Smallpdf, iLovePDF, Adobe Acrobat online, Canva invoice maker), Product Hunt, "privacy tools" lists such as PrivacyTools and Privacy Guides forums.
3. **Communities, once each, with something real to show:** "Show HN: 165 file tools that run entirely in your browser", r/privacy, r/selfhosted (once the self-host package exists), r/freelance and r/smallbusiness for the invoice suite, student subreddits for citations.
4. **AI connector directories.** List the local connector in the MCP registry and in Claude Desktop's extension directory once it is reviewed; this reaches people right when they want file jobs done by an AI.
5. **E-invoicing deadlines.** Germany already requires businesses to accept e-invoices and phases in sending them in 2027 and 2028; France starts in September 2026 for receiving. Short, clear guides ("How to make an XRechnung for free") will be searched. Check the dates before publishing.
6. **App stores.** Store listings in the main languages the site's OCR supports.

### Trust builders (cheap, and what organisations check)

- A custom domain (for example docodile.app). Some workplaces block shared hosting addresses, which already happened with the old whitewash address.
- A licence file in the repository. Today there is none, which legally means "all rights reserved" and puts off organisations. Choose one (see decisions).
- The Security page with the live "this page since you opened it" panel, the audit report, and a way to report a security problem (a security.txt file and an email).
- Signed releases for the apps and the self-hosted copy.
- Never invent proof: no fake user counts, logos or reviews.

### What to measure without tracking anyone

Search Console (searches and clicks), GitHub stars and traffic, app store downloads and reviews, sponsor and sales numbers. No analytics script on the site.

## Phased plan

| Phase | When | What | Cost |
|---|---|---|---|
| 0 | Now | Ship the redesign, custom domain, licence, security.txt, Search Console, supporter link | About $20 a year |
| 1 | Next 1 to 2 months | Launch posts, alternative lists, connector listings, job pages tuned for search | Time only |
| 2 | Months 2 to 4 | Android apps: Invoice maker and PDF editor first, then the all-in-one, one-time unlock | Google Play $25 once |
| 3 | When traffic or requests justify it | Server: remote connector, API, Pro with login and payments | Hosting from about $20 to $50 a month to start |
| 4 | When the first organisation asks | Self-hosted licence and paperwork | Time only |

## Decisions for mykee

1. Licence for the code: MIT (anyone can reuse, even in paid products), Apache-2.0 (the same, with patent terms), or AGPL-3.0 (copies that run as a service must share their changes; stops closed clones). Recommendation: **AGPL-3.0 for the site, MIT for the connector**, so organisations can self-host freely and rivals can't take it closed.
2. Custom domain: buy one (recommended) and which name.
3. Supporter link: GitHub Sponsors only, or also Ko-fi or Buy Me a Coffee.
4. Ads: confirm "no tracking ads" (recommended) and whether a self-hosted sponsor card is ever acceptable.
5. App pricing: one-time unlock (recommended) or subscription; and which app first (recommended: Invoice maker).
6. Pro price: $4 a month or $36 a year, with local prices.
7. API prices: the table above, or different.
8. Login approach when it is built: a provider (recommended) or our own.
