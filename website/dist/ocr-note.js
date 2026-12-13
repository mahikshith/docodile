// The language pictures are read in: one choice, kept on the device and
// shared by every page that has the picker.
export const OCR_LANGUAGES = [['eng', 'English'], ['deu', 'German'], ['fra', 'French'], ['spa', 'Spanish'], ['ita', 'Italian'], ['por', 'Portuguese'], ['nld', 'Dutch']];

const KEY = 'whitewash-ocr-language', CHANGED = 'whitewash-ocr-language';
const known = (code) => OCR_LANGUAGES.some(([c]) => c === code);
// The stored choice, or the browser's own language when it is one of ours, or English.
export function ocrLanguage() {
  try { const kept = localStorage.getItem(KEY); if (known(kept)) return kept; } catch { /* private mode: nothing is kept */ }
  const first = (typeof navigator !== 'undefined' && navigator.language || '').slice(0, 2).toLowerCase();
  return { de: 'deu', fr: 'fra', es: 'spa', it: 'ita', pt: 'por', nl: 'nld' }[first] || 'eng';
}
export function setOcrLanguage(code) {
  if (!known(code)) return;
  try { localStorage.setItem(KEY, code); } catch { /* not kept, still used on this page */ }
  if (typeof window !== 'undefined') window.dispatchEvent(new CustomEvent(CHANGED, { detail: code }));
}
export const ocrLanguageName = (code = ocrLanguage()) => (OCR_LANGUAGES.find(([c]) => c === code) || OCR_LANGUAGES[0])[1];

// A labelled drop-down for the language. onChange(code) runs when the person picks one here.
export function ocrLanguagePicker(onChange) {
  const label = document.createElement('label'), select = document.createElement('select');
  label.className = 'ocr-language';
  label.append('Language of the text ');
  for (const [code, name] of OCR_LANGUAGES) { const option = document.createElement('option'); option.value = code; option.textContent = name; select.append(option); }
  select.value = ocrLanguage();
  select.addEventListener('change', () => { setOcrLanguage(select.value); onChange?.(select.value); });
  window.addEventListener(CHANGED, (event) => { if (known(event.detail)) select.value = event.detail; });
  label.append(select);
  return label;
}
