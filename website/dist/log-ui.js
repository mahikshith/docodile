// The Log window: what log.js wrote down on this device, to read, copy, save
// or clear. It is loaded by its own script tag, apart from the rest of the
// site, so the log can still be opened when something else failed to load.
import { watch, note, logText, clearLog, siteVersion } from './log.js';

watch();

const $ = (id) => document.getElementById(id);
const about = () => {
  const nav = navigator, sw = nav.serviceWorker;
  return [
    ['Copied', new Date().toISOString()],
    ['Site version', siteVersion() || 'not known'],
    ['Address', location.origin + location.pathname],
    ['Browser', nav.userAgent],
    ['Window', innerWidth + ' × ' + innerHeight + ' at ' + (devicePixelRatio || 1) + 'x'],
    ['Language', nav.language || ''],
    ['Online', nav.onLine === false ? 'no' : 'yes'],
    ['Offline copy in use', sw?.controller ? 'yes' : 'no'],
  ];
};
function draw() { $('log-text').textContent = logText(about()); $('log-text').scrollTop = $('log-text').scrollHeight; }
function open() { draw(); $('log-said').textContent = ''; if (!$('log-dialog').open) $('log-dialog').showModal(); }
function close() { $('log-dialog').close(); if (location.hash === '#log') history.replaceState(null, '', location.pathname + location.search); }

async function copy() {
  const text = logText(about());
  try { await navigator.clipboard.writeText(text); }
  catch {
    // No clipboard access: select the text so one key press copies it.
    const range = document.createRange(); range.selectNodeContents($('log-text'));
    const sel = getSelection(); sel.removeAllRanges(); sel.addRange(range);
    try { if (!document.execCommand('copy')) throw new Error('no'); } catch { $('log-said').textContent = 'The log is selected. Press Ctrl C to copy it.'; return; }
  }
  $('log-said').textContent = 'Copied. Paste it where you are reporting the problem.';
}
function save() {
  const url = URL.createObjectURL(new Blob([logText(about())], { type: 'text/plain' }));
  const link = document.createElement('a'); link.href = url; link.download = 'docodile-log.txt';
  document.body.append(link); link.click(); link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1500);
  $('log-said').textContent = 'Saved as docodile-log.txt.';
}

function start() {
  if (!$('log-dialog')) return;
  $('open-log')?.addEventListener('click', open);
  $('close-log').addEventListener('click', close);
  $('copy-log').addEventListener('click', copy);
  $('save-log').addEventListener('click', save);
  $('clear-log').addEventListener('click', () => { clearLog(); note('page', 'The log was cleared'); draw(); $('log-said').textContent = 'Cleared.'; });
  $('log-dialog').addEventListener('close', () => { if (location.hash === '#log') history.replaceState(null, '', location.pathname + location.search); });
  $('log-dialog').addEventListener('click', (event) => {
    if (event.target !== $('log-dialog')) return;
    const box = $('log-dialog').getBoundingClientRect();
    if (event.clientX < box.left || event.clientX > box.right || event.clientY < box.top || event.clientY > box.bottom) close();
  });
  // The address ...#log opens the window too, so a link can point straight at it.
  const byAddress = () => { if (location.hash === '#log') open(); };
  addEventListener('hashchange', byAddress);
  byAddress();
}
if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
