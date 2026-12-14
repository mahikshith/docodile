// Runs a regular expression away from the page, so a pattern that never
// finishes (catastrophic backtracking) can be stopped without freezing the tab.
self.onmessage = ({ data: { id, pattern, flags, text } }) => {
  try {
    const re = new RegExp(pattern, flags.includes('g') ? flags : flags + 'g');
    const matches = [];
    for (const m of text.matchAll(re)) {
      matches.push({ index: m.index, text: m[0], groups: m.slice(1), named: m.groups ? { ...m.groups } : null });
      if (matches.length >= 1000) break;
    }
    self.postMessage({ id, matches });
  } catch (error) {
    // The browser's message repeats the pattern; the status line (and so the site's log) gets only the reason.
    const reason = /: ([^:]+)$/.exec(String(error.message))?.[1];
    self.postMessage({ id, error: reason ? 'That pattern isn’t valid: ' + reason.charAt(0).toLowerCase() + reason.slice(1) + '.' : 'That pattern isn’t valid.' });
  }
};
