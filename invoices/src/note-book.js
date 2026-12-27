// Notes for yourself: what one holds, what it is about, and which ones want attention today.
// They are never printed, sent or put in an e-invoice. The screens are in notes.js.
//   at: 'doc:<id>', 'bill:<id>', 'who:<customer>' or '' for a note on its own
//   about: what that was called when it was written, for when it is deleted later
//   on: a day to be reminded, done: dealt with
const str = (v, max) => v === null || v === undefined ? '' : String(v).slice(0, max);
const isDay = (s) => /^\d{4}-\d{2}-\d{2}$/.test(s || '') && !Number.isNaN(Date.parse(s + 'T00:00:00Z'));
export const MAX_FILES = 10, MAX_FILE = 4_000_000, MAX_WORDS = 5000;
export const isPicture = (f) => /^data:image\/(png|jpeg|webp);base64,/.test(f.data);

const cleanFile = (f) => f && typeof f.data === 'string' && /^data:[\w.+/-]*(;[\w=.+-]+)*;base64,[A-Za-z0-9+/=]*$/.test(f.data) && f.data.length < MAX_FILE * 1.4 ? { name: str(f.name, 120) || 'file', data: f.data } : null;
export function cleanNote(raw) {
  if (!raw || typeof raw !== 'object' || !raw.id) return null;
  const files = (Array.isArray(raw.files) ? raw.files : []).map(cleanFile).filter(Boolean).slice(0, MAX_FILES), words = str(raw.words, MAX_WORDS);
  if (!words.trim() && !files.length) return null;
  return { id: str(raw.id, 60), at: /^(doc|bill|who):./.test(raw.at || '') ? str(raw.at, 2010) : '', about: str(raw.about, 300), words, files, on: isDay(raw.on) ? raw.on : '', done: !!raw.done, made: Number(raw.made) || Date.now() };
}
export const newest = (list) => [...list].sort((a, b) => b.made - a.made || (a.id < b.id ? 1 : -1));
export const notesAt = (notes, ...places) => { const want = new Set(places.filter(Boolean)); return newest([...notes].filter((n) => want.has(n.at))); };
// Oldest day first: what has waited longest comes first.
export const wanting = (notes, today) => [...notes].filter((n) => n.on && !n.done && n.on <= today).sort((a, b) => a.on.localeCompare(b.on) || a.made - b.made);
// What a note says in one line: its first line, or what is attached to it.
export const lineOf = (n) => n.words.trim().split('\n')[0].slice(0, 160) || (n.files.length === 1 ? n.files[0].name : n.files.length + ' files');
// For the Note column in Excel.
export const wordsAt = (notes, place) => notesAt(notes, place).reverse().map((n) => n.words.trim()).filter(Boolean).join('\n');
