# E-invoice bench

`invoices.mjs` holds the test invoices (written for this project: German, Dutch, British, French
and other sellers; both tax modes, discounts, shipping, every zero-VAT category, credit notes,
payments, rounding, yen, 500 lines, awkward characters). `make.mjs` writes one XML per invoice
and format with `dist/einvoice.js`:

```sh
cd website
node scripts/einvoice-bench/make.mjs /tmp/einv
```

That gives `/tmp/einv/en/` (EN 16931 in UBL and CII), `/tmp/einv/xrechnung/` (XRechnung UBL and CII)
and `/tmp/einv/peppol/` (Peppol BIS Billing 3.0). Invoices the engine stops are listed instead of written.

## Checking the files

`validate.py <en|xrechnung|peppol> files…` checks each file with the official rule sets: the XSD
(xmllint), then CEN's EN 16931 rules (their XSLT), then the XRechnung or Peppol schematron
(compiled once with the ISO schematron skeleton). It exits 1 on any fatal finding; warnings are not
failures. It needs Python with `saxonche`, `xmllint`, and clones of the rule sets, whose places are
at the top of the script (`EINV_RULES` names the folder that holds them). Nothing from those rule
sets is copied into this repository.

```sh
cd /tmp/einv
for r in en xrechnung peppol; do python /path/to/validate.py $r $r/*.xml; done
```

## Random invoices

`fuzz.mjs <folder> <count> [seed]` makes random invoices (mixed rates, negative lines, discounts,
shipping, rounding, part payments, yen, eight seller countries, every VAT category), writes every
one the engine accepts in all five formats, says why the others were stopped, and checks that the
payable amount and the VAT in each file equal `totals()`. Run `validate.py` over its folders the
same way. On 13 December 2026: 400 invoices (seeds 20261213 and 777), 1,131 files, all pass.
