# How to use Docodile

Everything runs in your browser tab. Files are never uploaded.

## The homepage

The homepage is every tool on one page. There are three ways in:

1. **Drop a file** on the big box (or anywhere on the page), or click **Choose a file**. The box turns into a list of one-click jobs for that file: the main ones first, then labelled rows such as Convert, Pages, Secure and Fix. Click one and the finished file goes to your downloads. Pointing at a job shows what you get, what is kept and what is dropped. The grid below narrows to every tool that takes that file.
2. **Search.** Click Search tools in the top bar, or press `/` or Ctrl/⌘ K on any page. "pdf to word", "merge" and "compress" all work. Enter opens the first match; the down arrow moves into the results.
3. **Browse.** Every tool is on the page, in six sections: PDF, Convert, Images, Writing and resume, Audio and video, Text and code. The links in the top bar open one section on its own. Each card starts with a small picture of what goes in and what comes out: two PDFs, an arrow and one PDF means "several files become one". Arrow keys move between tools.

The bottom of every page lists every tool by name, with About, Contact, Privacy and Help.

When a job finishes, a green card says what was saved. **Use it for another job** loads that new file straight back in, so you can, for example, convert a Word file to PDF and then add a password without downloading and re-dropping it. The same button is on the status pill at the top of the screen after any tool saves a file.

"Change file" swaps the file. "Start over" clears it.

## Finding your way around

| You want to | Go to |
| --- | --- |
| Do anything with one file | The homepage. Drop the file and pick a job |
| See everything for one kind of file | The PDF, Word, Excel, PowerPoint and Images menus in the header: that format's tools, conversions out of it and into it. "All … tools" opens the full list |
| See every format and both directions (EPUB to Word and Word to EPUB) | More in the header, then Every conversion: each format lists what it turns into and what turns into it |
| Start from a real job (a visa form, expenses, a lease) | Use cases in the header. Each card's numbered buttons open the tools in order |
| Change the colours | The round button at the top right: Auto (follows your device), Light, Dark, Terminal, Amber, Midnight, Sepia or High contrast. The choice is kept in this browser |
| Convert without a file in hand yet | Convert in the header. Pick the format you have, click the one you want, then choose the file. It converts as soon as you pick it |
| Find a tool by name | Search (`/` on the homepage, Ctrl/⌘ K anywhere) |
| Convert many files of one type | Convert (`#convert`), up to 50 files |
| Read a scan or a photo of a page | "Read text from scans" in Edit and sign PDF |

## Common jobs

**Markdown to Word or PDF.** Drop the `.md` file, click Word or PDF. Headings, nested and numbered lists, task lists, tables, code blocks, quotes, links and bold/italic all carry over. Pictures embedded in the file as data links are kept. Pictures that are web links or separate files can't be fetched from a browser tab, so a "[Picture: …]" line marks where each one was.

**Word to PDF.** Drop the `.docx`, click PDF. You get a clean, reflowed PDF: text, heading sizes and colours, lists, tables with their column widths, pictures and footnotes. It is not a page-for-page copy of Word's layout. Text boxes and floating shapes become ordinary paragraphs, and charts are left out.

**PowerPoint to PDF.** Drop the `.pptx`, click PDF. Each slide becomes one page that looks like the slide: backgrounds, pictures, shapes, tables and text in place.

**PDF to PowerPoint.** Drop the PDF, click PowerPoint. Each page becomes one slide. The text is real, editable text boxes in the same places; everything else on the page (pictures, lines, backgrounds) is one background picture.

**PDF to Word.** Drop the PDF, click Word. The text is rebuilt into headings, paragraphs, lists and tables that you can edit. A scanned PDF is read with OCR automatically, which is slower.

**LaTeX to Word or PDF, and back.** Drop a `.tex` file and pick Word, PDF, a web page or Markdown. Sections, formulas, figures and tables get the numbers LaTeX would give them, references and citations are filled in, and the commands the file defines for itself are followed, so a resume built from its own commands comes out as lines and bullets. In Word the formulas are real equations. Pictures and other files the document pulls in can't be read from one file, so a "[Picture: …]" line marks each. Going the other way, any document saves as a plain LaTeX article with its pictures beside it; it is set up for pdfLaTeX, XeLaTeX and LuaLaTeX. No TeX engine runs here: the file is read, not compiled, so package tricks and TikZ drawings don't come through.

**LaTeX editor.** Text and code › LaTeX editor. Type or paste LaTeX on the left; the right side shows the pages of the PDF you would download and redraws as you type. Start from an article, a resume, a problem set or a letter, or open a `.tex` file. The buttons above the box drop in a heading, list, table, fraction, sum, integral or matrix at the cursor. A line under the preview names any command that was not understood. Download PDF, Word or the `.tex`. The text is kept in this browser between visits.

