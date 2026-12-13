# Security and bug audit, December 2026

13 December 2026. Independent review of `website/dist` at commit `main` (branch `claude/project-thread-fdhkgs`), with fixes in the same change.

## Scope

The whole static site in `website/dist`: the HTML page and its CSP, every first-party script, the service worker, and the vendored libraries in `dist/vendor/` (versions and known advisories, not their source). It was audited against this threat model: every input file is hostile, and so is anything pasted, anything in localStorage or IndexedDB, any URL hash, and any answer from the three lookup hosts. The site promises: nothing leaves the device except a citation lookup when the person presses Look up, no tracking, and no file names or typed text in the on-device log.

## Method

- Read the code for every sink that puts markup or addresses into the page (`innerHTML`, `insertAdjacentHTML`, `DOMParser` output inserted live, `href`/`src` assignments, `target=_blank`, inline SVG and MathML), every `JSON.parse` of stored or imported data, every `new RegExp` built from file text, every decompressor and archive reader, every network API, and every place a status line or error message can reach `log.js`.
- Checked each finding in Chromium (Playwright) against the local server, which sends the page's own CSP as a header: crafted HTML, LaTeX, XML and share links, and a stored draft written into localStorage.
- Crawled all 139 routes (every tool page plus home, sections, Every conversion, Use cases, Help, Log and some odd hashes), typed a marker into every visible text field, then checked the log for the marker, the console for errors and CSP reports, and the network for any host other than localhost. Opened real files in the PDF editor, Convert, Write, Invoices to Excel and the homepage drop zone, and ran PDF compression on 8 sample PDFs.
- Looked up vendored library versions against published advisories (GitLab advisory database, OSV, NVD via web search).
- Wrote a test for each fix where node can run it (`tests/security-audit.test.mjs`, 8 tests) and checked each test fails with the old file.

## Findings

Severity is judged for a static site with a strict CSP (`script-src 'self'`, no `unsafe-inline`, no `unsafe-eval`). Nothing found here lets a file run script on the site.

| ID | Severity | Where | What could happen | Status |
| --- | --- | --- | --- | --- |
| F1 | Medium | `write-ui.js` (`fill`), `conv-doc.js` (MathML read from HTML) | The Write page put HTML into the live page after parsing it but without removing any elements. Two routes in: (a) a saved draft in localStorage, which any page on the same origin can write (on GitHub Pages that includes every other project page under `mahikshith.github.io`); (b) opening a hostile HTML, Markdown or EPUB file, because `<math>` was copied as raw markup and HTML hidden inside `<mtext>` survived. Shown in Chromium: a `<meta http-equiv="refresh">` sent the tab to an address the file chose, and a fake password form and "Sign in again" link appeared inside the document. The draft is saved again after opening, so it came back on every visit. The CSP stopped scripts, but not the redirect or the fake form. | Fixed. MathML from files is rebuilt from MathML elements and attributes only (`cleanMml` in `math.js`, used when reading and when writing HTML). Everything that goes into the Write page (draft, opened file, paste) goes through one filter that drops forms, frames, `meta`, `base`, media and form controls, keeps a short list of attributes, and allows only http/https/mailto links and data:/blob: pictures. Checked in Chromium; tested in node for the MathML part. |
| F2 | Low | `conv-doc.js` `htmlRuns` | The same raw MathML went into Web page and EPUB outputs, so converting someone else's Markdown, HTML or EPUB could carry any element, `<script>` included, into the file you save. It only runs if that file is opened outside the site. | Fixed by `cleanMml` (F1). Test: `a web page with a formula cannot carry elements…` |
| F3 | Low | `invoice-read-ui.js`, `conv-data.js` `writeDelimited` | Invoices to Excel's CSV and the Xero/QuickBooks files hold text read from other people's invoices. A supplier name or line starting with `=`, `+`, `-` or `@` would be run as a formula when the CSV is opened in a spreadsheet (for example a `HYPERLINK` that sends cell contents away when clicked). The .xlsx output was already safe: text is written as text cells. | Fixed for the invoice outputs: such cells get a leading apostrophe; plain numbers like `-12.50` are left alone. Other CSV conversions are unchanged (see N4). Test added. |
| F4 | Low | `regex-worker.js`, `conv-struct.js` | Two status lines repeated what the person typed, and status lines go to the on-device log: the regex tester's error (`Invalid regular expression: /pattern/…`) and the data converter's XML error (the browser's message names the file's own tags). Found by the marker crawl and an XML check. | Fixed: both now say only what is wrong and where (`That pattern isn’t valid: unterminated group.`, `That isn’t valid XML (line 1, column 22).`). The old XML message was also unreadable. Tests added. |
| F5 | Low | `sw.js` | The service worker saved any top-level page visit as the offline homepage. A link straight to `/docodile/offline.json` (or any script) replaced it: shown in Chromium, the offline homepage then displayed raw JSON until the next online visit. | Fixed: only a visit to the homepage itself that returns HTML is kept. Checked in Chromium before and after. |
| F6 | Low | `resume-share.js` `decodeShare` | A resume share link is unpacked from the URL hash before its size was checked. A 260 KB link unpacked to 200 MB; a link near the browser's URL limit could crash the tab. | Fixed: unpacking stops at the 2 MB limit (checked: 25 ms, 7 MB of memory for the 200 MB link). |
| F7 | Low | `tex.js` `endOfEnv` | A LaTeX environment name was put into a regular expression with only `*` escaped. `\begin{(a+)+b}` hangs the tab (catastrophic backtracking), and an unbalanced bracket made the whole file fail. The LaTeX page keeps its draft, so a pasted file would hang it again on the next visit. | Fixed: the name is fully escaped. Test added. |
| F8 | Low | `resume-model.js`, `tex.js`, `rtf-read.js`, `conv-pdf-pages.js`, `invoice-model.js`, `dev-more.js` | Settings and command names were checked with `key in TABLE`, which is also true for `constructor`, `toString` and `__proto__`. A resume (JSON import or share link) with `"lang": "constructor"` passed validation and then broke the resume's web page export and every render that reads labels. LaTeX `\constructor` made an empty heading, RTF `\toString` could insert junk. | Fixed with `Object.hasOwn`. Test added (resume, RTF, LaTeX). |
| F9 | Low | `conv-pdf-more.js` `compress` | Compress a PDF unpacked each image stream in full before checking its size; a small stream can claim gigabytes. | Fixed: unpacking stops at the image's own size (width × height × channels), and images over 100 megapixels are skipped. Compression checked on 8 sample PDFs. |
| F10 | Info | `conv-struct.js` | An XML element called `__proto__` was taken as the object's prototype in XML → JSON/YAML, so it and its contents vanished. Not a global prototype pollution. | Fixed. Test added. |
| F11 | Info | `conv-pdf.js` `loadForReading` | Every pdf.js `getDocument` call passes `isEvalSupported: false` (the CVE-2024-4367 mitigation, on top of the fix in 4.2.67), but the PDF editor's extra options were spread after it and could, in principle, override it. | Hardened: `isEvalSupported: false` now comes last. |
| F12 | Info | `cite-ui.js` | The note under Look up said the identifier goes to "Crossref or Open Library"; a DOI with no Crossref record is also sent to DataCite. The Privacy dialog already said so. | Fixed the note. |
| F13 | Bug | `styles.css`, `index.html` | The Every conversion page's search box had lost its styles (its `home-search` class was removed in an earlier redesign). | Fixed: styles now sit on `.formats-search`. |

