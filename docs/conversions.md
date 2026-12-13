# How the conversions work

12 November 2026, updated 11 December 2026 (formulas, PDF page reading). Written after the conversion rewrite. For the block format itself see [conversion-model.md](conversion-model.md); for the projects this was learned from see [the teardown](../research/conversion-teardown.md).

## Two kinds of conversion

**Flowing documents** (Markdown, Word, HTML, ODT, EPUB, RTF, text, and PDF as a target) go through one block list: a reader turns the source into headings, paragraphs, list items, tables, pictures and so on, and a writer produces the target from that list. Any reader works with any writer, so a fix to one reader improves every route out of that format.

**Page pictures** (slides and PDF pages) can't be reflowed without wrecking them, so two routes work on positions instead:

- PowerPoint to PDF draws every slide onto a PDF page.
- PDF to PowerPoint puts each page on a slide as editable text boxes over a background picture.

## Where the code is

| File | Job |
| --- | --- |
| `convert.js` | Formats, routes, `convertFile`. The only place that decides which reader and writer run |
| `conv-doc.js` | Markdown, HTML, text, table, ODT and EPUB readers; text, Markdown, HTML, ODT, RTF and EPUB writers |
| `docx-read.js` / `docx-write.js` | Word reader and writer |
| `pdf-write.js` | Block list to PDF: layout, tables, code, links |
| `font-trim.js` | Shrinks the embedded fonts to the glyphs used |
| `pdf-extract.js` | PDF to positioned lines, then to blocks (columns, headings, lists, tables) |
| `pptx-read.js` | Slides to blocks (for PowerPoint to Word, Markdown, text) |
| `pptx-render.js` | Slides to PDF pages |
| `pptx-write.js` | Blocks or positioned items to a .pptx |
| `pdf-to-pptx.js` | PDF pages to slides |
| `conv-ocr.js` | Tesseract output to blocks, and the searchable PDF |
| `conv-data.js` | Spreadsheets, CSV, JSON |
| `conv-struct.js` | JSON, YAML, TOML, XML, JSON Lines and SQL inserts, nesting kept (vendored `yaml`, `smol-toml`) |
| `office-zip.js` | The ZIP reader and writer every Office format uses |
| `math.js` | Formulas: Word equations (OMML) to MathML and back, MathML to LaTeX, and a plain reading |
| `math-draw.js` | Draws a formula as a picture with MathJax (vendored), and gets every formula ready for the format being written |

## What each route keeps

| Route | Keeps | Does not keep |
| --- | --- | --- |
| Markdown to Word / PDF / ODT / HTML | Heading levels, nested bullet and numbered lists (real Word numbering), task lists, tables with alignment, code blocks with indentation, quotes and nested quotes, links, bold, italic, strikethrough, inline code, rules, embedded pictures | Pictures that are web links or separate files (a caption line stays) |
| Word to PDF | Text, heading sizes and colours, bold/italic/underline/colour, lists with their numbers, tables with column widths, merged cells and column alignment, pictures (also those inside table cells and small ones inside a line), footnotes, page breaks, justified and centred text, **equations** (drawn with MathJax), the page size and margins, and the body font when it is Calibri, Cambria, Times or Arial (set in Carlito, Caladea and Liberation, which have the same letter widths) | Page-for-page layout, columns, headers and footers, text boxes in place (their text becomes paragraphs), charts, shapes. Near-white text is shown dark so it stays readable |
| Word to Markdown / HTML / EPUB | As above. Equations become LaTeX in Markdown (`$…$`, `$$…$$`) and MathML in HTML and e-books | As above |
| Markdown / HTML to Word | LaTeX between dollar signs and MathML become real Word equations that can be edited | LaTeX commands MathJax doesn't know |
| Word to Markdown / HTML / ODT / EPUB / RTF | The same content as above, in that format's terms | As above |
| PowerPoint to PDF | Slide size, backgrounds, theme colours and font sizes, master and layout shapes, pictures with cropping, about 40 preset shapes plus custom shapes, gradients, lines and arrows, tables, bullets and numbering, text fitting, rotation | Charts (a labelled box), SmartArt without its fallback picture, WordArt warping, shadows and glows, embedded fonts (Noto Sans is used), clickable links |
| PowerPoint to Word / Markdown / text | Slide titles as headings, bullets with levels, tables, pictures, speaker notes as quotes | Positions and design |
| PDF to PowerPoint | Every page as a slide of the same shape; text as editable boxes with size, colour, bold and italic; everything else as a background picture with the text removed from it | Editable shapes and tables, justified spacing, fonts (not embedded), links |
| PDF to Word | Reading order, headings by size, paragraphs (justified ones stay justified), lists, simple tables, bold and italic, raised and lowered text, pictures in their place. The page size and margins, two- and three-column text as Word columns, margin notes as frames in the margin, a page break after a page that ends early. **Formulas set on their own lines, formulas standing in a sentence that can't be typed (small matrices, glyphs with no letter behind them) and drawn figures are cut out of the page at 216 dpi and placed as pictures** | Editable formulas (they are pictures), complex or tightly packed tables, links, running headers. Fonts are swapped for the nearest Word font. Scanned pages are read with OCR |
| PDF to Markdown / HTML / text | The same reading, without the page set-up | As above |
| Markdown / Word / HTML to PowerPoint | A slide per heading, bullets, tables, pictures, code | Design: the slides are plain |
| Scan or photo to Word / Markdown | Reading order across columns, headings, paragraphs, lists, ruled and simple borderless tables | Bold and italic, pictures, tables with merged or multi-line cells, handwriting, languages other than English |
| Spreadsheet routes | Cell values, sheets, header row | Formatting, charts, formulas (their last value is used) |
| Developer data routes | Nesting, keys, numbers and booleans; XML attributes as `@name`, repeated elements as lists | YAML comments and anchors (expanded); TOML has no null, so empty values are dropped |

Nothing written by the site carries a producer, author or date.

## Things that are easy to get wrong

- **Fonts in PDFs.** pdf-lib's own subsetting drops letters in most viewers. Fonts are embedded whole and then trimmed by `font-trim.js`, which empties unused glyph outlines but keeps glyph numbers. Never turn `subset: true` back on.
- **Characters Noto Sans lacks** (emoji, CJK, Arabic, Indic, Thai) are drawn by the browser into small pictures and placed inline. A character the font has but can't shape counts as missing.
- **Office ZIP files.** Microsoft Office sets compression-option flag bits that python-made fixtures don't. The reader accepts them; a test fixture made by a library is not proof a real file opens.
- **Placeholders in slides** inherit from the layout, then the master, then the master's text styles. The deck-wide default text style applies to plain text boxes only.
- **Unwrapped slide text** (`wrap="none"`) is still aligned inside its box.
- **PDF to PowerPoint text removal** relies on a private pdf.js method (`_renderPageChunk`, pdf.js 4.10.38). If it disappears after an upgrade the slides fall back to a full picture with no text boxes. Re-check after any pdf.js update.
- **OCR** uses automatic page segmentation and rebuilds reading order from line positions; Tesseract's own block order is wrong on multi-column pages.
- **OCR reads each page up a ladder** (`recognize` in `conv-ocr.js`, pixel work in `scan.js`), and only as far as the page needs: (1) the picture is got ready: a sheet lying on a desk is cut out and flattened (`findPage`, only when `sheetStandsOut`), a dark page is turned light, shadows are evened out (`clean`), a tilt of up to 20° is levelled (`textBands`); (2) it is read; small print, or a poor reading of middling print, is read again enlarged; (3) a reading that is still weak, or lines that run down the page, gets the other three ways up tried on a small copy; (4) a page with cells side by side is read a second way (Tesseract mode 4) that keeps table rows whole. At every rung the reading with more trusted letters (`strength`) is kept, so a rung can't make a page worse, only slower. Word boxes are in the pixels of the straightened picture.
- **The searchable PDF is ours**, not Tesseract's (`pagePdf`): the straightened page in its own colours as a JPEG, with each word written over itself in text render mode 3 and squeezed (`Tz`) to its width. Tesseract's PDF would show the cleaned grey picture the reader works on.

## How a PDF page is read (11 December 2026)

`readLayout` in `pdf-extract.js` looks at each page before any text is copied out, and picks a way to carry each part across:

