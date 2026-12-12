# The document model

Every document conversion reads the source into one block list and writes the
target from it. Add a reader or a writer, never a pairwise converter. Two
routes skip the block list because they are about page layout, not text flow:
PowerPoint to PDF (`pptx-render.js`) and PDF to PowerPoint (`pdf-to-pptx.js`).

A document is `{ title, blocks, page?, font?, bodySize?, leading? }`. `page` is
`{ width, height, top, right, bottom, left }` in points, `font` is the body
font's name (or just `serif` / `sans` from a PDF), and `bodySize` and `leading`
are the body text's size and line pitch in points (PDF sources only).

## Runs

Inline text is a list of runs. A run is `{ text }` plus any of:

| Field | Meaning |
| --- | --- |
| `b`, `i`, `u`, `s` | bold, italic, underline, strikethrough |
| `code` | inline code (monospace) |
| `sup`, `sub` | superscript, subscript |
| `href` | link target (http, https or mailto only) |
| `color` | text colour as `RRGGBB` |
| `mark` | highlighted text |
| `size` | font size in points, only when the source sets one that matters |

| `math` | a formula: `{ mml, tex?, display? }`. `mml` is MathML, `tex` is LaTeX when the source had it, `display` marks a formula on its own line. `text` holds a plain reading (`x=(a+b)/2`) for writers that can't draw maths |
| `pic` | a small picture set inside the line: `{ bytes, mime, width, height, depth }` in CSS pixels. `depth` is how far it hangs below the baseline. `text` holds its alt text |

A `\n` inside `text` is a line break. Runs with `math` or `pic` are never merged with their neighbours.

## Blocks

| `t` | Fields | Notes |
| --- | --- | --- |
| `h` | `level` 1-6, `runs`, `align?`, `color?`, `size?` | heading. `color` and `size` only when the source sets them |
| `p` | `runs`, `align?`, `indent?`, `hang?`, `line?` | paragraph. `indent` is a list depth for text that continues a list item. `hang` is a hanging indent in points (first line at the margin, the rest that far in; a tab near the start ends a label such as `[1]` that sits in the hanging space). `line` is the line spacing as a multiple (2 is double). Word, PDF and HTML use them; the others ignore them |
| `li` | `ordered`, `depth`, `n`, `runs`, `task?` | one list item. `n` is its number. `task` is `true`/`false` for a checkbox item |
| `code` | `text`, `lang?` | code block, whitespace kept |
| `quote` | `runs` | one quoted paragraph |
| `hr` | | horizontal rule |
| `table` | `rows`, `align?`, `head?`, `widths?` | `rows[r][c]` is a list of runs. `align[c]` is `left`, `center` or `right`. `head` is the number of header rows (default 1). A cell array may carry `span` (columns); the cells it covers are empty arrays marked `merged`. `widths[c]` is each column's share of the text width (0 to 1) |
| `img` | `bytes`, `mime`, `width`, `height`, `alt?` | `bytes` is a `Uint8Array` of a PNG or JPEG. Width and height are in CSS pixels (96 per inch) |
| `break` | | page break |

Any block may carry `quote: n`, the depth of the block quote it sits in.
A block from a PDF may carry `cols: 2` or `3` (it was set in that many
columns), and a paragraph may carry `aside: { x, width }` (a note in the page
margin, in points from the page's left edge). A picture may carry `formula`
(it is a formula lifted from a PDF) and `left` (points in from the column's
left edge). Only the Word writer uses these; the others ignore them.
`align` is `left`, `center`, `right` or `justify`.

Writers must accept every block type and never throw on an unknown field.
Readers only emit what they are sure of.
