// Opens a PDF with pdf.js (the copy the website ships) and returns its pages' text.
import { pdfjs, pdfjsOptions } from '../lib/node-libs.mjs';

export async function load(bytes) {
  const lib = await pdfjs();
  const doc = await lib.getDocument({ data: new Uint8Array(bytes), ...pdfjsOptions() }).promise;
  const pages = [];
  for (let n = 1; n <= doc.numPages; n++) {
    const content = await (await doc.getPage(n)).getTextContent();
    pages.push(content.items.map((i) => i.str || '').join(' ').replace(/\s+/g, ' '));
  }
  const info = (await doc.getMetadata()).info || {};
  await doc.destroy();
  return { pages, info };
}
