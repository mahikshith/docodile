// Headings like "Convert Word to", with the format name stressed so the
// direction reads at a glance.
export function labelWithName(el, text, name) {
  const i = name ? text.indexOf(name) : -1;
  if (i < 0) { el.textContent = text; return el; }
  const strong = document.createElement('b'); strong.className = 'fmt-name'; strong.textContent = name;
  el.replaceChildren(text.slice(0, i), strong, text.slice(i + name.length));
  return el;
}
export const fromHeading = (label) => 'Convert ' + label + ' to';
export const toHeading = (label) => 'Convert to ' + label + ' from';
