// The citation generator page: a form on the left, the entry as the chosen
// style prints it on the right, and the list below. The rules live in
// cite-model.js and cite-styles.js, files in cite-import.js; this file is only
// the page. Lists are kept in this browser (cite-store.js) and nowhere else.
import { saveBlob } from './island.js';
import { dropZone } from './files.js';
import { TYPES, TYPE_GROUPS, MONTHS, SEASONS, emptyRecord, normalize, splitNames, hasEtal, parseName, isEmpty, arrange, findDuplicates, duplicateKey, loweredWords, protectWord, shortJournalName, MAX_ANNOTATION } from './cite-model.js';
import { STYLES, reference, inText, listTitle, fieldsFor, missing, formatList, listDocument, listText, listHtml, runsHtml, plainText, sentenceCased, label as numberLabel, isNoteStyle, canDouble, OSCOLA_PARTS, styleName } from './cite-styles.js';
import { importText, toBibtex, toRis } from './cite-import.js';
import { loadStore, saveStore, newId, MAX_LISTS, MAX_ENTRIES } from './cite-store.js';
import { whatIsIt, lookupDoi, lookupIsbn, lookupMessage, findDoi, searchTitle, resultLine } from './cite-lookup.js';

const browserStore = () => { try { return window.localStorage; } catch { return null; } };
const CONTAINER = { chapter: 'Book title', 'article-journal': 'Journal', 'article-newspaper': 'Newspaper', 'article-magazine': 'Magazine', webpage: 'Website', 'paper-conference': 'Proceedings title', video: 'Where it is posted (YouTube, Vimeo…)', thesis: 'Database or archive', book: 'Book title', report: 'Series',
  'entry-encyclopedia': 'Encyclopedia or dictionary (Wikipedia, Britannica…)', 'blog-post': 'Blog name', post: 'Site (X, Instagram, Reddit…)', podcast: 'Podcast name', 'tv-episode': 'Series', 'legal-case': 'Law report (AC, WLR, U.S., F.3d…)', presentation: 'Event or conference', interview: 'Where it appeared' };
const PUBLISHER = { thesis: 'University', report: 'Organisation or publisher', webpage: 'Site owner, if different from the website', preprint: 'Where it is posted (arXiv, SSRN, bioRxiv…)', podcast: 'Network or producer', film: 'Studio', 'tv-episode': 'Network or studio', software: 'Company or publisher', dataset: 'Repository or publisher (Zenodo…)', artwork: 'Museum or collection', interview: 'Publisher or broadcaster' };
const LABELS = { title: 'Title', edition: 'Edition', volume: 'Volume', issue: 'Issue', pages: 'Pages', publisher: 'Publisher', place: 'City', doi: 'DOI', url: 'Web address', number: 'Report number', genre: 'Kind of thesis', medium: 'Format', shortTitle: 'Short title (for the text)',
  containerShort: 'Journal’s short name', prompt: 'What you asked (optional)', handle: 'Account name (@handle)', section: 'Section (s 3, § 12101)', court: 'Court' };
// The same field means a different thing for some types.
const BY_TYPE = {
  title: { 'legal-case': 'Names of the parties (Donoghue v Stevenson)', legislation: 'Title of the act (Human Rights Act 1998)', software: 'Name (ChatGPT, R, Excel…)', post: 'The words of the post (the first 20)', interview: 'Title, if it has one' },
  number: { podcast: 'Episode number', 'tv-episode': 'Episode number', preprint: 'Paper number (arXiv:1706.03762)', 'legal-case': 'Neutral citation ([2008] UKHL 13)', legislation: 'Chapter or law number (c. 42, Pub. L. 101-336)' },
  volume: { 'tv-episode': 'Season', 'legal-case': 'Report volume' },
  pages: { 'legal-case': 'First page' },
  edition: { software: 'Version', dataset: 'Version' },
  medium: { software: 'Kind (large language model, app…)', dataset: 'Kind (data set)', post: 'Kind (image, video…)', podcast: 'Kind (audio podcast)', film: 'Kind (film)', presentation: 'Kind (conference talk, lecture…)', artwork: 'Medium (oil on canvas, photograph…)' },
};
const HINTS = { edition: '2nd, or Revised', pages: '207-217', doi: '10.1037/ppm0000185', url: 'https://', genre: 'Doctoral dissertation', medium: 'Video', volume: '8', issue: '3' };
const ROLE = { author: ['Authors', 'author'], editor: ['Editors', 'editor'], translator: ['Translators', 'translator'], director: ['Directors', 'director'], host: ['Hosts', 'host'], producer: ['Executive producers', 'producer'], interviewer: ['Interviewers', 'interviewer'] };
const AUTHORS = { film: 'Writers', 'tv-episode': 'Writers', software: 'Authors or company (OpenAI…)', interview: 'Person interviewed', artwork: 'Artists', video: 'Authors or channel', post: 'Authors or account', podcast: 'Authors or guests' };
const roleName = (role, type) => role === 'author' && AUTHORS[type] ? AUTHORS[type] : ROLE[role][0];
// The word on the Add button: "Add a director", "Add an editor", "Add another writer".
const ONE = { film: 'writer', 'tv-episode': 'writer', podcast: 'author or guest', post: 'author or account', software: 'author or company', dataset: 'author or organisation', interview: 'person', artwork: 'artist' };
const roleOne = (role, type) => role === 'author' && ONE[type] ? ONE[type] : ROLE[role][1];
const addWord = (role, type, any) => { const one = roleOne(role, type); return 'Add ' + (any ? 'another ' : /^[aeiou]/i.test(one) ? 'an ' : 'a ') + one; };
const FLAG_LABEL = { aiChat: 'AI chat, such as ChatGPT', personal: 'Personal interview (not published)', squareYear: 'The year is in square brackets in the report ([1996] AC)' };
// APA, AMA and Vancouver cite a personal interview in the text only.
const PERSONAL_OUT = ['apa7', 'ama11', 'vancouver'];
const SUFFIX_AT_END = /,?\s+(Jr\.?|Sr\.?|II|III|IV)$/;
// "Check the title and journal": the fields the reader of pasted references wasn't sure of.
function checkNote(r) {
  const words = [...new Set(r.check.map((f) => f === 'container' ? (CONTAINER[r.type] || 'Journal').split(' (')[0].toLowerCase() : f === 'author' ? 'authors' : f === 'editor' ? 'editors' : f))];
  return 'Check the ' + (words.length > 1 ? words.slice(0, -1).join(', ') + ' and ' + words.at(-1) : words[0]);
}
const safeName = (s) => (String(s || 'references').replace(/[^\p{L}\p{N}.\- ]+/gu, '-').trim() || 'references').slice(0, 60);

