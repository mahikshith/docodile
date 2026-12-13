// Writes a ZUGFeRD / Factur-X PDF for every invoice in invoices.mjs, in every look of the invoice maker
// in turn, into the folder given (made if missing):
//   node scripts/einvoice-bench/make-pdf.mjs /tmp/einv-pdf
// Check them with the Mustang project's validator (see README.md).
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { einvoiceXml } from '../../dist/einvoice.js';
import { invoicePdf } from '../../dist/invoice-pdf.js';
import { TEMPLATES } from '../../dist/invoice-model.js';
import * as libs from '../../tests/helpers/node-libs.mjs';
import { CASES, forFormat } from './invoices.mjs';

const out = process.argv[2];
if (!out) { console.error('Usage: node scripts/einvoice-bench/make-pdf.mjs <folder>'); process.exit(2); }
mkdirSync(out, { recursive: true });
let made = 0, stopped = 0, n = 0;
for (const [name, invoice] of CASES) {
  const inv = forFormat(invoice, 'facturx'), got = einvoiceXml(inv);
  if (!got.xml) { stopped++; console.log('stopped ' + name + ': ' + got.problems.map((p) => p.rule + ' ' + p.text).join(' | ')); continue; }
  const look = TEMPLATES[n++ % TEMPLATES.length];
  inv.settings = { ...inv.settings, template: look.id };
  const { bytes } = await invoicePdf(inv, libs, { hybrid: { xml: got.xml, date: inv.date } });
  writeFileSync(join(out, name + '-' + look.id + '.pdf'), bytes);
  made++;
}
console.log(made + ' files written, ' + stopped + ' stopped by problems.');