**Write a document.** Text and code › Write a document. A page you edit by eye, for people who do not want LaTeX: Title, Heading, Bold, Bullets, Numbers, Quote, Table (with Row and Column buttons), Picture and Formula. The formula box takes calculator-style typing (`a/b`, `x^2`, `sqrt(x)`, `pi`, `<=`), the buttons, or LaTeX, and shows the result before it is placed. Open a Word, PDF, LaTeX, Markdown, web page, OpenDocument, e-book or text file to change it, and save as PDF, Word (formulas arrive as real equations), PowerPoint, LaTeX, Markdown, web page, OpenDocument or e-book. A PDF opened here is laid out again when saved, so it will not look like the original pages; the PDF editor's Edit as a document button sends a PDF here. The page is kept in this browser between visits.

**Resume and LaTeX.** The resume builder's Download as menu has LaTeX: a plain `.tex` file that compiles on its own and can go into Overleaf. Import takes a `.tex` resume too and reads it into the form like a PDF or Word file.

**PDF editor.** PDF › PDF editor, or drop a PDF and pick Edit PDF. One page holds everything: Edit text (click a framed line or paragraph and type; the paragraph re-wraps in its own width and what sits under it in that column moves down or up to fit), Add text, List (Enter starts the next point), Formula (type it like on a calculator, `a/b`, `x^2`, `sqrt(x)`, or use the buttons, or LaTeX; double-click a placed formula to change it), Table (double-click a cell to type, Tab moves on, Row and Column buttons in the bar), Picture, Sign, Pen, Highlight, Cover, Box, Circle, Line, Arrow, Tick and Cross. Drag to move, pull the corner dot to resize, Delete removes, Ctrl Z undoes. Each page has Up, Down, Turn, Blank after and Delete page, and pages from another PDF can be added at the end. Nothing in the file changes until Download PDF, and the original is never touched. Limits: changed text is set in a look-alike font (sans, serif or typewriter), not the file's own; a page that runs out of room loses its last lines (the editor says so), text does not flow on to the next page; text on a page turned in the editor can't be changed until it is saved and reopened; a scan has no text to edit until OCR has read it; the old words stay inside the file under the cover, so use Black out private info for anything secret. Up to 300 pages and 150 MB.

**Scan or photo to Word.** Open "Read text from scans" and choose the picture. "Save as Word" and "Save as Markdown" keep the headings, columns, lists and simple tables found on the page. The text box, Copy and ".txt" give plain text you can fix first.

**Photos into one PDF, Word file or deck.** Open Images to PDF, Images to Word or Images to PowerPoint. Choose several photos at once, or on a phone tap "Take a photo" for each shot, and mix both. Use the arrows to reorder, then pick what to make: one PDF (one photo per page), one Word file (one photo per page) or one PowerPoint (one photo per slide, wide or shaped like the first photo). Phone photos stored sideways come out upright, and location and camera details are removed.

**Scan paper with your phone.** Open "Scan pages with your phone" and add photos of the pages (or tap "Take a photo" on a phone). Each photo shows the page edges it found; drag a corner if it missed, or press Whole photo. The page is cut out, flattened and cleaned: shadows and lamp colour are removed and the paper comes out white. Pick Clean colour, Clean grey, Black and white or As photographed, and A4, US Letter or the page's own shape. Tick "Make the text searchable" to read the words (English) so you can search and copy them in the PDF.

**Crop, turn or watermark pictures.** Crop images, Rotate and flip images and Watermark images each show the first picture as a preview, and the same change goes on every picture you add. Crop: pick a shape (square, 4:5, 16:9, A4 and more) and drag the box or its corners. Rotate: quarter turns, mirror, and a Straighten slider that trims the empty corners. Watermark: your text in a corner, across the middle or all over, in white or black, as strong as you like.

**Text and developer tools.** Word and character count, Compare two texts (changed lines and words marked), Change letter case, Base64 (text or any file, both ways), Hash text or files (SHA-256, SHA-1, SHA-512, MD5, with a checksum check), Decode a JWT (with an HS256 signature check if you give the secret), UUIDs and ULIDs, Unix time, URL encode/decode/parse, and a regular expression tester that stops a runaway pattern after a second. Make a QR code for a link, text or Wi-Fi login (PNG or SVG), or read one from a photo or screenshot.

**Use it offline.** After your first visit the site opens with no internet, and any tool you have used once keeps working. Open "Use offline" to download every tool at once (about 40 MB), or to remove that copy. Your browser's menu can also install it as an app.

