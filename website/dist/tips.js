// Short tips when pointing at a button: anything with data-tip, or a title
// (which is moved to data-tip so the browser's own slow tooltip doesn't show too).
const tip = document.createElement('div');
tip.className = 'tip'; tip.setAttribute('role', 'tooltip'); tip.hidden = true;
let timer = 0, current = null;

function show(target) {
  current = target;
  clearTimeout(timer);
  timer = setTimeout(() => {
    if (current !== target || !target.isConnected) return;
    tip.textContent = target.dataset.tip;
    tip.hidden = false;
    const box = target.getBoundingClientRect(), w = tip.offsetWidth, h = tip.offsetHeight;
    const above = box.top - h - 8 > 4;
    tip.style.left = Math.max(8, Math.min(innerWidth - w - 8, box.left + box.width / 2 - w / 2)) + 'px';
    tip.style.top = (above ? box.top - h - 8 : box.bottom + 8) + 'px';
    tip.classList.add('show');
  }, 350);
}
function hide() { clearTimeout(timer); current = null; tip.classList.remove('show'); tip.hidden = true; }

function tipTarget(node) {
  const target = node instanceof Element ? node.closest('[data-tip],button[title],a[title],summary[title]') : null;
  if (target && !target.dataset.tip && target.title) { target.dataset.tip = target.title; target.removeAttribute('title'); }
  return target?.dataset.tip ? target : null;
}

document.addEventListener('DOMContentLoaded', () => document.body.append(tip));
if (document.body) document.body.append(tip);
document.addEventListener('pointermove', (event) => { if (event.pointerType === 'touch') return; const t = tipTarget(event.target); if (t && t !== current) show(t); else if (!t) hide(); });
document.addEventListener('pointerdown', hide);
// Scrolling hides a tip that is showing; one about to show still appears, in the right place.
document.addEventListener('scroll', () => { if (tip.classList.contains('show')) hide(); }, true);
document.addEventListener('keydown', (event) => { if (event.key === 'Escape') hide(); });
document.addEventListener('focusin', (event) => { const t = tipTarget(event.target); if (t && event.target.matches(':focus-visible')) show(t); else hide(); });
document.addEventListener('focusout', hide);