1. **Drawn figures** (`findFigures`). Painted paths from the page's operator list are grouped by nearness. A group with three or more real shapes (not straight rules, not plain boxes), or six or more small filled cells with next to no text in them, is a figure. Its labels (lines inside it, short lines just outside, and the words of a longer line that only pass through) go with it, and the whole box becomes one picture. A group holding several full lines of prose is a decorated text box, not a figure; rules alone are a table.
2. **The main column.** The right edge most long lines share, and the left edge of those lines. A page with too little text borrows the column width of the pages before it.
3. **Margin notes.** Spans wholly outside the column after a clear gap. They become `aside` paragraphs.
4. **Raised and lowered symbols** that pdf.js reported as lines of their own are put back on the line they belong to, so `A⊤` and `R^{n×n}` come out as superscripts.
5. **Formulas.** A line is a display formula when it is set in from the column edge, has at most two ordinary words and has glyphs from a maths font (`MATH_FONT`), or when a third of it is glyphs with no Unicode behind them (the "diamond with a question mark" case). Rows of bare numbers and symbols next to one join it (matrix rows, limits). A formula whose rows straddle a line of prose is an inline formula: it is cut out and set in that line as a `pic` run.
6. Regions are rendered once per page at 3× and cropped to their ink.

Nothing here guesses a formula's structure. Recovering editable equations from PDF glyph positions is unreliable without machine learning, and a wrong equation is worse than a picture of the right one.

Things that are easy to get wrong here: TeX's big-bracket font (CMEX) has its baseline at the top of the glyph, so a formula's box is grown to the ink, bounded by the text lines around it; text in the next column often shares a baseline with a figure label and arrives as one line; LibreOffice clips a picture in a paragraph whose line spacing is under 100%, so picture paragraphs set their own.

## How it was tested

`npm test` runs 133 unit tests on the readers and writers.