**iPhone photos (HEIC).** HEIC and HEIF photos open everywhere a photo does: convert them to JPG or PNG, put them in a PDF, shrink them or read their text. The picture reader downloads about 1.5 MB the first time.

**Developer data.** Open "JSON, YAML, XML and more" and paste, or open a file. It guesses the format, and the result updates as you type. JSON, YAML, TOML, XML and JSON Lines keep their nesting. XML attributes become `@name` keys and repeated elements become lists. CSV and TSV come in as a list of rows, with numbers typed. Any of them can become SQL inserts with a CREATE TABLE. Picking the same format on both sides tidies it. Big files work the same way in Convert.

**Preview.** On the homepage, press Preview next to a dropped file to look inside it: documents show as formatted text, PDFs as their first three pages, spreadsheets as a grid of the first 100 rows, and data files as text. After a job, Preview on the result card shows the saved file. In Convert, the preview appears by itself, first for your file and then for the result.

**More PDF page tools.** Mix fronts and backs takes two one-sided scans (fronts first, then backs) and makes one double-sided PDF; the backs are reversed by default because a scanner feeds them last page first. Remove blank pages renders each page small and drops the ones with almost no ink. Several pages per sheet, Make a booklet (print double-sided, flip on the short edge, fold) and Change page size lay pages out for printing. Add a header or footer fills in {page}, {total}, {date} and {name}. Add a letterhead puts the first page of a second PDF under every page. Fill in a PDF form lists the form's fields, and can flatten the answers. Make a PDF safe to open removes JavaScript, auto-run actions, launch and submit actions and attached files, and by default the document details.

**Tables to Excel.** Convert a PDF or Word file to Excel or CSV and every table in it becomes its own sheet, with numbers as numbers. Save the pictures from a PDF gives the original pictures (JPEGs untouched). Make a PDF black and white redraws each page in grey, so its text becomes a picture. Compare two PDFs shows the words that changed on each page; it ignores layout and pictures.

**Bookmarks and contents.** Add bookmarks and contents reads a PDF's bookmarks so you can rename, reorder, nest or remove them. If it has none, it suggests them from the headings (text set bigger than the body). Tick Add a contents page and a linked contents page goes in front, with the bookmarks moved to match. Merge PDFs adds one bookmark per file unless you untick it.

**Black out private info.** Type words or names to hide, and tick emails, phone numbers or card, account and ID numbers. Every page with a match is redrawn as a picture with black boxes, so the hidden words are gone rather than covered; pages with no match keep their text. The saved file also drops the title, author, bookmarks and form data. Scanned pages have no text to search, so run Make PDF searchable first.

