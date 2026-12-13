// Writes one e-invoice per format for every invoice in invoices.mjs, into the
// folder given as the argument (made if missing), one sub-folder per rule set:
//   node scripts/einvoice-bench/make.mjs /tmp/einv
// gives /tmp/einv/xrechnung/*.xml, /tmp/einv/peppol/*.xml and /tmp/einv/en/*.xml.
// Invoices the engine stops (problems) are listed and not written. See README.md.
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { FORMATS, einvoiceXml } from '../../dist/einvoice.js';
import { CASES, forFormat } from './invoices.mjs';

const out = process.argv[2];
if (!out) { console.error('Usage: node scripts/einvoice-bench/make.mjs <folder>'); process.exit(2); }
let made = 0, stopped = 0;
for (const f of FORMATS) {
  const dir = join(out, f.rules);
  mkdirSync(dir, { recursive: true });
  for (const [name, invoice] of CASES) {
    const got = einvoiceXml(forFormat(invoice, f.id));
    if (!got.xml) { stopped++; console.log('stopped ' + f.id + ' ' + name + ': ' + got.problems.map((p) => p.rule + ' ' + p.text).join(' | ')); continue; }
    writeFileSync(join(dir, name + '-' + f.id + '.xml'), got.xml);
    made++;
  }
}
console.log(made + ' files written, ' + stopped + ' stopped by problems.');
