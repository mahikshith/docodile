# Design

1 November 2026, revised 13 December 2026 (landing page, Tools panel, palette search, tokens, orb buttons, new logo; then every tool page on the stage's rules). Replaces the tool-directory design from 18 October.

## Why it changed

The old homepage was 13 identical tiles under a generic tagline, with "AI" in nearly every label. The main job, pasting a draft and fixing it, took a click to reach, and a third of the tiles were placeholders. See [the copy audit](../research/copy-audit.md).

## Layout (13 December 2026: landing page and Tools panel)

The one-grid homepage (below) answered "where is the tool" but not "can I trust this". A first-time visitor saw 165 cards and no reason to believe the privacy claim. The redesign keeps drop-first and the six sections, and gives the homepage one job: earn trust in a few seconds, then get out of the way.

- **Top bar.** Logo, Tools, Convert, Use cases, Security, a search field reading "Search N tools" with its Ctrl K hint, and the theme button. Tools opens a panel: the six sections plus two shortcuts (Scan and read text, Invoices), each with five picks and "All N … tools", and "See every tool" at the foot. Shortcuts only link; each tool still has one home section. Esc or a click outside closes it and focus goes back to the button. On a phone the menu button opens the same panel as a full-screen sheet, replacing the sideways strip of links.
- **Homepage** (`landing.js`, `hubs.js`). Hero: the promise ("The file toolkit that can't see your files."), one line, a search field that opens the palette, six popular chips, and the drop card beside it. The drop card shows a small DOC-to-PDF demo made of the file badges (still when reduced motion is on). Dropping a file turns the card into its job list and hides everything below, as before. Then: a fact strip (0 files uploaded, 0 accounts or cookies, N tools, Offline); eight popular tools, picked by hand because the site does not track use; category tiles; how it works in three steps; the trust band; For organisations; six real jobs from Use cases; questions as `<details>`; a closing drop; the footer.
- **Trust band.** Three verify-it-yourself steps (offline, Network panel, the security rule quoted from the page's own CSP) beside a live panel, "This page since you opened it": requests made, other servers contacted, cookies set and the hosts, read from the browser's Resource Timing list while the band is on screen. It reports what the browser saw, not a claim. The one exception (citation look-ups) is stated under it.
- **All tools** (`#all`, `pages.js`). Every tool once, as compact rows (picture, name, first sentence) under its section and group. A filter narrows as you type and says how many are shown; section chips jump to anchors. `#all?q=pdf` opens it filtered.
- **Search palette** (`menu.js`, `search.js`). Centred, one column, up to eight results, key hints at the foot. Empty: Recent (last three tools, kept in this browser only), Popular and the categories. Matching takes any word in any order, drops filler ("how do I", "a", "my", "online", "free"), tolerates one typo in words of four letters or more, knows everyday synonyms (shrink → compress, iPhone photo → HEIC, combine → merge) and uses hand-set weights for the common jobs. With a weak or no match it shows the closest tools or the popular ones and a "Browse all N tools" line: never a dead end.
- **Real pages.** Security (what the site knows and doesn't, how to check it yourself, what we don't have, the CSP quoted, a block for IT and security teams, contact through GitHub issues), Privacy and Help replace the old pop-up dialogs. An unknown address shows a not-found page with search and the popular tools.
- **Footer.** Four compact columns (Tools, Popular, Trust, Help) under the logo and one line, instead of every tool by name.
- **Phone.** One column. The hero says "Start with a file" with Choose a file and Take a photo; category tiles become single rows; three use cases instead of six; the palette is full screen.

## Look (13 December 2026)

- **Tokens** at the top of `styles.css`: colour for Light, Dark and High contrast; a seven-step type scale (56 display, 36 title, 26 heading, 18 sub/lead, 16 body, 14 small, plus 12 micro kept only for key hints and tags); 4-pixel spacing steps; radii 8, 14, 24 and pill; two shadows (rest, raised); motion 120 ms and 200 ms on one easing. Faint text is #6b7180 so it passes contrast on the page grey.
- **Type.** Inter (variable, self-hosted) for everything; Bricolage Grotesque at about 680 for the wordmark, the hero and page and section titles.
- **Buttons.** Primary and secondary actions are full pills with an orb finish: a soft radial highlight at the top left and gentle inner and outer shadows. Pressed, the orb sinks (inner shadow, 120 ms). Icon-only buttons are circles. Choice chips are flat pills with a thin border and no sheen, so a choice never looks like an action. High contrast drops the sheen and uses solid black and white.
- **Cards** lift slightly on hover and show an arrow; descriptions are 14 px.
- **File badges** are pale on grids, solid only in the hero, the tool header and file rows, so colour points at the thing you are working on.
- **Logo** (`mark.svg`). A sheet of paper lying on its side becomes a crocodile head: the folded corner is the snout, a bump on top is the eye, a zig-zag is the mouth. White on a green tile; the one-colour `docodile` symbol in the sprite uses `currentColor`. It reads at 16 px (tile, eye and mouth survive) and pairs with the Bricolage wordmark. `icon-192.png`, `icon-512.png`, `icon-maskable.png` and `apple-touch-icon.png` are rendered from it.
- **Themes.** Auto, Light, Dark, High contrast. Terminal, Amber, Midnight and Sepia were retired; a stored old choice falls back to Auto.
- No stock images, gradient blobs or glass. The only motion is the drop-card demo and small hover and press feedback, all off under reduced motion.

## Layout (December 2026: tool grid, superseded on the homepage)


The dial is gone (2 December 2026). Users said the round carousel was confusing, and every tool site people like (iLovePDF, PDF24) uses a plain grid with search. The idea the dial carried, drop first and then pick, stays.

- **One set of sections, three places** (3 December 2026). Users found the page cluttered: ten top-bar items, a search box, a drop zone, a formats strip, filter pills and a Popular row all above the tools. Now six sections (`SECTIONS` in `catalog.js`: PDF, Convert, Images, Writing and resume, Audio and video, Text and code) drive the top bar, the homepage and the footer, and everything that repeated them is gone.
- **Header.** The name, the six section links, one search (Ctrl/⌘ K or `/`) and the theme switch. No drop-downs.
- **Homepage** (`hubs.js`). One headline, one line, one big drop zone, then the three promises: Fast, Private, Secure. Below that every tool, once, under its section, with nothing folded away.
- **In-and-out pictures** (`flow.js`). Each card starts with small coloured files and an arrow: two PDFs, an arrow, one PDF for Merge; a big PDF, an arrow, a small PDF for Compress. A tool that changes a file in place shows the file with the tool's icon on its corner. The colours follow the kind of file (PDF red, Word blue, Excel green, slides orange, images purple, sound amber, video pink, archives brown). The tool's own page repeats the picture above its title.
- **Cards.** Picture, name, one line. Plain "X to Y" conversions skip the line. No hover lift, no tints: the coloured files are the only colour.
- **After a drop** (`hubs.js`, `rankJobs` in `actions.js`) the file shows as one row (picture, name, size, Change file), then the four jobs people most likely want for that kind of file as large cards (a PDF: Compress, Convert to Word, Edit the text, Sign; a photo: Convert, Compress, Resize, Read the text), the first one primary. Below them, "More you can do (N)" lists every other job once, as compact rows grouped Convert, Pages, Edit and write, Shrink and resize, Protect, Fix. Each job's hint says what it is for, never repeats its label. The result appears in the same card (see Done below).
- **Section pages.** `#pdf`, `#files`, `#images`, `#writing`, `#audio` and `#text` are the homepage showing one section. `#word`, `#excel`, `#powerpoint`, `#archive`, `#data`, `#humanize` and `#resumes` still narrow it, so old links work.
- **Footer** (`site-nav.js`). About, Contact, every tool and conversion by name under its group, then Use cases, Every conversion, Use it offline, Privacy, Help and the source.
- **Colours.** A cool grey page, white cards, near-black ink and black primary buttons; green is the brand accent. Dark mode keeps the same roles.
- **One conversion** (`convert-ui.js`). The title is a sentence with two format chips, "Convert [Word] to [PDF]", with a swap button (when the reverse route exists) and "Change format". Under it a three-step strip (Add your Word file, Converting, Save your PDF) lights up as the job moves. Then the stage. The side panel says what you get in one line each (You get, Keeps, Drops) with "More detail" for the full notes.
- **Convert.** One sentence: "Convert [your file] to [format]". The drop zone comes first and is the largest thing on the page; under it "No file yet? Pick a format" with eight common formats and "All N formats", a grouped list with a filter. Once a file is in, step 1 shrinks to one row and step 2 shows what it can become as cards (badge, name, one line on why): the most used ones first and larger, the rest below. Hovering or focusing a card fills the side panel with its Keeps and Drops; on touch the card shows that line itself. Clicking a card runs it. If a format is picked first, the page waits for the file and runs on arrival. Every route stays reachable from "All N formats" and the Every conversion page.
- **Editor.** Draft and result side by side, so the page fits a laptop screen without scrolling.
- **Tool pages.** A compact header no taller than 120 px: a small back button, a 40 px in-and-out picture and the title on one line, then one line of description. Everything sits in one container with one left edge. Below it the stage (next section). The column beside it (`aside.js`) shows What you get (You get, Keeps, Drops from `notes.js`, trimmed to one line each with "More detail"), Often next (at most three rows with pictures) and "Runs on this device. Nothing is uploaded."
- **Phone.** One column; the grid becomes two compact columns of pictures and names; the section links scroll sideways. In the footer each group of tools is a row that opens when tapped, so the footer is not a second copy of the page.
- **Keyboard.** `/` or Ctrl/⌘ K opens search, arrows move between tools, Enter opens one, every control is reachable with Tab.

## The stage

Every PDF tool, the image tools, Convert, every one-route conversion and the homepage drop card use one card with five states (`stage.js`, `createStage`; the state is `data-stage` on the panel):

- **Empty.** A large drop zone (at least 280 px tall, turns green while a file is over it) with one button to choose a file and the limit in small print.
- **Loaded.** The file rows (picture, name, size, Remove; up and down arrows where order matters, plus Add more). Tools with settings show them here with sensible defaults and a primary button that names the action ("Compress PDF", "Split PDF"). Settings with two to four choices are segmented buttons, not drop-downs (`segmentSelects`). Tools with no settings skip this state and run as soon as the file arrives.
- **Working.** One line saying what is happening, a progress bar when the step count is known, and Cancel, which drops the result.
- **Done.** A tick, "Saved <name> to your downloads", one line on what changed ("2.1 MB → 640 KB, 70% smaller"), a preview where one makes sense, Save again, Change settings (tools with settings), Start over, and "Do more with this file": up to three next jobs that load the result straight in (never the same job again, never a round trip back to the input format), plus "See every job for this file".
- **Error.** What went wrong in plain words, one tip, Try again and Start over.

Results never appear in a dark toast over the top bar. The small status pill (`island.js`) now sits at the bottom centre and is only used where the page itself does not show the result (tools not yet on the stage); a page claims the result by cancelling the `whitewash:progress`, `whitewash:done` or `whitewash:fail` event. `island.toast(title)` is for one-word confirmations such as Copied.

## Tools outside the stage (13 December 2026)

The other tool pages now look and behave like the stage, so a person who has used one tool knows them all:

- **Same drop zone.** OCR (now on `createStage`), the metadata wiper, archives, Scan pages, image edits, Office tools and the dev-view file tools (Cut, Join and Volume for audio, Join and Split pictures, Invoices to Excel, favicon, Read a QR code) open with the dashed drop zone: an icon, one large button, "or drop it here" and one line on what fits. Script-built pages get it from `dropCard(button, limit)` in `stage.js`; once a file is in, `card.compact(true, 'Choose another')` shrinks it to one quiet row (`.file-drop.compact`), and the markup-built pages shrink theirs by `:has()` when their result shows. The work and the result sit where the file went in.
- **Try with a sample file.** Merge, Compress, Split, Word to PDF, PDF to Word, Convert, Compress and Resize images and OCR offer a small file made for the site (`dist/samples/`: a two-page PDF with a drawn picture, a second one-page PDF, a short Word file, a drawn landscape JPG and a page of typed notes as a PNG; no author, producer or date inside, each under 50 KB). `sampleButton(kind, onFiles)` fetches it and hands it to the same function a dropped file goes to.
- **One primary action.** Paste-and-edit and file tools keep one dark pill that names the action, with other outputs as small secondary buttons beside or under it.
- **Phone.** The primary button of a tool page sits in a pill fixed to the bottom of the screen (`.bottom-action > .primary:first-child`, `.bottom-primary`, and the stage's run bar), and the page leaves room for it. Touch targets are at least 44 px. Toolbars wrap; none scroll sideways. The side panel sits below the stage. The converter's format list is a full-screen sheet.
- **Motion.** Each new state (Loaded, an output, a compacted drop zone and what follows it) fades in with a 4 px rise over 200 ms; the Done tick draws itself after the circle pops; cards lift 2 px on hover. All of it is off under reduced motion.

Pages with their own layout, tidied to the same rules:

- **PDF editor** (`pdf-edit-ui.js`). Before a file: the drop zone. With a file the page goes full width under a slim bar: file badge, name and page count, Undo and Redo, zoom, and Download PDF on the right. A second fixed-height row holds the settings of the selected thing (or a hint), so nothing jumps while you drag. A left rail lists the tools as icon-and-word buttons in labelled groups: Text (Edit text, Add text, List, Table, Formula), Insert (Picture, Sign), Draw (Pen, Highlight, Cover), Shapes (Box, Circle, Line, Arrow), Marks (Tick, Cross), and File (Add pages, Edit as a document, Open another PDF). Each page has its own bar: Up, Down, Turn, Blank after, Delete page. On a phone the rail becomes a bottom bar of the groups; each opens a sheet of large tiles, and the page bars show icons only.
- **Invoice, quote and receipt** (`invoice-ui.js`). The form header holds New, Next invoice, Open and Show an example. The side column holds the preview and one Download PDF, then under a divider Excel, E-invoice, Email it and Save to reopen later, then Repeat. Back buttons go to the Invoices page (`#invoices`, the "Invoices and receipts" group in Convert, `back` in `catalog.js`).
- **Citation generator** (`cite-ui.js`). Look it up (DOI, ISBN or title) first and large, then Style and Source type, then Title, then the people, then the rest. The preview sits on the right with Add to list as the full-width primary under it.
- **Write** (`write-ui.js`). Open a file and Start again as small buttons; one toolbar in labelled groups (history, kind of text, style, lists, insert); the table buttons appear only while the cursor is in a table; Download PDF, then "Or save as" small buttons.
- **Resume builder.** Unchanged layout; on a phone Download PDF is the bottom pill.

**Often next** (`asideLinks` in `aside.js`) is a hand-set map for the common tools (Word to PDF leads to Compress, Merge, Sign; PDF to Word to Compress and Word to PDF), then tools that take what this one makes, then the use-case steps; at most three.

**Shelf names.** The six sections stay. Inside them, Writing and resume has a "Writing tools" group (Write, Citation generator, Citation checker, LaTeX), so citations no longer sit under "Resume and cover letter", and Convert has "Invoices and receipts" with its own page.

## One-click Humanize

A document gets two writing jobs, never more:

- **Humanize** does everything in one pass: filler, stock AI phrases ("delve into", "it is important to note"), chatbot openers and sign-offs, Markdown bold, hidden characters and smart punctuation. Word, PowerPoint and Excel come back as the same file with every style, table and run kept. PDF, HTML, ODT and EPUB come back as a Word file, and the result says why. A one-line summary says what changed ("Fixed 13 AI phrases, 2 hidden characters").
- **Edit** opens the text editor already humanized, where every change can be kept or undone.

Quotes, numbers, URLs and code are never touched.

## Jobs and results

Beside the job list, a card says what the highlighted job gives you, what it keeps and what it drops. Quick jobs download straight away and show the Done card in place, with "Do more with this file". Anything that needs one more choice (sign, organize pages, protect) opens its tool with the file already loaded.

## Look (November 2026, superseded)

Warm paper background, near-black ink, and a lime accent used for highlights, the primary job button. Big rounded corners (24–28 px on panels, pill buttons). Headings in Bricolage Grotesque, body in the system sans-serif. Dark mode swaps the primary button to lime.