**Logos and attached files.** Add a logo or stamp puts a PNG or JPG picture in one of nine spots, on every page or only the first or last, at the size and strength you pick. Attach files to a PDF tucks any files inside it (they show in the reader's attachments panel) and lists the files already inside so you can save them.

**Straighten and more formats.** Straighten crooked scans measures each page's tilt from its lines of text and turns it level (or turns every page by an angle you set). PDF to TIFF makes one multi-page TIFF (LZW, 144 dpi) for fax and archive systems. PDF to CBZ makes a comic book file, and CBZ to PDF turns one back into a PDF, pages in name order.

**Size limits, favicons and audio.** Compress images has an Aim for under box: type the limit a form gives you (in KB) and each photo is saved as the best-quality JPG (or WebP) that fits, made smaller only if it has to be; if it still can't fit, it says how close it got. Make a favicon set takes one logo (SVG is sharpest) and saves a ZIP with favicon.ico (16, 32 and 48 px), the PNG sizes phones and browsers ask for, an iPhone icon on the background colour you pick, a site.webmanifest and the HTML to paste into your page. Cut audio shows the sound as a wave: drag its two edges or type the times, play just that part, add a 1 or 3 second fade, and save as the original format or MP3, M4A, WAV, OGG or FLAC. Video files work too; only their sound is kept.

**Limits, so a huge job can't freeze the tab.** Photos to PDF takes up to 500 photos; when the pile is too big to keep at full size it shrinks them (Photo size: Best fit) and says so. Merge takes up to 200 PDFs. Archives that would unpack to more than 1 GB are refused before unpacking. Empty files get a plain message instead of an empty result.

**More files open now.** The converter reads RTF, TIFF (every page of a scanned TIFF becomes a PDF page) and ICO. Spreadsheets whose formulas were saved without results (common in files made by scripts) have simple sums worked out. Extract pictures now works on PDFs that store pictures as palettes, 1-bit scans or wrapped data.

**More PDF tools.** Stamp a PDF adds a boxed APPROVED, PAID, DRAFT or your own words, with today's date if you tick it. Split a PDF has a How menu: pick pages, each range its own file, every few pages, by file size (for email limits), at each bookmark, or odd and even pages. Cut pages in half turns scanned book spreads into single pages. Dark mode PDF makes white pages dark for night reading (pages become pictures).

**Tailor a resume.** In Resume, the Tailor tab takes a pasted job ad and lists changes: skills the ad asks for that you may have (it asks before adding any), wording that matches the ad, the order of bullets and skills, and what to trim on a second page. Accept or skip each one; Undo all puts the resume back. It never invents experience.

**More text and developer helpers.** Tidy and check JSON (it points to the exact mistake), Tidy SQL, Make a strong password, Colour converter, Explain a cron line, File permission calculator, Binary/hex/decimal, KB/MB/GB converter, Lorem ipsum and HTML entity encoder.

**Wiping sound and video.** The Metadata wiper also takes MP3, M4A, FLAC and WAV files and MP4 or MOV videos. It removes tags (title, artist, comments, cover picture), the date, the camera or app name and, for phone videos, where the clip was filmed. Sound and picture aren't re-encoded, so quality is identical, and a video up to 4 GB is fine. Ogg and Opus files aren't supported yet.

**Barcodes and picture layouts.** Make a barcode takes text or a product number and saves Code 128, EAN-13, UPC-A, EAN-8 or Code 39 as PNG or SVG. For shop barcodes you can leave the last digit off and it is worked out for you. Join pictures into one puts up to 30 pictures side by side, one under another or in a grid, with an optional coloured gap. Cut a picture into tiles makes equal pieces for a grid or wide post, or page-sized pieces from a long screenshot, saved together in a ZIP.

**Audio and photo extras.** Join audio files plays up to 50 files one after another as one MP3, WAV or other format, in the order you set, with an optional gap. Make audio louder or quieter changes the volume by a set amount or evens it out to a normal level. Black and white and other looks changes a photo's colours, with brightness, contrast and colour sliders. Add a border or round the corners frames a photo or cuts it to a circle for a profile picture (save as PNG to keep the corners see-through).

**Resume.** Open Resume in the top bar. Pick a look first ("Like my file" keeps an imported PDF's columns, typeface, colour and section order as closely as our looks allow), then import a PDF, Word, text or JSON Resume file, or LinkedIn's data-export ZIP (Settings › Data privacy › Get a copy of your data), start from scratch, or edit the example; an imported resume lands in the look you picked. Content is a form for each section, with each bullet point on its own row (Enter starts the next one; arrows move it; ● switches a bullet off for this version only). Under each bullet a short note says what could be better (a weak start, no number, present tense for a past job) and which verbs to try. B, I and Link (or Ctrl+B, Ctrl+I, Ctrl+K) add bold, italics and links. The preview on the right redraws as you type, and clicking a line in it opens that entry in the form. Design switches between twelve templates without retyping (Big Tech is the one-page FAANG-style format, New grad puts education and projects first, Harvard is the careers-office classic, and Sidebar and Banner are two-column, so use them for people rather than upload portals), and sets font, size, margins, line spacing, heading capitals, page numbers and the language of headings and dates. Check gives a score out of 100 with numbered issues, pinned on the preview at the same numbers; Show me opens the field, and Ignore keeps an issue out of the score. Serious gaps (no name, no email) cap the score until they're fixed, and tips never count against it. Paste a job ad to see how well you match it: skills and soft skills are counted apart, pay and perks text is skipped, × hides a term that isn't true for you, and clicking a term highlights where your resume says it. Save a copy for this job keeps the tailored version apart from your main one. Jobs keeps the jobs you're going for, their stage and the copy you sent. Cover letter reuses your header. Download PDF, or Word, JSON, Markdown and text from More. Everything stays in this browser, saved between visits, and Start over deletes it.

**Humanize.** Drop a document and click Humanize. Word, PowerPoint and Excel files come back as the same file with the wording cleaned.

## When something looks wrong

- **"Too large when unpacked."** Office files are limited to 60 MB, and 200 MB once unpacked.
- **A PDF made from Word looks different from Word.** That is expected: see "Word to PDF" above. For an exact copy, print to PDF from Word itself.
- **Odd characters in a PDF.** Emoji, Chinese, Japanese, Korean, Arabic and similar scripts are drawn as small pictures, so they show but can't be selected as text.
- **OCR got words wrong.** It reads English print. Photos taken at an angle, handwriting and low-resolution scans do poorly.

What each conversion keeps and drops, and how it was tested, is in [conversions.md](conversions.md).