export function citePage({ el, button, note, pickFile, onDrop }) {
  const storage = browserStore();
  let store = loadStore(storage), warned = false, saveTimer = 0, viewTimer = 0;
  const listNow = () => store.lists.find((l) => l.id === store.current) || store.lists[0];
  // The entry being typed. People are kept as rows the form can show, organisations as { literal }.
  let rec = store.draft?.record ? normalize(store.draft.record) : emptyRecord('book');
  let editing = store.draft && store.draft.editing >= 0 && store.draft.editing < listNow().records.length ? store.draft.editing : -1;
  let page = '', lastDeleted = null;

  const status = el('p', { class: 'dev-note cite-status', role: 'status' }, '');
  const say = (text, bad = false, action = null) => { status.replaceChildren(text, ...(action ? [' ', action] : [])); status.classList.toggle('dev-bad', bad); };
  const keep = () => {
    clearTimeout(saveTimer);
    saveTimer = setTimeout(() => {
      store.draft = isEmpty(rec) && editing < 0 ? null : { record: rec, editing };
      const done = saveStore(storage, store);
      if (done !== 'saved' && !warned) { warned = true; say(done === 'trimmed' ? 'This browser’s storage is full: your lists are kept, the entry you are typing is not. Save the list as BibTeX to be safe.' : 'This browser won’t keep your list. Save it as BibTeX or RIS before you leave.', true); }
    }, 400);
  };

  // ---------- Look up a DOI or an ISBN ----------
  // The only thing on the site that goes online, and only when pressed: the number typed here, nothing else.
  const lookBox = el('input', { type: 'text', autocomplete: 'off', spellcheck: 'false', placeholder: '10.1037/rev0000126, 978-0-14-044913-6 or a few words of the title', 'aria-label': 'DOI, ISBN or title', class: 'cite-lookup-box' });
  const lookButton = button('Look up', () => lookUp(), { tip: 'Fill the form from the DOI or ISBN, or search by title' });
  lookButton.classList.add('large');
  lookBox.addEventListener('keydown', (event) => { if (event.key === 'Enter') { event.preventDefault(); lookUp(); } });
  const lookRow = el('div', { class: 'cite-lookup' },
    el('label', { class: 'inv-field' }, el('span', { class: 'cite-lookup-label' }, 'Look it up: DOI, ISBN or title'), el('div', { class: 'cite-lookup-row' }, lookBox, lookButton)),
    el('p', { class: 'dev-note cite-lookup-note' }, 'The fast way: it fills the form for you. Look up sends only what you type in this box to Crossref, DataCite or Open Library. Everything else stays on your device.'));
  // Title search: up to five articles and five books, each a button that fills the form with what already came back.
  const results = el('div', { class: 'cite-results', 'aria-live': 'polite' });
  results.hidden = true;
  lookRow.append(results);
  function showResults(got) {
    const row = (record) => {
      const line = resultLine(record);
      return el('button', { type: 'button', class: 'cite-result', onclick: () => { results.hidden = true; results.replaceChildren(); fill(record, 'Filled from ' + (record.type === 'book' && !record.doi ? 'Open Library' : 'Crossref') + '. Check it, then add it.'); } },
        el('span', { class: 'cite-result-title' }, line.title), el('span', { class: 'cite-result-meta' }, [line.who, line.year, line.where].filter(Boolean).join(' · ')));
    };
    const group = (head, list) => list.length ? el('div', { class: 'cite-result-group' }, el('strong', {}, head), ...list.map(row)) : null;
    results.replaceChildren(group('Articles', got.articles), group('Books', got.books));
    results.hidden = !got.articles.length && !got.books.length;
  }
  let looking = false;
  async function lookUp(value = lookBox.value) {
    if (looking) return;
    const kind = whatIsIt(value);
    if (!kind) { say(value.trim() ? 'That doesn’t look like a DOI or an ISBN. To search by title, type at least three words.' : 'Type a DOI, an ISBN or a few words of the title first.', true); lookBox.focus(); return; }
    looking = true; lookButton.disabled = true; lookButton.textContent = 'Looking…';
    results.hidden = true; results.replaceChildren();
    say(kind === 'doi' ? 'Looking up the DOI…' : kind === 'isbn' ? 'Looking up the ISBN…' : 'Searching by title…');
    try {
      if (kind === 'title') {
        const got = await searchTitle(value);
        if (!got.ok) say(lookupMessage(got, 'title'), true);
        else if (!got.articles.length && !got.books.length) say('Nothing found for that title. Check the words, or type the details.', true);
        else { showResults(got); say('Pick the one you mean.' + (got.partly ? ' ' + got.partly + ' didn’t answer.' : '')); }
        return;
      }
      const got = kind === 'doi' ? await lookupDoi(value) : await lookupIsbn(value);
      if (got.ok) fill(got.record, lookupMessage(got, kind));
      else say(lookupMessage(got, kind), true);
    } finally { looking = false; lookButton.disabled = false; lookButton.textContent = 'Look up'; }
  }
  // A record found online or read from a file goes into the form, never straight into the list: the person checks it and presses Add.
  function fill(record, message, action = null) {
    rec = normalize(record);
    if (rec.type === 'article-journal') delete rec.publisher;
    if (rec.type === 'article-journal' && rec.container && !rec.containerShort) { const short = shortJournalName(rec.container); if (short) rec.containerShort = short; }
    // The preview is drawn at once, so it never shows the entry from before.
    keep(); renderForm(); refresh(true);
    say(message + (rec.check?.length ? ' ' + checkNote(rec) + '.' : ''), false, action);
  }

  // ---------- Form ----------
  const form = el('div', { class: 'cite-form' });
  const styleSel = el('select', { 'aria-label': 'Style' }, STYLES.map((s) => el('option', { value: s.id }, s.name)));
  const typeSel = el('select', { 'aria-label': 'Source type' }, TYPE_GROUPS.map((g) => el('optgroup', { label: g }, TYPES.filter((t) => t.group === g).map((t) => el('option', { value: t.id }, t.name)))));
  const field = (label, control, cls = '') => el('label', { class: 'inv-field ' + cls }, el('span', {}, label), control);
  const text = (key, props = {}) => {
    const node = el(props.rows ? 'textarea' : 'input', { ...(props.rows ? {} : { type: 'text' }), autocomplete: 'off', spellcheck: key === 'title' ? 'true' : 'false', ...props });
    node.value = rec[key] || '';
    node.addEventListener('input', () => { if (node.value) rec[key] = node.value; else delete rec[key]; changed(); });
    return node;
  };

  function personRows(role) {
    const box = el('div', { class: 'cite-people' });
    if (!Array.isArray(rec[role])) rec[role] = [];
    const people = rec[role];
    const paint = () => {
      box.replaceChildren(...people.map((p, i) => {
        const org = !!p.literal;
        const mk = (value, label, set, cls) => { const node = el('input', { type: 'text', autocomplete: 'off', spellcheck: 'false', 'aria-label': label + ' ' + (i + 1), placeholder: label, class: cls }); node.value = value || ''; node.addEventListener('input', () => { set(node.value); changed(); }); return node; };
        const family = org ? mk(p.literal, 'Organisation name', (v) => { p.literal = v; }, 'cite-org-name') : mk(p.particle ? p.particle + ' ' + p.family : p.family, 'Family name', (v) => { p.family = v; delete p.particle; }, '');
        // Pasting "A. Author and B. Author" or "Smith, John" into one box fills the rows for you.
        family.addEventListener('paste', (event) => {
          const got = event.clipboardData?.getData('text/plain') || '';
          if (org || !got.trim()) return;
          const many = splitNames(got);
          if (hasEtal(got) && role === 'author') rec.etal = true;
          if (many.length > 1 || (many.length === 1 && got.includes(','))) { event.preventDefault(); people.splice(i, 1, ...many); changed(); paint(); say((many.length > 1 ? 'Split into ' + many.length + ' names. Check each one.' : 'Split into family and given names.') + (hasEtal(got) && role === 'author' ? ' The “et al.” is kept.' : '')); }
        });
        const given = org ? null : mk(p.given + (p.suffix ? ', ' + p.suffix : ''), 'Given names', (v) => { const m = SUFFIX_AT_END.exec(v); if (m) { p.given = v.slice(0, m.index); p.suffix = m[1]; } else { p.given = v; delete p.suffix; } }, '');
        const tick = el('input', { type: 'checkbox', 'aria-label': 'Organisation ' + (i + 1) });
        tick.checked = org;
        tick.addEventListener('change', () => { people[i] = tick.checked ? { literal: [p.given, familyText(p)].filter(Boolean).join(' ') } : parseName(p.literal || '') || { family: '', given: '' }; changed(); paint(); });
        const mini = (label, aria, run, off) => { const b = el('button', { type: 'button', class: 'text-button inv-mini', 'aria-label': aria, onclick: run }, label); b.disabled = !!off; return b; };
        return el('div', { class: 'cite-person' + (org ? ' cite-person-org' : '') }, family, given, el('label', { class: 'inv-tick' }, tick, 'Organisation'),
          el('span', { class: 'cite-person-buttons' },
            mini('↑', 'Move ' + ROLE[role][1] + ' ' + (i + 1) + ' up', () => { [people[i - 1], people[i]] = [people[i], people[i - 1]]; changed(); paint(); box.querySelectorAll('.cite-person')[i - 1]?.querySelector('button')?.focus(); }, i === 0),
            mini('↓', 'Move ' + ROLE[role][1] + ' ' + (i + 1) + ' down', () => { [people[i + 1], people[i]] = [people[i], people[i + 1]]; changed(); paint(); }, i === people.length - 1),
            mini('✕', 'Remove ' + ROLE[role][1] + ' ' + (i + 1), () => { people.splice(i, 1); changed(); paint(); })));
      }), button(addWord(role, rec.type, people.length), () => { people.push({ family: '', given: '' }); paint(); box.querySelectorAll('.cite-person input')[Math.max(0, box.querySelectorAll('.cite-person').length - 1) * 2]?.focus(); }, { tip: 'Add a row' }));
    };
    paint();
    return el('div', { class: 'inv-field inv-wide cite-role' }, el('span', {}, roleName(role, rec.type)), box);
  }
  const familyText = (p) => (p.particle ? p.particle + ' ' : '') + (p.family || '');

  function dateBox(key, label) {
    const d = rec[key] || {};
    const year = el('input', { type: 'text', inputmode: 'numeric', autocomplete: 'off', placeholder: 'Year', 'aria-label': label + ': year', class: 'cite-year' });
    year.value = d.year ? String(d.year) : '';
    const month = el('select', { 'aria-label': label + ': month or season' }, el('option', { value: '' }, 'Month'), MONTHS.map((m, i) => el('option', { value: String(i + 1) }, m)), SEASONS.map((s) => el('option', { value: s }, s)));
    month.value = d.month ? String(d.month) : d.season || '';
    const day = el('input', { type: 'text', inputmode: 'numeric', autocomplete: 'off', placeholder: 'Day', 'aria-label': label + ': day', class: 'cite-day' });
    day.value = d.day ? String(d.day) : '';
    const press = el('input', { type: 'checkbox', 'aria-label': 'In press' });
    press.checked = !!d.literal && /press|forthcoming/i.test(d.literal);
    const set = () => {
      const m = month.value, raw = { year: year.value.trim(), ...(/^\d+$/.test(m) ? { month: +m, day: day.value.trim() } : m ? { season: m } : {}) };
      if (press.checked) rec[key] = { literal: 'in press' };
      else { const n = normalize({ issued: raw }).issued; if (n) rec[key] = n; else delete rec[key]; }
      day.disabled = !/^\d+$/.test(m) || press.checked; year.disabled = month.disabled = press.checked;
      changed();
    };
    for (const node of [year, day]) node.addEventListener('input', set);
    month.addEventListener('change', set); press.addEventListener('change', set);
    day.disabled = !d.month || press.checked; year.disabled = month.disabled = press.checked;
    return el('div', { class: 'inv-field inv-wide' }, el('span', {}, label), el('div', { class: 'cite-date' }, year, month, day, key === 'issued' ? el('label', { class: 'inv-tick' }, press, 'In press') : null));
  }
  function accessedBox() {
    const node = el('input', { type: 'date', 'aria-label': 'Date you looked at it' });
    const a = rec.accessed;
    if (a?.year && a.month && a.day) node.value = String(a.year).padStart(4, '0') + '-' + String(a.month).padStart(2, '0') + '-' + String(a.day).padStart(2, '0');
    node.addEventListener('input', () => { const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(node.value); if (m) rec.accessed = { year: +m[1], month: +m[2], day: +m[3] }; else delete rec.accessed; changed(); });
    return field('Date you looked at it', node);
  }

  function renderForm() {
    styleSel.value = store.style;
    typeSel.value = rec.type;
    const fields = fieldsFor(rec.type, store.style);
    // Title first, then the people, then the rest: the title is what people know.
    const parts = [], people = [], titled = [];
    shortBox = null;
    for (const f of fields) {
      if (ROLE[f]) people.push(personRows(f));
      else if (f === 'title') {
        const keepCase = el('input', { type: 'checkbox' });
        keepCase.checked = !!rec.keepCase;
        keepCase.addEventListener('change', () => { if (keepCase.checked) rec.keepCase = true; else delete rec.keepCase; changed(); });
        titleBox = text('title', { rows: 2, class: 'cite-title' });
        titled.push(el('div', { class: 'inv-field inv-wide' }, el('label', { class: 'inv-field' }, el('span', {}, BY_TYPE.title[rec.type] || 'Title'), titleBox),
          el('div', { class: 'cite-title-help' }, el('label', { class: 'inv-tick' }, keepCase, 'Keep my capitals'), el('span', { class: 'dev-note' }, 'Put a name in {braces} to keep its capitals. *Stars* make italics.')), capsBox));
        if (['mla9', 'chicago17-notes', 'chicago17-author-date'].includes(store.style)) titled.push(field(LABELS.shortTitle, text('shortTitle', { placeholder: 'Optional' }), 'inv-wide'));
      }
      else if (f === 'issued') parts.push(dateBox('issued', 'Date published'));
      else if (f === 'accessed') parts.push(accessedBox());
      else if (f === 'container') {
        const box = text('container');
        // A journal's short name is filled in from the built-in list when the box for it is empty.
        if (fields.includes('containerShort')) box.addEventListener('change', () => { if (!rec.containerShort && shortBox) { const short = shortJournalName(rec.container); if (short) { rec.containerShort = short; shortBox.value = short; changed(); } } });
        parts.push(field(CONTAINER[rec.type] || 'Published in', box, 'inv-wide'));
      }
      else if (f === 'containerShort') { shortBox = text('containerShort', { placeholder: 'J Med Libr Assoc' }); parts.push(field(LABELS.containerShort, shortBox)); }
      else if (f === 'publisher') parts.push(field(PUBLISHER[rec.type] || 'Publisher', text('publisher')));
      else if (FLAG_LABEL[f]) {
        const tick = el('input', { type: 'checkbox' });
        tick.checked = !!rec[f];
        const after = f === 'personal' && PERSONAL_OUT.includes(store.style) ? el('span', { class: 'dev-note' }, styleName(store.style) + ' cites it in the text only.') : null;
        tick.addEventListener('change', () => { if (tick.checked) rec[f] = true; else delete rec[f]; changed(); });
        parts.push(el('div', { class: 'inv-field inv-wide cite-flag' }, el('label', { class: 'inv-tick' }, tick, FLAG_LABEL[f]), after));
      }
      else if (f === 'annotation') parts.push(field('Annotation (for an annotated bibliography)', text('annotation', { rows: 4, maxlength: String(MAX_ANNOTATION), spellcheck: 'true', class: 'cite-annotation' }), 'inv-wide'));
      else parts.push(field(BY_TYPE[f]?.[rec.type] || LABELS[f] || f, text(f, HINTS[f] && !BY_TYPE[f]?.[rec.type] ? { placeholder: HINTS[f] } : {}), f === 'url' || f === 'doi' || f === 'prompt' || f === 'title' ? 'inv-wide' : ''));
    }
    form.replaceChildren(lookRow, el('div', { class: 'inv-grid cite-kind' }, field('Style', styleSel), field('Source type', typeSel)), el('div', { class: 'inv-grid' }, titled, people, parts));
  }
  styleSel.addEventListener('change', () => { store.style = styleSel.value; keep(); renderForm(); refresh(); renderList(); });
  typeSel.addEventListener('change', () => { rec.type = typeSel.value; changed(); renderForm(); });

  // The style prints this title in sentence case, so a title typed with a capital on every word loses them.
  // The words that lost one are offered as buttons: pressing a name puts it in {braces}, which keeps its capital.
  let titleBox = null, shortBox = null;
  const capsBox = el('div', { class: 'cite-caps' });
  function paintCaps() {
    const words = sentenceCased(rec, store.style) ? loweredWords(rec.title || '').slice(0, 14) : [];
    capsBox.hidden = !words.length;
    if (!words.length) { capsBox.replaceChildren(); return; }
    capsBox.replaceChildren(el('span', { class: 'dev-note' }, 'Is one of these a name? Press it to keep its capital.'),
      ...words.map((w) => el('button', { type: 'button', class: 'text-button cite-cap', 'aria-label': 'Keep the capital of ' + w, onclick: () => {
        rec.title = protectWord(rec.title, w);
        if (titleBox) titleBox.value = rec.title;
        changed(); say('“' + w + '” keeps its capital now.');
      } }, w)));
  }

  // ---------- Preview ----------
  const preview = el('div', { class: 'cite-preview', 'aria-live': 'polite' });
  const pageBox = el('input', { type: 'text', autocomplete: 'off', placeholder: 'Page', 'aria-label': 'Page for the in-text citation', class: 'cite-page' });
  pageBox.addEventListener('input', () => { page = pageBox.value; refresh(); });
  const missingBox = el('ul', { class: 'cite-missing' });
  const primary = button('Add to list', add, { primary: true });
  const cancel = button('Cancel', () => { editing = -1; rec = emptyRecord(rec.type); keep(); renderForm(); refresh(); say('Edit cancelled. The list is as it was.'); }, { tip: 'Stop editing this entry' });
  const clear = button('Clear', () => { rec = emptyRecord(rec.type); keep(); renderForm(); refresh(); }, { tip: 'Empty the form' });
  const runsNode = (runs, cls = 'cite-entry') => el('p', { class: cls }, runs.map((r) => r.sup ? el('sup', {}, r.text) : r.italic ? el('i', {}, r.text) : r.text));
  // The entry as it would sit in the list: its a/b letter and its number come from the others.
  function draftContext(record) {
    const records = listNow().records.slice();
    if (editing >= 0) records[editing] = record; else records.push(record);
    const at = editing >= 0 ? editing : records.length - 1;
    return arrange(records, store.style).find((c) => c.index === at) || {};
  }
  // With thousands of entries, placing the draft among them takes a moment: the preview then waits for a pause in the typing.
  let viewCost = 0;
  function refresh(now = false) {
    clearTimeout(viewTimer);
    const draw = () => {
      const began = performance.now();
      const record = normalize(rec);
      paintCaps();
      const context = draftContext(record);
      const entry = reference(record, store.style, context);
      const label = numberLabel(store.style, context);
      const rows = [el('strong', {}, 'How it looks')];
      // A personal interview in APA, AMA or Vancouver has no entry in the list, only a citation in the text.
      const textOnly = !entry.length && record.type === 'interview' && record.personal && PERSONAL_OUT.includes(store.style) && !isEmpty(record);
      rows.push(entry.length ? runsNode(label ? [{ text: label + ' ' }, ...entry] : entry) : textOnly ? note('Not in the list: ' + styleName(store.style) + ' cites a personal interview in the text only.') : note('Start typing: the entry appears here.'));
      if (record.annotation && entry.length) rows.push(...record.annotation.split('\n\n').map((p) => el('p', { class: 'cite-annotation-text' }, p)));
      if (entry.length || textOnly) {
        if (isNoteStyle(store.style) && !textOnly) {
          rows.push(el('div', { class: 'cite-intext' }, el('span', { class: 'cite-label' }, 'First footnote'), runsNode(inText(record, store.style, { page, context: { ...context, note: 1 } }), 'cite-line')),
            el('div', { class: 'cite-intext' }, el('span', { class: 'cite-label' }, 'Later footnotes'), runsNode(inText(record, store.style, { page, short: true, context: { ...context, note: 1 } }), 'cite-line')));
        } else {
          rows.push(el('div', { class: 'cite-intext' }, el('span', { class: 'cite-label' }, 'In the text'), runsNode(inText(record, store.style, { page, context }), 'cite-line')));
          if (!['ieee', 'ama11', 'vancouver'].includes(store.style) || textOnly) rows.push(el('div', { class: 'cite-intext' }, el('span', { class: 'cite-label' }, 'In a sentence'), runsNode(inText(record, store.style, { page, context, narrative: true }), 'cite-line')));
        }
        rows.push(el('label', { class: 'cite-page-row' }, el('span', {}, 'Page for the citation'), pageBox));
      }
      preview.replaceChildren(...rows);
      const gaps = missing(record, store.style);
      missingBox.replaceChildren(...gaps.map((g) => el('li', {}, g)));
      missingBox.hidden = !gaps.length || isEmpty(record);
      primary.textContent = editing >= 0 ? 'Save changes' : 'Add to list';
      cancel.hidden = editing < 0;
      viewCost = performance.now() - began;
    };
    if (now) draw(); else viewTimer = setTimeout(draw, Math.max(60, Math.min(700, viewCost * 2.5)));
  }
  function changed() { keep(); refresh(); }

  // ---------- The list ----------
  const listBox = el('ol', { class: 'cite-list' });
  const listHead = el('h3', { class: 'cite-list-title' });
  const listSel = el('select', { 'aria-label': 'Which list' });
  listSel.addEventListener('change', () => { store.current = listSel.value; editing = -1; keep(); renderList(); refresh(); say('Showing “' + listNow().name + '”.'); });
  const double = el('input', { type: 'checkbox' });
  double.checked = !!store.double;
  double.addEventListener('change', () => { store.double = double.checked; keep(); });
  const doubleRow = el('label', { class: 'inv-tick' }, double, 'Double spacing in Word and PDF');
  const withNotes = el('input', { type: 'checkbox' });
  withNotes.checked = store.annotations !== false;
  withNotes.addEventListener('change', () => { store.annotations = withNotes.checked; keep(); renderList(); });
  const notesRow = el('label', { class: 'inv-tick' }, withNotes, 'With annotations');
  const annotationsOn = () => store.annotations !== false;

  function add() {
    const record = normalize(rec);
    delete record.check;   // saved by a person: nothing left to check
    if (isEmpty(record)) { say('Type a title or an author first.', true); return; }
    const list = listNow();
    if (editing < 0 && list.records.length >= MAX_ENTRIES) { say('A list holds up to ' + MAX_ENTRIES.toLocaleString() + ' entries. Start a new list.', true); return; }
    const key = duplicateKey(record);
    const twin = key ? list.records.findIndex((r, i) => i !== editing && duplicateKey(r) === key) : -1;
    if (editing >= 0) { list.records[editing] = record; say('Saved your changes.'); }
    else { list.records.push(record); say(twin >= 0 ? 'Added. It looks like the same work as one already in the list: both are marked.' : 'Added. ' + list.records.length + (list.records.length === 1 ? ' entry' : ' entries') + ' in the list.', twin >= 0); }
    editing = -1;
    rec = emptyRecord(record.type);
    keep(); renderForm(); refresh(); renderList();
    form.querySelector('input[type=text]')?.focus({ preventScroll: true });
  }
  async function copyRich(html, plain, what) {
    try {
      if (window.ClipboardItem && navigator.clipboard?.write) await navigator.clipboard.write([new ClipboardItem({ 'text/html': new Blob([html], { type: 'text/html' }), 'text/plain': new Blob([plain], { type: 'text/plain' }) })]);
      else await navigator.clipboard.writeText(plain);
      say('Copied ' + what + '. Paste it into your document: the italics come along.');
    } catch { say('The browser didn’t allow copying. Select the text and copy it by hand.', true); }
  }
  const FIRST_ROWS = 120;
  let drawing = 0;
  const drawn = new WeakMap();   // record → { sig, node }
  function itemNode(e, twin) {
    const where = () => listNow().records.indexOf(e.record);
    const intext = () => inText(e.record, store.style, { context: e.context });
    const notes = annotationsOn() && e.record.annotation ? e.record.annotation.split('\n\n').map((p) => el('p', { class: 'cite-annotation-text' }, p)) : [];
    return el('li', { class: 'cite-item' },
      el('div', { class: 'cite-item-text' }, runsNode(e.label ? [{ text: e.label + ' ' }, ...e.runs] : e.runs), ...notes, twin ? el('p', { class: 'dev-note dev-bad' }, 'Looks like the same work as entry ' + twin + '.') : null,
        e.record.check?.length ? el('p', { class: 'dev-note cite-check-note' }, checkNote(e.record)) : null),
      el('div', { class: 'cite-item-buttons' },
        button('Edit', () => { const i = where(); if (i < 0) return; editing = i; rec = normalize(JSON.parse(JSON.stringify(e.record))); keep(); renderForm(); refresh(); form.scrollIntoView?.({ block: 'start', behavior: 'smooth' }); form.querySelector('input[type=text],textarea')?.focus({ preventScroll: true }); say('Editing. Save changes when you are done.'); }, { tip: 'Change this entry' }),
        button('Copy', () => copyRich(runsHtml(e.runs), (e.label ? e.label + ' ' : '') + plainText(e.runs), 'the entry'), { tip: 'Copy this entry with its italics' }),
        button(isNoteStyle(store.style) ? 'Copy footnote' : 'Copy in-text', () => { const r = intext(); copyRich(runsHtml(r), plainText(r), isNoteStyle(store.style) ? 'the footnote' : 'the in-text citation'); }, { tip: 'Copy the citation for your sentence' }),
        button('Delete', () => { const i = where(); if (i >= 0) remove(i); }, { tip: 'Take it off the list' })));
  }
  function renderList() {
    const list = listNow();
    listSel.replaceChildren(...store.lists.map((l) => el('option', { value: l.id }, l.name + ' (' + l.records.length + ')')));
    listSel.value = list.id;
    const entries = formatList(list.records, store.style);
    const anyNotes = entries.some((e) => e.record.annotation);
    listHead.textContent = store.style === 'oscola4' ? listTitle(store.style) : listTitle(store.style, { annotated: anyNotes && annotationsOn() });
    doubleRow.hidden = !canDouble(store.style);
    notesRow.hidden = !anyNotes;
    const twins = new Map(findDuplicates(list.records).map((d) => [d.index, d.of]));
    for (const [i, of] of [...twins]) if (!twins.has(of)) twins.set(of, i);
    const position = new Map(entries.map((e, n) => [e.index, n + 1]));
    // A long list is drawn a screenful at once and the rest in small batches, so the page never stops answering.
    // A row whose words did not change is kept as it is; a row that did change stays in place until its new one is ready.
    const token = ++drawing;
    const rows = entries.map((e, n) => {
      const twin = twins.has(e.index) ? position.get(twins.get(e.index)) : 0;
      const sig = [store.style, e.label, e.context.suffix, e.context.shared ? 1 : 0, twin, plainText(e.runs), (e.record.check || []).join(), annotationsOn() ? e.record.annotation || '' : ''].join('\u0001');
      const old = drawn.get(e.record);
      return { e, twin, sig, node: old && (old.sig === sig || n >= FIRST_ROWS) ? old.node : null, fresh: !!old && old.sig === sig };
    });
    const build = (row) => { row.node = itemNode(row.e, row.twin); row.fresh = true; drawn.set(row.e.record, { sig: row.sig, node: row.node }); };
    for (const row of rows.slice(0, FIRST_ROWS)) if (!row.fresh) build(row);
    // OSCOLA's list is in tables: cases, legislation, then everything else, each under its heading when not empty.
    const heads = new Map();
    if (store.style === 'oscola4') entries.forEach((e, n) => { if (!n || entries[n - 1].part !== e.part) heads.set(n, el('li', { class: 'cite-part' }, el('h4', { class: 'cite-part-head' }, OSCOLA_PARTS[e.part]))); });
    listBox.replaceChildren(...rows.flatMap((r, n) => [heads.get(n), r.node]).filter(Boolean));
    // What is next to each row that is already in the page, so a late row lands in its place.
    const after = new Array(rows.length); let next = null;
    for (let n = rows.length - 1; n >= 0; n--) { after[n] = next; if (rows[n].node) next = rows[n].node; }
    let at = FIRST_ROWS;
    const more = () => {
      if (token !== drawing) return;
      const until = performance.now() + 12;
      while (at < rows.length && performance.now() < until) {
        const row = rows[at], was = row.node;
        if (!row.fresh) { build(row); if (was) was.replaceWith(row.node); else listBox.insertBefore(row.node, after[at]?.isConnected ? after[at] : null); }
        at++;
      }
      if (at < rows.length) setTimeout(more, 0);
    };
    if (rows.length > FIRST_ROWS) setTimeout(more, 0);
    empty.hidden = !!entries.length;
    saves.hidden = !entries.length;
  }
  function remove(i) {
    const list = listNow();
    const [gone] = list.records.splice(i, 1);
    if (editing === i) { editing = -1; rec = emptyRecord(rec.type); renderForm(); } else if (editing > i) editing--;
    lastDeleted = { record: gone, index: i, list: list.id };
    keep(); renderList(); refresh();
    say('Deleted.', false, button('Undo', undo, { tip: 'Put it back' }));
  }
  function undo() {
    if (!lastDeleted) return;
    const list = store.lists.find((l) => l.id === lastDeleted.list);
    if (!list) { say('That list is gone, so the entry can’t go back.', true); return; }
    list.records.splice(Math.min(lastDeleted.index, list.records.length), 0, lastDeleted.record);
    if (editing >= lastDeleted.index) editing++;
    lastDeleted = null;
    keep(); renderList(); refresh(); say('Put back.');
  }

  // ---------- Lists ----------
  // A name is typed in a box on the page, and a deleted list can be put back: no browser pop-ups.
  const nameBox = el('input', { type: 'text', autocomplete: 'off', maxlength: '80', 'aria-label': 'Name of the list', class: 'cite-list-name' });
  let naming = '';   // 'new' or 'rename'
  const nameSave = button('Save name', () => finishName(), { tip: 'Keep this name' });
  const nameRow = el('div', { class: 'dev-row cite-name-row' }, el('label', {}, 'Name', nameBox), nameSave, button('Cancel', () => closeName(), { tip: 'Leave the lists as they are' }));
  nameRow.hidden = true;
  nameBox.addEventListener('keydown', (event) => { if (event.key === 'Enter') { event.preventDefault(); finishName(); } else if (event.key === 'Escape') closeName(); });
  function askName(kind, value) { naming = kind; nameBox.value = value; nameSave.textContent = kind === 'new' ? 'Start the list' : 'Save name'; nameRow.hidden = false; nameBox.focus(); nameBox.select(); }
  function closeName() { naming = ''; nameRow.hidden = true; }
  function finishName() {
    const name = nameBox.value.replace(/\s+/g, ' ').trim().slice(0, 80);
    if (!name) { say('Type a name for the list.', true); nameBox.focus(); return; }
    if (naming === 'new') {
      const id = newId();
      store.lists.push({ id, name, records: [] });
      store.current = id; editing = -1;
      keep(); renderList(); refresh(); say('Started “' + name + '”. Your other lists are still in the menu.');
    } else { listNow().name = name; keep(); renderList(); say('Renamed.'); }
    closeName();
  }
  function newList() {
    if (store.lists.length >= MAX_LISTS) { say('Up to ' + MAX_LISTS + ' lists. Delete one you no longer need first.', true); return; }
    askName('new', 'List ' + (store.lists.length + 1));
  }
  const renameList = () => askName('rename', listNow().name);
  let lastList = null;
  function deleteList() {
    closeName();
    const list = listNow(), at = store.lists.indexOf(list);
    store.lists = store.lists.filter((l) => l.id !== list.id);
    // The one list left is never taken away: it is emptied.
    const filler = store.lists.length ? null : { id: newId(), name: 'My references', records: [] };
    if (filler) store.lists.push(filler);
    lastList = { list, at, filler: filler?.id };
    store.current = store.lists[Math.min(at, store.lists.length - 1)].id; editing = -1;
    keep(); renderList(); refresh();
    say('Deleted the list “' + list.name + '”' + (list.records.length ? ' and its ' + list.records.length + (list.records.length === 1 ? ' entry.' : ' entries.') : '.'), false, button('Undo', undoList, { tip: 'Put the list back' }));
  }
  function undoList() {
    if (!lastList) return;
    const { list, at, filler } = lastList;
    // The stand-in made when the last list went is taken away again, unless something was added to it.
    const spare = store.lists.find((l) => l.id === filler);
    if (spare && !spare.records.length) store.lists = store.lists.filter((l) => l !== spare);
    store.lists.splice(Math.min(at, store.lists.length), 0, list);
    store.current = list.id; editing = -1; lastList = null;
    keep(); renderList(); refresh(); say('Put “' + list.name + '” back.');
  }

  // ---------- Import ----------
  const pasteBox = el('textarea', { rows: 3, spellcheck: 'false', class: 'cite-paste', placeholder: 'Paste references in any style, or BibTeX, RIS, EndNote, PubMed or CSL-JSON', 'aria-label': 'Paste references to import' });
  // Pasted from a web page or a document, the clipboard also holds HTML: its italics show which words are the journal or the book.
  let pasted = null;
  pasteBox.addEventListener('paste', (event) => {
    const html = event.clipboardData?.getData('text/html') || '';
    const plain = event.clipboardData?.getData('text/plain') || '';
    pasted = html && plain.trim() ? { html: html.slice(0, 4_000_000), plain: plain.trim().slice(0, 200) } : null;
  });
  function importFrom(textIn, source, html) {
    let got;
    try { got = importText(textIn, source, { html }); } catch { got = { kind: null, records: [], skipped: [], notes: [] }; }
    if (!got.kind) { say('Those don’t look like references, so nothing came in. Put each one on its own line.', true); return; }
    const list = listNow();
    const room = Math.max(0, MAX_ENTRIES - list.records.length);
    const taken = got.records.slice(0, room);
    const known = new Set(list.records.map(duplicateKey).filter(Boolean));
    let twins = 0;
    for (const r of taken) { const k = duplicateKey(r); if (k && known.has(k)) twins++; if (k) known.add(k); }
    list.records.push(...taken);
    keep(); renderList(); refresh();
    const kind = { bibtex: 'BibTeX', ris: 'RIS', csl: 'CSL-JSON', endnote: 'EndNote', nbib: 'PubMed', text: 'references' }[got.kind];
    const look = taken.filter((r) => r.check?.length).length;
    const lines = [(taken.length ? 'Added ' + taken.length + (taken.length === 1 ? ' entry' : ' entries') : 'Nothing was added') + ' from ' + (source || 'the pasted ' + kind) + '.' + (look ? ' ' + look + (look === 1 ? ' needs' : ' need') + ' a look.' : '')];
    if (got.records.length > taken.length) lines.push((got.records.length - taken.length) + ' more didn’t fit: a list holds up to ' + MAX_ENTRIES.toLocaleString() + '.');
    if (twins) lines.push(twins + (twins === 1 ? ' looks like an entry' : ' look like entries') + ' already in the list: marked, not merged.');
    for (const n of got.notes.slice(0, 5)) lines.push(n);
    if (got.notes.length > 5) lines.push('And ' + (got.notes.length - 5) + ' more read as another type.');
    const summary = el('div', { class: 'cite-summary' + (got.skipped.length || !taken.length ? ' cite-summary-bad' : '') }, el('strong', {}, lines[0]), lines.slice(1).map((l) => el('p', { class: 'dev-note' }, l)),
      got.skipped.length ? el('p', { class: 'dev-note' }, 'Skipped ' + got.skipped.length + ':') : null,
      got.skipped.length ? el('ul', { class: 'cite-skipped' }, got.skipped.slice(0, 20).map((s) => el('li', {}, s.reason + (s.near ? ' (near “' + s.near.slice(0, 50) + '”)' : '')))) : null,
      got.skipped.length > 20 ? el('p', { class: 'dev-note' }, 'And ' + (got.skipped.length - 20) + ' more.') : null);
    summaryBox.replaceChildren(summary);
    say(lines[0], !taken.length);
  }
  const summaryBox = el('div', { class: 'cite-summary-box', 'aria-live': 'polite' });
  // A paper as a PDF, or a saved web page: read on this device, never uploaded.
  const SOURCE = /\.(pdf|html?)$/i;
  async function readSource(file) {
    if (file.size > 200_000_000) return { record: null, how: ['too-big'] };
    const { citeFromPdf, citeFromHtml } = await import('./cite-pdf.js');
    if (/\.html?$/i.test(file.name)) return file.size > 8_000_000 ? { record: null, how: ['too-big'] } : citeFromHtml(await file.text());
    return citeFromPdf(file, await import('./libs.js'));
  }
  async function openSource(file) {
    const pdf = /\.pdf$/i.test(file.name);
    say(pdf ? 'Reading the PDF…' : 'Reading the page…');
    let got;
    try { got = await readSource(file); } catch { got = { record: null, how: ['unreadable'] }; }
    if (!got.record) {
      say(got.how.includes('too-big') ? 'That file is too big to read here.' : got.how.includes('unreadable') ? 'That file couldn’t be read.' : got.how.includes('no-text') ? 'That PDF is a scan with no text, so there was nothing to read. Type the details instead.' : 'Nothing to cite was found in that file. Type the details instead.', true);
      return;
    }
    const doi = got.record.doi;
    const rest = doi ? button('Look up the rest', () => { lookBox.value = doi; lookUp(doi); }, { tip: 'Fill the form from the DOI found in the file' }) : null;
    fill(got.record, got.how.includes('no-text') ? 'That PDF has no text, so only its details were read. Check them, then add it.' : pdf ? 'Read from the PDF. Check it, then add it.' : 'Read from the web page. Check it, then add it.', rest);
  }
  // Several PDFs at once: each becomes an entry in the list, marked where it was guessed.
  async function addSources(files) {
    const list = listNow();
    const room = Math.max(0, MAX_ENTRIES - list.records.length);
    let added = 0, look = 0, failed = 0;
    say('Reading ' + files.length + ' files…');
    for (const file of files.slice(0, room)) {
      let got;
      try { got = await readSource(file); } catch { got = { record: null }; }
      if (!got.record) { failed++; continue; }
      list.records.push(got.record); added++;
      if (got.record.check?.length) look++;
    }
    keep(); renderList(); refresh();
    say((added ? 'Added ' + added + (added === 1 ? ' entry' : ' entries') + ' from the files.' : 'Nothing was added.') + (look ? ' ' + look + (look === 1 ? ' needs' : ' need') + ' a look.' : '') + (failed ? ' ' + failed + ' couldn’t be read.' : '') + (files.length > room ? ' ' + (files.length - room) + ' more didn’t fit.' : ''), !added);
  }
  async function openFile(file) {
    if (!file) return;
    if (SOURCE.test(file.name)) { await openSource(file); return; }
    if (file.size > 20_000_000) { say('That file is over 20 MB.', true); return; }
    if (!/\.(bib|ris|json|txt|bibtex|biblatex|enw|nbib)$/i.test(file.name)) { say('Open a .bib, .ris, .enw, .nbib, .json, .txt, .pdf or .html file.', true); return; }
    try { importFrom(await file.text(), file.name); } catch { say('That file couldn’t be read.', true); }
  }
  // The page and the tool view both hear a drop: each file is taken once.
  const taken = new WeakSet();
  function openFiles(list) {
    const files = [...(list || [])].filter((f) => f && !taken.has(f));
    for (const f of files) taken.add(f);
    if (!files.length) return;
    const sources = files.filter((f) => SOURCE.test(f.name));
    if (sources.length > 1) { addSources(sources); return; }
    openFile(files[0]);
  }
  const opener = pickFile('.bib,.ris,.enw,.nbib,.json,.txt,.pdf,.html,.htm', openFile);
  const importRow = el('div', { class: 'cite-import' }, pasteBox, el('div', { class: 'dev-row' },
    button('Import', () => {
      if (!pasteBox.value.trim()) { say('Paste some references first.', true); return; }
      // A DOI or an ISBN on its own: Import never goes online, so it points to Look up.
      if (whatIsIt(pasteBox.value) && pasteBox.value.trim().split(/\s+/).length <= 2 && (findDoi(pasteBox.value) || pasteBox.value.trim().length < 30)) {
        lookBox.value = pasteBox.value.trim(); pasteBox.value = '';
        say('That’s a ' + (whatIsIt(lookBox.value) === 'doi' ? 'DOI' : 'ISBN') + ': press Look up at the top of the form to fill it in.');
        lookBox.focus(); lookBox.scrollIntoView?.({ block: 'center', behavior: 'smooth' });
        return;
      }
      importFrom(pasteBox.value, '', pasted && pasteBox.value.includes(pasted.plain) ? pasted.html : '');
      pasteBox.value = ''; pasted = null;
    }, { tip: 'Add every entry in the box to the list' }),
    button('Open a file', () => opener.click(), { tip: 'BibTeX, RIS, EndNote, PubMed, CSL-JSON, text, a PDF or a saved web page' }), el('span', { class: 'dev-note' }, 'Or drop a file anywhere on this page.')), opener, summaryBox);

  // ---------- Save ----------
  const fileBase = () => safeName(listNow().name);
  async function saveDoc(kind) {
    const list = listNow();
    if (!list.records.length) { say('The list is empty.', true); return; }
    say(kind === 'pdf' ? 'Making the PDF…' : 'Making the Word file…');
    try {
      const doc = listDocument(list.records, store.style, { double: store.double, annotations: annotationsOn() });
      if (kind === 'pdf') {
        const [{ toPdf }, libs] = await Promise.all([import('./pdf-write.js'), import('./libs.js')]);
        saveBlob(new Blob([await toPdf(doc, libs)], { type: 'application/pdf' }), fileBase() + '.pdf');
      } else {
        const { toDocx } = await import('./docx-write.js');
        saveBlob(new Blob([await toDocx(doc)], { type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' }), fileBase() + '.docx');
      }
      say('Saved ' + fileBase() + '.' + kind + ' with a hanging indent' + (store.double && doubleRow.hidden === false ? ' and double spacing.' : '.'));
    } catch (error) { say('That didn’t work: ' + (error.message || 'unknown problem'), true); }
  }
  const saveText = (body, ext, type, what) => { if (!listNow().records.length) { say('The list is empty.', true); return; } saveBlob(new Blob([body()], { type }), fileBase() + '.' + ext); say('Saved ' + fileBase() + '.' + ext + (what ? ': ' + what : '.')); };
  const saves = el('div', { class: 'dev-row cite-saves' },
    button('Copy all', () => { const list = listNow(); copyRich(listHtml(list.records, store.style, { double: store.double, annotations: annotationsOn() }), listText(list.records, store.style, { annotations: annotationsOn() }), 'the whole list'); }, { tip: 'The list with its italics, ready to paste' }),
    button('Word', () => saveDoc('docx'), { tip: 'A Word file with a hanging indent' }), button('PDF', () => saveDoc('pdf'), { tip: 'A PDF with a hanging indent' }),
    button('Plain text', () => saveText(() => listText(listNow().records, store.style, { annotations: annotationsOn() }), 'txt', 'text/plain', 'no italics in plain text.'), { tip: 'A .txt file (no italics)' }),
    button('BibTeX', () => saveText(() => toBibtex(listNow().records), 'bib', 'application/x-bibtex', 'opens in Zotero, Mendeley, JabRef and LaTeX.'), { tip: 'For LaTeX, Zotero, Mendeley, JabRef' }),
    button('RIS', () => saveText(() => toRis(listNow().records), 'ris', 'application/x-research-info-systems', 'opens in EndNote, Zotero and Mendeley.'), { tip: 'For EndNote, Zotero, Mendeley' }),
    doubleRow, notesRow);
  const empty = note('No entries yet. Fill in the form and press Add to list, or import a file.');

  const listControls = el('div', { class: 'dev-row cite-lists' }, el('label', {}, 'List', listSel),
    button('New list', newList, { tip: 'Start another list, such as one per essay' }), button('Rename', renameList, { tip: 'Rename this list' }), button('Delete list', deleteList, { tip: 'Delete this list and its entries (you can undo it)' }));

  const root = el('div', { class: 'cite-page' },
    status,
    el('div', { class: 'cite-two' }, form, el('div', { class: 'cite-side' }, preview, missingBox, el('div', { class: 'cite-actions bottom-action' }, primary, el('div', { class: 'cite-actions-more' }, cancel, clear)))),
    el('section', { class: 'cite-list-box', 'aria-label': 'Your list' }, el('div', { class: 'cite-list-head' }, listHead, listControls), nameRow, saves, empty, listBox, el('h4', { class: 'cite-sub' }, 'Import from Zotero, Mendeley or EndNote'), importRow),
    note('Lists are kept in this browser only.'));
  dropZone(root, openFiles);
  onDrop?.((file, all) => openFiles(all || [file]));
  renderForm(); refresh(); renderList();
  return [root];
}
