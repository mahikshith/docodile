# How to use Whitewash

Everything runs in your browser tab. Files are never uploaded.

## The homepage

The homepage is every tool on one page. There are three ways in:

1. **Drop a file** on the big box (or anywhere on the page), or click **Choose a file**. The box turns into a list of one-click jobs for that file: the main ones first, then labelled rows such as Convert, Pages, Secure and Fix. Click one and the finished file goes to your downloads. Pointing at a job shows what you get, what is kept and what is dropped. The grid below narrows to every tool that takes that file.
2. **Search.** Type in the search box (press `/` to jump to it, or Ctrl/⌘ K from any page). "pdf to word", "merge" and "compress" all work. Enter opens the first match; the down arrow moves into the results.
3. **Browse.** Tools are grouped by job: Humanize and write, Convert to PDF, Convert from PDF, Organize PDF, Edit and sign PDF, Protect and privacy, Compress and repair, Images, Documents and data, Audio and video, Archives. The pills above the grid (PDF, Word, Excel…) show only the tools for that kind of file. Arrow keys move between tools.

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

**Scan or photo to Word.** Open "Read text from scans" and choose the picture. "Save as Word" and "Save as Markdown" keep the headings, columns, lists and simple tables found on the page. The text box, Copy and ".txt" give plain text you can fix first.

**Photos into one PDF, Word file or deck.** Open Images to PDF, Images to Word or Images to PowerPoint. Choose several photos at once, or on a phone tap "Take a photo" for each shot, and mix both. Use the arrows to reorder, then pick what to make: one PDF (one photo per page), one Word file (one photo per page) or one PowerPoint (one photo per slide, wide or shaped like the first photo). Phone photos stored sideways come out upright, and location and camera details are removed.

**Developer data.** Open "JSON, YAML, XML and more" and paste, or open a file. It guesses the format, and the result updates as you type. JSON, YAML, TOML, XML and JSON Lines keep their nesting. XML attributes become `@name` keys and repeated elements become lists. CSV and TSV come in as a list of rows, with numbers typed. Any of them can become SQL inserts with a CREATE TABLE. Picking the same format on both sides tidies it. Big files work the same way in Convert.

**Preview.** On the homepage, press Preview next to a dropped file to look inside it: documents show as formatted text, PDFs as their first three pages, spreadsheets as a grid of the first 100 rows, and data files as text. After a job, Preview on the result card shows the saved file. In Convert, the preview appears by itself, first for your file and then for the result.

**Resume.** Open Resume in the top bar. Pick a look first, then import a PDF, Word, text or JSON Resume file, start from scratch, or edit the example; an imported resume lands in the look you picked. Content is a form for each section, with each bullet point on its own row (Enter starts the next one; arrows move it). The preview on the right redraws as you type. Design switches between twelve templates without retyping: Big Tech is the one-page FAANG-style format (company and dates on one line, role below), New grad is the same with education and projects first, Harvard is the careers-office classic, and Sidebar and Banner are two-column, so use them for people rather than upload portals. ATS check shows what hiring software reads and which words from a pasted job ad are missing, and Cover letter reuses your header. Download PDF, or Word, JSON, Markdown and text from More. Everything stays in this browser, saved between visits, and Start over deletes it.

**Humanize.** Drop a document and click Humanize. Word, PowerPoint and Excel files come back as the same file with the wording cleaned.

## When something looks wrong

- **"Too large when unpacked."** Office files are limited to 60 MB, and 200 MB once unpacked.
- **A PDF made from Word looks different from Word.** That is expected: see "Word to PDF" above. For an exact copy, print to PDF from Word itself.
- **Odd characters in a PDF.** Emoji, Chinese, Japanese, Korean, Arabic and similar scripts are drawn as small pictures, so they show but can't be selected as text.
- **OCR got words wrong.** It reads English print. Photos taken at an angle, handwriting and low-resolution scans do poorly.

What each conversion keeps and drops, and how it was tested, is in [conversions.md](conversions.md).
