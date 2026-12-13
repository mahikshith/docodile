# Design

1 November 2026, revised 13 December 2026 (landing page, Tools panel, palette search, tokens, orb buttons, new logo). Replaces the tool-directory design from 18 October.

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
- **After a drop** the drop zone lists the one-click jobs for that file (`actions.js`): the main jobs as buttons, then labelled rows (Convert, Pages, Secure, Fix). The grid below narrows to every tool that takes the file. A result card says what was saved and offers "Use it for another job", which loads the saved file back in.
- **Section pages.** `#pdf`, `#files`, `#images`, `#writing`, `#audio` and `#text` are the homepage showing one section. `#word`, `#excel`, `#powerpoint`, `#archive`, `#data`, `#humanize` and `#resumes` still narrow it, so old links work.
- **Footer** (`site-nav.js`). About, Contact, every tool and conversion by name under its group, then Use cases, Every conversion, Use it offline, Privacy, Help and the source.
- **Colours.** A cool grey page, white cards, near-black ink and black primary buttons; green is the brand accent. Dark mode keeps the same roles.
- **One conversion.** A page for a single conversion (PDF to PowerPoint) shows only a drop zone, what you get, and one button to convert to something else, which opens the full picker.
- **Convert.** Formats on the left, the formats it can become as plain buttons in the middle, notes and results on the right. If you click a target first, the picker opens and the conversion runs as soon as the file arrives.
- **Editor.** Draft and result side by side, so the page fits a laptop screen without scrolling.
- **Tool pages.** A back button to the tool's section, the in-and-out picture, the title, one line, then the tool. The column beside it (`aside.js`) lists at most three things: what people usually do next, or three neighbours when there is no usual next step. Each is one row with its picture.
- **Phone.** One column; the grid becomes two compact columns of pictures and names; the section links scroll sideways. In the footer each group of tools is a row that opens when tapped, so the footer is not a second copy of the page.
- **Keyboard.** `/` or Ctrl/⌘ K opens search, arrows move between tools, Enter opens one, every control is reachable with Tab.

## One-click Humanize

A document gets two writing jobs, never more:

- **Humanize** does everything in one pass: filler, stock AI phrases ("delve into", "it is important to note"), chatbot openers and sign-offs, Markdown bold, hidden characters and smart punctuation. Word, PowerPoint and Excel come back as the same file with every style, table and run kept. PDF, HTML, ODT and EPUB come back as a Word file, and the status pill says why. A one-line summary says what changed ("Fixed 13 AI phrases, 2 hidden characters").
- **Edit** opens the text editor already humanized, where every change can be kept or undone.

Quotes, numbers, URLs and code are never touched.

## Jobs and results

Beside the job list, a card says what the highlighted job gives you, what it keeps and what it drops. Quick jobs download straight away and report in a status pill at the top of the screen, which also offers "Use it for another job". Anything that needs one more choice (sign, organize pages, protect) opens its tool with the file already loaded.

## Look (November 2026, superseded)

Warm paper background, near-black ink, and a lime accent used for highlights, the primary job button. Big rounded corners (24–28 px on panels, pill buttons). Headings in Bricolage Grotesque, body in the system sans-serif. Dark mode swaps the primary button to lime.
