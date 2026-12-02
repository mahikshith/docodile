// Pages for the second set of text and developer helpers. dev-ui.js hands in
// its small page-building helpers and adds these to its list of pages.
import * as more from './dev-more.js';

export function morePages({ el, button, area, note, table, row, copyButton }) {
  const field = (label, control) => el('label', {}, label + ' ', control);
  const check = (label, on = true) => { const box = el('input', { type: 'checkbox' }); box.checked = on; return [box, el('label', {}, box, ' ' + label)]; };

  function passwordPage() {
    const length = el('input', { class: 'text-input', type: 'number', min: 4, max: 256, value: 20, 'aria-label': 'Length' });
    const [lower, lowerLabel] = check('a-z'), [upper, upperLabel] = check('A-Z'), [digits, digitsLabel] = check('0-9'), [symbols, symbolsLabel] = check('Symbols');
    const [plain, plainLabel] = check('Skip look-alikes (l, 1, O, 0)', false);
    const output = el('input', { class: 'text-input dev-wide dev-mono', readOnly: true, 'aria-label': 'Password' });
    const status = note('');
    const make = () => {
      try {
        const made = more.password({ length: Number(length.value), lower: lower.checked, upper: upper.checked, digits: digits.checked, symbols: symbols.checked, noLookalikes: plain.checked });
        output.value = made.text; status.classList.remove('dev-bad');
        status.textContent = more.strength(made.bits) + ' · about ' + made.bits + ' bits. Made on this device and never sent anywhere.';
      } catch (error) { output.value = ''; status.textContent = error.message; status.classList.add('dev-bad'); }
    };
    for (const control of [length, lower, upper, digits, symbols, plain]) control.addEventListener('change', make);
    make();
    return [el('div', { class: 'dev-row' }, output), el('div', { class: 'dev-row' }, button('Make another', make, { primary: true }), copyButton(() => output.value)), el('div', { class: 'dev-row' }, field('Length', length), lowerLabel, upperLabel, digitsLabel, symbolsLabel, plainLabel), status];
  }

  function colourPage() {
    const input = el('input', { class: 'text-input', value: '#c8f53b', 'aria-label': 'Colour', placeholder: '#c8f53b, rgb(200, 245, 59) or hsl(75, 90%, 60%)' });
    const picker = el('input', { type: 'color', value: '#c8f53b', 'aria-label': 'Pick a colour', class: 'dev-swatch' });
    const out = el('div'), status = note('');
    const update = () => {
      const colour = more.readColour(input.value);
      if (!colour) { out.replaceChildren(); status.textContent = input.value.trim() ? 'Can’t read that as a colour. Try #ff8800 or rgb(255, 136, 0).' : ''; status.classList.add('dev-bad'); return; }
      status.classList.remove('dev-bad');
      const forms = more.colourForms(colour);
      picker.value = forms.hex.slice(0, 7);
      const grade = (ratio) => ratio >= 7 ? 'easy to read' : ratio >= 4.5 ? 'fine for body text' : ratio >= 3 ? 'large text only' : 'too faint for text';
      status.textContent = 'As text on white: ' + forms.onWhite + ' to 1, ' + grade(forms.onWhite) + '. On black: ' + forms.onBlack + ' to 1, ' + grade(forms.onBlack) + '.';
      out.replaceChildren(table([['HEX', forms.hex], ['RGB', forms.rgb], ['HSL', forms.hsl], ['HSV', forms.hsv], ['CMYK', forms.cmyk]].map(([k, v]) => row(k, v, copyButton(() => v)))));
    };
    input.addEventListener('input', update);
    picker.addEventListener('input', () => { input.value = picker.value; update(); });
    update();
    return [el('div', { class: 'dev-row' }, picker, input), status, out];
  }

  function cronPage() {
    const input = el('input', { class: 'text-input dev-wide dev-mono', value: '*/15 9-17 * * 1-5', 'aria-label': 'Cron line', placeholder: 'minute hour day month weekday' });
    const says = el('p', { class: 'dev-big' }), out = el('div'), status = note('Five parts: minute, hour, day of the month, month, weekday. Shortcuts like @daily work too.');
    const update = () => {
      try {
        says.textContent = more.explainCron(input.value);
        const runs = more.nextRuns(input.value, new Date(), 5);
        const zone = Intl.DateTimeFormat().resolvedOptions().timeZone;
        out.replaceChildren(runs.length ? table(runs.map((d, i) => row(i ? 'Then' : 'Next run', d.toLocaleString(undefined, { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' })))) : note('That date never comes, so this never runs.', true));
        status.classList.remove('dev-bad'); status.textContent = 'Times are in your time zone (' + zone + '). A server may use another.';
      } catch (error) { says.textContent = ''; out.replaceChildren(); status.textContent = error.message; status.classList.add('dev-bad'); }
    };
    input.addEventListener('input', update);
    update();
    const sample = (label, line) => button(label, () => { input.value = line; update(); });
    return [input, el('div', { class: 'dev-row' }, sample('Every 5 minutes', '*/5 * * * *'), sample('Weekdays at 9', '0 9 * * 1-5'), sample('Midnight daily', '0 0 * * *'), sample('First of the month', '0 0 1 * *'), sample('Sundays at 3 am', '0 3 * * 0')), says, status, out];
  }

  function chmodPage() {
    const input = el('input', { class: 'text-input dev-mono', value: '755', 'aria-label': 'Permissions', placeholder: '755 or rwxr-xr-x' });
    const boxes = ['Owner', 'Group', 'Everyone else'].map((who, i) => ['Read', 'Change', 'Run'].map((what, j) => { const box = el('input', { type: 'checkbox', 'aria-label': who + ': ' + what.toLowerCase() }); box.dataset.bit = String((4 >> j) << ((2 - i) * 3)); return box; }));
    const out = el('div'), status = note('');
    const show = (mode) => {
      const forms = more.modeForms(mode);
      for (const box of boxes.flat()) box.checked = !!(mode & Number(box.dataset.bit));
      out.replaceChildren(table([row('Number', forms.octal, copyButton(() => forms.octal)), row('Letters', forms.symbolic, copyButton(() => forms.symbolic)), row('Command', forms.command, copyButton(() => forms.command))]), el('ul', { class: 'dev-list' }, forms.plain.map((line) => el('li', {}, line + '.'))));
    };
    const update = () => {
      const mode = more.readMode(input.value);
      if (mode === null) { status.textContent = input.value.trim() ? 'Use three or four digits from 0 to 7, or letters like rwxr-xr-x.' : ''; status.classList.add('dev-bad'); return; }
      status.textContent = ''; status.classList.remove('dev-bad'); show(mode);
    };
    input.addEventListener('input', update);
    for (const box of boxes.flat()) box.addEventListener('change', () => { const mode = boxes.flat().reduce((sum, b) => sum + (b.checked ? Number(b.dataset.bit) : 0), 0); input.value = more.modeForms(mode).octal; show(mode); status.textContent = ''; });
    update();
    const grid = el('table', { class: 'dev-table dev-perm' }, el('thead', {}, el('tr', {}, el('th', {}, ''), el('th', {}, 'Read'), el('th', {}, 'Change'), el('th', {}, 'Run'))), el('tbody', {}, ['Owner', 'Group', 'Everyone else'].map((who, i) => el('tr', {}, el('th', {}, who), boxes[i].map((box) => el('td', {}, box))))));
    return [el('div', { class: 'dev-row' }, input), status, grid, out];
  }

  function basePage() {
    const input = el('input', { class: 'text-input dev-wide dev-mono', value: '255', 'aria-label': 'Number', placeholder: '255, 0xff or 0b11111111' });
    const from = el('select', { 'aria-label': 'Written in' }, new Option('Decimal (base 10)', '10'), new Option('Hex (base 16)', '16'), new Option('Binary (base 2)', '2'), new Option('Octal (base 8)', '8'));
    const out = el('div'), status = note('Any size of whole number. Spaces and underscores are ignored; 0x, 0b and 0o at the start set the base.');
    const update = () => {
      const value = more.readNumber(input.value, Number(from.value));
      if (value === null) { out.replaceChildren(); status.textContent = input.value.trim() ? 'That isn’t a whole number in ' + from.selectedOptions[0].text.split(' ')[0].toLowerCase() + '.' : ''; status.classList.add('dev-bad'); return; }
      status.classList.remove('dev-bad'); status.textContent = 'Any size of whole number. Spaces and underscores are ignored; 0x, 0b and 0o at the start set the base.';
      const forms = more.numberForms(value);
      out.replaceChildren(table([['Decimal', forms.decimal], ['Hex', forms.hex], ['Binary', forms.binary], ['Binary in bytes', forms.grouped], ['Octal', forms.octal]].map(([k, v]) => row(k, v, copyButton(() => v)))));
    };
    input.addEventListener('input', update); from.addEventListener('change', update);
    update();
    return [el('div', { class: 'dev-row' }, input, field('Written in', from)), status, out];
  }

  function sizePage() {
    const input = el('input', { class: 'text-input', value: '1.5 GB', 'aria-label': 'Size', placeholder: '1.5 GB, 700 MiB or 100 mbit' });
    const out = el('div'), status = note('KB, MB and GB count in thousands, the way drives and downloads are sold. KiB, MiB and GiB count in 1,024s, the way Windows shows sizes.');
    const update = () => {
      const bytes = more.readSize(input.value);
      if (bytes === null) { out.replaceChildren(); status.classList.add('dev-bad'); status.textContent = input.value.trim() ? 'Write a number and a unit, like 250 MB.' : ''; return; }
      status.classList.remove('dev-bad'); status.textContent = 'KB, MB and GB count in thousands, the way drives and downloads are sold. KiB, MiB and GiB count in 1,024s, the way Windows shows sizes.';
      const forms = more.sizeForms(bytes);
      out.replaceChildren(table([...forms.decimal, ...forms.binary, ...forms.bits].map(([k, v]) => row(k, v, copyButton(() => v)))), el('p', { class: 'dev-note' }, 'Time to send it: ' + forms.transfer.map(([k, v]) => v + ' ' + k.replace(/^On/, 'on')).join(', ') + '.'));
    };
    input.addEventListener('input', update);
    update();
    return [el('div', { class: 'dev-row' }, input), status, out];
  }

  function sqlPage() {
    const input = area({ rows: 8, placeholder: 'Paste SQL', 'aria-label': 'SQL' });
    const output = area({ rows: 12, readOnly: true, 'aria-label': 'Tidied SQL' });
    const [upper, upperLabel] = check('Capital keywords');
    const update = () => { output.value = input.value.trim() ? more.formatSql(input.value, { upper: upper.checked }) : ''; };
    input.addEventListener('input', update); upper.addEventListener('change', update);
    return [input, el('div', { class: 'dev-row' }, upperLabel, copyButton(() => output.value)), output, note('Lays out the usual statements: SELECT, INSERT, UPDATE, DELETE and joins. Text inside quotes is never touched.')];
  }

  function jsonPage() {
    const input = area({ rows: 10, placeholder: 'Paste JSON', 'aria-label': 'JSON' });
    const output = area({ rows: 12, readOnly: true, 'aria-label': 'Result' });
    const spaces = el('select', { 'aria-label': 'Indent' }, new Option('2 spaces', '2'), new Option('4 spaces', '4'), new Option('Tabs', 'tab'), new Option('One line (smallest)', 'min'));
    const [sort, sortLabel] = check('Sort keys A to Z', false);
    const status = note('');
    const update = () => {
      if (!input.value.trim()) { output.value = ''; status.textContent = ''; return; }
      const result = more.tidyJson(input.value, { spaces: spaces.value === 'tab' ? '\t' : Number(spaces.value) || 2, minify: spaces.value === 'min', sort: sort.checked });
      if (!result.ok) {
        output.value = ''; status.classList.add('dev-bad');
        status.textContent = 'Line ' + result.line + ', column ' + result.column + ': ' + result.message;
        return;
      }
      status.classList.remove('dev-bad');
      output.value = result.text;
      status.textContent = 'Valid JSON: ' + result.kind + '. ' + input.value.length.toLocaleString() + ' characters in, ' + result.text.length.toLocaleString() + ' out.';
    };
    const jump = () => { const m = /^Line (\d+), column (\d+)/.exec(status.textContent); if (!m) return; const lines = input.value.split('\n'); const at = lines.slice(0, Number(m[1]) - 1).reduce((n, l) => n + l.length + 1, 0) + Number(m[2]) - 1; input.focus(); input.setSelectionRange(at, Math.min(input.value.length, at + 1)); };
    input.addEventListener('input', update); spaces.addEventListener('change', update); sort.addEventListener('change', update);
    return [input, el('div', { class: 'dev-row' }, field('Layout', spaces), sortLabel, copyButton(() => output.value), button('Show the mistake', jump, { tip: 'Jumps to the spot in your text' })), status, output];
  }

  function fillerPage() {
    const paragraphs = el('input', { class: 'text-input', type: 'number', min: 1, max: 50, value: 3, 'aria-label': 'Paragraphs' });
    const sentences = el('input', { class: 'text-input', type: 'number', min: 1, max: 20, value: 5, 'aria-label': 'Sentences in each' });
    const [classic, classicLabel] = check('Start with “Lorem ipsum”');
    const output = area({ rows: 12, readOnly: true, 'aria-label': 'Filler text' });
    const make = () => { output.value = more.filler({ paragraphs: Number(paragraphs.value) || 1, sentences: Number(sentences.value) || 1, classic: classic.checked }); };
    for (const control of [paragraphs, sentences, classic]) control.addEventListener('change', make);
    make();
    return [el('div', { class: 'dev-row' }, field('Paragraphs', paragraphs), field('Sentences in each', sentences), classicLabel, button('Make new text', make, { primary: true })), output, el('div', { class: 'dev-row' }, copyButton(() => output.value))];
  }

  function entityPage() {
    const input = area({ rows: 6, placeholder: 'Paste text or HTML', 'aria-label': 'Text' });
    const output = area({ rows: 6, readOnly: true, 'aria-label': 'Result' });
    const [all, allLabel] = check('Also encode accents and symbols (é → &#233;)', false);
    return [input, el('div', { class: 'dev-row' }, button('Encode', () => { output.value = more.encodeEntities(input.value, { all: all.checked }); }, { primary: true, tip: 'Make text safe to paste into HTML' }), button('Decode', () => { output.value = more.decodeEntities(input.value); }, { tip: 'Turn &amp; and friends back into characters' }), allLabel, copyButton(() => output.value)), output];
  }

  return { 'dev-password': passwordPage, 'dev-color': colourPage, 'dev-cron': cronPage, 'dev-chmod': chmodPage, 'dev-base': basePage, 'dev-bytes': sizePage, 'dev-sql': sqlPage, 'dev-json': jsonPage, 'dev-lorem': fillerPage, 'dev-entities': entityPage };
}