On top of that, 111 real files from public repositories (Apache POI's corpus of documents found on the web, pdf.js, pdfplumber, pandoc, markitdown, ONLYOFFICE samples, real READMEs, tesseract test scans) were run through every route in Chromium: about 620 conversions. Outputs for the main routes were rendered and compared side by side with LibreOffice's rendering of the original.

That pass found and fixed:

1. Every .docx, .xlsx and .pptx saved by Microsoft Office was rejected as damaged (103 of 222 files in the first run), which also broke Humanize for those files.
2. Decks listed no slides because the slide id was read in place of the relationship id.
3. Files with a stray byte after the ZIP end record were rejected.
4. Word files with a body part over 10 MB were rejected. The limits are now 60 MB packed and 200 MB unpacked for conversions.
5. PDFs containing some Indic or Thai punctuation crashed the PDF writer.
6. Slide text with wrapping turned off was drawn off the page (missing titles and shape labels).
7. Slide placeholders picked up italic from the deck-wide default.
8. Donut, pie, arc and cut-corner shapes were drawn as plain rectangles.
9. Pictures inside Word table cells were dropped, and centred columns came out left-aligned.
10. White text from dark Word banners vanished on the white PDF page.
11. Scanned PDFs stopped with an error; they are now read with OCR.
12. OCR text wrapped round a picture came out one line per paragraph.

## Known gaps

- Word to PDF is a clean reflow, not a copy of Word's page layout. It now uses the file's page size, margins and a font with the same letter widths, so page counts are close, but a layout-faithful version would need a full Word layout engine.
- Formulas from a PDF are pictures. They look right and can't be edited.
- Formulas inside table cells in Word to PDF are not given extra row height.
- ODT, RTF and PowerPoint get display formulas as pictures and inline ones as a plain reading (`x^2`).
- Word equation arrays lose their alignment points; MathML `mlabeledtr` numbers are dropped.
- Charts are not drawn from their data in any route.
- Markdown tables written to Word can give a short first column less width than it needs.
- PDF to Word can put a full-width abstract after the first column on two-column papers.
- OCR is measured on a hard-case set of 68 pictures (12 December 2026; `website/scripts/ocr-bench/`: `gen.py` draws and damages the pages, `bench.mjs` reads them in Chromium and scores them; run it before and after any change to `conv-ocr.js` or `scan.js`): a letter, an invoice, a till receipt and a two-column page, each damaged 6 to 21 ways (100 and 72 dpi, blur, noise, heavy JPEG, tilted 2° and 7°, turned 90° and 180°, uneven light, a shadow, faint print, tinted paper, white on dark, folds and a stain, and photos on a desk at an angle, with a shadow, dim, or small as from a chat app). On the 62 pictures of the first three pages, words read went from 61% to 92% and numbers from 55% to 89%; pictures with under half the words read went from 19 to 3; a page takes 3.3 s on average, up from 1.5 s. What still fails: small, dim, soft photos (letters under about 8 pixels high after a messenger has shrunk the picture), where 30 to 50% of words are read.
- PaddleOCR (PP-OCRv4 mobile, detection and recognition through onnxruntime-web's WASM build, no eval, runs under our CSP) was tried on the same 68 pictures from the same cleaned picture: 85% of words against our 92%, 7.3 s a page against 3.3 s, and about 30 MB more to download (18 MB gzipped). It was better on 4 pictures (heavy blur), worse on 24. It is not shipped. It would be the way to add Chinese, Japanese and Korean.
- **Languages.** `recognize(…, { lang })` takes one of `LANGS` in `conv-ocr.js` (eng, deu, fra, spa, ita, por, nld; data in `vendor/tesseract/lang`, the best-integer models, 0.7 to 3 MB each, loaded only when used). The choice lives in `ocr-note.js` (`ocrLanguage`, kept under `whitewash-ocr-language`, starting as the browser's language when it is one of the seven) with one picker shared by every page that reads a picture; a new caller must pass `lang: ocrLanguage()` and show the picker. Measured on 12 December 2026 with `scripts/ocr-bench/gen-lang.mjs` (a letter per language in a serif and a sans face, clean and as a tilted, shaded, softened JPEG): read as English, 82% (German, Portuguese) to 98% (Dutch) of the words come out right, the rest losing their accents; read in their own language, 99.7 to 100%. Only Latin-script languages ship, because the searchable PDF and the PDF editor write what is read with the site's fonts, which have no Devanagari, Arabic or Chinese; those need fonts (and for Chinese, Japanese and Korean the PaddleOCR route) first.
- The outputs were checked in LibreOffice and with python-docx and python-pptx. They were not opened in Microsoft Office or Keynote.
- CSV files with more than about ten thousand rows take 10 to 25 seconds to turn into a PDF.

## Hyphens that pdf.js drops

pdf.js removes every soft hyphen (U+00AD) from the text it returns. Some fonts, LaTeX's Awesome-CV among them, draw their ordinary hyphen with that character, so "high-impact" came out as "highimpact" and "2021 - 2023" lost its dash. `restoreHyphens` in `pdf-extract.js` walks the drawing operators beside the text items and puts each one back: a hyphen inside a run, a soft hyphen at the end of one. If the two streams ever disagree it changes nothing.

## Reading a resume (`resume-import.js`)

The importer is rules over lines, not a model. What it learns from each file: the size and capitals of the headings it knows by name (unknown headings must match, so a bold school name is not a section), where a bullet's words start (a line that lines up with them is the bullet running on), which side of a gutter is a real column, and which lines repeat at the page edge (running heads, page numbers). Dates and places set at the right edge beside a bullet go to the entry's heading. Icon fonts are dropped; a logo that names a network becomes its label. `detectLook` reads columns, typeface, colour, name position and heading capitals and picks the nearest template.

Checked on 20 public sample resumes (Awesome-CV, Deedy, AltaCV, RenderCV themes, sb2nov, OpenResume samples, latexcv, Friggeri, Twenty Seconds). On the ten used while writing the rules, 141 of 145 hand-read facts come out right (65 before). Known weak spots: sidebars whose text is centred, year-grouped lists (Friggeri), skill bars and charts, and Word files, which were not tested on real resumes.

## LaTeX (`tex.js`)

A reader and a writer on the block list, so `.tex` reaches every document format and every document reaches `.tex`. Nothing is compiled: no TeX engine ships.

**Reading.** Code blocks and `\verb` are hidden first so `%` inside them is not a comment. The file's own `\newcommand`, `\renewcommand`, `\def`, `\DeclareMathOperator` and `\newenvironment` are collected and put in place across the whole body before anything is read; that order matters, because resume templates open a list in one command and close it in another. Arguments are filled the way TeX does it (`\small#1` must not become `\smallWord`). Expansion is bounded (a budget, a depth limit), and braces nested past 150 deep keep their words only. Sections, display formulas (one number per line of `align`, minus `\nonumber` lines), figures, tables and theorems are numbered; `\label` records the number, and `\ref`, `\eqref` and `\cite` are filled in at the end because a label may come later. Numbers are only added for the standard classes and never when the file uses `\titleformat` (resumes). A two-column `tabular*` with `\extracolsep{\fill}` is a line with its date at the right margin, so it becomes one paragraph with a tab, not a table. A list with `label={}` is only indentation. `$|$` and `$\cdot$` are punctuation, not formulas. Formulas travel as `math` runs with `tex`; MathJax makes the MathML for Word.

**Writing.** A plain `article`. `iftex` picks `fontenc`/`inputenc` for pdfLaTeX and `fontspec` otherwise. pdfLaTeX stops at any character it has no glyph for, so every character above U+017F that the file uses gets a `\DeclareUnicodeCharacter` line: Greek and maths symbols as real symbols, anything else as a bold question mark, with a comment at the top saying XeLaTeX prints them all. PNG and JPEG pictures are saved beside the file and linked; other kinds leave a comment. No author, date or producer is written.

**Not checked.** There is no TeX in the test container, so the written file has been read back by our own reader and checked by eye, never compiled. Not read: `\input`/`\include`, `.bib` files, TikZ and other drawings, `\if` logic, counters set by hand, `\newtheorem` names, per-chapter formula numbers.

**Lines set to both margins.** `\hfill` in a plain line and the two-cell `tabular*` both give a paragraph with a tab and `spread: true`. The PDF writer draws the second half at the right margin (`spreadLines`, falls back to a normal paragraph if a half would wrap) and the Word writer adds one right tab stop. Only the LaTeX reader sets `spread`.

**The editor (`latex-ui.js`).** A single-page tool in `dev-ui.js`'s `BUILD` map. Its preview is the real PDF from `convertFile`, drawn with `renderPages`, so what is shown is what is saved.

## Ruled tables and drawn bullets in a PDF (11 December 2026)

Found by converting real Word, HTML, EPUB, RTF and PowerPoint files to every document format and counting what survived (`matrix.mjs` in the container harness).

- **Ruled tables were lifted as pictures.** pdf-lib and Word draw a cell as four straight strokes, not with the rectangle operator, so the figure finder saw a drawing. Paths now carry `rect` (any box made of strokes that only run across and down) and `plain` (the rectangle operator, which the figure finder still uses). `findRuledTables` runs first: rules that touch form a lattice, words are sorted into cells by position, a missing wall merges cells, and rows with no rule between them are split on baselines shared across columns. A lattice only counts when its rules run most of the way across and down and at least two rows have two filled cells, which keeps flow charts as figures.
- **Drawn bullets.** Our own PDF writer (and some others) draws a dot instead of typing one. `drawnBullets` turns each into a typed bullet at the start of its line.
- **Curves had no size.** The box pdf.js reports for a path made of curves can be a single point; every point of the path is now counted.

Checked on 17 real PDFs before and after: a statistics table with a rule every fifth row went from 56 broken rows to one table, a 23-page report keeps its header row, and a paper full of flow charts reads exactly as before. Still open: tables with only horizontal rules are still found from gaps, and row spans are not modelled.

The same pass found three more losses, all fixed:

- **OpenDocument in.** The reader dropped every picture and read numbered lists as bullets. It now reads `draw:frame` pictures from the package and takes numbered or bulleted from the list style, level by level.
- **OpenDocument out.** Lists were paragraphs with a typed "1." or "•". They are real `text:list` items now, each ordered item carrying its own `text:start-value`, so restarts survive and LibreOffice keeps numbering them.
- **Pictures in table cells** of HTML, EPUB and OpenDocument files were dropped. Like the Word reader, they are handed back and placed straight after the table.
- **LaTeX out.** A line break, list item or table row followed by "[" would have read the bracket as an option. An empty group goes between.

After these, 13 real files (Word, RTF, HTML, EPUB, PowerPoint, OpenDocument from LibreOffice) to all ten document formats lose no pictures, tables, headings or list items by count.

## PDF editor (`pdf-edit.js`, `pdf-edit-ui.js`)

Not a conversion: the file is changed in place. `applyEdits(sources, pages, items)` edits the first PDF as it is when the page list is untouched (form fields, bookmarks and details stay) and builds a new file of copied pages otherwise. Items are in the page's view, in points from the top-left, and are drawn under the matrix from `viewOf` so turned pages work.

- The page's own content is wrapped in `q … Q` before anything is added. Without that, a page that leaves a scaled or shifted state behind bends everything drawn after it.
- Edit text: the page is read with `extractPage` (no pictures), columns come from `regions`, and lines join into a paragraph when the type and pitch match and the line above was full (the next word would not have fitted). The paragraph is covered with the paper colour sampled from the drawn page and a text item is set over it in the face `faceFor` picks from the PDF font's name (Calibri → Carlito, Cambria → Caladea, Arial/Helvetica → Liberation Sans, Times → Liberation Serif, Courier → Noto Sans Mono, Garamond → EB Garamond, Lato, Open Sans, Roboto, Noto and Source Sans as themselves, else serif, sans or mono from what pdf.js says). Sans, Serif and Typewriter use the standard 14 fonts when the text is WinAnsi; every other face embeds its TTF. The screen loads the same files (`loadFace`), so the browser wraps with the widths the file will have; the line breaks it shows are read back with Range rectangles and written exactly, so the saved file breaks where the screen did. Justified paragraphs are set word by word. `FACES[].base` is the baseline in a line of height 1.2 as Chromium places it (measured; equal to 0.6 + (hhea ascent − descent) / 2).
- Words really leave the file (`pdf-strip.js`, written from ISO 32000): the page's content streams are joined, tokenised (strings with escapes and nesting, hex, names with #xx, arrays, dictionaries, comments; inline images are skipped by their computed length when unfiltered, else by a lone `EI` followed by text), and every glyph of `Tj`, `TJ`, `'` and `"` is placed with the text matrix, `cm`, `Tc`, `Tw` (single-byte 32 only), `Tz`, `Ts` and the font's widths (`/Widths` + `/FirstChar` + `/MissingWidth`; Type 3 scaled by its `/FontMatrix`; standard 14 fonts without widths from pdf-lib's AFM data through the font's encoding, `/Differences` included; Type 0 through `/W`, `/DW`, `/W2`, `/DW2`, Identity-H/V, embedded CMaps' code space and CID ranges, predefined CMaps by family). A glyph whose middle (half its advance, 0.3 em up) is inside a box is dropped; the show operator becomes a `TJ` array where each dropped run is one number of exactly its advance, so kept glyphs do not move. Only rewritten operators change; the page gets one new Flate stream. `/ActualText`, `/Alt` and `/E` in marked content around a dropped glyph are removed. Left alone and counted: text in fonts whose widths can't be known (a predefined CMap with mixed widths, a font with no widths that is not a standard one, size 0) as `unsure`; text in clip modes 4–7 (removing it would change the clip). A form XObject the stream draws (`Do`) is walked the same way, with the test carried into the form's own space through its `/Matrix` and the current `cm`, whatever its `/BBox` (words a form clips away are unseen but still in the file: a file this editor saved before holds its moved parts as such forms); when glyphs go from a form the page draws a changed copy under a new name (`DcdF1`…), so a form shared with other pages (a letterhead) stays whole there. Forms nested more than eight deep, or whose stream does not parse, are counted (`untouchedForms`). A stream that does not parse leaves the page untouched (`{ failed: true }`). `applyEdits(…, { report })` fills `{ removed, unsure, forms, failed }` and the page says when something stayed.
- Making room: when a changed paragraph is taller or shorter, everything under it in its column band, down to the foot of the page (lines in its last 15% after a gap, or its last 7%), is a `shift` item. The engine embeds the page as it was as a form clipped to that box (`embedPage` then `embed()` at once, before anything is drawn or stripped, or the copy would contain itself), strips from that copy every glyph outside the box and every glyph that lands under a cover, strips the box and every cover from the page itself, paints the old place over and draws the copy in the new place. So moved text exists once and replaced words nowhere. A `shift` with `drop` leaves its place and is drawn nowhere; the page makes two kinds: the part of a moving box that would land on the foot (a page that paints itself white, as Google Docs does, would hide the footnotes under the copy), and the place of the last lines of a paragraph that got shorter (its cover only reaches as far as the new text, so that what moves up is not hidden). The foot starts up to 1.6 lines above its first line, so a rule over footnotes stays with them. A paragraph opened and left exactly as it was (`asWas`) is put back when the selection leaves it or the file is saved. On screen the same thing is done with pieces of the page canvas.
- Lines pushed past the body's end: the live view and Download both say so (Download saves only on a second click). Continue on a new page inserts a blank page of the same size and turn after it (`flowTo`/`flowFrom` on the pages) and splits each moving part at the gap above the first line that no longer fits; the lower piece is a `shift` with `to` (the new page's place), drawn at the page's top margin with its left edges kept. Shrink to fit lowers the grown paragraphs' size in 0.25 pt steps, not below 70% of the size they had.
- Added things move with the page: an item's position is stored in the page's untouched layout, and it is shown and saved moved by the `shift` its middle is in (or with the changed paragraph it was put on, `pin: group`, or not at all, `pin: 'still'`, for a place the page's own content left). Dragging freezes the move until the drop. Undo restores everything, since items and pages are one JSON snapshot.
- Turned pages: the page's text, the paragraphs that replace it, their covers and the moving parts live in the base frame (the page as the file shows it); the screen turns that layer with CSS and `turnItem` turns them into the page's view at save, text getting `rot` and drawn under a rotation `cm`. Everything else the person adds stays in the shown frame.
- Scans: a page whose text layer is empty is drawn as the file shows it (up to 3000 px on its long side) and read by `recognize(…, { still: true })` from `conv-ocr.js`, once per page. Line size comes from ascender-to-baseline height (30th percentiles of word tops and bottoms), ink and paper colours from the line's darkest 6% and brightest 50% of pixels, the cover from the ink's own box (rows above and below are followed while they hold ink, because the reader levels its boxes slightly), serif or sans from serif feet across the whole page, monospace from equal letter pitch.
- Known gaps: links and form fields in a moved part do not move. Text in annotations' appearances, in tiling patterns and in Type 3 glyph programs is covered but not removed. A copy of a moved part still holds pictures and paths from outside its box (clipped, never shown). Lines moved to a new page are not editable there until reopened. The file's own embedded fonts are never reused (the substitute is always used). Pages that `untouchedOrder` cannot keep are rebuilt as copies, as before.
- Formula: `plainToTex` turns calculator-style typing into LaTeX, `mathPicture` draws it, and it is placed as a picture that remembers what was typed. Table: one line per cell, equal columns and rows; words that do not fit a cell are cut, not wrapped.

## Write (`write-ui.js`)

No format code of its own. A file is read with `readDocument`, shown as the HTML `toHtmlBody` writes (style attributes are not allowed by the CSP, so alignment is carried as `data-align`), edited in a contenteditable page, and saved by handing that HTML to `convertFile`. Formulas are MathML nodes from `texToMml`, which the HTML reader already turns into `math` runs. Blocks are inserted with a Range, not `insertHTML`, which mangles MathML in Chromium. Pasted content is stripped to plain structure.

## Invoices (`invoice-model.js`, `invoice-pdf.js`, `invoice-read.js`, `invoice-learn.js`, `invoice-plan.js`, `invoice-store.js`)

**Making.** `invoice-model.js` holds the invoice shape, `normalize` (anything saved or imported is made safe to draw) and `totals`, which counts in whole minor units (cents) so sums never drift: line discount, then a share of the invoice discount, then each tax on its base (a tax marked compound is charged on the earlier taxes too), inclusive or exclusive, taxed shipping, reverse charge, cash rounding, part payment. `invoice-pdf.js` draws from those numbers only. Plain Latin text uses the standard PDF fonts, so a file is 3 to 5 KB; any other script embeds Liberation or Noto, and a currency sign the font lacks is written as its code. `payString` builds the EPC (SEPA) and UPI texts; the QR is drawn as squares, not a picture. `linesFromRows` and `invoicesFromRows` read sheets by their heading words. Receipt maker and Quote maker are the same page (`invoicePage({ kind })`) with their own draft in the store (`drafts.receipt`, `drafts.quote`); `numberFor` continues each kind's prefix and gives invoices the last number that is no other kind's. Payments are a list (`payments: [{ date, note, amount }]`; an old single `paid` becomes the first one in `normalize`); `totals` caps what counts as paid at the total and reports `overpaid`, and `exact: false` when a sum passes what a JavaScript number holds to the cent. A signature picture (`signatureImage`, PNG or JPEG data URL, up to 1 MB) is drawn on the signature line. `invoice-plan.js`: `stepDate` keeps the starting day of the month (31 January, 28 February, 31 March; 29 February gives 28 February in other years), repeats count the invoices made from them, and `reminderIcs` writes an all-day event with a 09:00 alarm, `PRODID:-//Invoice reminder//EN`, and `DTSTAMP` set to the invoice date at midnight UTC so no clock time leaks; lines are folded at 75 bytes without splitting a character. `invoice-store.js`: a broken or oddly shaped store starts fresh, entries are checked one by one, and a full storage gets smaller and smaller saves with the drafts last to go.

**Reading.** `invoice-read.js` works on rows of cells with positions, built by `rowsFromItems` (pdf.js text), `rowsFromOcr` (Tesseract words) or `rowsFromText`. `readInvoice` then: (1) decides how the page writes numbers and which way round its dates are; (2) finds the lines table by its heading row (`HEADS`; two headings that came out as one cell are cut apart), assigns each cell to the heading it lines up with by left edge, right edge or middle, joins description lines that wrap, skips subtotal rows, and on a new page jumps to the repeated headings; (3) finds sums by label (`SUMMARY`), taking the amount to the right, else in the label's cell, else below; (4) checks lines against subtotal and subtotal, tax and total against each other; (5) finds number, dates, PO, buyer (label, then the column under it), seller (label, else a company suffix, else the largest words at the top, flagged as a guess), tax IDs, IBAN (check digits verified). With no From label the seller is, in order: the small sender line over an address window ("Firm AG - Street 4 - 12345 Town", whose address block below is then the buyer), a company suffix near the top, the largest words, the firm named in the legal line at the foot ("X SAS au capital…", or a firm word or capitals just above "Siège social", "Registered office", HRB and the like), the first address block at the top; a buyer with no label is the first address block that is not the seller's. Delivery addresses are left out of both; "Attn:" and "c/o" come off the buyer. Nothing is corrected silently: a value that was worked out is flagged, and sums that do not agree set `status: 'check'`.

**Where it was read.** Every page from a builder carries `frame` (the sheet in cell units, y down) and every cell `y0`/`y1`. `readInvoice` returns `where`: for each field it filled from the page (number, date, due, po, seller, buyer, currency, IBAN, subtotal, tax, total, discount, shipping, paid, balance) `{ page, x0, y0, x1, y1 }`, and `where.lines[i]` per line (a wrapped description is one box over its rows, on the page of its numbers). A value that was worked out has no box; `boxOnPage` turns a box into parts of the page for drawing. The reader draws pictures of the first 8 pages.

**Copies and corrections.** `sameInvoice` is the one rule for the review list (`findCopies`) and `appendToBook`: same supplier (a differing tax ID or IBAN means another supplier even with the same name; names compare without case, punctuation or a trailing company form) and same number, or, with no number on either, the same date and total. `invoice-learn.js` keeps under `whitewash-invoice-read` at most 200 suppliers, each known by hashes of its tax ID, IBAN and name as first read, with what was taught: seller, buyer, currency, date order. Amounts, invoice numbers and dates are never stored; a broken store is dropped quietly.

**Measured (11 December 2026).** Twelve real invoices from the invoice2data test set (MIT; used as test data only, not shipped): invoice number, date and total right on 33 of 36 fields, and of the three misses one has no total in its answer file, one is a booking reference the paper never calls an invoice number, and one is a longer number than the answer file's. Seller is right on 8 of 12, buyer on 6 of 12. **12 December 2026**, scored strictly against a key written by reading each paper (`supplierKey` match, so "ATTN: X" or a name with the street after it counts as wrong): before the new rules seller 7 of 12, buyer 4 of 12; after, seller 11 of 12, buyer 12 of 12, number, date and total unchanged at 33 of 36. The rules were written while looking at these twelve, so these numbers flatter them; new tests use invoices made up for them. The one seller still missed (saeco) prints its name only in a picture. Our own eight looks read back exactly, including 63 lines over four pages. A page of ours rendered to a picture, turned 0.6 degrees and saved as a JPEG reads back exactly through OCR.

**Traps.** `\b` in a JavaScript regular expression does not see accented letters, so label patterns use `(?<![\p{L}\d])` and `(?![\p{L}\d])`. A line row is an item only if it has an amount, or a quantity and a price: a "Tax: 0.2%" note under a line has no money and must not end the table. Rows between the headings and the sums are never read as sums (a second heading line "MwSt." once became the tax). The site can build a tool page twice in one move, and an earlier page can be off screen: `handToInvoice` checks `isConnected`.

**Gaps.** No e-invoice output (XRechnung, Factur-X, UBL) yet. Learning covers names, currency and date order only, not where a field sits on the page. Receipts with no headings are read as lines only when they end in money, and are flagged. Accounting-package CSV layouts (QuickBooks, Xero) are not written because their column lists could not be confirmed from primary documents.

## Citations (`cite-model.js`, `cite-styles.js`, `cite-import.js`, `cite-parse.js`, `cite-lookup.js`, `cite-pdf.js`, `cite-store.js`, `cite-ui.js`)

Not a conversion: a form that writes reference lists. Nothing is looked up online (no DOI, ISBN or URL lookups) and nothing is guessed: a missing field is left out, or printed the way the style says (APA and Chicago `n.d.`, Harvard `no date`), and the page names what is missing under the form.

**Record.** CSL-JSON-like (`normalize` makes anything saved, imported or typed safe): `type` (book, chapter, article-journal, article-newspaper, article-magazine, webpage, report, thesis, paper-conference, video), `author`/`editor`/`translator` as `{ family, given, particle?, suffix? }` or `{ literal }`, `title`, `shortTitle`, `container`, `publisher`, `place`, `issued` and `accessed` as `{ year, month?, day?, season?, literal? }` (`literal: 'in press'`), `volume`, `issue`, `pages` (kept with a plain hyphen; each style draws its dash), `edition`, `doi`, `url`, `number`, `genre`, `medium`, `note`, `keepCase`.

**Names.** `parseName` reads "Family, Given", "Given Family", "von Last, Jr, First"; lowercase particles (van, von, de, de la, di, da, al-, bin, ibn, ter, ten…) go to `particle`, capitalised Irish prefixes stay with the family name (Ó Briain), Jr./Sr./II/III go to `suffix`, one word is a mononym. An organisation is only ever one the user marked: the Organisation tick, `{World Health Organization}` in braces, a BibTeX brace group, a RIS name without a comma (that format's own rule) or a CSL `literal`. `initials` gives J.-P. for Jean-Paul, keeps typed initials, takes the first letter of any script, and keeps a lowercase particle ("Miguel de" → "M. de").

**Capitals.** `sentenceCase` (APA, Harvard, IEEE article titles) first asks how the title was typed (`typedInTitleCase`: every major word after the first has a capital). Typed in title case, the capitals belong to the page it was copied from, so every word is lowered except the first, the first after `:` `?` `!` or a dash, words with a capital inside (iPhone, NASA, McDonald, COVID-19; each part of a hyphenated word is looked at alone), the word I, single capital letters other than A, and anything in `{braces}`. Typed in sentence case ("The rise of Rome"), the capitals that are left are names and are kept. A title typed all in capitals is lowercased first. `loweredWords` lists the words that lost a capital (small words left out); the page shows them as buttons under the title and `protectWord` puts the pressed one in braces. `titleCase` capitalises major words by the style's own list of small words (APA: three letters or fewer; MLA and Chicago: every preposition); a word that starts with a digit ("90s") is left as typed. "Keep my capitals" switches both off for an entry.

**Quotation marks.** `curly` runs over the whole finished entry: straight `"` and `'` become “ ” ‘ ’, an apostrophe before a digit ('90s) stays an apostrophe, and web addresses (with or without `https://`) are left alone. Tests compare with straight quotes through a helper and check the curly ones in a test of their own.

**Pages.** APA, Chicago, Harvard and IEEE use an en dash, MLA a hyphen. Chicago shortens the second number by its rule 9.64 (321–28, 101–8, 1496–500, 100–104); MLA keeps the last two digits past 99 (115-29, 1198-202; also 100-04, which is how we read the rule). Letters (S12–S15) and roman numerals (xii–xv) are never shortened; `e0123456` is an article number (APA "Article e0123456", IEEE "Art. no."). **DOIs**: `doi:`, `https://doi.org/`, `http://dx.doi.org/` and a bare `10.` all print as `https://doi.org/…` (IEEE `doi: 10.…`); something that is not a DOI is left out and flagged. **URLs** are only trimmed; MLA drops `http://` and `https://`.

**Order and letters.** `arrange` sorts letter by letter on the first author's family name as printed (particle included, so de la Cruz under D, van Gogh under V), ignoring case, accents and punctuation (ß = ss, ø = o); then the other authors, with fewer authors first; then year (author-date styles; undated first, in press last); then title without a leading A, An or The. An entry with no author is filed by its title. Same authors and year get a, b, c in title order (`2020a`, `n.d.-a`, Harvard `no date a`), used in the list and in the text. MLA prints `---.` and Chicago `———.` for the same authors again, and MLA's in-text citation adds a short title when two works share an author. IEEE keeps the order the entries were added and numbers them. Duplicates (same DOI, or same title, year and first author) are marked, never merged.

**Files.** `fromBibtex` reads in one pass: `@string` macros, `#`, month macros, `{}` and `""` values, `@comment` and `@preamble`, LaTeX accents and `\emph`; an entry with an unclosed brace or quote is skipped with its reason and the text near it, and reading starts again at the next entry, so one broken entry costs only itself. 10,000 entries read in about 0.2 s. `fromRis` takes CRLF or LF, wrapped lines and a last record without ER. `fromCslJson` maps unknown types to book (web page when it has a URL) and says so. `toBibtex` writes keys such as `smith2020swing` (a, b on clashes), `entrysubtype` for newspaper, magazine and video, and `keepcase = {true}`; `toRis` uses `U1 - keepcase`; `toCslJson` uses `<i>` and `<span class="nocase">` for italics and braces and `custom.keepCase`. Round trips keep every field of the model (tested for all ten types).

**Real exports (checked 12 December 2026).** The importers were run over 550 real files from the test fixtures of retorquere/zotero-better-bibtex (read as data only, not copied into this repo): 523 BibTeX and BibLaTeX files written by Zotero, Mendeley, JabRef, EndNote, BibDesk, Qiqqa and Calibre, and 24 CSL-JSON files; 66,287 entries came in, none crashed, and every entry prints in all six styles. 15 were skipped, each with its reason (12 have no title and no author, 2 are past the 20,000 limit, 1 is commented out mid-entry). What those files taught, all now tests in `cite.test.mjs`: JabRef fields that start with `_`; EndNote entries with no key; keys with brackets; `%` comment lines inside an entry; Mendeley's second layer of escapes (`{\{}NHTS{\}}`, `{\_}`, `{\$}`); `$…$` maths, `\textsubscript`, `_{2}` (digits become real sub- and superscripts), Greek letters and common symbols; a bar over a digit (`\=1`); `<i>`, `<sub>`, `<sup>`, MathML and `&amp;` left in titles by publishers and Crossref (`demarkup`); biblatex long-form names (`family=…, given=…, prefix=…`) and date ranges (`2004-01-01/..`); `howpublished` holding `\href{…}{…}` or a bare address; web addresses with `{\_}`, two addresses in one field, and disk paths in `url` (dropped: `plainUrl`); "pp 77---84" and "1st ed.."; Crossref's one-item lists for `title` and `container-title`, `name` for an organisation, `published` when `issued` is missing; EndNote RIS with the year in `PY` and "May 24" in `DA`; `M3` holding "Article" or a DOI. One stray `{` in a field no longer costs the entry or the ones after it: the value is ended at the last `}` before the next field (`mendedEnd`, and the candidate kept while scanning) and the import summary names the field. Not available offline here: real RIS files from EndNote and publisher sites; the RIS cases are written from the format's documentation and known exports.

**Word and PDF.** The list is a block list (`listDocument`) with one-inch margins: the heading as a line of text the size of the entries (centred, bold in APA; centred and plain in MLA and Chicago; left and bold in Harvard and IEEE), then one paragraph per entry with `hang: 36` (half an inch) and `line: 2` when double spacing is ticked (APA, MLA, Chicago), set in Times New Roman / Liberation Serif with a real italic. `docx-write.js` writes `w:ind w:left="720" w:hanging="720"` and `w:spacing w:line="480"`; `pdf-write.js` indents the lines after the first and lets the first line run wider; `toHtmlBody` writes `padding-left` and `text-indent`. IEEE entries are `[1]` and a tab: Word aligns the text at the hanging indent and the PDF writer draws the number in the hanging space. Paragraphs without `hang` or `line` are written exactly as before. In the PDF writer a word made of two runs (italic `8` then `(3)`) now moves to the next line whole instead of breaking between the runs.

**Store.** `whitewash-citations`: `{ style, current, lists: [{ id, name, records }], draft, double }`. A broken store starts fresh and broken entries are dropped one by one; when storage is full the half-typed entry is given up before any list, and the page says so once.

**Plain references (`cite-parse.js`).** `importText` sends text that is not BibTeX, RIS or CSL-JSON but `looksLikeReferences` to `parseReferences`. `splitReferences` finds the entries (numbered markers, blank-line blocks, or one per line with wrapped lines joined), drops headings and page numbers, joins words hyphenated across lines and links broken across lines, and gives each entry its `start` and `end` in the text; `———.` takes the authors of the entry before (only the first author when it is followed by ", and"). `parseReference` tries each shape of name list (APA and Harvard inverted initials, MLA and Chicago inverted first name, Vancouver, IEEE initials first, plain names, an organisation) and keeps the one that reads the most names and ends where a date or a title begins; then the date, a quoted or plain title, the book or chapter part (In, edited by, Place: Publisher, editions as ed., edn, Rev. ed.) and the run of journal numbers at the end, read backwards (vol., no., pp., p., `18 (2): 77–95`, `2016;387(10021):1234-41`, day-month or month-day dates). Every regex is bounded, so a 50,000-character line returns in milliseconds; 9,000 entries read in about half a second. `unsure` names the fields it guessed at; the import stores them as `check` (only field names from `CHECK_FIELDS`, kept by `normalize`, ignored by the styles and the exporters) and the list says "Check the …" until the entry is saved by hand. HTML from the clipboard is used only for its italics, matched to entries in order: an italic title makes a book, italic words after the title are the journal. Also read: DIN 1505 (`MÜLLER, Hans ; SCHMIDT, Eva: Title. In: Journal 12 (2019), Nr. 3, S. 45–67`), GB/T 7714 (`[J]`, `[M]`, `//`, Chinese and Korean names kept whole), OSCOLA (`[2005] PL 440`, `(4th edn, OUP 2013)`), labels in German, Spanish, French and Russian (Jg., Bd., Nr., H., S., núm., pág., t., и др.), editions written as 3. Aufl., 2e éd., 2.ª ed., Google Scholar's lower-case publishers, one-word authors (Aristotle), and bare-number lists only when they count 1, 2, 3 without a gap. Measured against `scripts/cite-bench`: the 81 hand-checked real references read 594 of 594 fields right, and a second set of 72 read 509 of 509; 3,000 entries from the zotero-better-bibtex fixtures printed in each of the six styles and read back come out at 98–100% on author and year, 97–99% on title, 95–98% on journal. Weak spots: comma-separated titles that hold commas themselves (Elsevier style), a title ending in ? before a journal with full stops in its name, the place inside an IEEE conference name, and initials written without stops before the family name ("EJ Wagenmakers").

**EndNote and PubMed in (`cite-import.js`).** `fromEndnote` reads EndNote's tagged export (`%0 Journal Article`, `%A`, `%T`, `%J`/`%B`, `%V`, `%N`, `%P`, `%D` with `%8` for the day, `%R` DOI, `%7` edition, `%9` kind of thesis); an author ending in a comma is an organisation, as EndNote writes it, and an unknown `%0` type becomes a book or a web page with a note. `fromNbib` reads PubMed's MEDLINE format: `FAU` full names when present (else `AU` "LeCun Y" as family and initials), `CN` groups, wrapped lines (six spaces), `PG` short ranges ("436-44" is 436-444), an `e`-number page as the article number, `DP` "2015 May 28" or "2018 Spring", the DOI from `LID`/`AID … [doi]`, `BTI` for NCBI Bookshelf books and chapters. Both are found by their first lines (`detect`) or by the file name, and both round-trip through RIS in the tests. Neither is written out: BibTeX and RIS cover EndNote and Zotero.

**Look up (`cite-lookup.js`).** The only call to another server on the site, made only when Look up is pressed. A DOI goes to `api.crossref.org/works/<doi>`; on 404, to `api.datacite.org/dois/<doi>`; an ISBN (check digit verified first) to `openlibrary.org/api/books?bibkeys=ISBN:<isbn>&jscmd=data&format=json`. The request has `credentials: 'omit'`, `referrerPolicy: 'no-referrer'`, no extra headers, no e-mail, and nothing else from the page; it is aborted after 12 seconds and never retried. The CSP's `connect-src` names exactly these three hosts. Answers are mapped by hand (`fromCrossref`, `fromDataCite`, `fromOpenLibrary`): ALL CAPS titles become title case and are marked to check, journal names keep their own case, posted-content becomes a preprint report with the server as publisher, arXiv DOIs carry the arXiv number, DataCite versions become "Version N". The tests use hand-written answers in the services' documented shapes (`tests/fixtures/lookup.mjs`) with a stand-in `fetch`; the live services were not reached while building it.

**PDFs and web pages in (`cite-pdf.js`).** `citeFromPdf` reads, in order of trust: XMP (`dc:title`, `dc:creator`, `prism:publicationName`, volume, number, pages, cover date, `prism:doi`/`pdfx:doi`/`crossmark:DOI`/`dc:identifier`), then the Info dictionary with word-processor junk thrown out ("Microsoft Word - x.docx", "untitled", file names, login names, "Administrator", publisher and software names), then a DOI or arXiv id on page one (page two only when it isn't the reference list) or in the file name (`10.1038_nature14539.pdf`, `1706.03762v5.pdf`), then page one's layout through `extractPage`: the largest type in the top 70% of the page (at least 1.18 times the body size, header lines skipped) is the title, the lines right under it that read as names are the authors, a small line at the top or foot that names a journal gives journal, volume, issue, year and pages, and "Published" or © gives the year. Everything from the layout, the creation date or a page-two DOI comes back in `unsure`. A details title that doesn't match the big type loses. arXiv papers become preprint reports with `10.48550/arXiv.<id>`. `citeFromHtml` reads Highwire `citation_*` tags, Dublin Core and PRISM, JSON-LD (ScholarlyArticle, NewsArticle, Book…), then Open Graph and `<title>` (with " | Site name" cut off, marked to check); DOMParser in the browser, a bounded tag scanner elsewhere. Weak spots: two-column first pages whose title shares lines with a sidebar, names set in small capitals or with affiliations on the same line, journals that put the title below a big journal logo in text, and Info titles that happen to match a running head.

**Patterns.** One record with every field each type uses (author Ann B. Author, title "Title of work", container "Container", editor Ed Editor where the type has one), exactly as the engine prints it today. `*…*` is italics.

**Book**

| Style | Reference list | In the text (page 120) |
| --- | --- | --- |
| apa7 | Author, A. B. (2020). *Title of work* (2nd ed.). Publisher. https://doi.org/10.1000/xyz | (Author, 2020, p. 120) |
| mla9 | Author, Ann B. *Title of Work*. 2nd ed., Publisher, 2020, https://doi.org/10.1000/xyz. | (Author 120) |
| chicago17-notes | Author, Ann B. *Title of Work*. 2nd ed. City: Publisher, 2020. https://doi.org/10.1000/xyz. | Ann B. Author, *Title of Work*, 2nd ed. (City: Publisher, 2020), 120, https://doi.org/10.1000/xyz. / Author, *Title of Work*, 120. |
| chicago17-author-date | Author, Ann B. 2020. *Title of Work*. 2nd ed. City: Publisher. https://doi.org/10.1000/xyz. | (Author 2020, 120) |
| harvard | Author, A.B. (2020) *Title of work*. 2nd edn. City: Publisher. Available at: https://doi.org/10.1000/xyz. | (Author, 2020, p. 120) |
| ieee | A. B. Author, *Title of Work*, 2nd ed. City: Publisher, 2020, doi: 10.1000/xyz. | [1, p. 120] |

**Chapter in a book**

| Style | Reference list | In the text (page 120) |
| --- | --- | --- |
| apa7 | Author, A. B. (2020). Title of work. In E. Editor (Ed.), *Container* (2nd ed., pp. 115–129). Publisher. https://doi.org/10.1000/xyz | (Author, 2020, p. 120) |
| mla9 | Author, Ann B. "Title of Work." *Container*, edited by Ed Editor, 2nd ed., Publisher, 2020, pp. 115-29, https://doi.org/10.1000/xyz. | (Author 120) |
| chicago17-notes | Author, Ann B. "Title of Work." In *Container*, edited by Ed Editor, 115–29. 2nd ed. City: Publisher, 2020. https://doi.org/10.1000/xyz. | Ann B. Author, "Title of Work," in *Container*, ed. Ed Editor, 2nd ed. (City: Publisher, 2020), 120, https://doi.org/10.1000/xyz. / Author, "Title of Work," 120. |
| chicago17-author-date | Author, Ann B. 2020. "Title of Work." In *Container*, edited by Ed Editor, 115–29. 2nd ed. City: Publisher. https://doi.org/10.1000/xyz. | (Author 2020, 120) |
| harvard | Author, A.B. (2020) 'Title of work', in Editor, E. (ed.) *Container*. 2nd edn. City: Publisher, pp. 115–129. Available at: https://doi.org/10.1000/xyz. | (Author, 2020, p. 120) |
| ieee | A. B. Author, "Title of work," in *Container*, 2nd ed., E. Editor, Ed. City: Publisher, May 2020, pp. 115–129, doi: 10.1000/xyz. | [1, p. 120] |

**Journal article**

| Style | Reference list | In the text (page 120) |
| --- | --- | --- |
| apa7 | Author, A. B. (2020). Title of work. *Container*, *8*(3), 115–129. https://doi.org/10.1000/xyz | (Author, 2020, p. 120) |
| mla9 | Author, Ann B. "Title of Work." *Container*, vol. 8, no. 3, May 2020, pp. 115-29, https://doi.org/10.1000/xyz. | (Author 120) |
| chicago17-notes | Author, Ann B. "Title of Work." *Container* 8, no. 3 (May 2020): 115–29. https://doi.org/10.1000/xyz. | Ann B. Author, "Title of Work," *Container* 8, no. 3 (May 2020): 120, https://doi.org/10.1000/xyz. / Author, "Title of Work," 120. |
| chicago17-author-date | Author, Ann B. 2020. "Title of Work." *Container* 8, no. 3 (May): 115–29. https://doi.org/10.1000/xyz. | (Author 2020, 120) |
| harvard | Author, A.B. (2020) 'Title of work', *Container*, 8(3), pp. 115–129. Available at: https://doi.org/10.1000/xyz. | (Author, 2020, p. 120) |
| ieee | A. B. Author, "Title of work," *Container*, vol. 8, no. 3, pp. 115–129, May 2020, doi: 10.1000/xyz. | [1, p. 120] |

**Newspaper article**

| Style | Reference list | In the text (page 120) |
| --- | --- | --- |
| apa7 | Author, A. B. (2020, May 4). Title of work. *Container*, 115–129. https://site.org/page | (Author, 2020, p. 120) |
| mla9 | Author, Ann B. "Title of Work." *Container*, 4 May 2020, pp. 115-29, site.org/page. | (Author 120) |
| chicago17-notes | Author, Ann B. "Title of Work." *Container*, May 4, 2020. https://site.org/page. | Ann B. Author, "Title of Work," *Container*, May 4, 2020, 120, https://site.org/page. / Author, "Title of Work," 120. |
| chicago17-author-date | Author, Ann B. 2020. "Title of Work." *Container*, May 4, 2020. https://site.org/page. | (Author 2020, 120) |
| harvard | Author, A.B. (2020) 'Title of work', *Container*, 4 May, pp. 115–129. Available at: https://site.org/page. | (Author, 2020, p. 120) |
| ieee | A. B. Author, "Title of work," *Container*, pp. 115–129, May 4, 2020. [Online]. Available: https://site.org/page | [1, p. 120] |

**Magazine article**

| Style | Reference list | In the text (page 120) |
| --- | --- | --- |
| apa7 | Author, A. B. (2020, May 4). Title of work. *Container*, *8*(3), 115–129. https://site.org/page | (Author, 2020, p. 120) |
| mla9 | Author, Ann B. "Title of Work." *Container*, vol. 8, no. 3, 4 May 2020, pp. 115-29, site.org/page. | (Author 120) |
| chicago17-notes | Author, Ann B. "Title of Work." *Container*, May 4, 2020. https://site.org/page. | Ann B. Author, "Title of Work," *Container*, May 4, 2020, 120, https://site.org/page. / Author, "Title of Work," 120. |
| chicago17-author-date | Author, Ann B. 2020. "Title of Work." *Container*, May 4, 2020. https://site.org/page. | (Author 2020, 120) |
| harvard | Author, A.B. (2020) 'Title of work', *Container*, 8(3), pp. 115–129. Available at: https://site.org/page. | (Author, 2020, p. 120) |
| ieee | A. B. Author, "Title of work," *Container*, vol. 8, no. 3, pp. 115–129, May 2020. [Online]. Available: https://site.org/page | [1, p. 120] |

**Web page**

| Style | Reference list | In the text (page 120) |
| --- | --- | --- |
| apa7 | Author, A. B. (2020, May 4). *Title of work*. Container. https://site.org/page | (Author, 2020, p. 120) |
| mla9 | Author, Ann B. "Title of Work." *Container*, 4 May 2020, site.org/page. Accessed 6 July 2021. | (Author 120) |
| chicago17-notes | Author, Ann B. "Title of Work." Container. May 4, 2020. https://site.org/page. | Ann B. Author, "Title of Work," Container, May 4, 2020, https://site.org/page. / Author, "Title of Work," 120. |
| chicago17-author-date | Author, Ann B. 2020. "Title of Work." Container. May 4, 2020. https://site.org/page. | (Author 2020, 120) |
| harvard | Author, A.B. (2020) *Title of work*. Available at: https://site.org/page (Accessed: 6 July 2021). | (Author, 2020, p. 120) |
| ieee | A. B. Author, "Title of work," Container, May 4, 2020. Accessed: Jul. 6, 2021. [Online]. Available: https://site.org/page | [1, p. 120] |

**Report**

| Style | Reference list | In the text (page 120) |
| --- | --- | --- |
| apa7 | Author, A. B. (2020). *Title of work* (Report No. 12). Publisher. https://site.org/page | (Author, 2020, p. 120) |
| mla9 | Author, Ann B. *Title of Work*. Report no. 12, Publisher, 2020, site.org/page. | (Author 120) |
| chicago17-notes | Author, Ann B. *Title of Work*. Report no. 12. City: Publisher, 2020. https://site.org/page. | Ann B. Author, *Title of Work*, report no. 12 (City: Publisher, 2020), 120, https://site.org/page. / Author, *Title of Work*, 120. |
| chicago17-author-date | Author, Ann B. 2020. *Title of Work*. Report no. 12. City: Publisher. https://site.org/page. | (Author 2020, 120) |
| harvard | Author, A.B. (2020) *Title of work*. Report no. 12. City: Publisher. Available at: https://site.org/page. | (Author, 2020, p. 120) |
| ieee | A. B. Author, "Title of work," Publisher, City, Rep. 12, May 2020. [Online]. Available: https://site.org/page | [1, p. 120] |

**Thesis or dissertation**

| Style | Reference list | In the text (page 120) |
| --- | --- | --- |
| apa7 | Author, A. B. (2020). *Title of work* [Doctoral dissertation, Publisher]. https://site.org/page | (Author, 2020, p. 120) |
| mla9 | Author, Ann B. *Title of Work*. 2020. Publisher, Doctoral dissertation. site.org/page. | (Author 120) |
| chicago17-notes | Author, Ann B. "Title of Work." Doctoral dissertation, Publisher, 2020. https://site.org/page. | Ann B. Author, "Title of Work" (Doctoral dissertation, Publisher, 2020), 120, https://site.org/page. / Author, "Title of Work," 120. |
| chicago17-author-date | Author, Ann B. 2020. "Title of Work." Doctoral dissertation, Publisher. https://site.org/page. | (Author 2020, 120) |
| harvard | Author, A.B. (2020) *Title of work*. Doctoral dissertation. Publisher. Available at: https://site.org/page. | (Author, 2020, p. 120) |
| ieee | A. B. Author, "Title of work," Doctoral dissertation, Publisher, City, May 2020. [Online]. Available: https://site.org/page | [1, p. 120] |

**Conference paper**

| Style | Reference list | In the text (page 120) |
| --- | --- | --- |
| apa7 | Author, A. B. (2020). Title of work. In E. Editor (Ed.), *Container* (pp. 115–129). Publisher. https://doi.org/10.1000/xyz | (Author, 2020, p. 120) |
| mla9 | Author, Ann B. "Title of Work." *Container*, edited by Ed Editor, Publisher, 2020, pp. 115-29, https://doi.org/10.1000/xyz. | (Author 120) |
| chicago17-notes | Author, Ann B. "Title of Work." In *Container*, edited by Ed Editor, 115–29. City: Publisher, 2020. https://doi.org/10.1000/xyz. | Ann B. Author, "Title of Work," in *Container*, ed. Ed Editor (City: Publisher, 2020), 120, https://doi.org/10.1000/xyz. / Author, "Title of Work," 120. |
| chicago17-author-date | Author, Ann B. 2020. "Title of Work." In *Container*, edited by Ed Editor, 115–29. City: Publisher. https://doi.org/10.1000/xyz. | (Author 2020, 120) |
| harvard | Author, A.B. (2020) 'Title of work', in Editor, E. (ed.) *Container*. City: Publisher, pp. 115–129. Available at: https://doi.org/10.1000/xyz. | (Author, 2020, p. 120) |
| ieee | A. B. Author, "Title of work," in *Container*, E. Editor, Ed., City, May 2020, pp. 115–129, doi: 10.1000/xyz. | [1, p. 120] |

**Video**

| Style | Reference list | In the text (page 120) |
| --- | --- | --- |
| apa7 | Author, A. B. (2020, May 4). *Title of work* [Video]. Container. https://site.org/page | (Author, 2020, p. 120) |
| mla9 | Author, Ann B. "Title of Work." *Container*, 4 May 2020, site.org/page. Accessed 6 July 2021. | (Author 120) |
| chicago17-notes | Author, Ann B. "Title of Work." Container video. May 4, 2020. https://site.org/page. | Ann B. Author, "Title of Work," Container video, May 4, 2020, https://site.org/page. / Author, "Title of Work," 120. |
| chicago17-author-date | Author, Ann B. 2020. "Title of Work." Container video. May 4, 2020. https://site.org/page. | (Author 2020, 120) |
| harvard | Author, A.B. (2020) *Title of work*. Available at: https://site.org/page (Accessed: 6 July 2021). | (Author, 2020, p. 120) |
| ieee | A. B. Author, "Title of work," Container, May 4, 2020. Accessed: Jul. 6, 2021. [Online Video]. Available: https://site.org/page | [1, p. 120] |

**Three more styles (13 December 2026).** `ama11` (names "Saha S", one to six authors listed, seven or more print three and "et al"; article titles in sentence case with a small letter after a colon; the journal's short name in italics; "2003;91(1):42-46"; "doi:" with no full stop after it; books "Publisher; Year" with no city; a superscript number in the text). `vancouver` (up to six authors then "et al."; nothing italic; "2003 Jan;91(1):42-6" with the second page number shortened; "City: Publisher; Year"; "[Internet] … [cited 2020 Jan 4]. Available from:"; "(1)" in the text). `oscola4` (the footnote with given names first and a closing full stop, the list entry as "Endicott T," with no stop; single quotation marks; "(2009) 72 MLR 554" or "[2005] PL 440" when there is no volume; `listParts` splits the saved list into Table of cases, Table of legislation and Bibliography). `containerShort` holds the journal's short name; `shortJournalName` knows a small table of medical journals and fills it when the full name matches exactly. AMA and Vancouver lists keep the order the entries were added, like IEEE.

**More source types.** 24 in all (`TYPES`, grouped by `TYPE_GROUPS`). APA, MLA and Chicago print the newer ones from their manuals' own patterns (`apaSpecial`, `mlaSpecial`, `chicagoSpecialBib`, `chicagoSpecialNote`); Harvard from Cite Them Right's (`harvardSpecial`: a film and a TV episode are listed and cited by title, "[Feature film]", "[Podcast]", "[Large language model]" name what the thing is); AMA, Vancouver and OSCOLA have each type written out; IEEE prints them through the nearest older type (`nearest`). People in other roles are `director`, `host`, `producer`, `interviewer` (`MORE_ROLES`). The name of a podcast or a TV series is a name and keeps the capitals it was typed with, in every style. Law: `legal-case` (parties as the title, `number` the neutral citation, `volume`, `container` the report, `pages` the first page, `court`) and `legislation` (`number` the chapter or public law number, `section`). `YEAR_REPORTS` lists the UK reports numbered by year (AC, QB, KB, Ch, Fam, WLR, All ER, ICR, IRLR and a few more): for those the year is in square brackets without ticking anything. US styles print a case the Bluebook way in plain type; the name is italic only where it is cited in the text.

**Annotations.** `annotation` (plain text, paragraphs split on a blank line, 5,000 characters). `listDocument`, `listHtml` and `listText` put each paragraph under its entry, half an inch in (an inch in MLA), and head the list Annotated Bibliography when any entry has one and `annotations` is on. BibTeX `annote`, RIS `N1`, CSL-JSON `note`.

**Search by title (`searchTitle`).** Three or more words that are not a DOI or ISBN: one request to Crossref (`works?query.bibliographic=…&rows=5`) and one to Open Library (`search.json?q=…&limit=5`), shown as rows of buttons; pressing one fills the form with no further request. Same rules as a DOI lookup: only on the button, no cookies, no referrer, no extra headers. Never reached from the sandbox the site is built in: the answers used in tests are written by hand in the services' documented shapes.

**Tested how.** `tests/cite-types.test.mjs` prints one record of each type in each of the nine styles (`tests/fixtures/cite-types.mjs`), with the documented forms asserted from the manuals' patterns. Four sets of real references (`scripts/cite-bench/real-refs.mjs`, `more-refs.mjs`, `third-refs.mjs`, and a fourth kept out of the repo) were each first run unseen: 93.7%, 91.7% and then 98.6% of fields right before any fixing. `silent.mjs` counts readings that are wrong with no "Check the …" note.

**Not sure of.** These follow our best reading of each manual and need checking against the books: Harvard initials without spaces (`J.S.`) and every author listed in the reference list; Harvard `(forthcoming)` for in press and `no date a`; Harvard DOIs as "Available at: https://doi.org/…" with no access date; MLA 100-04 style page shortening; Chicago and MLA keeping a particle in front of the family name (`van Gogh, Vincent`) rather than after the given name; APA `(2nd ed.; Report No. 12)` when a report has both; IEEE "Sep." for September; IEEE web pages and videos ("Accessed: … [Online]. Available:"); Chicago video entries ("YouTube video"); MLA and Chicago thesis layouts; magazine entries in Chicago and IEEE; APA conference papers treated like chapters in proceedings; the four-word short title used when there is no author and no short title is given.

**Gaps.** No lookup by web address (a browser cannot read another site's page; a saved page can be dropped instead). The lookup services have never been reached from where the site is built: the first real DOI, ISBN and title search on the live site is the first live test. No CSL style files: nine styles are written by hand, where rivals offer thousands of journal styles. IEEE prints the newer source types through the nearest older type. APA's rule for two works whose et al. forms look the same (add more names) is not applied. MLA's rule to leave out an organisation author that is also the publisher is not applied (APA's is). Proper nouns in titles need braces for sentence case. OSCOLA has UK cases and acts only: no EU, ECHR or command-paper forms. No Bluebook style of its own, no word-processor plug-in.

## Citation checker (`cite-check.js`, `cite-check-ui.js`)

Not a conversion: it reads a paper as text (`extractText`, paragraphs one per line) and reports. `checkPaper(text, { style })` returns `{ style, system, list, citations, references, findings, counts, message }`; every offset is into the text as given, so the page marks each citation and entry where it sits. The list is the last References / Works Cited / Bibliography heading up to an Appendix, Acknowledgements or similar heading, otherwise the trailing run of reference lines; its entries go through `splitReferences` and `parseReference`. Citations: parenthetical `(Name, 2020, p. 4; Other & Else, 2019a)` with prefixes (e.g., see also) stripped, narrative `Name (2020)` and `Name’s (2020)`, MLA `(Name 44)` and a bare `(102)` matched to a listed name in the same sentence, numbers in square brackets (and in round ones only when the list is numbered). Matching is on the family name as `sortKey` writes it, then the second author, the year and its letter; an entry with no year still takes the citation that names it. A near miss within two edits (a swap counts as one) is `name-differs`; same names with another year is `year-differs`. Style is taken as given or guessed from the citations and the shape of the entries. Finding codes: `not-listed`, `not-cited`, `year-differs`, `name-differs`, `etal-needed`, `etal-wrong`, `etal-form`, `and-amp`, `letter-missing`, `duplicate`, `order`, `doi-form`, `retrieved-from`, `no-year`, `place`, `page-dash`, `amp-missing`; numbered: `number-missing`, `not-cited`, `number-order`. `reportText` writes the plain report (line numbers, no dates or names). `addList` in `cite-store.js` hands the parsed list to the generator as a new list. A 100,000-word paper with 300 references checks in about 0.2 s. `scripts/cite-bench/check.mjs` holds planted mistakes and clean spots; all are found and none of the clean spots is flagged, with the style given or guessed.
