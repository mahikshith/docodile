// "Read text from scans": images or scanned PDFs → text, a Word or Markdown
// file that keeps the layout of the scan, polish, or a searchable PDF.
import { recognize, joinPdfs, pdfPagesForOcr, blocksFromOcr, textFromOcr } from './conv-ocr.js';
import { toDocx, toMarkdown } from './conv-doc.js';
import { fileKind } from './actions.js';
import { dropZone } from './files.js';
import * as island from './island.js';
import { ocrLanguage, ocrLanguagePicker } from './ocr-note.js';
import { createStage, sampleButton } from './stage.js';

const $ = (id) => document.getElementById(id);
let generation = 0, result = null, baseName = 'scan', onPolish = null, lastList = null;
export const setOcrPolishHandler = (fn) => { onPolish = fn; };

export function showOcr(tool) {
  if (!tool) { if (stage.state === 'working') { generation++; stage.empty(); } return; }
  $('ocr-title').textContent = tool.title;
  $('ocr-description').textContent = tool.description;
}

// The stage: the scan goes in, a progress line while it is read, then the
// text with its ways out. Nothing saves by itself: the text is shown first.
const stage = createStage($('ocr-stage'), { onStartOver: () => { lastList = null; result = null; }, onPick: () => $('ocr-input').click() });
$('ocr-stage').querySelector('.stage-drop').append(sampleButton('scan', (files) => loadOcr(files)));

export async function loadOcr(list) {
  const version = ++generation;
  lastList = list;
  $('ocr-error').hidden = true; $('ocr-text').value = ''; result = null;
  const pdfs = list.filter((f) => fileKind(f) === 'pdf'), images = list.filter((f) => fileKind(f) === 'image');
  if (!pdfs.length && !images.length) { stage.error('That isn’t a scan or a photo.', { tip: 'Use photos or scans (JPG, PNG, WebP) or a scanned PDF.' }); return; }
  if (pdfs.length > 1 || (pdfs.length && images.length)) { stage.error('Use one PDF, or a set of images, at a time.', { tip: 'Join the PDFs first with Merge PDFs, or read them one by one.' }); return; }
  baseName = (list[0].name || 'scan').replace(/\.[^.]+$/, '');
  stage.files(list.slice(0, 50).map((file) => ({ file, action: { label: 'Change', run: () => $('ocr-input').click(), tip: 'Read a different scan' } })));
  const cancel = () => { generation++; lastList = null; stage.empty(); };
  const say = (text, fraction = null) => { if (version === generation) stage.working(text, fraction, cancel); };
  try {
    say('Getting pages ready…');
    const sources = pdfs.length ? await pdfPagesForOcr(new Uint8Array(await pdfs[0].arrayBuffer()), (n, total) => say('Preparing page ' + n + ' of ' + total + '…', n / total * 0.1)) : images;
    say('Starting the text reader…');
    result = await recognize(sources, { pdf: true, lang: ocrLanguage(), onPage: (n, total, p) => say('Reading page ' + n + ' of ' + total + '…', 0.1 + 0.9 * ((n - 1 + p) / total)) });
    if (version !== generation) return;
    const text = textFromOcr(result.pages);
    const confidence = Math.round(result.pages.reduce((s, p) => s + p.confidence, 0) / result.pages.length);
    $('ocr-text').value = text;
    $('ocr-summary').textContent = text.trim() ? 'Found ' + text.split(/\s+/).filter(Boolean).length.toLocaleString() + ' words on ' + result.pages.length + (result.pages.length === 1 ? ' page' : ' pages') + ' · ' + (confidence >= 85 ? 'clear read' : confidence >= 65 ? 'mostly clear, check it' : 'hard to read, check carefully') + fixedNote(result.pages) : 'No text found. Try a sharper photo with more light.';
    $('ocr-pdf').hidden = !result.pages.every((p) => p.pdf);
    stage.loaded();
    $('ocr-summary').focus({ preventScroll: true });
  } catch (error) { if (version === generation) stage.error(error.message, { tip: 'Try a sharper photo, or another language.' }); }
}

// What was put right before reading, said once for the whole file.
function fixedNote(pages) {
  const did = new Set(pages.flatMap((p) => p.fixed || [])), said = [];
  if (did.has('sheet')) said.push('page cut out of the photo');
  if (did.has('turn')) said.push('turned upright');
  if (did.has('tilt')) said.push('straightened');
  if (did.has('dark')) said.push('dark page read as light');
  return said.length ? ' · ' + said.join(', ') : '';
}

function fail(message) { $('ocr-error').textContent = message; $('ocr-error').hidden = false; }
$('ocr-language-again').append(ocrLanguagePicker(() => { if (lastList) loadOcr(lastList); }));

// Picking another language reads the same pictures again in it.
$('ocr-language').append(ocrLanguagePicker());
$('ocr-pick').addEventListener('click', () => $('ocr-input').click());
$('ocr-input').addEventListener('change', () => { const list = [...$('ocr-input').files]; $('ocr-input').value = ''; if (list.length) loadOcr(list); });
$('ocr-copy').addEventListener('click', async () => { try { await navigator.clipboard.writeText($('ocr-text').value); island.done('Copied', 'The text is on your clipboard'); } catch { $('ocr-text').select(); } });
// Word and Markdown are written from the structure found in the scan, not from the text box.
$('ocr-docx').addEventListener('click', async () => {
  if (!result) return;
  try { island.saveBlob(new Blob([await toDocx(blocksFromOcr(result.pages))], { type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' }), baseName + '.docx'); }
  catch (error) { fail('Couldn’t build the Word file: ' + error.message); }
});
$('ocr-md').addEventListener('click', () => { if (result) island.saveBlob(new Blob([toMarkdown(blocksFromOcr(result.pages))], { type: 'text/markdown;charset=utf-8' }), baseName + '.md'); });
$('ocr-save').addEventListener('click', () => island.saveBlob(new Blob([$('ocr-text').value], { type: 'text/plain;charset=utf-8' }), baseName + '.txt'));
$('ocr-polish').addEventListener('click', () => onPolish?.($('ocr-text').value, baseName + '.txt'));
$('ocr-pdf').addEventListener('click', async () => {
  if (!result?.pages.every((p) => p.pdf)) return;
  try { island.saveBlob(new Blob([await joinPdfs(result.pages.map((p) => p.pdf), result.pages.map((p) => p.pageWidth))], { type: 'application/pdf' }), baseName + '-searchable.pdf'); }
  catch (error) { fail('Couldn’t build the searchable PDF: ' + error.message); }
});
dropZone($('ocr-view'), loadOcr);
