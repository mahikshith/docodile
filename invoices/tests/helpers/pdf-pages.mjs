// Reads a PDF's lines with the site's own extractor, using pdf.js in Node.
import { extractPage } from '../../../website/dist/pdf-extract.js';

let lib;
const pdfjs = async () => {
  if (lib) return lib;
  // pdf.js prints a note about its legacy build in Node; the modern build works.
  const warn = console.log;
  console.log = (...a) => { if (!/legacy/.test(a[0])) warn(...a); };
  lib = await import('../../dist/vendor/pdfjs/pdf.min.mjs');
  console.log = warn;
  lib.GlobalWorkerOptions.workerSrc = new URL('../../dist/vendor/pdfjs/pdf.worker.min.mjs', import.meta.url).pathname;
  return lib;
};

export async function pdfPages(bytes) {
  const pdf = await pdfjs();
  const warn = console.log;
  console.log = (...a) => { if (!/legacy/.test(a[0])) warn(...a); };
  try {
    const doc = await pdf.getDocument({ data: new Uint8Array(bytes), isEvalSupported: false, verbosity: 0 }).promise;
    const pages = [];
    for (let n = 1; n <= doc.numPages; n++) pages.push(await extractPage(await doc.getPage(n), pdf, { images: false }));
    await doc.destroy();
    return pages;
  } finally { console.log = warn; }
}
