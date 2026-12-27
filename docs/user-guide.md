# How to use Docodile

Docodile is a free set of more than 150 file tools that run inside your web browser. It works on PDFs, Word, Excel and PowerPoint files, photos, sound, e-books, invoices, resumes and plain text. Your files are worked on by your own device and are never uploaded anywhere.

This guide explains every tool: what it does, how to use it, an example, what you get, what is lost, and the limits. You do not need to read it from top to bottom. Use the contents below, or your browser's find (Ctrl F, or ⌘ F on a Mac) to jump to a tool by name.

## Contents

- [Getting started](#getting-started)
  - [How to use any tool](#how-to-use-any-tool)
  - [Three ways in](#three-ways-in)
  - [Finding your way around](#finding-your-way-around)
- [Before you start: what to know](#before-you-start-what-to-know)
  - [Privacy: where your files go](#privacy-where-your-files-go)
  - [What the browser keeps, and how to clear it](#what-the-browser-keeps-and-how-to-clear-it)
  - [Working offline](#working-offline)
  - [Which browsers work](#which-browsers-work)
  - [Size and count limits](#size-and-count-limits)
  - [Speed](#speed)
  - [Accessibility](#accessibility)
  - [What Docodile is not](#what-docodile-is-not)
- The tools
  - [PDF](#pdf): [Organize PDF](#organize-pdf) · [Compress and repair](#compress-and-repair) · [Convert to PDF](#convert-to-pdf) · [Convert from PDF](#convert-from-pdf) · [Edit and sign PDF](#edit-and-sign-pdf) · [Protect and privacy](#protect-and-privacy)
  - [Convert](#convert): [Documents and data](#documents-and-data) · [Archives](#archives)
  - [Images](#images)
  - [Writing and resume](#writing-and-resume): [Humanize and remove AI slop](#humanize-and-remove-ai-slop) · [Resume and cover letter](#resume-and-cover-letter)
  - [Audio and video](#audio-and-video)
  - [Text and code](#text-and-code)
- [Preview](#preview)
- [Troubleshooting](#troubleshooting)
- [Questions](#questions)
- [Words you may meet](#words-you-may-meet)
- [The log](#the-log)

## Getting started

### How to use any tool

1. **Open the tool.** Click its card on the homepage, find it with search, or drop a file on the homepage and pick a job.
2. **Give it your file.** Press the big button at the top of the tool's page (it says what it wants, such as "Choose a PDF"), or drag the file onto the page. Many tools start working as soon as the file lands.
3. **Save the result.** When the job is done, the file goes to your downloads, or you press the tool's save button. A green card says what was saved. Your original file is never changed.

After any save, **Use it for another job** loads the new file straight into the next tool. For example, you can turn a Word file into a PDF, then add a password to that PDF, without downloading and choosing the file again. The same button is on the small status pill at the top of the screen.

"Change file" swaps the file you are working on. "Start over" clears it.

### Three ways in

1. **Drop a file.** Drop it on the big box on the homepage (or anywhere on the page), or click "Choose a file". The box turns into a list of one-click jobs for that file: the main ones first, then rows such as Convert, Pages, Secure and Fix. Point at a job to see what you get, what is kept and what is dropped. Click it and the result goes to your downloads. The grid of tools below narrows to every tool that takes that kind of file.
2. **Search.** Click "Search tools" in the top bar, or press Ctrl K (⌘ K on a Mac) or `/` on any page. Type everyday words: "pdf to word", "merge", "compress", "shrink photo". Enter opens the first match; the down arrow moves into the results.
3. **Browse.** Every tool is on the homepage, in six sections: PDF, Convert, Images, Writing and resume, Audio and video, Text and code. The links in the top bar show one section on its own. Each card starts with a small picture of what goes in and what comes out: two PDFs, an arrow and one PDF means "several files become one". Arrow keys move between cards.

The bottom of every page lists every tool by name, with About, Contact, Use cases, Every conversion, Use it offline, Privacy, Help and Log.

### Finding your way around

| You want to | Go to |
| --- | --- |
| Do anything with one file | The homepage. Drop the file and pick a job |
| See every tool for one kind of file | Drop the file on the homepage: the grid narrows to the tools that take it |
| See one section only | The six links in the top bar |
| See every format and both directions (EPUB to Word and Word to EPUB) | Every conversion, at the foot of every page |
| Start from a real job (a visa form, expenses, a lease) | Use cases, at the foot of every page. Each card's numbered buttons open the tools in order |
| Change the colours | The round button at the top right: Auto (follows your device), Light, Dark, Terminal, Amber, Midnight, Sepia or High contrast. The choice is kept in this browser |
| Convert without a file in hand yet | Convert any file, in the Convert section. Pick the format you have, click the one you want, then choose the file |
| Convert many files of one type | Convert any file, up to 50 files at once |
| Read a scan or a photo of a page | Read text from scans, in Edit and sign PDF |

## Before you start: what to know

### Privacy: where your files go

- **Your files stay on your device.** Every tool runs inside the browser tab. Nothing you drop, paste or type is uploaded. There is no account and there are no analytics.
- **The one exception** is the "Look up" button in the Citation generator. When you press it, the DOI, ISBN or title you typed in that box (and nothing else) is sent to Crossref, DataCite or Open Library to find the details of the source. Nothing is sent until you press it, and no cookies go with it.
- **You can check this yourself.** Open your browser's developer tools (F12), go to the Network tab, then convert a file. You will see only the site's own files loading, never your file going out. Or load the page, turn on airplane mode, and use a tool: it still works.
- **The site host** still sees ordinary page requests, as with any website (that someone opened the page, not what they did with it).
- **Files you save** carry no "made with Docodile" stamp: no producer, author or date is written into them.

### What the browser keeps, and how to clear it

Docodile has no server to store things on, so anything kept between visits is kept in your browser, on this device only:

- your colour theme;
- drafts: the resume (and its job list and cover letter), the Write page, the LaTeX editor, and citation lists;
- everything in Docodile Invoices: invoices, customers, items, bills you kept, designs, and what it learned from your corrections;
- the language you picked for reading scans;
- a copy of the site's own files so it works offline;
- a log of what the site did (no file names, no file contents, nothing you typed; the last 300 lines).

None of it leaves your device. Text pasted into Remove AI slop and the other paste tools is not kept: it is gone when you reload or close the tab.

**To clear everything,** use your browser's "clear site data". In Chrome or Edge: click the icon to the left of the web address, open Site settings, and press Delete data. In Firefox: click the padlock, then Clear cookies and site data. This removes all drafts, so save anything you need first (for example, the resume's "JSON backup" or an invoice PDF).

**To clear one thing:** "Start over" in the resume builder deletes the resume; "Delete list" removes a citation list; in Docodile Invoices, Settings has "Forget what I taught it" and "Delete everything"; "Clear" in the Log empties the log; "Remove the offline copy" on the Use it offline page frees the space the offline copy takes.

On a shared or work computer, clear the site data when you are done. Browser storage belongs to the web address, and other pages served from the same address can read it.

### Working offline

- After your first visit, the site itself opens with no internet in the same browser. Any tool you have used once keeps working offline too.
- To make every tool work offline, open **Use it offline** (at the foot of every page, or in the PDF section) and press "Download everything". It is about 53 MB in all; the biggest part is the scan reader (about 25 MB, all seven languages). The page lists each group of tools with its size and whether it is ready.
- **Install it as an app** if you like. In Chrome or Edge on a computer, use the install icon at the right of the address bar (or the browser menu, then Install). On Android, use the browser menu, then Add to Home screen or Install app. On an iPhone or iPad, use Safari's Share button, then Add to Home Screen (this has not been tested).
- Offline needs the site to be opened over https (or on your own computer). If the page says "This browser can't keep an offline copy", try another browser.
- When you are back online, the site loads the newest version first, so you never get stuck on an old copy.

### Which browsers work

- **Tested:** Chromium, the engine inside Google Chrome and Microsoft Edge (and Brave, Opera and others built on it), on a computer and at phone width.
- **Not tested:** Firefox and Safari (including every browser on an iPhone or iPad, which all use Safari's engine). Most tools should work, but nobody has checked them all. If something fails there, try Chrome or Edge, and please report it.
- Use an up-to-date browser. Old browsers cannot open Office files (they lack a built-in decompressor the site needs).

### Size and count limits

Everything runs in the tab's own memory, so the limits stop a job before it can freeze or crash the tab. When you go over one, the page says so and tells you what to do.

| Tools | Limit |
| --- | --- |
| Most PDF tools | One PDF up to 100 MB |
| Merge PDFs | Up to 200 PDFs, about 300 MB together on most devices (150 MB on phones with little memory, 600 MB on computers with more than 4 GB) |
| PDF editor | 300 pages and 150 MB |
| Images to PDF, Word or PowerPoint | Up to 500 photos |
| Scan pages with your phone | Up to 30 photos, each under 60 megapixels |
| Read text from scans | Up to 50 pages at once; seven languages |
| Convert any file | Up to 50 files at once, 60 MB each; Office files up to 200 MB once unpacked; a TIFF up to 200 pages |
| Picture tools | Up to 50 pictures at once, each up to 40 MB and 100 megapixels; Join pictures takes 30 |
| Humanize a Word file, slides or a spreadsheet | One file up to 10 MB |
| Remove AI slop and the other paste tools | 100,000 characters; text files up to 400 KB |
| Audio tools | Files up to 1 GB; Join audio files takes 50 |
| Archives | 300 MB in, 10,000 files, 1 GB once unpacked |
| Metadata wiper | 100 files at once, 100 MB each; videos up to 4 GB |
| Invoices to Excel | 100 files at once, 30 MB each |
| Invoice maker | 500 lines an invoice |
| Citation generator | 50 lists, 20,000 entries a list |
| Citation checker | One paper up to 60 MB |
| JSON, YAML, XML and more | Files up to 20 MB (bigger ones in Convert any file) |
| LaTeX editor | A .tex file up to 2 MB |

Empty files get a plain message instead of an empty result.

### Speed

Speed depends on your device, not on your internet connection, because the work happens on your device. A recent laptop does most jobs in a second or two. Big files take longer, and so does a phone. Some things are slow anywhere:

- **Reading scans (OCR)** takes a few seconds a page on a computer (about 3 seconds on average in our tests) and longer on a phone. A 50-page scan can take several minutes.
- **The first use** of some tools downloads the engine they need (the scan reader, the PDF engines, the sound encoders). After that they start at once, even offline.
- A spreadsheet of more than about ten thousand rows takes 10 to 25 seconds to turn into a PDF.

Keep the tab open and in front while a big job runs. Phones may pause tabs in the background.

### Accessibility

- Everything works with the keyboard: Ctrl K or `/` opens search, arrow keys move between tool cards, Tab moves between controls, and Esc closes a dialog.
- The **High contrast** theme (round button at the top right) gives the strongest colours. Dark themes are there for night use.
- Buttons and fields have names that screen readers announce. A full screen-reader test has not been done yet, so some pages may be awkward. Please report anything that gets in your way.
- Drawing a signature, dragging a crop box and moving things in the PDF editor work best with a mouse, a finger or a pen.

### What Docodile is not

- **Not cloud storage.** Nothing is kept online. Save your results; clearing the browser deletes drafts.
- **No accounts and no sharing.** There is nobody to sign in to and nothing is synced between devices. The resume's "Copy a share link" puts the whole resume inside the link itself.
- **Not an AI rewriting service.** The humanize tools use a list of English phrase rules, not a language model. They cut filler and stock phrases; they do not rewrite your text in a new voice.
- **Not an AI detector,** and nothing here can prove who wrote a text or remove AI watermarks. Be wary of any tool that says it can.
- **Not legal, tax or accounting advice.** The invoice tools make correct-looking documents and add up the sums exactly, but whether an invoice meets the rules where you live is for you (or your accountant) to check. Tax rates are starting points that you can change.
- **Not a certified digital signature.** "Sign a PDF" places a drawn signature on the page; it is not a certificate-based signature.
- **Not a perfect copy machine.** Converting between formats keeps the content, but the look can change (see "Fonts look different after converting" in [Troubleshooting](#troubleshooting)).

## PDF

Most PDF tools work the same way. Press the button at the top of the page ("Choose a PDF") or drop the file on the page. Set the options, then press the tool's main button. The page says what was saved, and "Save again" downloads it once more. A job that makes several files saves them together in one ZIP.

Some tools start as soon as the file lands, with sensible settings: Compress a PDF, Optimise a PDF for the web, Repair a PDF, PDF to images, Save the pictures from a PDF, Reverse page order, Remove blank pages, Flatten a form, Remove comments and highlights and Make a PDF safe to open. Change a setting afterwards and press "Redo with these settings".

Things that apply to every PDF tool:

- One PDF can be up to 100 MB.
- A password-protected PDF must be unlocked first: the page says "This PDF is password-protected. Unlock it first." Use [Remove a password](#remove-a-password) (you need the password).
- A PDF that will not open says "This PDF looks damaged or isn't a PDF". Try [Repair a PDF](#repair-a-pdf).
- The saved file is named after yours, with a word added: `lease.pdf` becomes `lease-compressed.pdf`, `lease-signed.pdf` and so on.

### Organize PDF

#### **Merge PDFs**

Joins two or more PDFs into one, in the order you choose.

1. Press "Choose PDFs" and pick two or more, or drop them on the page. Each file shows its page count and size.
2. Use ↑ and ↓ to set the order, × to take a file out, and "Add more" to bring in others.
3. Leave "Add a bookmark for each file" ticked if you want the joined PDF to have one bookmark per file, named after it.
4. Press "Merge PDFs".

**Example.** You have a cover letter, a CV and two certificates as four PDFs. Choose all four, move the cover letter to the top, press "Merge PDFs", and you get `merged.pdf` with the pages in that order and a bookmark for each part.

- **You get:** one PDF, `merged.pdf`.
- **Kept:** every page exactly as it was.
- **Lost:** the files' own bookmarks and form fields.
- **Limits:** up to 200 PDFs; about 300 MB together on most devices (150 MB on phones with little memory).
- **Tips:** to take only some pages from a file, split it first, then merge.

#### **Split a PDF**

Takes pages out of a PDF, or cuts it into several files.

1. Choose the PDF.
2. Pick **How**:
   - **Pick pages:** type pages in the Pages box, such as `1-3, 5`, to save them as one PDF. Leave it empty to get every page as its own file. `8-` means page 8 to the end; `5-2` counts down.
   - **Each range its own file:** type ranges such as `1-3, 4-10` and get one file for each.
   - **Every few pages:** set Pages in each file (10 to start).
   - **By file size:** pick Biggest file, from 2 MB to 50 MB (10 MB to start; 25 MB fits Gmail). The page tells you if one page is bigger than that on its own.
   - **At each bookmark:** one file per chapter bookmark, named after it.
   - **Odd and even pages:** two files.
3. Press "Split PDF".

**Example.** A 60-page scanned contract is too big to email. Pick By file size, choose "25 MB · fits Gmail", press "Split PDF", and you get a ZIP with files named like `contract-pages-01-22.pdf`, each small enough to attach.

- **You get:** one PDF, or several in a ZIP.
- **Kept:** the pages exactly as they were.
- **Tips:** a wrong page number is refused with the number of pages the PDF has.

#### **Reorder and rotate pages**

Shows every page as a small picture so you can move, turn or delete pages.

1. Choose the PDF.
2. Under each page: ← and → move it, ↻ turns it a quarter turn, × deletes it (↺ puts a deleted page back).
3. Press "Save PDF".

**Example.** A scanned form came out with page 3 upside down and page 4 before page 2. Turn page 3 twice, move page 4 along, press "Save PDF", and you get `form-edited.pdf` in the right order.

- **You get:** a new copy with the pages as shown.
- **Kept:** every page's content; nothing is redrawn.

#### **Mix fronts and backs**

Turns two one-sided scans (all the fronts, then all the backs) into one double-sided PDF.

1. Add the fronts PDF first, then the backs PDF, or drop both.
2. "Backs were scanned last page first" is ticked, because a scanner usually feeds the turned-over pile in reverse. Untick it if your backs are in order.
3. Press "Mix into one PDF".

**Example.** You scanned a 10-sheet double-sided letter on a one-sided scanner: fronts as `fronts.pdf`, then the pile turned over as `backs.pdf`. Mix them and you get `fronts-double-sided.pdf` with pages 1 to 20 in reading order.

- **Tips:** if the backs come out in the wrong order, change the tick box and run it again.

#### **Remove blank pages**

Finds empty pages and drops them.

1. Choose the PDF. It starts at once.
2. Read the summary: it lists the pages it took out.

**Example.** A 40-page scan has a blank back after every sheet. Choose it and you get `scan-no-blanks.pdf` with only the 20 pages that have something on them.

- **How it decides:** each page is drawn small and checked for ink, leaving out a thin border where scanners leave shadows. Faint scanner noise still counts as blank; a page with real words on it is never counted as blank.
- **Limits:** if no page is blank, or every page is, nothing is saved and the page says so.

#### **Add blank pages**

Puts empty pages where you need them, for example so a chapter starts on a right-hand page when printed.

1. Choose the PDF.
2. In After pages, type the pages that should have an empty page after them, such as `0, 3, 5`. `0` puts one before page 1.
3. Press "Add blank pages".

- **You get:** `yourfile-with-blanks.pdf`.
- **Tips:** a number past the last page is refused, with the numbers you can use.

#### **Reverse page order**

Saves a copy with the last page first. Handy after a scanner fed the pile backwards.

1. Choose the PDF. The reversed copy saves straight away.

#### **Several pages per sheet**

Puts 2, 4, 6 or 9 pages on each sheet, for handouts or to save paper.

1. Choose the PDF.
2. Pick Pages per sheet (4 to start) and Paper (A4 or US Letter).
3. Press "Lay out pages". The summary says how many sheets that makes.

**Example.** Slides for a talk are 24 pages. Pick 6 per sheet and A4, and you print 4 sheets instead of 24.

- **Lost:** nothing from the pages, but everything is smaller; small print may be hard to read.

#### **Make a booklet**

Puts the pages in the order a folded booklet needs.

1. Choose the PDF.
2. Pick Paper (A4 or US Letter) and press "Make booklet".
3. Print double-sided, flipping on the short edge, then fold the pile in half.

**Example.** A 16-page programme for a school concert becomes 4 sheets. Printed and folded, the pages read 1 to 16.

- **Tips:** if the pages come out upside down on the back, your printer flips on the long edge; change that setting in the print dialog.

#### **Change page size**

Fits every page onto A4 or US Letter.

1. Choose the PDF, pick Paper, and press "Resize pages".

**Example.** An American form in US Letter needs to print on A4 without being cut off. Pick A4 and every page is fitted onto it.

- **Kept:** the content, scaled and centred on the new size. Pages keep their shape, so there may be white edges.

#### **Crop margins**

Trims the same margin off every page.

1. Choose the PDF.
2. Pick Margin to trim (5, 10, 15, 20 or 30 mm; 10 to start) and From: Every side, Top and bottom, or Left and right.
3. Press "Crop PDF".

- **Tips:** cropping hides the edges; check that nothing you need was near them.

#### **Straighten crooked scans**

Finds the tilt on each scanned page and turns it level.

1. Choose the PDF.
2. Leave Tilt on "Find it on each page" to have each page measured from its lines of text. Or pick "Same angle on every page" and type Degrees (−45 to 45; plus turns pages clockwise).
3. Press "Straighten pages".

- **Limits:** a tilt under a fifth of a degree is left alone. If every page is already level, nothing is saved.
- **Tips:** if a page is still crooked (a page with little text is hard to measure), pick Same angle on every page and type the angle yourself.

#### **Cut pages in half**

Turns scanned book spreads (two pages side by side) into single pages.

1. Choose the PDF.
2. Pick Cut: Into left and right, or Into top and bottom.
3. Tick "Right-hand page comes first" for a book read from right to left.
4. Press "Cut pages in half".

**Example.** You photocopied a paperback two pages at a time. Cut each sheet down the middle and you get `book-halves.pdf` with one book page per PDF page.

#### **Make a PDF black and white**

Redraws every page in grey, to save colour ink when printing.

1. Choose the PDF and press "Make black and white".

- **Lost:** the text becomes part of a picture, so it can no longer be selected, searched or copied. Keep the original.

#### **Dark mode PDF**

Turns white pages dark for reading at night.

1. Choose the PDF.
2. Pick Look: "Dark, colours kept", "Plain negative" or "Warm paper".
3. Press "Make dark version".

- **Lost:** pages become pictures, so their text cannot be selected or searched.

#### **Compare two PDFs**

Shows what changed between two versions, word by word.

1. Add the old version first, then the new one, or drop both.
2. Press "Compare".

**Example.** A landlord sends a "slightly updated" lease. Compare the old and new PDFs: the page says how many pages changed and shows each one, with added words in green and removed words in red with a line through.

- **You get:** a view on the page. No file is saved.
- **Limits:** it compares the words, not the layout or pictures. Long unchanged stretches are shortened. A scanned PDF has no words to compare; run [Read text from scans](#read-text-from-scans) first and save a searchable PDF of each version.

#### **Attach files to a PDF**

Tucks other files inside a PDF, or saves the ones already in it.

1. Choose the PDF. The page lists any files already inside it, and "Save the files inside" gets them out.
2. Press "Add files" to pick files to tuck in (× takes one off the list).
3. Press "Attach and save".

**Example.** You send a report as a PDF and want the spreadsheet behind its charts to travel with it. Attach the `.xlsx`, and the reader sees it in their PDF reader's attachments panel.

- **Limits:** each attached file up to 50 MB.
- **Tips:** not every PDF reader shows attachments. If yours does not, open the file in another reader, or use this tool's "Save the files inside".

### Compress and repair

#### **Compress a PDF**

Shrinks the photos inside a PDF so it is small enough to email. Text stays sharp.

1. Choose the PDF. It starts with Strength on "Balanced · good for email".
2. If you want, pick "Light · photos stay sharp" or "Strong · smallest, softer photos" and press "Redo with these settings".

**Example.** A 28 MB PDF of a house survey with photos will not attach to an email. Choose it, and `survey-compressed.pdf` comes out at a few MB. The summary gives the size before and after and how many photos were shrunk.

- **Kept:** text, fonts and drawings, sharp and selectable.
- **Lost:** photo detail, a little on Light, more on Strong.
- **Limits:** only photos are re-saved. A PDF of plain text, or one already compressed, may not get smaller; then you get the original back. Pictures over 100 megapixels are skipped.
- **Tips:** still too big? Try Strong, or [split it by file size](#split-a-pdf).

#### **Optimise a PDF for the web**

Sets a PDF up for "fast web view": on a website, the first page shows while the rest is still downloading.

1. Choose the PDF. It saves straight away as `yourfile-web.pdf`.

- **Tips:** this does not make the file much smaller. Use Compress a PDF for that.

#### **Repair a PDF**

Rebuilds the inside of a PDF that will not open or shows errors.

1. Choose the PDF. The repaired copy saves straight away.

- **Limits:** it rebuilds the file's structure. It cannot bring back pages or pictures whose data is missing.

### Convert to PDF

#### **Word to PDF**

Turns a Word `.docx` into a clean PDF with real, selectable text.

1. Press "Choose a Word file" or drop the `.docx`. It converts straight away.
2. For other formats, press "Convert Word to something else".

**Example.** You need to send your CV as a PDF. Drop `cv.docx` and you get `cv.pdf` with the same headings, bullet points and table of skills.

- **Kept:** text, heading sizes and colours, bold, italic, underline, lists with their numbers, tables with their column widths and merged cells, pictures, footnotes, page breaks, equations, and the page size and margins. Calibri, Cambria, Times and Arial are set in free fonts with the same letter widths (Carlito, Caladea, Liberation), so page counts stay close.
- **Lost:** headers and footers, text columns, charts and shapes. Text boxes and floating shapes become ordinary paragraphs.
- **Tips:** this is a clean reflow, not a page-for-page copy of Word's layout. For an exact copy, use Word's own "Save as PDF" or print to PDF.

#### **PowerPoint to PDF**

Turns each slide into one PDF page that looks like the slide.

1. Drop the `.pptx` (or open Convert any file, pick PowerPoint, then PDF).

**Example.** A teacher wants to hand out a lesson deck. Drop `lesson.pptx` and you get one page per slide, at the slide's shape, with text you can select.

- **Kept:** layout, backgrounds, theme colours, pictures, about 40 kinds of shape, tables, bullets, text sizes.
- **Lost:** animations, video, speaker notes and clickable links. Text is drawn in Noto Sans, so line breaks can shift a little from your fonts. Charts and SmartArt show the preview picture saved in the deck, or a plain box if there is none.

#### **Excel to PDF**

Turns each sheet of a workbook into a table in a PDF.

1. Drop the Excel file, or press the Choose button and pick one.

- **Kept:** cell values as shown. Formulas leave their results.
- **Lost:** formatting, charts and merged cells.
- **Tips:** very long sheets (more than about ten thousand rows) take 10 to 25 seconds.

#### **Images to PDF**

Puts photos or scans into one PDF, one per page.

1. Press "Choose photos" (JPG, PNG, WebP, GIF, BMP or HEIC from iPhones), or drop them. On a phone, "Take a photo" adds a shot from the camera; you can mix both.
2. Use the arrows to reorder.
3. Make is set to One PDF. Photo size starts on **Best fit**: a small pile stays at full size, and a big one (more than 80 MB in all) is shrunk to 2,400 px on the long side so the file can be sent. **Original** keeps every photo exactly; **Smaller, for email** shrinks them all to 1,600 px.
4. Pick Page size (Same as each image, A4 or US Letter) and Margin (None, Small or Large).
5. Press "Make PDF".

**Example.** You have three photos of the pages of a lease. Choose them, drag them into order, pick A4 and press "Make PDF". You get `photos.pdf`, three A4 pages, ready to email.

- **Kept:** the pictures. Phone photos stored sideways come out upright.
- **Lost:** location and camera details.
- **Limits:** up to 500 photos.
- **Tips:** for photos of paper with shadows and a desk around them, use [Scan pages with your phone](#scan-pages-with-your-phone) instead: it cuts out and cleans each page.

#### **Scan pages with your phone**

Turns photos of paper into a clean, flat PDF, like a scanner would.

1. Press "Add photos", or on a phone "Take a photo", and add the pages.
2. Each photo shows the page edges it found. Drag a corner if it missed, or press "Whole photo". Each page also has Turn, "Find edges", "Move up" and "Remove".
3. Pick Look: Clean colour, Clean grey, Black and white or As photographed. Pick Page size: A4, US Letter or Same as the page.
4. Tick "Make the text searchable" if you want to search and copy the words later, and pick the language of the text.
5. Press "Make PDF".

**Example.** You need to send a signed form but have no scanner. Photograph the two pages on a table, add both photos, pick Black and white and A4, and press "Make PDF". You get `scan.pdf`: the table is cut away, the shadows are gone and the paper is white.

- **What it does to each page:** finds the sheet, undoes the angle, evens out shadows and lamp colour, and makes the paper white.
- **Limits:** up to 30 photos, each under 60 megapixels. Searchable text uses the scan reader, which knows seven languages.
- **Tips:** shoot from straight above, in even light, with the whole page in view and a darker surface around it.

#### **Markdown to PDF**

Turns a Markdown (`.md`) file, such as notes or a README, into a clean PDF.

1. Press "Choose a Markdown file" or drop it. It converts straight away.
2. For Word, press "Convert Markdown to something else" and pick Word.

- **Kept:** headings, nested and numbered lists, task lists, tables, code blocks, quotes, links, bold and italic, and pictures stored inside the file.
- **Lost:** pictures that are web links or separate files: a browser tab cannot fetch them, so a "[Picture: …]" line marks where each one was.

#### **HTML to PDF**, **TXT to PDF** and **EPUB to PDF**

These three (and RTF to PDF, below) work the same way: drop the file or press the Choose button, and you get a clean PDF with real, selectable text and working links.

**Example.** You saved a long article as a web page and want to read it on a tablet. Drop the `.html` file and you get a tidy PDF without the site's menus and colours.

- **Kept:** headings, lists with their levels and numbers, tables, links, bold, italic, underline, strikethrough, code blocks, quotes, pictures, and formulas, drawn properly.
- **Lost:** fonts, colours from style sheets and page layout. The text is set in Noto Sans.
#### **LaTeX to PDF**

Reads a LaTeX `.tex` file and makes a PDF from it, without installing TeX.

1. Drop the `.tex` file or press "Choose a LaTeX file". It converts straight away.

- **Kept:** sections, formulas, figures and tables with the numbers LaTeX would give them, references and citations filled in, lists, links, footnotes, and the commands the file defines for itself (so a resume built from its own commands comes out as lines and bullets).
- **Lost:** pictures and other files the document pulls in (a "[Picture: …]" line marks each), bibliography files, TikZ drawings, page layout and fonts. No TeX engine runs here: the file is read, not compiled, so special package commands leave only their words.
- **Tips:** for a live preview while you write, use the [LaTeX editor](#latex-editor).

#### **TIFF to PDF**

Turns a TIFF picture into a PDF, with one page for each picture inside it, so a multi-page scan becomes a multi-page PDF.

1. Drop the TIFF (or open Convert any file, pick TIFF, then PDF).

- **Kept:** the pictures as they look.
- **Lost:** camera details such as location.
- **Limits:** up to 200 pages, each up to 100 megapixels.

#### **RTF to PDF**

Turns a Rich Text (`.rtf`) file into a clean PDF. It works like HTML to PDF above: headings, lists, tables, links and pictures come through; fonts and page layout are dropped, and the text is set in Noto Sans.

### Convert from PDF

A PDF stores letters at positions on a page, not paragraphs and tables. Turning it back into an editable file means rebuilding that structure, so simple documents come out well and complicated layouts less so. A scanned PDF has no letters at all, only a picture; those pages are read with the scan reader (OCR), which is slower and can misread words. The language it reads in is the one picked on the Read text from scans page.

#### **PDF to Word**

Rebuilds a PDF's text as an editable Word file.

1. Press "Choose a PDF" or drop it. It converts straight away.

**Example.** You need to update a two-page price list that only exists as a PDF. Drop it, open `pricelist.docx` in Word, and change the prices in the table.

- **Kept:** headings, paragraphs, bold and italic, lists, simple tables, pictures in their place, page size, margins, two columns, margin notes and justified text. Formulas and drawn diagrams come as sharp pictures in their place.
- **Lost:** formulas cannot be edited (they are pictures). Fonts are swapped for the nearest Word has. Complex tables can come out as plain lines. Links and running headers are dropped.
- **Tips:** if a two-column paper puts a full-width abstract in the wrong place, move it by hand. For a scanned page, check the language box on the Read text from scans page first.

#### **PDF to PowerPoint**

Makes one slide per PDF page, with the text as boxes you can edit.

1. Drop the PDF (or open Convert any file, pick PDF, then PowerPoint).

**Example.** Someone sent slides as a PDF and you need to fix a typo on slide 7. Convert it, open the deck, and click into the text box on slide 7.

- **Kept:** how each page looks, as a background picture, with the text on top as real text boxes in the same places, sizes and colours.
- **Lost:** drawings and tables stay part of the background picture, so only the text can be edited. Fonts fall back to ones on your computer. Links are dropped.

#### **PDF to images**

Saves each page as a picture.

1. Choose the PDF. Every page is saved straight away as a JPG at High sharpness.
2. To change it, pick Save as (JPG or PNG) or Sharpness (High, Normal or Print) and press "Redo with these settings".

**Example.** You want to post page 2 of a flyer on social media. Convert, open the ZIP, and use `flyer-page-2.jpg`.

- **You get:** one picture per page; several come in a ZIP.
- **Lost:** selectable text and links.

#### **Save the pictures from a PDF**

Saves the original pictures stored inside a PDF, not screenshots of the pages.

1. Choose the PDF. The pictures are saved straight away, in a ZIP.

- **Kept:** each picture as stored in the file. JPEGs come out untouched.
- **Limits:** a picture stored in a way that cannot be pulled out is skipped; the summary says how many. If none can be, use PDF to images instead.

#### **PDF to Excel**

Puts every table in a PDF into a spreadsheet, each table on its own sheet.

1. Drop the PDF or press "Choose a PDF file". It converts straight away.

**Example.** Your bank statement is a PDF. Convert it, and the transactions table arrives in Excel with amounts as real numbers you can add up.

- **Kept:** what each cell says. Numbers stay numbers.
- **Lost:** everything outside the tables, merged cells and formatting.
- **Tips:** a table that is a picture (a scan) is read with OCR first, which is slower. Check the numbers against the original; a misread digit is possible.

#### **PDF to Markdown**, **PDF to TXT** and **PDF to HTML**

These three (and PDF to EPUB, below) rebuild a PDF's text as an editable file. Drop the PDF or press "Choose a PDF file" and it converts straight away.

**Example.** You want to read a PDF report on an e-reader. Convert it to EPUB, and the text reflows to fit the small screen.

- **Kept:** headings, paragraphs, bold and italic, lists, simple tables and pictures. Two-column pages are read in the right order. Formulas and drawn diagrams come as pictures. Plain text (TXT) keeps only the words.
- **Lost:** the page layout, fonts and links.
- **Tips:** a scanned PDF is read with OCR in the language picked on the Read text from scans page.

#### **PDF to EPUB**

See PDF to Markdown just above. You get an e-book with a chapter for each main heading.

### Edit and sign PDF

#### **PDF editor**

One page for changing a PDF: edit its text, add words, pictures, a signature, highlights and shapes, and move or delete pages.

1. Press "Choose a PDF", or drop a PDF on the homepage and pick Edit PDF.
2. Pick a tool from the bar and use it on the page:
   - **Edit text:** click a framed line or paragraph and type.
   - **Add text:** click where the text should start.
   - **List:** Enter starts the next point.
   - **Formula:** type it like on a calculator (`a/b`, `x^2`, `sqrt(x)`), use the buttons, or type LaTeX. Double-click a placed formula to change it.
   - **Table:** double-click a cell to type; Tab moves on; Row and Column buttons in the bar.
   - **Picture, Sign, Pen, Highlight, Cover, Box, Circle, Line, Arrow, Tick and Cross.**
3. Drag to move a thing, pull the corner dot to resize, Delete removes, Ctrl Z undoes.
4. Each page has Up, Down, Turn, "Blank after" and "Delete page". "Add pages from another PDF" puts pages at the end.
5. Press "Download PDF". Nothing changes until then, and your original is never touched.

**Example.** A job offer letter has the wrong start date. Choose the PDF, pick Edit text, click the sentence with the date, type the new one, and press "Download PDF". The rest of the letter stays exactly as it was.

**How editing text works.**

- Lines you do not touch stay exactly as they are in the file. The line you change keeps its place and width while your words fit. When a line gets too long, the rest of the paragraph re-wraps, and what sits under it in that column moves down (or up) to fit.
- A line with something on the left and something on the right (a job title and its dates, a label and its value) is two separate frames.
- Changed text is written in the file's own font when that font has the letters, so it looks the same. The line under the tools says so ("Set in the file's own font, Calibri."). PDFs usually hold only the letters the document used; a missing letter is set in the closest free font, and the line names it ("The file's font has no Q or ß. Those are set in Carlito.").
- Bold words, italics, coloured links and small raised footnote numbers keep their style in the line you change. What you type takes the style of the words it touches.
- When the file's font cannot be used at all, the paragraph gets the closest free font: Calibri becomes Carlito, Cambria becomes Caladea, Arial becomes Liberation Sans, Times becomes Liberation Serif, Garamond becomes EB Garamond.
- If a changed paragraph pushes lines past the bottom of the page, a bar offers "Continue on a new page" (the lines that do not fit move to a new page after it) or "Shrink to fit" (the changed text gets smaller, down to 70%).
- On a scan (a page that is only a picture), Edit text reads the page first ("Reading this page…") and then works the same way.
- "Edit as a document" sends the words to [Write a document](#write-a-document), where everything re-flows freely. The pages are laid out again there, so they will not look like the original.

**Privacy.** Words under a Cover, and the old words of a paragraph you change, are taken out of the file, not just painted over: they cannot be copied, searched or uncovered. Pictures under a Cover are only covered. For a picture or a scan that shows something secret, use [Black out private info](#black-out-private-info).

- **Kept:** everything you do not change, including links on a paragraph you edit (if you delete the words, the link goes too). Things you added, such as a highlight or a signature, move with the text under them.
- **Limits:** 300 pages and 150 MB. Picking a font, size, Bold or Italic for a whole paragraph, or Shrink to fit, sets all of it in one style. The lines that re-wrap are broken by the browser, so in a file made by LaTeX they can break in other places than before. Letter pairs the file drew as one shape (fi, fl) come back as separate letters. Words in a comment or stamp added by another program are covered but stay in the file. Footnotes and the footer stay where they are, so text that grows into them is cut off unless you continue on a new page or shrink it. Lines moved to a new page cannot be changed there until the file is saved and opened again. Reading a scan can misread words.
- **Tips:** see "The PDF editor cannot change a line" in [Troubleshooting](#troubleshooting).

#### **Sign a PDF**

Draws your signature and places it on a page.

1. Choose the PDF.
2. Draw your signature in the box with a mouse, finger or pen ("Clear" starts again).
3. Pick the Page (the last page to start) and set Size with the slider.
4. Click the page picture where the signature should go.
5. Press "Sign and save".

**Example.** A tenancy agreement asks for your signature on page 6. Draw it, pick page 6, click on the signature line in the picture, and save `agreement-signed.pdf`.

- **Limits:** this is a drawn signature on the page, not a certificate-based digital signature. Some offices require a certified signature; ask if you are unsure.
- **Tips:** to add a date, initials on every page or several signatures, use the [PDF editor](#pdf-editor).

#### **Fill in a PDF form**

Lets you type into a PDF form's fields and save it.

1. Choose the PDF. Its fields appear as boxes, tick boxes and lists, named as in the file.
2. Fill them in.
3. Tick "Flatten it so the answers can't be changed" if you want that.
4. Press "Save filled form".

**Example.** A council sends a parking permit form as a fillable PDF. Fill in your name, address and car registration, tick Flatten, and save `permit-filled.pdf` to email back.

- **Limits:** a PDF with no fillable fields says so. A printed form that was only scanned has no fields; use the [PDF editor](#pdf-editor) (Add text) or Sign a PDF to write on it.

#### **Stamp a PDF**

Adds a boxed stamp such as APPROVED or PAID, with the date if you want it.

1. Choose the PDF.
2. Pick Stamp (Approved, Draft, Confidential, Paid, Copy, Final, Received, Urgent, Void or Not approved), or "My own words…" and type up to 40 characters in Words.
3. Set Colour (red, green, blue or black), Where (seven spots), Pages (Every page, First page only or Last page only) and Size.
4. Tick "Add today's date under it" if you want the date.
5. Press "Stamp the PDF".

**Example.** You pay a supplier's invoice and want to file it as paid. Pick Paid, green, top right, first page only, tick the date, and save `invoice-stamped.pdf`.

#### **Add a watermark**

Puts text such as DRAFT or CONFIDENTIAL across every page.

1. Choose the PDF.
2. Type the Text (DRAFT to start, up to 60 characters) and set Strength with the slider.
3. Press "Add watermark".

- **Tips:** a watermark discourages copying but anyone with a PDF editor can remove it. It is not protection.

#### **Add a logo or stamp**

Puts your logo, seal or a stamp picture on the pages.

1. Choose the PDF, then press "Choose a picture" and pick a PNG or JPG. A PNG with a see-through background looks best.
2. Set Where (nine spots, Top right to start), Size (Small, Medium, Large or Huge), Pages (Every page, First page or Last page) and Strength.
3. Press "Add picture".

**Example.** You want your company logo at the top right of the first page of a quote. Pick the logo PNG, Top right, First page, Medium.

#### **Add page numbers**

Numbers every page.

1. Choose the PDF.
2. Pick Where (bottom middle, right or left, or top middle or right) and Style (`1 / 12`, `1`, or `Page 1 of 12`).
3. Press "Add page numbers".

- **Tips:** to skip the cover page or add your own words, use [Add a header or footer](#add-a-header-or-footer).

#### **Add bookmarks and contents**

Adds chapter links in the side panel of a PDF reader, and a contents page if you like.

1. Choose the PDF. Its bookmarks are listed to change. If it has none, they are suggested from the headings (text set bigger than the body).
2. Each row has a title, a Page number, and buttons to move it out (←), in (→), up (↑), down (↓) or remove it (×). "Add bookmark" adds a row, "Find headings" suggests them again, "Clear all" empties the list.
3. Tick "Add a contents page at the start" for a linked contents page in front.
4. Press "Save bookmarks".

**Example.** A 120-page manual has no bookmarks. Choose it, check the suggested chapter titles, tick the contents page, and save: readers can now jump to any chapter.

- **Tips:** saving an empty list removes every bookmark. A scan has no headings to find; add the rows by hand.

#### **Set page labels**

Sets the page numbers your PDF reader shows in its page box, such as i, ii, iii for the front pages and then 1, 2, 3. Nothing is printed on the pages.

1. Choose the PDF.
2. Each range has From page, Style (1, 2, 3; i, ii, iii; I, II, III; a, b, c; A, B, C; or No number), Prefix (such as `A-`) and Start at. "Add a range" adds another, and "Roman front pages" sets i, ii, iii for the front pages, then 1, 2, 3.
3. A line underneath shows how the pages will read. Press "Save page labels".

**Example.** A thesis has 8 front pages before chapter 1. With Roman front pages, typing "1" in the reader's page box goes to chapter 1, not the title page.

#### **Add a header or footer**

Puts the same text on every page, with page numbers, the date or the file name.

1. Choose the PDF.
2. Type the Text. `{page}`, `{total}`, `{date}` and `{name}` are filled in; it starts as `{name} · page {page} of {total}`.
3. Pick Where (top or bottom, left, middle or right) and tick "Not on the first page" if you want.
4. Press "Add to every page".

**Example.** Type `Draft for board meeting · {date} · {page}/{total}`, bottom middle, not on the first page.

#### **Add a letterhead**

Puts your letterhead PDF under every page of another PDF.

1. Add your PDF first, then the letterhead PDF, or drop both. The first page of the letterhead is used.
2. Tick "Put it on top instead" to lay it over the pages.
3. Press "Add letterhead".

**Example.** You wrote a letter in a plain editor and saved it as PDF. Add your company's letterhead PDF and the letter comes out on headed paper.

- **Tips:** if the letter's text runs into the letterhead's logo, give the letter bigger top margins and convert it again.

#### **Bates numbering**

Stamps legal page numbers such as ACME000001 on every page.

1. Choose the PDF.
2. Type a Prefix (such as ACME), set Start at (1 to start) and Where (Bottom right to start).
3. Press "Add Bates numbers".

- **You get:** six digits after the prefix. The summary gives the first and last number, so the next batch can start where this one ended.

#### **Read text from scans**

Turns scans and phone photos of text into real text you can edit, copy or search, or into a searchable PDF.

1. Set **Language of the text** first: English, German, French, Spanish, Italian, Portuguese or Dutch.
2. Press "Choose a scan or photo" and pick JPG, PNG, WebP, BMP, GIF, HEIC or a scanned PDF, or drop them.
3. The text appears in a box you can fix by hand.
4. Save it:
   - "Save as Word" and "Save as Markdown" keep the headings, columns, lists and simple tables found on the page.
   - "Save as .txt" and "Copy" use the text box, with your fixes.
   - "Save searchable PDF" gives the scan with invisible text over it, so you can select and search the words.
   - "Polish this text" opens it in Remove AI slop.

**Example.** A photo of a printed recipe from a magazine. Choose it, check the text box, fix the one misread word, and press "Save as Word".

- **Fixed before reading:** shadows, a tilt of up to about 20 degrees, a page on its side or upside down, and a sheet photographed on a desk. The summary says what was done.
- **Lost:** bold and italic, pictures, tables with merged or multi-line cells.
- **Limits:** up to 50 pages at once. Printed text only: handwriting reads poorly. Only the seven languages above (all use the Latin alphabet). The first time, the reader downloads about 4 MB plus 1 to 3 MB for the language.
- **Tips:** picking another language reads the same pictures again. A German letter read as English loses its ä, ö, ü and ß. Use the original photo, not one a chat app has shrunk: tiny, dim pictures read badly.

#### **Flatten a form**

Bakes a form's answers into the page so nobody can change them.

1. Choose the PDF. It saves straight away as `yourfile-flat.pdf`.

- **Lost:** the fields can no longer be filled in or changed. Keep the original if you may need to change an answer.

#### **Remove comments and highlights**

Strips notes, highlights and drawings that people added to a PDF.

1. Choose the PDF. It starts at once.
2. "Keep links" is ticked. Untick it and press "Redo with these settings" to take links out too.

**Example.** Before sending a contract to the other side, remove your team's sticky notes and highlights. If there is nothing to remove, the page says so.

### Protect and privacy

#### **Add a password**

Locks a PDF so it needs a password to open.

1. Choose the PDF.
2. Type the Password and Type it again.
3. "Allow printing" is ticked and "Allow copying text" is not. Change them if you want.
4. Press "Add password".

**Example.** You email payslips to an accountant. Lock each one with a password you tell them by phone.

- **You get:** the same PDF, locked with AES-256 encryption.
- **Tips:** the password cannot be recovered by anyone, including Docodile. Keep it somewhere safe. Send the password a different way from the file.

#### **Stop printing or copying**

Makes a PDF anyone can open, but asks readers to block printing, copying or changes.

1. Choose the PDF.
2. Untick what readers should block: "Allow printing" (ticked to start), "Allow copying text" and "Allow changes".
3. Press "Save with limits".

- **Limits:** most readers obey these settings, but other tools can remove them. For real protection, use Add a password.

#### **Remove a password**

Makes a copy that opens without the password.

1. Choose the locked PDF.
2. Type its Password and press "Unlock PDF".

- **Limits:** you need the password. This tool cannot guess or crack one. A PDF with no password says so.

#### **Black out private info**

Hides names, emails and numbers for good: the words under the box are gone, not just covered.

1. Choose the PDF.
2. Type the words in "Words to hide" (one per line, or separated by commas).
3. Tick what to find: "Email addresses" and "Phone numbers" (both ticked to start), "Card, account and ID numbers".
4. Press "Black out and save".

**Example.** You share a bank statement with a landlord but want to hide your account number and your partner's name. Type the name, tick Card, account and ID numbers, and save `statement-redacted.pdf`. The summary shows each changed page.

- **How it works:** every page with a match is redrawn as a picture with black boxes, so the hidden words cannot be copied back. Pages with no match keep their text.
- **Lost:** the redrawn pages' text can no longer be selected. The saved file also drops the title, author, bookmarks and form data.
- **Limits:** a scanned page has no text to search. Run [Read text from scans](#read-text-from-scans) and save a searchable PDF first. Always check the result: a name spelt differently from what you typed is not found.

#### **Metadata wiper**

Strips hidden details (location, camera, author, software, edit history, AI labels) from photos, PDFs, Office files, sound and video, then checks the copy is clean.

1. Press "Choose files", or drop them.
2. "Keep colour profiles so photos look the same" is ticked. Tick "Rename to file-1, file-2…" to give the copies plain names.
3. Each file gets a card saying what was found and removed. Several files come in a ZIP.

**Example.** Before selling a bike online, wipe the photos: the GPS position of your home is removed and the photos look exactly the same.

- **Takes:** JPG, PNG, WebP and GIF photos; PDFs; Word, PowerPoint and Excel files; MP3, M4A, FLAC and WAV sound; MP4 and MOV video.
- **Kept:** the content, untouched. Photos, sound and video are not re-compressed, so quality is identical.
- **For sound and video:** removes tags (title, artist, comments, cover picture), the date, the camera or app name and, for phone videos, where the clip was filmed.
- **Not removed:** what you can see or hear in the file, watermarks hidden in the pixels (such as SynthID), and the file name. In Office files, comments, tracked changes and pictures inside the file stay.
- **Limits:** up to 100 files at once; each up to 100 MB, videos up to 4 GB. Ogg and Opus files are not supported yet.

#### **Make a PDF safe to open**

Removes scripts, auto-run actions and hidden attachments from a PDF you do not trust.

1. Choose the PDF. It starts at once.
2. "Also remove title, author and app details" is ticked. Tick "Also remove web links" and press "Redo with these settings" to take links out too.

- **Removes:** JavaScript, actions that run when the file opens, launch and submit actions, and attached files.
- **You get:** `yourfile-safe.pdf`. The summary lists what was removed, or says nothing risky was found (and saves a clean copy anyway).

#### **Edit title and author**

Changes what a PDF says about itself: the details a reader shows in File, Properties, and the title in a browser tab.

1. Choose the PDF. Its Title, Author, Subject and Keywords appear in boxes.
2. Change them and press "Save details".

**Example.** Your CV PDF shows "Microsoft Word - Document1" as its title in the recruiter's browser tab. Change the Title to your name and save.

#### **Use it offline**

Keeps every tool on this device so it works with no internet.

1. Open the page. It shows what is already kept in this browser, and lists each group of tools with its size.
2. Press "Download everything" (about 53 MB in all).
3. "Remove the offline copy" frees the space again.

More in [Working offline](#working-offline).

## Convert

### Documents and data

#### **Convert any file**

Turns a file into another format: Word, PDF, Markdown, Excel, EPUB, pictures, sound and more. About 250 routes in all.

1. Under "1. What kind of file do you have?", pick the format, or drop a file anywhere on the page.
2. Under "2. Pick what it becomes", every format it can become shows as a button. Point at one to see what you get, what is kept and what is dropped.
3. Click it. With no file chosen yet, the file picker opens and the file converts as soon as you choose it.
4. A preview shows your file and then the result. "Save again" downloads it again; "Another file" converts a different one.

**Example.** A friend sent a book as an EPUB, and you want to print a chapter. Drop the EPUB, click PDF, and you get a clean PDF.

- **You get:** the new file. Several files come together in a ZIP.
- **What is kept:** every route has its own note, shown when you point at the button. The general rule: content (words, headings, lists, tables, pictures) travels well; the look (fonts, exact layout) often does not. The [Every conversion](#finding-your-way-around) page lists each format's routes in both directions.
- **Limits:** up to 50 files of one type at a time, each up to 60 MB. Office files may be up to 200 MB once unpacked. Sound and video files up to 1 GB, archives up to 300 MB. A TIFF up to 200 pages. A picture up to 100 megapixels.
- **Also opens:** RTF, TIFF (every page of a scanned TIFF becomes a PDF page) and ICO. Spreadsheets whose formulas were saved without results (common in files made by scripts) have simple sums worked out.
- **Tips:** the Every conversion page (at the foot of every page) is the quickest way to see whether a route exists.

#### **Invoice maker**

Opens **Docodile Invoices**, an app of its own at `/invoices/` on the same address. It makes invoices, quotes, estimates, proformas, receipts, credit notes, purchase orders and delivery notes, keeps track of who has paid, and reads the bills you get. No sign-up, no watermark, and everything stays on your device unless you log in to keep a copy in your own Google Drive. Anything you kept in the old invoice maker (your details, customers, items, open drafts, repeating invoices, numbering) is there the first time you open it.

1. Open Convert, then Invoice maker. You can also open the app itself and press "New invoice", or "Quote or receipt" on Home for another type.
2. Under **Bill to**, type who it is for. A customer you have used before fills in by itself; for a new one, "Address, email, tax ID" opens the rest.
3. Under **What you sold or did**, type a description, a quantity and a price. "Add a line" adds more; "Saved items" brings back things you sold before.
4. Under **From you**, add your details and logo once. They are filled in on every later invoice.
5. Press "Save or send". "Email it" and "Message it" send it; PDF, Word, Excel, an e-invoice and Print are below them. Everything else an invoice can have is a small tile under the lines: "Tax, discount", "Number, dates", "Payment", "Photos" and "My notes". Anything that looks wrong (no number, a due date before the invoice date, a total of zero) is listed first.

**Example.** You are a freelance designer in the UK. Type the client's name, "Logo design", 1 and 450, pick "UK VAT 20%" under "Tax, discount", and press "Save or send", then PDF. Next month, open the same invoice and choose "Make a copy": it gets the next number and today's date.

**In one line.** On Home, type or dictate "Harbor Coffee, kitchen refit 1280" into the box that starts with "Type it". It shows what it understood as you type: the customer, each line and the total. Press the arrow and the invoice opens, filled in. Several lines work too: "Pine & Sons, 3 hours of painting at 45, materials 60".

**New here?** The first time you open the app it offers to make an invoice with you. A ghost finger shows where to press, you press the real thing, and it goes on to the next step until the invoice is ready to send. "Skip" ends it, and nothing comes back by itself. **Help** (the **?** on Home, or in Settings) has the same for other jobs: read a bill, turn many bills into one Excel file, mark an invoice paid, change the look, make a quote, keep a note, keep a copy, change the colours. The **?** at the top of every other screen explains just that screen.

**Send it.** Under "Save or send":

- **Email it:** type an email address, or the name of a customer whose address you have saved. The subject and the message are written; change them if you like. Pick Gmail, Outlook.com, Outlook for work or your mail app once, and press "Open my email". The message opens filled in and the PDF is in your downloads: add it to the message and send. The address is kept for that customer. In the Android app the PDF is already attached.
- **Message it:** opens your device's share sheet with the PDF and the words, for WhatsApp, text messages and others. Where the browser has no share sheet, the button says "WhatsApp": it opens with the words and you add the PDF.

It goes out from your own account, so replies come to you.

**See it first.** The finished page is at the top of "Save or send". Tap it to see it full size, as the PDF or as the Excel file. "Preview" beside Details shows the page while you write.

**Tax, prices and money.**

- Tax presets for the US, UK, the big EU countries, India (CGST + SGST or IGST), Canada, Australia, New Zealand, Singapore, South Africa and the UAE; change any rate, or add several taxes, a tax on top of a tax, prices that include tax, and reverse charge (the last ones under "More tax options").
- A discount on a line or on everything, shipping, rounding (to 0.05, 0.10 or a whole number, under "More tax options"), deposits and part payments. 44 currencies. Sums are counted in whole cents, so they never drift.

**How it looks.** Press "Design".

- Pick a look, colour, letters, page size, logo place, margins and table style. "Columns" shows, hides, renames and reorders the columns of the lines table. "Keep as my design" saves it for next time. A unit, a code, or a tax or discount on one line: press the dots beside a line, then "Unit, code, tax".
- **Language on the page:** seven languages, with their number and date styles, and any word can be changed.
- **Order on the page:** drag what comes after the lines (notes, how to pay, terms, the code to pay, signature, photos) into the order you like, or use the arrows.

**Photos.** Under "Photos", "Add photos" puts up to 12 pictures with a few words each at the end of the PDF and the Word file: before and after, the goods, a receipt. They stay with that invoice and are not copied into the next one.

**Tax numbers and your country.** Under "From you", pick your country and type your tax number. The invoice then uses the right name for it (GSTIN, VAT No., ABN, TRN) and says so if the number has a slip in it. Your country's rates come first under "Tax, discount". In India, Australia, Singapore, the UAE, South Africa and Saudi Arabia the page is headed "Tax invoice" once you have a number and charge tax. "Save or send" lists what your country still wants. You can always send it anyway.

*India:*

1. Pick India and type your GSTIN, or just type the GSTIN.
2. Give each line its HSN or SAC code. Saved items remember theirs.
3. Under "Tax, discount", press the GST rate. "A second rate on some lines" adds another, picked on the line.
4. The app works out the place of supply and splits the tax: CGST + SGST in one state, IGST between two. Change "Place of supply" if it is another state, or pick "Outside India (export)".
5. No GST on it? Tick "Bill of supply".
6. The government QR code (IRN) is only for a turnover above ₹5 crore, on sales to businesses and exports. Register the invoice on the e-invoice portal, then press "Add the government QR code" and open the JSON file it gives back.

*United States:* an invoice needs no tax number. Leave your Social Security number off.

*Italy, Portugal, Saudi Arabia, Poland, Mexico, Brazil and some others* take invoices through their own system or want approved software. The app says so when you pick one of them. Ask your accountant first.

Was the work or delivery on another day? Put it in "Day of the work" under "Number, dates".

**My notes.** For things only you should know: what was agreed, a gate code, a photo from before the job.

1. Open "My notes" in an invoice, on a customer's page or in a bill, and press "Add a note". "Notes" on Home has them all, with a search box.
2. Type or dictate. "Take a photo" and "Attach" add pictures and files, up to 10 on a note, 4 MB each.
3. Pick a day under "Remind me on" and the note shows under "Needs you" on Home from that day until you press "Done". The Android app also tells you at nine that morning, if reminders are on.

A note is saved as you close it. It is never printed or sent. A customer's page also shows the notes on their invoices, and a small mark in the lists shows what has a note. A note on a bill gets its own column, "My note", when you save the bill to Excel; "Choose columns" leaves it out.

**Time and costs** (on Home).

1. Press "Start a timer", or note it later with "Time", "Cost" or "Trip". Time can be typed as 1:30, 1.5 or 90 min. The timer keeps counting when you close the app.
2. What you note waits under its customer until you press "Make an invoice". Tick what goes on it, round each time up to 6, 15, 30 or 60 minutes if you like, and add up the same work into one line.
3. Each entry is billed once. Delete or cancel that invoice and its work is back in the list. When you make an invoice for that customer yourself, "Add work not billed yet" offers it there too.

"Save it all to Excel", under More, is your time sheet and mileage log. Hours are billed with two decimals, so 1:35 is 1.58 hours. No mileage rate is filled in; type the one you use.

**Getting paid.**

- **How to pay:** bank details, a payment link (PayPal, Stripe, Wise and others; it becomes a button in the PDF), or a code to scan: euro bank transfer (SEPA), Swiss QR-bill, UPI or Pix. The Swiss payment slip goes at the foot of the last page. If something is missing for a code, such as a whole address, the maker says what.
- **Statuses:** draft, sent, overdue, part paid, paid, cancelled; quotes can be accepted or declined, and an accepted quote becomes an invoice in one tap. "Money received" records a payment. From an invoice you can also make a receipt or a credit note.
- **Remind:** writes the reminder for you, friendly, firm or final, from the "Remind" button of an unpaid invoice, with a late fee if your terms have one.
- **Repeat this:** every week, month, three months or year. When the next one is due it waits on Home, filled in with its own number and date. Nothing is sent without you.
- **Calendar reminder** saves a file for the due date.

**The other screens.**

- **Home** shows what you are owed, what is overdue, and what needs you. Once a customer has paid you twice or more, it also says when their next payment should come, worked out from how they really pay ("Usually pays 12 days late"), which shows on their page and in a new invoice for them. **Tools** at the bottom has the rest, with "Bills to Excel" and "Excel to invoices".
- **Invoices** has every invoice and quote with a search box and filters. "Save to Excel" is under More, and so is "For Xero or QuickBooks": a file of your sent invoices for a month, a year or everything, to import there as sales. It asks once what your sales account and each tax are called in those books. QuickBooks takes no credit notes or amounts below zero, so credit notes are left out and the message says so. Payments are not in the file.
- **Bills** has the bills you kept. Tick some, or "Save all as…", to save them to Excel together.
- **Customers** keeps each customer's details and invoices, and makes a **statement** (what was charged, what came in, what is owed) as PDF, Word or Excel.
- **Reports** has invoiced and received by month, tax to pay, and who owes you, one currency at a time, with "Save to Excel". "Month by month" opens the table.
- **Settings** (the small sliders on Home, or the left side on a computer) is a short list; press a row to open it. It has the colours (Black, which is how the app starts, Emerald, Aubergine or Lagoon, by night or day), your details, **Backup** ("Save a backup", "Bring one back", which is also how you move to another phone or computer), "Use it offline" and "Delete everything".
- **Log in with Google** (Settings, and on Home; only when the site's owner has turned it on, see `google-login.md`) keeps a copy of everything in your own Google Drive, in a hidden folder only this app can open. Lose the device or remove the app, log in again, and it all comes back.
  - A change is saved a few seconds after you make it. On the website Google asks for a press about once an hour: Home then shows "Save your last changes". The Android app renews it by itself.
  - Two devices can share one account. The newest version of each invoice wins, and what you delete on one goes from the other.
  - "Log out" leaves your invoices on the device and in your Drive. "Delete the copy" removes it from your Drive. Removing Docodile Invoices under "Manage apps" in Google Drive deletes the copy too.
- **Many invoices from a sheet** turns an Excel or CSV list into one invoice per number. "Get a sample sheet to fill in" shows the columns.

**On an Android phone.** A test copy of the app is built on GitHub (Actions, "Docodile Invoices, Android app"); it is not in the Play Store yet. It has the same screens, works without internet from the start, and adds:

- Files are saved in Documents › Docodile Invoices, and "Email it" opens your mail app with the address, the message and the PDF in place.
- **Reminders** (Settings): "Tell me when an invoice is due" shows a message at nine on the day, a week later if it is still unpaid, when a repeating invoice should go out, and on the day you picked for a note.
- In Gmail, WhatsApp or Files, **Share** a bill to Docodile Invoices and it is read.
- Removing the app removes your invoices from the phone, so log in with Google or save a backup first. To bring over what you made in the browser, save a backup there and bring it back in the app.

**E-invoices.** Under **E-invoice** in the maker (outside Europe it is behind "E-invoice for Europe" in "Number, dates"), "Make it an e-invoice too" adds the file that public offices and many businesses in Europe ask for:

- XRechnung (UBL or CII), Peppol BIS Billing 3.0, plain EN 16931 in UBL or CII, or ZUGFeRD / Factur-X (one PDF that people read like any invoice and that carries the same data inside for the buyer's software; the usual choice between businesses in Germany and France).
- It fills in what it can and asks for the rest: Leitweg-ID or Buyer reference, electronic addresses (an e-mail address, or a Peppol ID such as `0088:1234567890123`), delivery date, why a line has no tax, and how it is paid. **Still needed** lists what is missing.

- **Limits:** 500 lines an invoice. A web page cannot attach a file to an email, so "Email it" leaves the PDF in your downloads for you to add; the Android app attaches it. No card payments are taken, only your own payment link is shown. Peppol needs an access point, a service you sign up to. An e-invoice has one tax rate per line. ZUGFeRD / Factur-X is made at the EN 16931 level only.
- **Tips:** log in with Google or save a backup now and then, because clearing the browser's data clears your invoices too. Tax rules are yours to check; the presets are starting points, because rates change.

#### **Quote maker**

Opens a new quote in Docodile Invoices, with its own numbers (QUO-0001 and on).

1. Fill it in like an invoice, then "Save or send".
2. When the customer says yes, open the quote and choose "Make it an invoice".

**Example.** A plumber quotes for a new boiler: parts and labour as two lines, VAT added, good for 30 days. When the job is done, the same details become the invoice.

Everything else is described under [Invoice maker](#invoice-maker).

#### **Receipt maker**

Opens a new receipt in Docodile Invoices, with its own numbers (REC-0001 and on).

1. Fill in what was bought, add the payment under "Tax, discount", and press "Save or send". For an invoice you made there, open it and choose "Make a receipt" instead.

**Example.** You sell a used sofa for €200 cash and the buyer wants a receipt. Add one line, add a payment of €200 dated today, and save the PDF.

Everything else is described under [Invoice maker](#invoice-maker).

#### **Invoices to Excel**

Opens "Read a bill" in Docodile Invoices. It reads invoice PDFs, scans, phone photos and e-invoices, and saves them as Excel or in another format.

1. Open Convert, then Invoices to Excel, or drop a PDF on the homepage and pick Invoice to Excel. Press "Choose files" or "Take a photo". Many at once is fine, and a PDF that holds several invoices is split where each one starts.
2. Open a bill to check it beside its page. "Sums agree" means the lines add up and subtotal plus tax equals the total. "Check this one" gives the reason.
3. Fix a field by typing, or press the target beside it and draw a box round the right words on the page. The next bill from that seller is read there too.
4. Press "Save as…" and pick the format.

**Save as…** (one bill or all of them):

- **PDF:** the same page with text you can search, or laid out anew in your own design.
- **Word:** its words and tables, or your design with every word open to change.
- **Excel or CSV:** one file with a sheet of invoices and a sheet of lines, a row per line, a tab per invoice, or a file per invoice; as a list or laid out like an invoice. Sums stay live. "Choose columns" picks, renames and reorders them.
- **Add to my Excel file** adds new bills under the old ones, keeps your column order and extra columns, and leaves out bills already in it.
- **Xero or QuickBooks:** a bills file for Xero's Bills › Import, or QuickBooks Online's Import data › Bills. Type the account and the tax rate's name exactly as in your books. Bills with no seller, number, date or total, credit notes and copies are left out, and the message says how many and why.
- **Rename the files** gives back the originals named by date, seller and number, in a folder for each seller if you like.

**Before you save**, a preview is below the choices: the page, or the Excel table. For many bills there is one preview of the finished file at the end.

**Edit a scan** (on Home) turns a photo, scan or PDF of any document into text and tables you can change, then saves it as PDF, Word, Excel, plain text or Markdown.

**Example.** At the end of the month you have 23 supplier invoices as PDFs and phone photos. Choose them all, fix the two marked "Check this one", save one workbook for your bookkeeping, and press "Keep in Bills" so they count in your reports.

**Your own fields.** Need something else off your bills, such as a project, a site or a meter number? Under the fields of a bill, press "Add your own field", give it a name and, if the paper calls it something else, those words. It is looked for on every bill from then on and gets its own column in Excel. If it is not found, press the target beside it and draw a box round it. Up to 12 fields.

**Everything else on the bill.** Details that have no column of their own, such as an order number, a delivery date or a vehicle, are listed under "Also on this bill". In Excel a detail that two or more bills have gets its own column; the ones only one bill has go together in "Other details". Switch off what you don't want under "Choose columns".

- **Wrong picture?** If what you chose doesn't look like a bill (a selfie, a menu, a bank statement, a page with nothing to read), it says so and sets it aside. It is not saved, counted or put in Excel unless you press "It is a bill". Videos and other files are left out, and it says how many; if there is nothing it can read, the croc spits the file out and you can choose another.
- **How it reads:** by rules, not by a language model, in English, German, French, Spanish, Italian, Dutch, Portuguese and Polish. E-invoices, and ZUGFeRD or Factur-X PDFs, are read from the data in the file, so every field is exact.
- **It learns:** names, currency, date order and where a field sits, for each seller. "Forget what I taught it" clears that.
- **Limits:** up to 100 files at a time, 30 MB each. Handwriting and badly lit photos read poorly. The Xero and QuickBooks files follow those programs' published import templates but have not been tried in a real account; check the first import.
- **Tips:** always check bills marked "Check this one", and glance at the totals of the rest before you file them.

#### **Word to Markdown**

Turns a Word file into Markdown, with any pictures saved beside it in a ZIP.

1. Choose or drop the `.docx`. It converts straight away.

- **Kept:** headings, lists, tables, links, bold and italic, code, quotes and pictures. Formulas are written as LaTeX.
- **Lost:** fonts, headers, footers, text box positions and page margins.

#### **Markdown to Word**

Turns a Markdown file into an editable Word file.

1. Drop the `.md` file and click Word (or open Convert any file, pick Markdown, then Word).

**Example.** You wrote meeting notes in Markdown and your manager wants Word. Convert, and the headings, bullets and tables arrive as real Word headings, lists and tables.

- **Kept:** heading levels, nested and numbered lists (real Word numbering), task lists, tables, code blocks, quotes, links, bold, italic and pictures stored inside the file. LaTeX between dollar signs becomes real Word equations.
- **Lost:** pictures that are web links or separate files (a "[Picture: …]" line marks each).

#### **PowerPoint to Word**

Turns a slide deck into a Word document: slide titles become headings.

1. Choose or drop the `.pptx`. It converts straight away.

**Example.** You want handout notes from a training deck. Convert it, and each slide's title, bullets and speaker notes become a section in Word.

- **Kept:** slide titles as headings, bullets with their levels, tables, pictures and speaker notes.
- **Lost:** the slide design and positions. For a copy that looks like the slides, use [PowerPoint to PDF](#powerpoint-to-pdf).

#### **Word to PowerPoint**

Makes a slide for each heading of a Word document.

1. Choose or drop the `.docx`. It converts straight away.

- **Kept:** headings as slide titles, bullets, tables, pictures and code.
- **Lost:** design: the slides are plain, ready for you to apply a theme.

#### **RTF to Word**

Turns a Rich Text (`.rtf`) file into a Word file.

1. Choose or drop the `.rtf`. It converts straight away.

- **Kept:** headings, lists, tables, links and pictures.
- **Lost:** fonts and page layout.

#### **LaTeX to Word**

Reads a `.tex` file into an editable Word file, with formulas as real Word equations.

1. Drop the `.tex` file and click Word.

**Example.** Your co-author does not use LaTeX. Convert your paper to Word so they can comment on it in Word, with every equation editable.

- **Kept and lost:** the same as [LaTeX to PDF](#latex-to-pdf). Pictures and other files the document pulls in cannot be read from one file, so a "[Picture: …]" line marks each.

#### **Word to LaTeX**

Saves a Word document as a plain LaTeX article, with its pictures beside it in a ZIP.

1. Drop the `.docx` and click LaTeX.

- **You get:** a `.tex` file set up for pdfLaTeX, XeLaTeX and LuaLaTeX, ready to compile or to upload to Overleaf. Word equations become LaTeX.
- **Lost:** fonts, headers, footers and page layout.
- **Tips:** characters pdfLaTeX has no letter for are declared at the top of the file; if any print as a bold question mark, compile with XeLaTeX.

#### **Markdown to LaTeX**

Saves a Markdown file as a plain LaTeX article, with its pictures beside it in a ZIP. It works like Word to LaTeX above.

#### **Spreadsheets and data**

Turns Excel, CSV, TSV, JSON and ODS files into each other, or into a table in a PDF or Word file.

1. Drop an Excel, TSV, JSON or ODS file and it becomes CSV straight away, one CSV per sheet. A CSV file waits for you to pick.
2. For another format, press "Convert Excel to something else" if only CSV shows, then click what it should become: Excel, CSV, TSV, JSON, ODS, a table in a PDF or Word file, and more. It converts again each time you click.

**Example.** A website exports your orders as CSV, but your accountant wants Excel. Drop the CSV, click Excel.

- **Kept:** cell values as shown, every sheet, the header row. JSON gives a list of rows keyed by the header row, with numbers as numbers.
- **Lost:** formulas (their last results stay), formatting, charts and merged cells.
- **Tips:** a cell that starts with `=` in a CSV made here is kept exactly as it is. If the CSV came from someone you do not trust, be careful opening it in a spreadsheet program.

#### **CSV to Excel**

Turns a CSV file into an Excel workbook. Drop the file and it converts straight away. Cell values come through; there are no formulas, formatting or charts in a CSV to keep.

#### **JSON to Excel**

Turns a JSON list of records into an Excel workbook, one row per record. Drop the file and it converts straight away.

**Example.** An app exports your contacts as JSON. Convert to Excel to read and sort them as a table.

#### **E-books and subtitles**

Makes an EPUB e-book from any document, turns an EPUB into other formats, and switches subtitles between SRT and VTT.

1. Drop a Word, Markdown, web page, text or OpenDocument file and it becomes an EPUB straight away, with a chapter for each main heading.
2. To go the other way, drop an EPUB and click the format you want (Word, PDF and more).
3. For subtitles, drop an SRT or VTT file and pick the other format, or TXT for just the spoken lines.

**Example.** You wrote a short story in Word and want to read it on your e-reader. Drop the `.docx`, and the EPUB has one chapter per heading.

- **Kept (subtitles):** every line and its timing.
- **Lost (subtitles):** styling and position tags.

### Archives

#### **Open and make archives**

Unpacks ZIP, 7Z, RAR and TAR files, switches between them, or packs any files into one.

1. Press "Choose files".
2. To open: pick one archive (ZIP, 7Z, RAR, TAR, TAR.GZ, TAR.BZ2, TAR.XZ or GZ). It lists its files, each with a Save button, and "Save everything as" offers the other formats.
3. To pack: pick any files, then choose under "Pack into": ZIP, TAR or TAR.GZ.

**Example.** Someone sent photos as a `.rar` file and your computer cannot open it. Open it here and save the photos you want, or save everything as a ZIP.

- **Lost:** file dates (set to 1980) and permissions.
- **Limits:** up to 300 MB in all and 10,000 files. An archive that would unpack to more than 1 GB is refused before unpacking. RAR can be opened but not made. Password-protected archives are not supported yet. A bare `.bz2` or `.xz` file (not a TAR) cannot be opened.

#### **RAR to ZIP**, **7Z to ZIP** and **TAR.GZ to ZIP**

Each of these has a page that converts as soon as you drop the archive. You get the same files inside a ZIP, with every file and folder path. File dates are set to 1980 and permissions are dropped. The limits are the same as above.

## Images

### Images

Most picture tools take up to 50 pictures at once: JPG, PNG, WebP, GIF, BMP, AVIF, and HEIC from iPhones. Each can be up to 40 MB and 100 megapixels. Press "Choose images" or drop them. The saved copies drop location and camera details. iPhone photos (HEIC) open everywhere a photo does; the first time, the reader downloads about 1.5 MB.

The tools that change how a picture looks (crop, rotate, watermark, blur, looks, border) show the first picture as a preview, and the same change goes on every picture you added.

#### **Convert images**

Turns JPG, PNG and WebP pictures into each other, a whole batch at once.

1. Choose or drop the pictures. They are converted straight away, to WebP to start.
2. Change Save as (JPG, PNG, WebP or Same as original) or Quality, and they are done again.
3. Press "Download", or "Download all (.zip)" for several.

**Example.** A website wants JPG, but your phone saved HEIC. Choose the photos, set Save as to JPG, and download them all in one ZIP.

- **Lost:** camera details such as location. GIFs keep only their first frame. JPG has no see-through parts, so transparency is filled with white.
- **Tips:** for BMP, TIFF, ICO and other formats, use [Convert any file](#convert-any-file).

#### **Compress images**

Makes photos and PNGs much smaller, using the MozJPEG and OxiPNG methods.

1. Choose JPG, PNG or WebP pictures. They are made smaller straight away, at up to 2,560 px on the longest side.
2. Change Longest side, Save as or Quality, or type a limit in "Aim for under" (KB), and they are done again. Each result shows its size before and after.
3. Press "Download" or "Download all (.zip)".

**Example.** A visa form says "photo, JPG, under 200 KB". Type 200 in "Aim for under". You get the best-quality JPG that fits, made smaller in pixels only if it has to be. If it still cannot fit, the page says how close it got.

- **Lost:** some detail, depending on Quality. Camera details such as location.

#### **Resize images**

Makes pictures smaller in pixels (and so in file size).

1. Choose the pictures. They are resized straight away so the Longest side is 1,600 px.
2. Type another Longest side, or change Save as or Quality, and they are done again.
3. Press "Download" or "Download all (.zip)".

**Example.** Twenty holiday photos of 4,000 px are too big to share. Resize them to 1,600 px and they stay sharp on any screen at a fraction of the size.

- **Tips:** resizing never makes a picture bigger than it was.

#### **Crop images**

Cuts a picture to a square, a 16:9 frame or any box you draw.

1. Choose the pictures. The first one shows as a preview.
2. Pick Shape: Any shape, Square, 4:5 portrait post, 4:3, 3:2 photo, 16:9 wide, 9:16 story or A4 page.
3. Drag the box or its corners.
4. Pick Save as and press "Crop and save".

**Example.** You need a square profile picture from a group photo. Pick Square, drag the box over your face, and save.

- **Tips:** the same box goes on every picture you added, so crop pictures of different sizes one at a time.

#### **Rotate and flip images**

Turns sideways photos upright, mirrors them, or levels a tilted horizon.

1. Choose the pictures.
2. Use "↺ Turn left", "↻ Turn right", "Flip sideways" and "Flip upside down". The Straighten slider levels a tilted horizon by up to 15 degrees; "Trim the empty corners" is ticked.
3. Press "Turn and save".

**Example.** A photo of a whiteboard came out sideways and a bit crooked. Turn right once, move Straighten by 2 degrees, and save.

#### **Watermark images**

Puts your name or a © line on photos.

1. Choose the pictures.
2. Type the Text (© Your name to start).
3. Pick Where (a corner, Middle, Across the middle or All over), Size, Colour (white or black) and Strength.
4. Press "Add watermark and save".

**Example.** A photographer shares proofs with a client: "© Ana Silva" across the middle at low strength, so the photos can be seen but not used.

- **Tips:** a watermark can be cropped or painted out by a determined person. All over is the hardest to remove.

#### **Blur or hide part of a photo**

Pixelates faces, number plates or text, or covers them with a black box.

1. Choose the pictures.
2. Drag over each face, number plate or bit of text on the preview.
3. Pick "Hide with": Big pixels, Blur or Black box. "Undo last" and "Clear all" take areas off.
4. Press "Hide and save".

**Example.** You post a photo of a parked car and want to hide its number plate. Drag over the plate, pick Black box, and save.

- **Tips:** for text, a black box is safest: strong blur and big pixels can sometimes be partly undone. The same areas are hidden on every picture you added.

#### **Black and white and other looks**

Changes a photo's colours, with brightness, contrast and colour sliders.

1. Choose the pictures.
2. Pick a Look: Original colours, Black and white, Sepia, Vivid, Faded or Negative.
3. Move the Brightness, Contrast and Colour sliders while you watch the preview. "Reset" goes back to the picture as it was.
4. Press "Save with this look".

#### **Add a border or round the corners**

Frames a photo with a coloured border, rounds its corners, or cuts it to a circle for a profile picture.

1. Choose the pictures.
2. Pick Border (None, Thin, Medium or Thick) and Border colour, and Corners (Square, Slightly round, Round or Circle (profile photo)).
3. Press "Add frame and save".

- **Tips:** save as PNG to keep round corners see-through. JPG fills them with white.

#### **Join pictures into one**

Puts pictures side by side, one under another, or in a grid. Good for before-and-after shots.

1. Press "Add pictures" and add two or more. ↑ and ↓ set the order and "Remove" takes one out.
2. Pick Layout (Side by side, One under another, or Grid with 2 to 5 across), Gap (None, Thin or Wide) and Gap colour, and Save as (JPG, PNG or WebP).
3. Press "Join and save".

**Example.** You painted a room. Join the "before" and "after" photos side by side with a thin white gap to post one picture.

- **Limits:** up to 30 pictures.

#### **Cut a picture into tiles**

Cuts a picture into equal pieces for a grid or wide post, or page-sized pieces from a long screenshot.

1. Press "Choose a picture".
2. Pick "Cut into": 3 across (wide post), 2 across, 3 × 3 grid, 3 across, 2 down, 2 down, Pages from a long screenshot, or Your own numbers (up to 10 across and 50 down).
3. The preview shows the cut lines. Press "Cut and save". The pieces come in a ZIP.

**Example.** A wide panorama for a social media carousel: pick "3 across (wide post)" and post the three tiles in order.

#### **Make a favicon set**

Makes every icon a website needs from one logo, with the HTML to paste.

1. Press "Choose a picture" and pick a square logo at least 512 pixels across (PNG, JPG, WebP or SVG; SVG gives the sharpest small icons).
2. Check the previews at 16 px, 32 px and on an iPhone.
3. Set Margin, Background (the colour iPhones put behind see-through parts) and an optional site name.
4. Press "Save icons (ZIP)", then copy the HTML shown into your page's `<head>`.

- **You get:** `favicon.ico` (16, 32 and 48 px), PNG icons for browsers and Android (192 and 512 px), an iPhone icon (180 px) on your background colour, a `site.webmanifest`, and the HTML.

#### **Images to Word**

The same page as [Images to PDF](#images-to-pdf), with Make set to One Word file: one photo per page.

**Example.** A teacher photographs 12 pages of handwritten worksheets and wants them in one Word file to print. Choose the photos, order them, and press "Make Word file".

#### **Images to PowerPoint**

The same page as [Images to PDF](#images-to-pdf), with Make set to One PowerPoint: one photo per slide. Slides is Wide (16:9) or Shaped like the first photo. Press "Make PowerPoint".

**Example.** Photos from a team day become a slideshow for the Monday meeting, one per slide.

#### **WebP to JPG**, **PNG to JPG**, **JPG to PNG**, **SVG to PNG** and **GIF to PNG**

Each of these has a page that converts as soon as you drop the picture.

- **You get:** the picture at the same size in pixels.
- **Lost:** JPG has no see-through parts, so transparency is filled with white. Animation (a GIF keeps its first frame) and camera details such as location are dropped.

**Example.** A website saved an image as WebP and your old photo program cannot open it. Drop it on WebP to JPG.

#### **PNG to ICO**

Makes a Windows icon (`.ico`) from a PNG, with six sizes from 16 to 256 px. Drop the PNG and it converts straight away. For a full website icon set, use [Make a favicon set](#make-a-favicon-set).

## Writing and resume

### Humanize and remove AI slop

These tools tidy drafts, especially ones written with a chatbot. They use a list of English phrase rules, not a language model: they cut filler ("in order to" becomes "to"), stock phrases ("delve into", "it is important to note"), chatbot sign-offs and hidden characters. You see every change and can undo any of them.

They keep your meaning, numbers, quotes, names, links and code exactly as they were. They do not add ideas, change facts or rewrite in a new voice. They cannot make text pass an AI detector, and nothing can prove who wrote a text.

#### **Remove AI slop**

Cleans a pasted draft and shows every change.

1. Paste your draft in Your text, or press "Open a file" for a `.txt` or `.md` file.
2. Press "Humanize it".
3. The result shows with every change marked. Open "See changes" to see them as a list with a tick box each: untick any you do not want. "Keep all" and "Undo all" do the lot.
4. Press "Copy" or "Download".

**Example.** A chatbot wrote you a cover letter that starts "I hope this message finds you well. In today's fast-paced world, it is important to note that…". Paste it, press "Humanize it", and the filler goes; your name, dates and the company's name stay as they were.

- **Options:** Format (Plain text or Markdown); "Turn non-breaking spaces into normal ones"; "Remove hidden hyphens"; "Remove zero-width spaces" (off to start, because they can join words in some languages); "Plain punctuation" (swaps em dashes, curly quotes and … for keyboard versions); and "Never change these phrases" (up to 50, one per line).
- **Limits:** up to 100,000 characters; text files up to 400 KB. Rules are written for English. The text is kept only until you reload or close the tab.
- **Tips:** shorter wording can change the meaning of a careful sentence. Read the result before you send it.

#### **Humanize a Word file**

Gives you the same `.docx` back, every style and table kept, with the filler gone.

1. Press "Choose a Word file", or drop a `.docx`. It runs straight away.
2. The summary says how many edits were made, and "See changes" lists them.
3. Press "Download the new copy". It is named like `report-cleaned.docx`.

**Example.** A ten-page report drafted with a chatbot. Drop it, check the changes, and download a copy with the same headings, tables and pictures, minus the stock phrases.

- **Edited:** body text and tables.
- **Left alone:** headers, footnotes, links, fields, tracked changes and comments.
- **Options:** Edits (Humanize; Only cut wordy phrases; or Only fix odd characters), Plain punctuation and phrases never to change. Change one and press "Run again".
- **Limits:** up to 10 MB. Password-protected, digitally signed and macro (`.docm`) files, and old `.doc` files, will not open.
- **Tips:** shorter sentences can move line breaks and page breaks. Give the copy a quick look.

#### **Humanize slides**

The same as Humanize a Word file, for a `.pptx` slide deck.

1. Press "Choose a slide deck", check "See changes", then press "Download the new copy".

- **Edited:** the text on the slides.
- **Left alone:** speaker notes, layouts, fields and links.
- **Limits:** up to 10 MB.

#### **Humanize a spreadsheet**

The same as Humanize a Word file, for an `.xlsx` spreadsheet.

1. Press "Choose a spreadsheet", check "See changes", then press "Download the new copy".

- **Edited:** only long text cells, such as comments or descriptions.
- **Left alone:** formulas, numbers, header rows and short cells.
- **Limits:** up to 10 MB.

#### **Humanize a PDF**

Pulls the text out of a PDF and opens it in Remove AI slop, already cleaned, with every change marked.

1. Choose the PDF.
2. Copy or download the text from there.

- **Limits:** the PDF itself is not changed; a PDF's layout cannot be edited this way. For a cleaned Word file, convert the PDF to Word first, then use Humanize a Word file. A scanned PDF is read with OCR first, which is slower.

#### **Polish a text file**

Gives you an edited copy of a `.txt` or `.md` file.

1. Press "Choose a text file", or drop a `.txt` or `.md` file. It is polished straight away, with every change marked.
2. Press "Download" for the edited copy.

- **Limits:** up to 400 KB. In Markdown, code blocks, headings, links, tables and similar lines are left alone.

#### **Spot AI tells**

Lists stock phrases in a text that are worth a second look.

1. Paste the text and press "Check it".
2. You get each phrase found, such as "delve into" or "I hope this helps", with where it is (the character number).

- **Limits:** nothing is changed. This is not an AI detector and gives no score: finding these phrases proves nothing about who wrote the text.

#### **Clean pasted text**

Fixes odd spaces, hidden hyphens, citation markers and chatbot tracking links in pasted text.

1. Paste the text and press "Clean it".
2. Every change is marked so you can keep or undo it.

**Example.** Text copied from a chatbot has `[1]` markers and links ending in `?utm_source=chatgpt.com`. Clean it, and both go.

- **Kept:** emoji, accents and every other script.
- **Options:** non-breaking spaces, hidden hyphens, zero-width spaces and Plain punctuation.

#### **Find hidden characters**

Lists the invisible characters in your text and how many of each.

1. Paste the text and press "Show them".
2. You get each invisible character, with its code, its name and how many times it appears, or "No hidden characters."

**Example.** A form keeps rejecting a pasted account number. Paste it here to find the zero-width space hiding in the middle.

- **Limits:** nothing is changed. Use Clean pasted text to remove what it finds.

### Resume and cover letter

All the resume tools are one builder with six tabs: Content, Design, Check, Tailor, Cover letter and Jobs. The cards in this group open it on their tab. Everything stays in this browser, saved between visits.

#### **Resume builder**

Write or import your resume, pick a template, and download a PDF or Word file.

1. Press "Build my resume".
2. **1. Pick a look.** "Like my file" keeps an imported PDF's columns, typeface, colour and section order as closely as the templates allow.
3. **2. Bring your details.** "Import my resume" takes a PDF, Word, text or JSON Resume file, a LaTeX `.tex` resume, or LinkedIn's data-export ZIP (on LinkedIn: Settings, Data privacy, Get a copy of your data). Or "Start from scratch", or "See an example" to edit a filled-in one.
4. On the **Content** tab, fill in each section. Each bullet point is its own row: Enter starts the next one, arrows move it, and ● switches a bullet off for this version only. B, I and Link (or Ctrl+B, Ctrl+I, Ctrl+K) add bold, italics and links.
5. Under each bullet, a short note says what could be better (a weak start, no number, present tense for a past job) and which verbs to try.
6. The preview of the real pages sits beside the form and redraws as you type. Click a line in it to open that entry. ↶ and ↷ undo and redo.
7. Press "Download PDF". "More ▾" has Word, Markdown, LaTeX, Plain text, JSON backup and Web page, plus "Copy a share link", Versions, "Import a resume" and "Start over".

**Example.** You have an old resume as a PDF. Import it, check that every job landed in the right place, add your new job at the top, and press "Fit to one page" when it spills onto a second page. Download the PDF and a Word copy for agencies that ask for one.

- **Fit to one page** shrinks the text and spacing until it fits, or says what to cut when it cannot.
- **Copy a share link** puts the whole resume inside the link itself; nothing is uploaded. Anyone with the link can read it, so share it with care.
- **Paper and language:** on the Design tab, set Paper (A4 or Letter), Dates, and the language of headings and dates.
- **Limits:** importing reads by rules, not a language model. Sidebars with centred text, skill bars and charts read poorly; check every field after an import.
- **Tips:** save a "JSON backup" now and then. Clearing the browser deletes the resume, and the backup brings it back.

#### **Resume templates**

Opens the builder on the Design tab: 21 templates, and you can switch any time without retyping.

1. Press "Pick a template" and choose one from the grid. Each says "One column · ATS-safe" or "Two columns · for people".
2. Below it, set Font, Text size, Margins, Line spacing, Space between sections, Paper (A4 or Letter), Dates (Mar 2021, 03/2021 or 2021), Heading capitals, Page numbers, Language of headings and dates, and Colour.

**Which to pick.** Big Tech is the one-page format big tech firms expect. New grad puts education and projects first. Harvard is the careers-office classic. Sidebar and Banner are two-column: they look good to people, but upload portals (ATS) can read the columns in the wrong order, so use a one-column template when you apply online.

#### **Resume ATS check**

Gives your resume a score out of 100 with what to fix, shows what hiring software reads, and how well you match a job ad.

1. Press "Check my resume". Check this resume, or press "Check a file…" for a PDF, Word or text resume.
2. You get a score with numbered issues, pinned on the preview at the same numbers. "Show me" opens the field; "Ignore" keeps an issue out of the score.
3. "How software reads this file" shows What a parser reads (name, email, phone, jobs, education). "Open in the builder" brings a checked file into the form.
4. Paste a job ad in "Job ad (optional)" to see which of its words your resume has.

**Example.** A friend's resume, made in a design app, scores 41: the parser cannot find an email because it is inside a picture. Typing the email as text fixes it.

- **How the score works:** serious gaps (no name, no email) cap the score until they are fixed; tips never count against it. In the job match, skills and soft skills are counted apart, pay and perks text is skipped, × hides a term that is not true for you, and clicking a term highlights where your resume says it.
- **Limits:** the score is a guide based on common rules, not a promise of what any one employer's software will do.

#### **Tailor a resume to a job**

Suggests changes to fit your resume to one job ad. Nothing is made up.

1. Open the Tailor tab and paste the whole job ad.
2. You get your match with the job and Suggested changes, each with "Apply" and "Skip". A skill the ad wants comes with "Yes, add it" and "Not true for me".
3. "Apply the … safe ones" does every reordering and rewording change at once (nothing is added or removed).
4. "Save as my resume for …" keeps the tailored copy apart from your main resume and adds the job to Jobs. "Undo all tailoring" goes back to the resume from before.

**Example.** An ad asks for "stakeholder management" and "SQL". You have used SQL, so press "Yes, add it"; you have not managed stakeholders, so press "Not true for me". Your bullets about reporting move up, and you save a copy named for that job.

- **Suggestions cover:** skills the ad asks for that you may have (it asks before adding any), wording that matches the ad, the order of bullets and skills, and what to trim on a second page.
- **Limits:** it never invents experience. What is left is writing only you can do.

#### **Cover letter**

Writes a cover letter that matches your resume.

1. Press "Write my letter". It uses the header from your resume.
2. Fill in Date, To, Greeting, Letter (a blank line between paragraphs) and Sign-off.
3. Press "Download letter PDF" or "Letter as Word".

**Example.** You apply to a bakery chain as a shift manager. The letter gets your name and contact line from the resume in the same template, so the two look like a set.

#### **Citation generator**

Cites books, articles, web pages, podcasts, AI chats, court cases and more in APA 7, MLA 9, Chicago (notes or author-date), Harvard, IEEE, AMA 11, Vancouver or OSCOLA, and builds the reference list.

1. Open Writing and resume, then Citation generator.
2. Pick a style and a type of source. There are 24 types in five groups: written (book, chapter, journal, newspaper or magazine article, report, thesis, conference paper, encyclopedia or dictionary entry, preprint), online (web page, blog post, social media post), audio and video (video, podcast episode, film, TV episode), law (court case, act or statute) and other (software, app or AI chat, data set, presentation or lecture, artwork or image, interview).
3. Fill in the form. It shows only what that style uses for that type. Authors go one per row, family name and given names; tick Organisation for a body such as the World Health Organization. Paste "A. Author and B. Author" into one box and it splits into rows.
4. The entry and the in-text citation (with a box for the page) are drawn as you type. Anything the style wants that is missing is named under them; nothing stops you.
5. Press "Add to list". The list below is sorted and lettered (2020a, 2020b) the way the style does it, and reformatted when you switch style.
6. Press "Copy all", or save as Word, PDF, plain text, BibTeX or RIS.

**Example.** For an essay in APA, you cite a journal article. Type its DOI in the box at the top and press "Look up": the form fills with the authors, title, journal, volume and pages. Check it, press "Add to list", and copy the finished list into your essay with its italics.

**Ways to fill the form.**

- **Look up:** type a DOI, an ISBN or a few words of a title in the box at the top and press "Look up". A DOI or ISBN fills the form; a title shows up to five articles and five books to pick from. This is the only thing on the site that goes online, and only when you press the button: what you typed in that box goes to Crossref, DataCite (for arXiv and Zenodo DOIs) or Open Library, and nothing else does.
- **A PDF of a paper:** drop or open it and the form fills from the file itself, on this device: its built-in details, then a DOI or arXiv number on the first pages, then the first page itself. What was guessed is named ("Check the title and authors"). Drop several PDFs at once and each becomes an entry.
- **A saved web page** (`.html`) fills the form from the tags journals and news sites put in their pages.
- **Many at once:** paste or drop BibTeX, RIS, EndNote (`.enw`), PubMed (`.nbib`) or CSL-JSON from Zotero, Mendeley, EndNote, PubMed or Google Scholar. The summary says how many came in, what was skipped and why, and which look like entries you already have (they are marked, not merged).
- **A pasted reference list** copied from a paper, a web page or a Word file, in APA, MLA, Chicago, Harvard, IEEE, Vancouver, DIN 1505, GB/T 7714 or OSCOLA. Each entry is read by rules; the summary says how many need a look ("Added 12 entries from the pasted references. 3 need a look."), and each says what to check.
- Dropping a `.bib` or `.ris` file on the homepage offers "Reference list", which opens it here.

**Good to know.**

- **Capitals:** titles are put into the style's capitals for you. Put a name in {braces} to keep its capitals, or tick "Keep my capitals". In APA and Harvard, if you typed a capital on every word, the words that lost theirs appear as buttons under the title: press a name (Rome, Shakespeare) to keep its capital. *Stars* make italics.
- **Medicine and law:** AMA 11 and Vancouver number the list in the order you added the entries and print the journal's short name (type it in "Journal's short name", or a known journal is filled in for you). OSCOLA gives the footnote and the bibliography entry, with a Table of cases and a Table of legislation. Court cases and acts can be cited in every style.
- **Annotated bibliography:** type a note in the Annotation box of any entry. It is printed under the entry, and the list is headed Annotated Bibliography. Untick "With annotations" to save the plain list.
- **Several lists:** keep one per essay with "New list", "Rename" and "Delete list". A deleted list can be put back with Undo.
- **Saving:** Word and PDF have a hanging indent and, for APA, MLA and Chicago, optional double spacing.

- **Limits:** Look up needs a connection and finds only what Crossref, DataCite or Open Library hold (Open Library lists translators as authors, so check those). A scanned PDF has no text, so only its built-in details are read. Up to 20,000 entries a list and 50 lists. Lists stay in this browser only.
- **Tips:** always check a looked-up or imported entry against the source. Databases have mistakes too.

#### **Citation checker**

Checks a paper's in-text citations against its reference list and points to every mismatch.

1. Open Writing and resume, then Citation checker.
2. Open or drop your paper (Word, PDF, OpenDocument, RTF, text, Markdown or LaTeX), or paste it.
3. Pick the style, or leave it on "Find it for me", and press "Check citations".
4. Press a problem to jump to it in your paper, where each citation and entry is marked with a word saying what is wrong.
5. "Copy report" and "Save report" give the list as plain text. "Open the list in the Citation generator" makes a new list named after the paper, ready to restyle.

**Example.** Before handing in a dissertation, check it: the report finds "(Smith, 2019)" in chapter 2 with no entry in the list, an entry for Okafor (2021) that is never cited, and "Jones et al." used for a source with two authors.

- **It finds:** citations with no entry, entries never cited, years and names that do not match, "et al." used wrongly, "and" and "&" in the wrong place, two entries by the same authors in one year without a and b, duplicates, entries out of order, entries without a year, and APA list details (a DOI written as `doi:`, "Retrieved from", the publisher's city, a hyphen in page ranges). A DOI link through a library login is flagged with the plain doi.org link to use instead. Numbered papers ([1], [2–4]) are checked for missing numbers, unused entries and order of first use.
- **Where it looks:** the reference list is the last References, Works Cited or Bibliography heading, up to an Appendix or Acknowledgements heading; with no heading, the run of references at the end.
- **Limits:** footnote citations (Chicago notes, OSCOLA) are not matched to the list; only the list itself is checked, and the result says so. MLA citations that give only a page are matched to a name in the same sentence. Nothing is looked up online, so a DOI or a source is never checked against a database. Papers up to 60 MB.

#### **Job tracker**

Keeps the jobs you are going for, where each stands, and the resume you sent.

1. Press "Track my jobs" (the Jobs tab).
2. Press "+ Add a job", or save a tailored copy from the Tailor tab.
3. Each job gets a card: its stage (Saved, Applied, Interview, Offer or Closed), Job title, Company, Link to the ad, Applied on (filled with today's date when you press Applied) and Notes.
4. "Check my resume against this ad" opens the Check tab with the ad. "Link a copy of my resume" keeps the version you sent.

**Example.** Two weeks into a job search you have eight applications. The tracker shows three at Applied, one at Interview, and which tailored resume each company got, so you can reread it before the interview.

- **Limits:** the jobs stay in this browser, on this device.

## Audio and video

### Audio and video

The audio tools take MP3, WAV, FLAC, OGG, Opus, M4A and AAC files, and the sound from MP4, MOV, MKV and WebM videos, up to 1 GB. They use the browser's own sound decoders, so what opens can depend on the browser. If a file will not open, the page says "This browser can't decode…"; try a current Chrome or Edge. Video is never re-encoded: only the sound is taken.

#### **Convert audio**

Turns MP3, WAV, FLAC, OGG, Opus and M4A files into each other.

1. Press "Choose audio" or drop a sound file (or pick its format first, then the file).
2. Click what it should become: MP3, WAV, FLAC, OGG, Opus or M4A.

**Example.** A voice recorder made a huge WAV file of a lecture. Convert it to MP3 and it becomes a fraction of the size, ready for your phone.

- **You get:** MP3, M4A (AAC) and Opus at 256 kbps; WAV as uncompressed 16-bit (big, but every editor opens it); FLAC lossless (about half the size of WAV).
- **Kept:** title, artist, album and cover art.
- **Tips:** turning an MP3 into WAV or FLAC will not bring back quality it already lost. Going from WAV or FLAC to MP3 makes the file much smaller, but it is not bit-for-bit the same.

#### **Cut audio**

Keeps just the part you want of a song, voice note or recording, with a fade if you like.

1. Press "Choose audio" and pick a sound file or a video.
2. The sound shows as a wave. Set the start and end by dragging the two edges, or type the times. The line beside them says how long the part is.
3. "▶ Play the part" plays just that part.
4. Pick Fade in and Fade out (None, 1 second or 3 seconds) and Save as (Same as original, MP3, M4A, WAV, OGG or FLAC).
5. Press "Cut and save".

**Example.** You want a 30-second ringtone from a song. Drag the edges round the chorus, play it, add a 1-second fade out, and save as M4A.

- **Limits:** files over 300 MB are cut by typed times, without the wave picture. From a video, only the sound is kept.

#### **Join audio files**

Puts songs or recordings end to end in one file, in the order you choose.

1. Press "Add sound files" and add two or more. ↑ and ↓ set the order and "Remove" takes one out.
2. Pick "Silence between" (None, Half a second, 1 second or 2 seconds) and Save as (MP3, M4A, WAV, OGG or FLAC).
3. Press "Join and save".

**Example.** A podcast recorded in three parts: add intro, interview and outro, half a second between, and save one MP3.

- **Limits:** up to 50 files.

#### **Make audio louder or quieter**

Turns a quiet recording up as far as it goes without distortion, or changes the volume by a set amount.

1. Press "Choose a file".
2. Under "Make it", pick "As loud as it goes, without distortion", or a set change: A little louder (+3 dB), Twice as loud (+6 dB), Much louder (+10 dB), or the same steps quieter.
3. Pick Save as (Same as original, MP3, M4A, WAV, OGG or FLAC) and press "Change volume and save".

**Example.** A phone recording of a talk is too quiet to hear on the bus. Pick "As loud as it goes, without distortion" and save.

- **Limits:** if the file is already as loud as it can go, nothing is changed and the page says so. It turns everything up together, so background noise gets louder too.

#### **Video to MP3**

Pulls the sound out of an MP4, MOV, MKV or WebM video.

1. Press "Choose a video" or drop it. The sound is saved as an MP3 at 256 kbps straight away.
2. For WAV, FLAC, OGG, Opus or M4A, press "Convert MP4 to something else", or use Convert audio.

**Example.** You filmed a school concert on your phone and want to listen to it in the car. Drop the MOV and you get an MP3.

- **Kept:** the sound, with title and artist tags.
- **Lost:** the picture.

#### **WAV to MP3**, **FLAC to MP3**, **M4A to MP3** and **MP4 to MP3**

Each of these has a page that converts as soon as you drop the file. You get an MP3 at 256 kbps that plays everywhere, with title, artist, album and cover art (title and artist from an MP4). From WAV or FLAC the MP3 is much smaller but not bit-for-bit the same. From an MP4 only the sound is kept.

## Text and code

### Text and developer tools

Most of these tools work as you type and change nothing until you copy or save. Most results have a "Copy" button. Nothing you type is sent anywhere.

#### **JSON, YAML, XML and more**

Converts pasted or opened JSON, YAML, TOML, XML, CSV, TSV or JSON Lines into any of the others, or into SQL inserts.

1. Paste on the left, or press "Open file" or drop one.
2. From is Auto to start, and the page says what format it thinks it is. Pick To, and the result shows on the right, updating as you type.
3. ⇄ swaps the two sides. "Copy" and "Download" give the result.

**Example.** A config file is in YAML and a tool wants JSON. Paste the YAML, pick To: JSON, and copy.

- **Kept:** nesting, lists, numbers, true, false and empty values. XML attributes become `@name` keys and repeated elements become lists. CSV and TSV come in as a list of rows, with numbers typed. SQL inserts come with a CREATE TABLE.
- **Lost:** comments (YAML, TOML and XML). TOML has no empty value, so empty values are dropped going into TOML.
- **Tips:** picking the same format on both sides tidies it. Files up to 20 MB; for bigger files, use Convert any file.

#### **Write a document**

A page you edit by eye, for people who do not want to learn LaTeX: headings, lists, tables and formulas with buttons. Save as PDF, Word, PowerPoint or LaTeX.

1. Open Text and code, then Write a document.
2. Type, and use the buttons: Title, Heading, Bold, Bullets, Numbers, Quote, Table (with Row and Column buttons), Picture and Formula.
3. The formula box takes calculator-style typing (`a/b`, `x^2`, `sqrt(x)`, `pi`, `<=`), the buttons, or LaTeX, and shows the result before it is placed.
4. To change an existing file, open a Word, PDF, LaTeX, Markdown, web page, OpenDocument, e-book or text file.
5. Save as PDF, Word (formulas arrive as real equations), PowerPoint, LaTeX, Markdown, web page, OpenDocument or e-book.

**Example.** A maths teacher writes a one-page worksheet with three fractions and a table, then saves it as both PDF (to print) and Word (to share with a colleague).

- **Limits:** a PDF opened here is laid out again when saved, so it will not look like the original pages. To change a PDF and keep its look, use the [PDF editor](#pdf-editor). Pictures up to 8 MB.
- **Tips:** the page is kept in this browser between visits.

#### **LaTeX editor**

Write LaTeX and see the pages as you type. Save as PDF or Word.

1. Open Text and code, then LaTeX editor.
2. Start from an article, a resume, a problem set or a letter, or open a `.tex` file.
3. Type or paste LaTeX on the left. The right side shows the pages of the PDF you would download, redrawn as you type.
4. The buttons above the box drop in a heading, list, table, fraction, sum, integral or matrix at the cursor.
5. Download PDF, Word or the `.tex`.

- **Limits:** no TeX engine runs here; the file is read, not compiled. A line under the preview names any command that was not understood. Packages, `\input` files, bibliography files and TikZ drawings are not run. Files up to 2 MB.
- **Tips:** for a full LaTeX install with every package, use a desktop TeX or Overleaf. The text is kept in this browser between visits.

#### **Word and character count**

Type or paste text and you see Words, Characters, Without spaces, Sentences, Paragraphs, Reading time and Speaking time, updated as you type.

**Example.** A college essay must be under 650 words. Paste it and watch the count as you trim.

- **Limits:** words are counted between spaces, so the count is an estimate for languages written without spaces, such as Chinese.

#### **Compare two texts**

Paste the original on the left and the changed version on the right. The page says how many lines differ and shows them, with the changed words marked inside each line.

**Example.** Compare two versions of a contract clause pasted from emails to see exactly which words changed.

- **Limits:** two texts too different to line up are reported as such.

#### **Change letter case**

Type or paste text and you get it in camelCase, PascalCase, snake_case, kebab-case, CONSTANT_CASE, dot.case, Title Case, Sentence case, lowercase and UPPERCASE, each with its own Copy button.

**Example.** A heading typed in capitals, "ANNUAL REPORT 2026", becomes "Annual Report 2026" in Title Case.

#### **Base64 encode and decode**

Turns text or any file into Base64, and back.

1. Pick "Encode to Base64" or "Decode from Base64", then paste. Tick URL-safe for links.
2. "Encode a file" (or drop one) turns any file into Base64.
3. When the decoded result is a file rather than text, the page names its type and "Save as a file" saves it.

#### **Hash text or files**

Gives the SHA-256, SHA-1, SHA-384, SHA-512 and MD5 of text or a file, and checks it against a checksum you paste.

1. Paste text, or press "Hash a file" (or drop one).
2. Paste a published checksum in the box under it, and the page says which one matches, or that none does.

**Example.** You downloaded a program, and its website lists a SHA-256 checksum. Hash the download and paste the checksum: "matches" means the file arrived intact.

- **Tips:** MD5 and SHA-1 are only for checking downloads, not for security.

#### **Decode a JWT**

Paste a token and you see its Header and Payload, and its times (such as when it expires) as dates; an expired token is marked. To check an HS256, HS384 or HS512 signature, type the secret and press "Check signature".

- **Tips:** decoding happens on your device, but treat real tokens as passwords all the same.

#### **Tidy and check JSON**

Paste JSON and the tidied copy shows underneath.

1. Pick Layout: 2 spaces, 4 spaces, Tabs or One line (smallest). Tick "Sort keys A to Z" to put the keys in order.
2. Broken JSON shows the line and column of the mistake, and "Show the mistake" jumps to it in your text.

**Example.** An app says "invalid JSON" with no hint. Paste it here: "line 14, column 3" points at a missing comma.

#### **Make a strong password**

A password is made as soon as the page opens.

1. Set Length (4 to 256; 20 to start).
2. Tick the kinds of character (a-z, A-Z, 0-9, Symbols), and "Skip look-alikes" (l, 1, O, 0) if you will type it by hand.
3. Press "Make another" for a new one. The line underneath gives its strength in bits.

- **Tips:** it is made on this device and never sent anywhere. Keep it in a password manager.

#### **Make UUIDs and ULIDs**

Pick Kind (UUID v4 (random), UUID v7 (sorts by time) or ULID), How many (1 to 1,000) and Capitals if you want them, and press "Make new ones". "Copy" takes the whole list.

#### **Unix time converter**

Type a time in seconds, milliseconds or as a date (such as `2024-05-01 14:30`), or press "Now". You get Unix seconds, Milliseconds, ISO 8601, UTC, your own time with its time zone, and how long ago or how far ahead it is.

**Example.** A log line says `1767225600`. Paste it to see the date and time it stands for.

#### **URL encode, decode and parse**

Paste a link or some text. Encode makes it safe to put in a link, and Decode turns `%20` and the like back into text. A full link is also split into its parts, with each `?` parameter on its own line.

**Example.** A long shopping link is full of tracking parameters. Paste it to see each one on its own line and work out which to remove.

#### **Test a regular expression**

Type the pattern between the slashes, the flags beside it (`gi` to start), and the text to test against. Matches are highlighted and counted, and the first 50 are listed with their groups.

- **Limits:** a pattern that runs for more than a second is stopped, so a runaway pattern cannot freeze the tab.

#### **Tidy SQL**

Paste SQL and the tidied copy shows underneath, one clause per line. "Capital keywords" is ticked. It lays out SELECT, INSERT, UPDATE, DELETE and joins, and never touches text inside quotes.

#### **Colour converter**

Type a colour (such as `#ff8800`, `rgb(255, 136, 0)` or `hsl(75, 90%, 60%)`) or use the colour picker. You get HEX, RGB, HSL, HSV and CMYK, and how readable it is as text on white and on black.

**Example.** Your brand orange is `#ff8800`. The converter shows it is hard to read as text on white, so use it for buttons, not small text.

#### **Explain a cron line**

Type a cron line (minute, hour, day of the month, month, weekday; shortcuts such as `@daily` work too), or press one of the examples such as "Weekdays at 9". You get it in plain words and the next five times it runs, in your time zone.

**Example.** A server runs a backup at `30 2 * * 1`. Paste it to read when that is in plain words (half past two at night, on Mondays) and see the next five dates.

#### **File permission calculator**

Type a number such as `755` or letters such as `rwxr-xr-x`, or tick Read, Change and Run for Owner, Group and Everyone else. You get the Number, the Letters, the chmod Command and a plain sentence for each.

#### **Binary, hex and decimal**

Type a whole number of any size and pick "Written in" (decimal, hex, binary or octal); `0x`, `0b` and `0o` at the start set it for you. You get it in Decimal, Hex, Binary, Binary in bytes and Octal.

#### **KB, MB and GB converter**

Type a size with its unit, such as `1.5 GB`, `700 MiB` or `100 mbit`. You get it in every unit and how long it takes to send.

- **Good to know:** KB, MB and GB count in thousands, the way drives are sold. KiB, MiB and GiB count in 1,024s, the way Windows shows sizes. That is why a "1 TB" drive shows as about 931 GB on a computer.

#### **Lorem ipsum filler text**

Set Paragraphs (up to 50) and Sentences in each (up to 20), untick "Start with "Lorem ipsum"" if you want, and press "Make new text". Use it to fill a layout before the real words are ready.

#### **HTML entity encoder**

Paste text or HTML. Encode turns `<`, `>`, `&` and quotes into safe HTML codes; tick "Also encode accents and symbols" (é becomes `&#233;`) for those too. Decode turns the codes back into characters.

#### **Make a QR code**

Makes a QR code for a link, any text or a Wi-Fi login.

1. Under "Make a code for", pick Text or link and type it, or Wi-Fi and fill in the network name, password and security.
2. The code is drawn as you type.
3. Press "Save PNG", or "Save SVG" (sharp at any size, for print).

**Example.** Print a Wi-Fi QR code for guests: they point their phone camera at it and join without typing the password.

- **Limits:** keep it under about 2,000 characters. Longer text makes a code too dense to scan.

#### **Read a QR code**

Finds the link or text in a photo or screenshot of a QR code.

1. Press "Choose a picture", drop a photo or screenshot, or paste one.
2. What the code says appears in the box, with "Copy". A link gets an Open button.

- **Tips:** check a link before you open it; QR codes on posters can be swapped. If no code is found, try a sharper, closer picture.

#### **Make a barcode**

Makes Code 128, EAN-13, UPC-A, EAN-8 or Code 39 barcodes, saved as PNG or SVG.

1. Pick Kind: Code 128 (letters and numbers), EAN-13 (shop products), UPC-A (US shop products), EAN-8 (small products) or Code 39 (older scanners).
2. Type what it should say. The barcode is drawn as you type; "Show the text underneath" is ticked.
3. Press "Save PNG" or "Save SVG".

**Example.** You sell jam at a market and have an EAN-13 number for it. Type the first 12 digits; the last (check) digit is worked out for you.

- **Limits:** Code 39 has only capital letters, so small letters are changed to capitals. Shop barcodes need a number registered to you (from GS1); making the picture does not register it.
- **Tips:** print it at least 3 cm wide so scanners can read it.

#### **JSON to YAML**, **YAML to JSON**, **XML to JSON**, **JSON to XML** and **TOML to JSON**

Each of these has a page that converts as soon as you drop the file, and keeps the nesting. XML attributes become `@name` keys and repeated elements become lists. Comments are dropped. For pasting rather than files, use [JSON, YAML, XML and more](#json-yaml-xml-and-more).

#### **JSON to CSV**

Turns a list of records into a table: one row per record, one column per key. Drop the file and it converts straight away.

#### **CSV to JSON**

Gives a list of rows keyed by the header row, with numbers as numbers. Drop the file and it converts straight away.

#### **CSV to SQL**

Gives SQL INSERT lines, one for each row, with a CREATE TABLE. Every row and its columns are kept, and numbers stay numbers.

**Example.** Load a CSV of product prices into a database: run the file it makes in your database tool.

## Preview

You can look inside a file without converting it.

- On the homepage, press "Preview" next to a dropped file. Documents show as formatted text, PDFs as their first three pages, spreadsheets as a grid of the first 100 rows, and data files as text.
- After a job, "Preview" on the result card shows the saved file.
- In Convert any file, the preview appears by itself, first for your file and then for the result.

The preview is a quick look, not an exact picture: formulas are left out, and fonts and colours are plain.

## Troubleshooting

#### The download did not start

- Look at the green result card: most tools have "Save again" (or "Download") to save the file once more.
- Check your browser's downloads list (Ctrl J in Chrome and Edge, ⌘ Shift J on a Mac in Chrome). The file may already be there.
- If the browser asks whether the site may download several files, allow it. Most tools put several files in one ZIP to avoid this.
- On a phone, look in the Downloads folder or the Files app.
- A private or incognito window may ask where to save each file, or block downloads. Try a normal window.

#### "That file is over … MB" or "Up to … at a time"

The tab has only so much memory, so each tool has a limit (see [Size and count limits](#size-and-count-limits)). What to do:

- **A big PDF:** [Compress a PDF](#compress-a-pdf) first, or [split it](#split-a-pdf) and work on the parts.
- **Many photos:** set Photo size to "Best fit" or "Smaller, for email" in Images to PDF, or [resize them](#resize-images) first.
- **Many files:** do them in batches.
- **On a phone:** try the same job on a computer, which has more memory.

#### A scanned PDF has no text

A scan is a picture of a page, so there are no letters to select, search, copy or black out. Signs: you cannot select words, search finds nothing, or a tool says the page has no text.

- Run [Read text from scans](#read-text-from-scans) and press "Save searchable PDF". The new PDF looks the same but has real words under the picture.
- PDF to Word, PDF to Excel and the other "PDF to" routes read scanned pages with OCR by themselves, more slowly.

#### OCR got words wrong

- **Check the language first.** The reader knows printed English, German, French, Spanish, Italian, Portuguese and Dutch, one at a time. Every page that reads a picture has the same "Language of the text" box (Read text from scans, Scan pages with your phone, Invoices to Excel, the PDF editor on a scanned page; a scanned PDF in Convert uses the last choice). It starts as your browser's language when that is one of the seven, and your choice is kept on this device. A German letter read as English loses its ä, ö, ü and ß.
- **Use the original photo.** Pictures that a chat app has shrunk, and small, dim or blurred photos, read badly.
- **Take a better photo.** Even light, no shadow across the page, the page flat and filling the picture. Shadows, a tilt and a page on its side are put right before reading, and the summary says what was done.
- **Handwriting** and other languages are not read well. Fix the text by hand in the box before you save.

#### Fonts look different after converting

This is expected. A converted document keeps the content (words, headings, lists, tables, pictures), but often not the exact look:

- Most routes into PDF set the text in Noto Sans. Word to PDF uses free fonts with the same letter widths as Calibri, Cambria, Times and Arial, so it stays close.
- Word to PDF is a clean reflow, not a copy of Word's page layout: headers, footers, text columns, text boxes in place and charts are not kept.
- PDF to Word swaps fonts for the nearest one Word has.
- **For an exact copy of a Word file as PDF,** use Word's own Save as PDF, or print to PDF.

#### Odd characters or little pictures in a PDF

Emoji, Chinese, Japanese, Korean, Arabic, Indic and Thai text, and other characters the PDF font lacks, are drawn as small pictures. They show correctly but cannot be selected or searched as text.

#### The PDF editor cannot change a line

- **Click inside the frame.** With Edit text picked, each line or paragraph you can change has a frame. A line with something on the left and something on the right is two frames.
- **A scanned page** is read first ("Reading this page…"), which takes a few seconds. Misread words can be fixed by typing.
- **Words in a comment or stamp** that another program put on the page are not part of the page's text. Cover them with Cover, then use Add text.
- **Lines moved to a new page** cannot be changed there until you save the file and open it again.
- **The text comes out in another font:** the file's own font did not have the letters, or could not be used. The line under the tools names the font used.
- **For big changes,** "Edit as a document" sends the words to Write a document, where everything re-flows freely (the pages are laid out again).

#### A password-protected PDF

Tools say "This PDF is password-protected. Unlock it first." Use [Remove a password](#remove-a-password): type the password once and you get a copy that opens without it. Without the password, nothing here can open it.

#### An Office file will not open

- **Old formats** (`.doc`, `.xls`, `.ppt`): open them in Word, Excel or PowerPoint (or LibreOffice) and save as `.docx`, `.xlsx` or `.pptx` first.
- **Password-protected, digitally signed or macro files** (`.docm` and the like) will not open in the Humanize tools.
- **"Too large when unpacked":** Office files are limited to 60 MB, and 200 MB once unpacked, for conversions (10 MB for the Humanize tools). Large pictures inside are the usual cause.
- **"Damaged":** open the file in its own program and save it again, then try once more.

#### The page looks old after an update

When you are online, the site always loads the newest version first.

1. Reload the page (Ctrl R, or ⌘ R on a Mac).
2. If it still looks old, do a hard reload: Ctrl Shift R (⌘ Shift R on a Mac).
3. Still wrong? Clear the site data (see [What the browser keeps](#what-the-browser-keeps-and-how-to-clear-it)). This deletes your drafts, so save backups first.

When you are offline, you see the copy kept from your last visit; it updates the next time you are online.

#### A job seems stuck, or the tab crashed

- Big jobs and OCR take time, especially on a phone. The button usually shows progress ("Page 3 of 40…").
- Keep the tab in front. Phones may pause background tabs.
- If the tab crashed, the file was too much for the device's memory. Try a smaller file or fewer files, or a computer.
- Some damaged files can make a job hang. Reload the page and try [Repair a PDF](#repair-a-pdf), or save the file again in its own program.

#### A tool does not work in my browser

Docodile is tested in Chrome and Edge (Chromium). In Firefox or Safari, some tools may fail, for example sound files that the browser cannot decode ("This browser can't decode…"). Try Chrome or Edge, and please report it with the log.

#### My draft disappeared

- Resume, Write, LaTeX, invoice and citation drafts are kept in this browser. They are gone if the browser's data was cleared, in a private window once it is closed, or on another browser or device.
- Text pasted into Remove AI slop and the other paste tools is not kept after you reload or close the tab.
- Keep backups: the resume's "JSON backup", citation lists as BibTeX or RIS, invoices with "Save a backup" in the Settings of Docodile Invoices.

#### Reporting a problem, with the log

The log helps someone find out what went wrong, without showing your files.

1. Open **Log** at the foot of any page (or go to the address ending `#log`).
2. Press "Copy log" (or "Save as a file").
3. Open **Contact** at the foot of the page and write to us on GitHub. Say what you did, what you expected and what happened, and paste the log.

The log holds no file names, no file contents and nothing you typed (see [The log](#the-log)). Read it before you send it if you like: it is plain text.

## Questions

**Is it free?**
Yes. Every tool works without paying, without an account, with no cap on how often you use it, and with no watermark on your files.

**Who can see my files?**
Only you. Files are opened and processed inside your browser tab and never uploaded. The one thing that goes online is a citation "Look up", and only the DOI, ISBN or title you typed. You can check this yourself (see [Privacy](#privacy-where-your-files-go)).

**Does Docodile keep a copy of my files?**
No. There is no server holding files. Drafts you work on (resume, invoices, citation lists and so on) are kept in your own browser so they are there next time; nothing else is kept.

**Does it work without internet?**
Yes, after your first visit. Tools you have used once work offline; "Download everything" on the Use it offline page makes every tool work offline. The citation Look up needs a connection.

**Why does my converted Word file look different?**
Converting keeps the content but not always the exact look. Word to PDF rebuilds the page cleanly instead of copying Word's layout, so headers, footers, text boxes and charts can be lost and line breaks can move. PDF to Word rebuilds paragraphs and tables from letters placed on a page, and swaps fonts. See [Fonts look different after converting](#fonts-look-different-after-converting).

**Can I use it at work?**
Usually yes: files stay on your device, so confidential documents are not sent to anyone. Follow your employer's rules on which tools you may use. Check important results before you send them, as you would with any software.

**Is my invoice legally valid?**
Docodile makes the document and adds up the sums exactly, but it does not know the rules where you live. What an invoice must show (VAT numbers, wording, numbering) and the tax rates are for you or your accountant to check. E-invoices are only saved when the fields the EN 16931 rules require are filled in, but Docodile does not send them for you (Peppol needs an access point) and does not give tax advice.

**Is a drawn signature legally binding?**
That depends on the document and the country. Sign a PDF puts a picture of your signature on the page; it is not a certificate-based digital signature. If you are unsure, ask whoever wants the signature what they accept.

**Will Humanize make my text pass an AI detector?**
No promise. It cuts filler and stock phrases by fixed rules. It is not built to beat detectors, and nothing can prove who wrote a text.

**Can I use it on my phone?**
Yes. The site works at phone width, and "Take a photo" lets you scan pages with the camera. Big files and OCR are slower on a phone. It has been tested in Chrome; Safari on iPhone has not been tested.

**Why is there a size limit?**
Everything runs in the browser tab's own memory. If a job is too big, the tab crashes and the work is lost, so each tool stops before that and tells you what to do instead.

**Can I do many files at once?**
Many tools take batches: up to 50 files in Convert any file, 50 pictures in the picture tools, 200 PDFs in Merge PDFs, 100 invoices in Invoices to Excel, 100 files in the Metadata wiper. Several results come in one ZIP.

**How do I move my resume or citations to another computer?**
Nothing syncs, so carry a file. In the resume builder, save a "JSON backup" from More ▾ and use "Import a resume" on the other computer. Save a citation list as BibTeX or RIS and paste or drop it into the Citation generator there.

**Something is wrong. How do I tell you?**
Use Contact at the foot of any page to write to us on GitHub. Copying the log helps (see [Reporting a problem](#reporting-a-problem-with-the-log)).

## Words you may meet

- **AES-256:** a strong, standard way to lock a file with a password. Without the password it cannot be opened.
- **Archive:** one file that holds many others, often squeezed smaller. ZIP, 7Z, RAR and TAR.GZ are kinds of archive.
- **ATS (applicant tracking system):** the software many employers use to read and sort resumes before a person sees them.
- **Base64:** a way of writing any file as plain letters and numbers, so it can travel inside text.
- **Bates numbering:** numbers stamped on every page of legal papers (ACME000001, ACME000002…) so each page can be referred to exactly.
- **BibTeX, RIS:** file formats that reference managers such as Zotero and EndNote use to swap lists of sources.
- **Bitrate (kbps):** how much data a second of sound uses. 256 kbps MP3 sounds very close to the original for most listening.
- **Booklet:** pages arranged so that a printed, folded pile reads in order.
- **Checksum (hash):** a short code worked out from a file. If even one byte of the file changes, the code changes, so it shows whether a download arrived intact.
- **CSV:** a plain-text table, with commas between the cells and one row per line. Every spreadsheet program opens it.
- **DOI:** a permanent ID for a published article or data set, like `10.1000/xyz123`. It finds the source even if its web address changes.
- **E-invoice:** an invoice as structured data (an XML file) that the buyer's software can read without retyping, instead of (or as well as) a page for people.
- **EN 16931:** the European standard for what an e-invoice must contain. XRechnung and Peppol are built on it.
- **EPUB:** the usual e-book format. The text reflows to fit any screen.
- **Flatten:** bake a form's answers (or comments) into the page, so they can no longer be changed.
- **HEIC:** the photo format iPhones use by default.
- **ISBN:** the number that identifies a book edition, printed above its barcode.
- **JSON, YAML, TOML, XML:** text formats programs use to store settings and data.
- **Leitweg-ID:** the routing number a German public office gives you for sending it an XRechnung.
- **LaTeX:** a way of writing documents, popular in science and maths, where you type commands (such as `\section{Results}`) and a program lays out the pages.
- **Lossless, lossy:** lossless (WAV, FLAC, PNG) keeps every detail; lossy (MP3, JPG) throws away detail you are unlikely to notice, to make the file much smaller.
- **Markdown:** plain text with simple marks for formatting: `# Heading`, `- bullet`, `**bold**`.
- **Metadata:** hidden details stored inside a file: who made it, with which program, when, and for photos often where (GPS position) and with which camera.
- **OCR (optical character recognition):** reading the letters in a picture of text, such as a scan or a photo, and turning them into real text.
- **Page labels:** the page numbers a PDF reader shows in its page box (i, ii, iii, then 1, 2, 3), separate from anything printed on the page.
- **PDF/A:** a kind of PDF made for long-term keeping: fonts and colours travel inside the file. ZUGFeRD / Factur-X invoices are PDF/A-3 files.
- **Peppol:** a network that businesses and governments in many countries use to send e-invoices to each other. Sending through it needs a Peppol access point (a service you sign up to).
- **Redaction:** removing private words from a document for good, not just covering them with a black box that can be lifted off.
- **Reverse charge:** a VAT rule for some sales between businesses in different countries, where the buyer pays the VAT instead of the seller.
- **Searchable PDF:** a scanned PDF with invisible text laid over the picture, so you can search, select and copy the words.
- **SEPA, UPI:** bank payment systems (SEPA for euro transfers in Europe, UPI in India). The invoice maker can print a code that a banking app scans to fill in the payment.
- **UBL, CII:** the two XML "languages" an EN 16931 e-invoice can be written in. Some buyers and offices ask for one of them.
- **VAT, GST:** taxes added to sales (value added tax, goods and services tax). Names and rates differ by country.
- **XRechnung:** the e-invoice format German public offices require.
- **ZUGFeRD / Factur-X:** one PDF that people read like any invoice and that carries the e-invoice data inside it for the buyer's software. ZUGFeRD is the German name, Factur-X the French; they are the same format.

## The log

**Log**, at the foot of every page (or the address ending `#log`), shows what the site did on this device: which pages were opened, what each tool's status line said, how long a conversion or a save took, files taken and saved by kind and size, each citation lookup and its answer, errors, and anything the page's security policy refused.

- "Copy log" puts it on the clipboard so it can be pasted into a bug report. "Save as a file" and "Clear" do what they say.
- The log stays in this browser and is never sent anywhere.
- It holds no file names (only endings such as `.pdf`), no file contents and nothing typed into a tool; anything in quotation marks is cut out.
- It keeps the last 300 lines.

What each conversion keeps and drops, and how it was tested, is explained in more technical detail in [conversions.md](conversions.md).
