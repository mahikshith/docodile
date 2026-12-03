# Design

1 November 2026. Replaces the tool-directory design from 18 October.

## Why it changed

The old homepage was 13 identical tiles under a generic tagline, with "AI" in nearly every label. The main job, pasting a draft and fixing it, took a click to reach, and a third of the tiles were placeholders. See [the copy audit](../research/copy-audit.md).

## Layout (December 2026: tool grid)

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

## Look

Warm paper background, near-black ink, and a lime accent used for highlights, the primary job button. Big rounded corners (24–28 px on panels, pill buttons). Headings in Bricolage Grotesque, body in the system sans-serif. Dark mode swaps the primary button to lime.
