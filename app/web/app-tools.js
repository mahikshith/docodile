// The Android app's tools, in five groups. This is the one place to add or move
// a tool in the app. Plain data, no imports, so the app's own screens load fast.
//
//   title   the tool card's title on the site (catalog.js); check-app.mjs fails if none matches
//   short   the name on a tile when the title is long
//   href    the site page that runs it (site.html + href), checked against the card
//   screen  the app's own screen for it (app/ui/jobs.js); without one the site page opens
//   accepts the kinds of file it takes, for "Do more with this file" and shared files
//   words   everyday words for the app's search
export const GROUPS = [
  { id: 'scan', label: 'Scan', tools: [
    { title: 'Scan pages with your phone', short: 'Scan pages', icon: 'scan', href: '#scan-pages', screen: 'scan', accepts: ['image'], words: 'camera photo paper document receipt scanner' },
    { title: 'Read text from scans', short: 'Read text', icon: 'ocr', href: '#ocr', accepts: ['image', 'pdf'], words: 'ocr text copy words photo' },
    { title: 'Images to PDF', icon: 'images-pdf', href: '#images-to-pdf', screen: 'images-to-pdf', accepts: ['image'], words: 'photos jpg png pictures into pdf' },
    { title: 'Straighten crooked scans', short: 'Straighten scans', icon: 'straighten', href: '#pdf-straighten', accepts: ['pdf'], words: 'tilt skew level crooked' },
    { title: 'Make a QR code', icon: 'qr-make', href: '#qr-make', accepts: [], words: 'qr link wifi barcode' },
    { title: 'Read a QR code', icon: 'qr-read', href: '#qr-read', accepts: ['image'], words: 'qr scan link barcode' },
  ] },
  { id: 'pdf', label: 'PDF', tools: [
    { title: 'PDF editor', short: 'Edit a PDF', icon: 'pdf-edit', href: '#pdf-edit', accepts: ['pdf'], words: 'edit change text add words picture highlight' },
    { title: 'Sign a PDF', icon: 'sign', href: '#pdf-sign', screen: 'sign', accepts: ['pdf'], words: 'signature sign draw contract' },
    { title: 'Fill in a PDF form', short: 'Fill in a form', icon: 'form', href: '#pdf-form', accepts: ['pdf'], words: 'form fill fields type' },
    { title: 'Merge PDFs', icon: 'merge', href: '#pdf-merge', screen: 'merge', accepts: ['pdf'], words: 'join combine together one file' },
    { title: 'Split a PDF', icon: 'split', href: '#pdf-split', screen: 'split', accepts: ['pdf'], words: 'split cut pages extract separate' },
    { title: 'Reorder and rotate pages', short: 'Reorder pages', icon: 'organize', href: '#pdf-organize', accepts: ['pdf'], words: 'reorder rotate turn delete pages order' },
    { title: 'Compress a PDF', icon: 'compress', href: '#pdf-compress', screen: 'compress', accepts: ['pdf'], words: 'compress shrink smaller reduce size email' },
    { title: 'Add a password', icon: 'lock', href: '#pdf-protect', accepts: ['pdf'], words: 'password lock protect encrypt' },
    { title: 'Remove a password', icon: 'unlock', href: '#pdf-unlock', accepts: ['pdf'], words: 'unlock password remove open' },
    { title: 'Black out private info', short: 'Black out info', icon: 'redact', href: '#pdf-redact', accepts: ['pdf'], words: 'redact hide black out private' },
    { title: 'Add page numbers', icon: 'numbers', href: '#pdf-numbers', accepts: ['pdf'], words: 'page numbers number' },
    { title: 'Add a watermark', icon: 'watermark', href: '#pdf-watermark', accepts: ['pdf'], words: 'watermark stamp draft confidential' },
    { title: 'PDF to images', icon: 'pdf-images', href: '#pdf-to-images', accepts: ['pdf'], words: 'pdf to jpg png pictures pages' },
    { title: 'Metadata wiper', short: 'Wipe hidden info', icon: 'wipe', href: '#metadata', accepts: ['pdf', 'image', 'word'], words: 'metadata location exif author hidden info' },
  ] },
  { id: 'convert', label: 'Convert', tools: [
    { title: 'Word to PDF', icon: 'word-pdf', href: '#word-to-pdf', screen: 'word-to-pdf', accepts: ['word'], words: 'docx doc word into pdf' },
    { title: 'Excel to PDF', icon: 'excel-pdf', href: '#convert?from=xlsx&to=pdf', accepts: ['sheet'], words: 'xlsx spreadsheet sheet into pdf' },
    { title: 'PowerPoint to PDF', icon: 'slides-pdf', href: '#convert?from=pptx&to=pdf', accepts: ['slides'], words: 'pptx slides deck presentation into pdf' },
    { title: 'PDF to Word', icon: 'pdf-word', href: '#pdf-to-word', screen: 'pdf-to-word', accepts: ['pdf'], words: 'pdf into docx word edit' },
    { title: 'PDF to Excel', icon: 'pdf-excel', href: '#convert?from=pdf&to=xlsx', accepts: ['pdf'], words: 'pdf tables into xlsx spreadsheet' },
    { title: 'Convert any file', icon: 'convert', href: '#convert', accepts: ['pdf', 'image', 'word', 'sheet', 'slides', 'text'], words: 'convert change format file type' },
    { title: 'Convert images', icon: 'image-convert', href: '#image-convert', accepts: ['image'], words: 'jpg png webp heic convert photo format' },
    { title: 'WebP to JPG', icon: 'webp-jpg', href: '#convert?from=webp&to=jpg', accepts: ['image'], words: 'webp jpg jpeg' },
  ] },
  { id: 'images', label: 'Images', tools: [
    { title: 'Compress images', icon: 'image-compress', href: '#image-compress', screen: 'image-compress', accepts: ['image'], words: 'compress shrink smaller photo size' },
    { title: 'Resize images', icon: 'resize', href: '#image-resize', accepts: ['image'], words: 'resize smaller pixels dimensions' },
    { title: 'Crop images', icon: 'crop', href: '#image-crop', accepts: ['image'], words: 'crop cut square frame' },
    { title: 'Blur or hide part of a photo', short: 'Blur part of a photo', icon: 'blur', href: '#image-blur', accepts: ['image'], words: 'blur pixelate hide face plate' },
    { title: 'Convert images', icon: 'image-convert', href: '#image-convert', accepts: ['image'], words: 'jpg png webp heic convert photo format' },
    { title: 'Metadata wiper', short: 'Wipe hidden info', icon: 'wipe', href: '#metadata', accepts: ['pdf', 'image', 'word'], words: 'metadata location exif author hidden info' },
  ] },
  { id: 'invoices', label: 'Invoices', tools: [
    { title: 'Invoice maker', icon: 'invoice', href: '#invoice', screen: 'invoice', accepts: [], words: 'invoice bill client business' },
    { title: 'Quote maker', icon: 'quote', href: '#quote', accepts: [], words: 'quote estimate price' },
    { title: 'Receipt maker', icon: 'receipt', href: '#receipt', accepts: [], words: 'receipt paid payment' },
    { title: 'Invoices to Excel', icon: 'invoice-excel', href: '#invoice-to-excel', accepts: ['pdf', 'image'], words: 'invoice read numbers totals spreadsheet bookkeeping' },
  ] },
];

// The row of quick tools on Home, by title.
export const QUICK = ['Merge PDFs', 'Compress a PDF', 'Sign a PDF', 'Word to PDF', 'Images to PDF', 'Invoice maker'];
export const WEBSITE = 'https://mahikshith.github.io/docodile/';

// Every tool once (two appear in two groups), each with its group.
export function allTools() {
  const seen = new Map();
  for (const group of GROUPS) for (const tool of group.tools) if (!seen.has(tool.title)) seen.set(tool.title, { ...tool, group: group.id });
  return [...seen.values()];
}
export const toolByTitle = (title) => allTools().find((tool) => tool.title === title) || null;
// The site's address for a tool's page, inside the app.
export const sitePage = (tool) => './site.html' + tool.href;
