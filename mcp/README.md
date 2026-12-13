# Docodile for AI apps (local connector)

This folder lets Claude Desktop, Claude Code, Cursor, VS Code and other apps that speak MCP (the Model Context Protocol) use Docodile's file tools. You ask in plain words, for example "Turn report.docx in Downloads into a PDF", and the app calls the right tool.

It runs on your own computer. It uses the same engines as the website, straight from `website/dist`.

## The privacy promise

- **Nothing is uploaded.** Files are read and written on your computer. The tools make no network requests.
- **Only the folders you allow.** Docodile reads files only from the folders you name, and saves only into them. A path with `..`, an absolute path somewhere else, or a shortcut (symlink) that leads out is refused.
- **Your files are never replaced.** Results are new files. If `report.pdf` is already there, you get `report (1).pdf`.
- **No stamps.** New files carry no producer, author or date beyond what the website's own engines write (and those write none).
- **No logs of your files.** The server prints only short status lines (to stderr), never file names or contents.
- **One opt-in exception:** the citation tool can look up a DOI or ISBN online, but only if you start the server with `DOCODILE_ALLOW_LOOKUP=1`. Then it may ask three services and nothing else: `api.crossref.org`, `api.datacite.org` and `openlibrary.org`. Only the identifier is sent.

Note: the app you use (Claude, Cursor…) still sees what the tools return, like extracted text or invoice fields, and sends that to its own AI model as part of your chat. Docodile itself sends nothing anywhere.

## What you need

- Node.js 20.6 or newer (`node --version`).
- This repository on your computer.

```bash
cd docodile/mcp
npm install
npm test          # optional: checks everything works
```

## Choose your folders

The server takes the folders it may use as arguments:

```bash
node /path/to/docodile/mcp/server.mjs ~/Documents ~/Downloads
```