### Not fixed

| ID | Severity | What | Why / recommendation |
| --- | --- | --- | --- |
| N1 | Low | Clickjacking. GitHub Pages can't send headers, and `frame-ancestors` is ignored in a meta CSP, so any site can frame Docodile. | The site has no account, no payment and nothing to steal by a hidden click: a file dropped into a framed page stays in Docodile's origin and the framing page can't read it. The worst is tricking a click on "Start again" (losing a draft) or on Look up. A JavaScript frame-buster is easily defeated by `sandbox` and isn't worth it. If the site moves to a host that sends headers (Cloudflare Pages, Netlify), send `Content-Security-Policy: frame-ancestors 'none'` there. |
| N2 | Info | Shared origin. Every project page on `mahikshith.github.io` shares one origin, so they share localStorage, IndexedDB and Cache Storage with Docodile, and could read the resume, invoice and citation drafts. | All stored data is now validated or filtered on read (F1, F8; the others already were). A custom domain would give Docodile its own origin. |
| N3 | Info | Workers loaded from the site's own files (pdf.js, qpdf, Tesseract, libarchive, the regex worker) get no CSP on GitHub Pages: a meta CSP doesn't apply to them. | None of them contacts another host (checked in code and in the network crawl). The Privacy dialog's "the security policy blocks it" is true of the page; a header-sending host would cover workers too. |
| N4 | Info | Plain CSV/TSV conversions (Excel → CSV, JSON → CSV) don't escape formula-like cells. | Escaping changes data, which a converter shouldn't do by default. Owner's decision: add the same apostrophe rule as an option, or leave it. |
| N5 | Info | Archive and decoder limits. 7Z/RAR/TAR are checked against their declared sizes before unpacking (300 MB in, 10,000 files, 1 GB out), but an archive can lie about sizes; libarchive then runs out of memory in its worker. pdf.js and pdf-lib have no time limit on a malformed PDF. | Acceptable for a tab: the failure is a stuck or crashed job, not data loss. ZIPs (Office, EPUB, CBZ) are checked against real unpacked sizes. |
| N6 | Info | The Privacy dialog lists what the browser keeps as "theme, resume drafts, offline copy and log", and says reloading clears a text draft. The Write and LaTeX drafts, citation list and invoice data are also kept in localStorage, and the Write draft survives a reload. | Copy is the owner's call; nothing leaves the device either way. |
| N7 | Info | Packing a file named `__proto__` into a ZIP drops it (fflate builds its file list as a plain object). | Edge case in the vendored library; not worth patching it. |
| N8 | Info | The inline preview removes formulas entirely. | Safe; a feature gap only. |

## Checked and found fine

