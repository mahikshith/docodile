#!/usr/bin/env python3
"""Checks e-invoice XML files against the published rules.

  validate.py <profile> <file.xml> [more files]      profile: en | xrechnung | peppol
  validate.py --json <profile> <files...>            one JSON line per file

Per file: XSD (xmllint), then the EN 16931 rules (CEN's own XSLT), then the
profile's rules (XRechnung or Peppol schematron, compiled once with the ISO
skeleton). Prints every failed assertion with its id, flag and text.
A test tool: nothing here ships with the site. Needs Python with saxonche, xmllint, and the rule sets (README.md).
"""
import json, os, subprocess, sys
from saxonche import PySaxonProcessor

# Where the rule sets were cloned (see README.md); EINV_RULES names the folder that holds them.
HOME = os.environ.get('EINV_RULES', '/home/claude')
EN = f'{HOME}/connectingeurope/einvoicing-en16931'                        # github.com/ConnectingEurope/eInvoicing-EN16931
XR = f'{HOME}/itplr-kosit/xrechnung-schematron/src/validation/schematron'  # github.com/itplr-kosit/xrechnung-schematron
PEPPOL = f'{HOME}/openpeppol/peppol-bis-invoice-3/rules/sch'               # github.com/OpenPEPPOL/peppol-bis-invoice-3
ISO = f'{HOME}/sch-tools/schematron/trunk/schematron/code'                 # github.com/Schematron/schematron (ISO skeleton)
CACHE = os.environ.get('EINV_CACHE', f'{HOME}/harness/einv/compiled')
# The OASIS UBL 2.1 schemas, with the CCTS, xmldsig and XAdES schemas they import beside them in common/.
UBL_XSD = os.environ.get('EINV_UBL_XSD', f'{HOME}/harness/einv/xsd/ubl')
XSD = {
    'ubl-invoice': f'{UBL_XSD}/maindoc/UBL-Invoice-2.1.xsd',
    'ubl-creditnote': f'{UBL_XSD}/maindoc/UBL-CreditNote-2.1.xsd',
    'cii': f'{EN}/cii/schema/D16B SCRDM (Subset)/uncoupled clm/CII/uncefact/data/standard/CrossIndustryInvoice_100pD16B.xsd',
}

proc = PySaxonProcessor(license=False)
xslt = proc.new_xslt30_processor()


def compile_sch(sch, name):
    out = f'{CACHE}/{name}.xsl'
    if os.path.exists(out) and os.path.getmtime(out) > os.path.getmtime(sch):
        return out
    os.makedirs(CACHE, exist_ok=True)
    a, b = f'{CACHE}/{name}.1.sch', f'{CACHE}/{name}.2.sch'
    xslt.transform_to_file(source_file=sch, stylesheet_file=f'{ISO}/iso_dsdl_include.xsl', output_file=a)
    xslt.transform_to_file(source_file=a, stylesheet_file=f'{ISO}/iso_abstract_expand.xsl', output_file=b)
    xslt.transform_to_file(source_file=b, stylesheet_file=f'{ISO}/iso_svrl_for_xslt2.xsl', output_file=out)
    return out


_exec = {}


def run(sheet, file):
    if sheet not in _exec:
        _exec[sheet] = xslt.compile_stylesheet(stylesheet_file=sheet)
    svrl = _exec[sheet].transform_to_string(source_file=file)
    doc = proc.parse_xml(xml_text=svrl)
    xp = proc.new_xpath_processor()
    xp.declare_namespace('svrl', 'http://purl.oclc.org/dsdl/svrl')
    xp.set_context(xdm_item=doc)
    found = []
    items = xp.evaluate('//svrl:failed-assert')
    if items is not None:
        for i in range(items.size):
            node = items.item_at(i).get_node_value()
            xp2 = proc.new_xpath_processor()
            xp2.declare_namespace('svrl', 'http://purl.oclc.org/dsdl/svrl')
            xp2.set_context(xdm_item=node)
            get = lambda q: (xp2.evaluate_single(q).string_value if xp2.evaluate_single(q) is not None else '')
            found.append({'id': get('string(@id)'), 'flag': get('string(@flag)') or 'fatal', 'at': get('string(@location)'), 'text': ' '.join(get('string(svrl:text)').split())})
    return found


def kind(file):
    head = open(file, 'rb').read(4000).decode('utf-8', 'replace')
    if 'CrossIndustryInvoice' in head:
        return 'cii'
    return 'ubl-creditnote' if '<CreditNote' in head or ':CreditNote' in head else 'ubl-invoice'


def check(profile, file):
    k = kind(file)
    out = {'file': file, 'kind': k, 'xsd': [], 'rules': []}
    xsd = XSD[k]
    if os.path.exists(xsd):
        r = subprocess.run(['xmllint', '--noout', '--schema', xsd, file], capture_output=True, text=True)
        if r.returncode:
            out['xsd'] = [l for l in r.stderr.splitlines() if 'fails to validate' not in l][:20]
    else:
        out['xsd'] = ['(no XSD at ' + xsd + ')']
    syntax = 'cii' if k == 'cii' else 'ubl'
    out['rules'] += run(f'{EN}/{syntax}/xslt/EN16931-{syntax.upper()}-validation.xslt', file)
    if profile == 'xrechnung':
        out['rules'] += run(compile_sch(f'{XR}/{syntax}/XRechnung-{syntax.upper()}-validation.sch', f'xrechnung-{syntax}'), file)
    if profile == 'peppol':
        out['rules'] += run(compile_sch(f'{PEPPOL}/PEPPOL-EN16931-{syntax.upper()}.sch', f'peppol-{syntax}'), file)
    return out


if __name__ == '__main__':
    args = sys.argv[1:]
    as_json = args and args[0] == '--json'
    if as_json:
        args = args[1:]
    profile, files = args[0], args[1:]
    bad = 0
    for f in files:
        try:
            res = check(profile, f)
        except Exception as e:  # a file that is not XML at all
            res = {'file': f, 'kind': '?', 'xsd': [str(e)[:300]], 'rules': []}
        fatal = [r for r in res['rules'] if r['flag'] == 'fatal']
        ok = not res['xsd'] and not fatal
        bad += 0 if ok else 1
        if as_json:
            print(json.dumps(res))
            continue
        print(('OK   ' if ok else 'FAIL ') + os.path.basename(f) + f"  [{res['kind']}]" + (f"  {len(res['rules']) - len(fatal)} warnings" if len(res['rules']) > len(fatal) else ''))
        for l in res['xsd']:
            print('   xsd: ' + l[:300])
        for r in res['rules']:
            print(f"   {r['flag']:8} {r['id']}: {r['text'][:260]}")
    sys.exit(1 if bad else 0)