With no folders given, it uses the folders the app shares with it (MCP "roots", which VS Code and some others send). If the app sends none, it uses the folder it was started in, but never the top of the disk (`/` or `C:\`).

## Set it up

Replace `/path/to/docodile` with where you put the repository, and the folders with your own. On Windows, write paths like `C:/Users/you/Documents` or `C:\\Users\\you\\Documents`.

### Claude Desktop

Open Settings, then Developer, then Edit Config. That opens `claude_desktop_config.json`. Add:

```json
{
  "mcpServers": {
    "docodile": {
      "command": "node",
      "args": [
        "/path/to/docodile/mcp/server.mjs",
        "/Users/you/Documents",
        "/Users/you/Downloads"
      ]
    }
  }
}
```

Restart Claude Desktop. Docodile shows under the tools (connectors) menu.

**Or as an extension (.mcpb):** run `node scripts/pack-mcpb.mjs` here. It stages everything in `build/docodile/` and packs `build/docodile.mcpb` if the official `mcpb` tool is installed (`npm install -g @anthropic-ai/mcpb`). Double-click the `.mcpb` file to install it. Claude Desktop then asks which folders Docodile may use (`manifest.json` holds those settings).

### Claude Code

```bash
claude mcp add docodile -- node /path/to/docodile/mcp/server.mjs ~/Documents ~/Downloads
```

Add `--scope user` to have it in every project. Check it with `claude mcp list`, or `/mcp` inside Claude Code.

### Cursor

Put this in `~/.cursor/mcp.json` (every project) or `.cursor/mcp.json` (one project):

```json
{
  "mcpServers": {
    "docodile": {
      "command": "node",
      "args": ["/path/to/docodile/mcp/server.mjs", "/Users/you/Documents"]
    }
  }
}
```

### VS Code

Put this in `.vscode/mcp.json` in your project (or run "MCP: Add Server" from the Command Palette):

```json
{
  "servers": {
    "docodile": {
      "type": "stdio",
      "command": "node",
      "args": ["/path/to/docodile/mcp/server.mjs", "${workspaceFolder}"]
    }
  }
}
```

### Other apps

Any MCP app that can start a local (stdio) server works: the command is `node`, the arguments are the path to `server.mjs` and your folders.

### Settings

| Setting | What it does | Default |
|---|---|---|
| Folders after `server.mjs` | Where files may be read and saved | The app's roots, else the start folder |
| `DOCODILE_MAX_MB` | Largest file accepted, in MB | 200 |
| `DOCODILE_ALLOW_LOOKUP=1` | Lets the citation tool look up DOIs and ISBNs online | Off |

Set environment variables in the app's config with `"env": { "DOCODILE_ALLOW_LOOKUP": "1" }`, or with `-e DOCODILE_ALLOW_LOOKUP=1` in `claude mcp add`.

## The tools

Paths can be absolute or relative to the first allowed folder. Results are saved next to the input unless you name another folder (it must be inside an allowed one; a new folder there is made for you). Every tool answers with a short message plus the same facts as structured data.

### list_conversions
What can turn into what, here on your computer.
- *"What can Docodile turn a Word file into?"*
- You get: `docx → pdf, md, html, txt, odt, rtf, epub, pptx, tex, xlsx, csv`, plus the routes that only work on the website.

### convert_file
Converts documents, spreadsheets, data files and subtitles. 221 routes: Word, PDF, Markdown, HTML, ODT, RTF, EPUB, PowerPoint, LaTeX, text, Excel, ODS, CSV, TSV, JSON, YAML, TOML, XML, JSON Lines, SQL, SRT and VTT.
- *"Turn report.docx in Downloads into a PDF."*
- *"Make the tables in invoice-list.pdf into an Excel file."*
- *"Convert people.csv to JSON and save it in Documents/exports."*
- You get: the path and size of each new file. A workbook with several sheets gives one CSV per sheet.

### extract_text
The plain text of a document (PDF, Word, PowerPoint, ODT, EPUB, RTF, HTML, Markdown, LaTeX).
- *"What does contract.pdf say about the notice period?"*
- You get: the text (first 50,000 characters unless you ask for more), and a `.txt` copy if you ask for one.

### pdf_info
Page count, page size, title, author, subject, keywords and hidden details.
- *"How many pages is thesis.pdf and who does it say made it?"*
- You get: "48 pages, 595 × 842 pt. Author: …. Hidden details: PDF tool (…), Created (…)".

### merge_pdfs
Joins PDFs in the order given.
- *"Merge cover.pdf, report.pdf and appendix.pdf into one file called final.pdf."*
- You get: the new file and its page count.

### extract_pdf_pages
Saves chosen pages as a new PDF, in the order written. "8-" means page 8 to the end; "5-2" counts down.
- *"Save pages 1-3 and 7 of scan.pdf as a new PDF."*
- You get: `scan (pages 1-3,7).pdf`.

### split_pdf
One file per page, every N pages, or by ranges.
- *"Split statements.pdf into one file per page."*
- *"Split book.pdf into 1-20, 21-48 and 49-."*
- You get: the list of new files with their page ranges.

### remove_pdf_metadata
A copy without the hidden details (author, app, dates, XMP, document ID). Pages are untouched.
- *"Remove the metadata from offer.pdf before I send it."*
- You get: `offer (clean).pdf`, what was removed, and anything still found (normally nothing).

### read_invoice
Reads an invoice from a PDF with text, a `.txt` file, or an e-invoice XML (UBL, CII, XRechnung, Peppol, ZUGFeRD, Factur-X). A ZUGFeRD or Factur-X PDF is read from the data inside it.
- *"Read the invoice in Downloads/acme-march.pdf. When is it due and how much?"*
- You get: number, dates, seller, buyer, tax IDs, currency, subtotal, tax, total, the lines, and whether the sums agree.

### invoices_to_excel
Reads many invoices into one workbook (an Invoices sheet and a Lines sheet, or one flat sheet).
- *"Put all the invoices in Documents/bills/2026 into a spreadsheet."*
- You get: `invoices.xlsx`, and which invoices need checking or could not be read.

### make_invoice
Makes an invoice, quote, receipt, credit note or other kind as a PDF, from details you give. It can also make an e-invoice: XRechnung (UBL or CII), Peppol BIS 3.0, EN 16931 (UBL or CII), or a ZUGFeRD/Factur-X PDF with the data inside.
- *"Make an invoice from Acme GmbH to Beta SARL for 3 hours of consulting at €100 plus 19% VAT, as Factur-X."*
- You get: the PDF (and the XML), the totals, and for an e-invoice, anything missing that stopped it being made.

### format_citation
Formats references in APA 7, MLA 9, Chicago (notes or author-date), Harvard, IEEE, AMA 11, Vancouver or OSCOLA. Give the details, or paste references in any common style and they are read and reformatted.
- *"Put these references into APA: …"*
- *"Format this book in MLA: The Big Book by Jane Doe, Penguin, 2019."*
- You get: the reference list, each entry as plain text and Markdown (with italics), and the in-text citation, like "(Doe, 2019)". Anything the reader was unsure of is listed to check.
- With `DOCODILE_ALLOW_LOOKUP=1` you can also give DOIs or ISBNs to look up.

### convert_data
Converts pasted data between JSON, YAML, TOML, XML, JSON Lines, CSV, TSV and SQL inserts. No file involved.
- *"Turn this JSON into YAML: …"*
- You get: the converted text.

### hash_file
SHA-256 (or SHA-1, SHA-384, SHA-512, MD5) of a file, to compare with a published checksum.
- *"What's the SHA-256 of Downloads/installer.dmg?"*

## Limits

- **One file:** 200 MB by default (`DOCODILE_MAX_MB`). Documents and tables are also limited to 60 MB by the converter, as on the website.
- **Scanned PDFs and photos** have no text to read. Reading them (OCR) needs the website for now.
- **Characters the PDF fonts can't draw** (Chinese, Japanese, Korean, Arabic, Hebrew, Indian scripts, emoji, some symbols) show as "?" in PDFs made here. The website draws them with your device's fonts. The tool tells you when this happens; convert to DOCX instead, or use the website.
- **Formulas** drawn as pictures (for PDF output) need the website.
- **Website only for now** (they need a browser's canvas, workers or codecs): every picture conversion and image tool, PDF to images or PowerPoint or comic book, comic book to PDF, OCR, audio and video, archives (ZIP, 7Z, RAR, TAR), HEIC photos, the PDF editor, redaction, compress, protect and unlock, sign, the writing tools and the resume builder. `list_conversions` shows which routes are website only.

## Troubleshooting

- **The app doesn't show Docodile.** Check the path to `server.mjs` is right and absolute, then restart the app. Run `node /path/to/docodile/mcp/server.mjs ~/Documents` in a terminal: it should print `docodile: ready, 1 folder allowed, network off` and wait. Press Ctrl+C to stop it.
- **"Cannot find package '@modelcontextprotocol/sdk'".** Run `npm install` in the `mcp` folder.
- **"That path is outside the folders Docodile may use".** Add the folder to the arguments, or move the file into an allowed folder. The message lists the allowed folders.
- **"No folders are allowed yet".** The app was started from the top of the disk and sent no folders. Add folders after `server.mjs`.
- **"Part of this job needs a browser".** The file has pictures, scanned pages or sound the Node engines can't handle. Use the website.
- **Old Node.** `node --version` must say 20.6 or newer.
- **See what the server says.** Claude Desktop keeps its logs in `~/Library/Logs/Claude/mcp-server-docodile.log` (macOS) or `%APPDATA%\Claude\logs` (Windows).

## For developers

- `server.mjs`: the stdio server (MCP TypeScript SDK 1.x, `McpServer` and `registerTool`).
- `lib/engines.mjs`: loads the website's modules from `website/dist`. A module hook (`lib/hooks.mjs`) hands them `lib/node-libs.mjs` in place of the browser loader `libs.js`; `lib/dom.mjs` lends them `DOMParser` (xmldom for XML, linkedom for HTML).
- `lib/sandbox.mjs`: allowed folders, real paths, size cap, never overwrite.
- `lib/network.mjs`: replaces `fetch` for the whole process; refuses everything unless lookup is on, then only the three hosts.
- `lib/tools.mjs`: the tools, their input and output schemas.
- `npm test`: unit tests on the site's sample files, path and network refusals, and an end-to-end run over stdio with the SDK's client.
- `node scripts/unseen-check.mjs`: sends files made by other programs (LibreOffice, python-docx, openpyxl, ReportLab) through the server and opens every result with other readers (pdf.js, pypdf, pdftotext, python-docx, openpyxl).

The remote connector (for claude.ai and other apps that only take remote connectors) and the REST API are not built yet. See [docs/connectors.md](../docs/connectors.md).

## Credits

The engines are Docodile's own (`website/dist`) with the libraries it already bundles (licences in `website/dist/vendor/licenses`). The connector adds the [MCP TypeScript SDK](https://github.com/modelcontextprotocol/typescript-sdk) (MIT), [zod](https://github.com/colinhacks/zod) (MIT), [@xmldom/xmldom](https://github.com/xmldom/xmldom) (MIT) and [linkedom](https://github.com/WebReflection/linkedom) (ISC). Every package installed is MIT, ISC, BSD or Apache-2.0.