- **CSP.** Present in `index.html` (the only HTML file), identical to the stated policy, placed before any other resource; no inline scripts, no `style=` attributes. No CSP violations on any of the 139 routes.
- **DOM sinks.** Only five `innerHTML`-family uses in the whole site, all reviewed. Everything else builds nodes with `textContent`. The preview (`preview.js`) removes scripts, frames, forms, `meta`, `base`, SVG and MathML and keeps only http/https/mailto links with `rel="noopener noreferrer"`. Both `target=_blank` links have `rel=noopener`. Citation entries copied as rich text are escaped. Text from lookups, invoices, e-invoices and PDFs is shown as text.
- **Links from documents.** Word, PowerPoint, RTF, ODT, HTML, LaTeX and resume readers all keep only `http:`, `https:` and `mailto:` links.
- **pdf.js** 4.10.38 (fixed for CVE-2024-4367; CVE-2026-16633 affects 5.6.83–6.2.107 only and needs scripting with no CSP); `isEvalSupported: false` and `enableXfa: false` on all four `getDocument` calls.
- **Network.** Only `cite-lookup.js` calls another host, only on Look up, with `credentials: 'omit'`, `referrerPolicy: 'no-referrer'`, a 12 s timeout and a 5 MB answer cap; answers are parsed as JSON and normalised field by field. Tesseract, MathJax, libarchive, libheif and every other engine load from `vendor/`; Tesseract's CDN defaults are overridden. No request to any other host during the crawl or the file checks.
- **Log.** Takes kinds, sizes, counts and times; hides file names it was given and anything that looks like a file name, quoted text, e-mail addresses and URL paths. Apart from F4, typing a marker into all 217 text fields on 139 pages left no trace in the log.
- **Metadata.** Every pdf-lib `create`/`load` passes `updateMetadata: false`; no writer stamps a creator, producer or date (the Factur-X PDF uses the invoice's own date, which PDF/A-3 requires). Archives get a fixed 1980 date.
- **Office ZIP reader** (`office-zip.js`): rejects absolute paths, `..`, backslashes and duplicates, checks local against central headers and overlaps, streams decompression with a hard stop at the declared size and checks CRCs, and limits total and per-part size. `<!ENTITY>`/`<!DOCTYPE>` are refused in spreadsheet and ODF XML. Archive paths are cleaned by `safePath`. CBZ unpacking is capped at 1 GB.
- **Images.** 100-megapixel caps on decode (photos, HEIC, TIFF, PDF pages at 40 MP), 16,000 px sides on layouts.
- **Regex tester** runs patterns in a worker and kills it after 1 second.
- **YAML** aliases capped (`maxAliasCount: 1000`), so alias bombs fail.
- **Stored data.** Theme, log, invoice store, citation store, resume and accounting settings are all validated on read. No deep-merge or nested assignment from imported JSON, CSL-JSON, YAML or invoice files; no global prototype pollution found.
- **Hash routes.** Odd values (`__proto__`, `constructor`, markup, a 5,000-character query, broken share links) open the page or show a plain error; no script errors.
- **Service worker.** Same-origin GET only, network first (so no stale copy online), caches only `ok` same-origin responses, scope is the site folder, old caches removed on activation.
- **Vendored libraries** (no applicable advisory found): marked 15.0.7 (CVE-2026-41680 affects 18.0.0–18.0.1; older ReDoS advisories fixed long before 15), fflate (the vendored build has the bounds check for CVE-2026-45820; a crafted ZIP64 entry returns at once), yaml 2.9.1, smol-toml 1.9.1, MathJax 3.2.2 (formulas are drawn into pictures, and TeX `\href` is now stripped by `cleanMml`), @pdf-lib/fontkit 1.1.1, pdf-lib 1.17.1, jsQR 1.4.0, qrcode-generator 2.0.4, libheif-js 1.23.5, qpdf-wasm 0.3.0. libarchive, libheif and qpdf are C libraries with 2024–2025 CVEs in their native builds (for example libarchive CVE-2025-5914 to 5918); here they run as WebAssembly, so memory corruption stays inside the module's own memory and at worst spoils or crashes that job.

## Not checked

- The vendored libraries' source, and which libarchive and qpdf C versions the WASM builds contain (the packages don't say). Advisories were searched for pdf.js, marked and fflate individually and for libarchive, libheif and Tesseract together; the rest were checked by version against what I know, not each searched.
- Media containers (Mediabunny) and audio encoders with hostile input, jSquash and UTIF with hostile images, OCR on hostile images.
- Firefox and Safari. All browser checks were in Chromium.
- Status lines that appear only after pressing a button were checked by reading the code, not by the crawl.
- The live GitHub Pages site (blocked from this machine).

## Recommendations

1. Move to a custom domain or a host that sends headers: it ends the shared origin (N2), lets the CSP cover workers (N3) and allows `frame-ancestors 'none'` (N1).
2. Re-check pdf.js, marked, fflate and libarchive advisories when upgrading; pdf.js must keep `isEvalSupported: false`.
3. Keep using the Write page's single filter for anything new that puts HTML into the live page, and `cleanMml` for any new MathML source.
4. Decide N4 and N6.
