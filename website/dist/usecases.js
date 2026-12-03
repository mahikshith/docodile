// Real jobs people come with, each linked straight to the tools that do it,
// in the order they'd use them. A step is a tool id or a "from>to" route.
import { tools } from './tools.js';
import { FORMATS } from './convert.js';

export const USE_CASES = [
  { id: 'job', icon: 'file', title: 'Apply for a job', line: 'Send a clean PDF that opens anywhere.', steps: ['word-to-pdf', 'pdf-compress', 'metadata'] },
  { id: 'form', icon: 'image', title: 'Send a scanned form', line: 'Visa, bank or school forms from phone photos.', steps: ['scan-pages', 'pdf-sign', 'pdf-compress'] },
  { id: 'lease', icon: 'pen', title: 'Sign a lease or contract', line: 'Sign, then lock it before it goes out.', steps: ['pdf-sign', 'pdf-protect'] },
  { id: 'expenses', icon: 'merge', title: 'Claim expenses', line: 'Receipts into one file for finance.', steps: ['scan-pages', 'pdf-merge', 'pdf-compress'] },
  { id: 'email', icon: 'compress', title: 'Email a big file', line: 'Under the attachment limit.', steps: ['pdf-compress', 'image-compress', 'archives'] },
  { id: 'edit', icon: 'edit', title: 'Edit a PDF you were sent', line: 'Into Word, fix it, back to PDF.', steps: ['pdf-to-word', 'word-to-pdf'] },
  { id: 'share', icon: 'shield', title: 'Share photos safely', line: 'Drop the GPS location and camera details.', steps: ['metadata', 'image-compress'] },
  { id: 'notes', icon: 'eye', title: 'Turn photos of notes into text', line: 'Whiteboards, handouts and book pages.', steps: ['ocr', 'images-to-docx'] },
  { id: 'slides', icon: 'grid', title: 'Make a photo slideshow', line: 'One photo per slide, ready to present.', steps: ['images-to-pptx', 'pptx>pdf'] },
  { id: 'study', icon: 'hash', title: 'Build a study pack', line: 'Merge chapters, number pages, mark it.', steps: ['pdf-merge', 'pdf-numbers', 'pdf-watermark'] },
  { id: 'pages', icon: 'split', title: 'Send only some pages', line: 'Pull out, reorder or turn pages.', steps: ['pdf-split', 'pdf-organize'] },
  { id: 'locked', icon: 'unlock', title: 'Open a locked bank statement', line: 'Type the password once, keep an open copy.', steps: ['pdf-unlock', 'pdf-to-word'] },
  { id: 'sheet', icon: 'table', title: 'Share a spreadsheet', line: 'A readable PDF, or CSV for another app.', steps: ['xlsx>pdf', 'excel-to-csv'] },
  { id: 'interview', icon: 'resume', title: 'Land the interview', line: 'A resume that gets past the bots, plus a letter.', steps: ['resume', 'resume-check', 'resume-tailor', 'cover-letter'] },
  { id: 'duplex', icon: 'merge', title: 'Scan both sides on a one-sided scanner', line: 'Scan fronts, flip the stack, scan backs.', steps: ['pdf-interleave', 'pdf-remove-blank', 'pdf-compress'] },
  { id: 'fill-form', icon: 'pen', title: 'Fill in and send a form', line: 'Type the answers, lock them, attach it.', steps: ['pdf-form', 'pdf-sign', 'pdf-compress'] },
  { id: 'config', icon: 'code', title: 'Move data between apps', line: 'JSON, YAML, XML or CSV, as the app needs it.', steps: ['data-convert', 'csv>sql'] },
  { id: 'draft', icon: 'sparkle', title: 'Remove the AI slop from a draft', line: 'Sound like a person again, in one click.', steps: ['light-edit', 'writing-check', 'word-humanize'] },
  { id: 'audio', icon: 'audio', title: 'Keep the sound from a video', line: 'A lecture or song as MP3.', steps: ['video-to-audio', 'audio-convert'] },
  { id: 'broken', icon: 'wrench', title: 'Rescue a file that won’t open', line: 'Repair a PDF or unpack an archive.', steps: ['pdf-repair', 'archives'] },
];

const byId = new Map(tools.map((t) => [t.id, t]));
// What a step links to and says.
export function stepLink(step) {
  if (step.includes('>')) {
    const [from, to] = step.split('>');
    if (!FORMATS[from] || !FORMATS[to]) return null;
    return { href: '#convert?from=' + from + '&to=' + to, title: FORMATS[from].label + ' → (to) ' + FORMATS[to].label, tip: 'Convert ' + FORMATS[from].label + ' to ' + FORMATS[to].label };
  }
  const tool = byId.get(step);
  if (!tool || tool.state !== 'ready') return null;
  return { href: '#' + tool.id, title: tool.title, tip: tool.description.split(/(?<=\.)\s/)[0] };
}
