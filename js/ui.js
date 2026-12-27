// Small building blocks: elements, icons, dialogs, menus, toasts, dragging.
export function h(tag, props = {}, ...kids) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(props || {})) {
    if (v == null || v === false) continue;
    if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (k === 'value') el.value = v;
    else el.setAttribute(k, v === true ? '' : v);
  }
  el.append(...kids.flat(9).filter((c) => c != null && c !== false)); // strings become text, never HTML
  return el;
}
const PATHS = {
  back: 'M15 5l-7 7 7 7', more: 'M5 12h.01M12 12h.01M19 12h.01', plus: 'M12 5v14M5 12h14', check: 'M5 12.5l4.5 4.5L19 7.5',
  grip: 'M5 9h14M5 15h14', people: 'M9 11a3.5 3.5 0 100-7 3.5 3.5 0 000 7zM2.5 20c.4-3.6 3-5.5 6.5-5.5s6.1 1.900 6.500 5.500M16 4.300a3.500 3.500 0 010 6.400M18.500 14.900c1.800.800 2.800 2.500 3 5.100',
  gear: 'M4 7h9M19 7h1M4 17h1M11 17h9M16 4.500v5M8 14.500v5', close: 'M6 6l12 12M18 6L6 18', chevron: 'M8 10l4 4 4-4',
};
export function icon(name) {
  const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('class', 'icon icon-' + name); s.setAttribute('aria-hidden', 'true');
  const p = document.createElementNS(s.namespaceURI, 'path'); p.setAttribute('d', PATHS[name]); s.append(p);
  return s;
}
export const iconBtn = (name, label, onclick, cls = '') => h('button', { type: 'button', class: 'icon-btn ' + cls, 'aria-label': label, title: label, onclick }, icon(name));

export function toast(msg, action, fn) {
  // An open sheet covers the page, so show the message inside it.
  const box = document.getElementById('toasts'), sheetEl = [...document.querySelectorAll('dialog[open]')].pop();
  const t = h('div', { class: 'toast' }, h('span', {}, msg), action && h('button', { type: 'button', onclick: () => { t.remove(); fn(); } }, action));
  document.querySelectorAll('.toast').forEach((x) => x.remove());
  if (sheetEl) { t.classList.add('in-sheet'); t.setAttribute('role', 'status'); sheetEl.append(t); } else box.append(t);
  setTimeout(() => t.remove(), action ? 7000 : 3500);
}

/** Opens a sheet. `build(close)` returns its contents. */
export function sheet(title, build, cls = '') {
  const from = document.activeElement;
  const d = h('dialog', { class: 'sheet ' + cls, 'aria-label': title });
  const close = () => { if (d.open) d.close(); };
  d.append(h('header', {}, h('h2', {}, title), iconBtn('close', 'Close', close)), h('div', { class: 'sheet-body' }, build(close, d)));
  d.addEventListener('click', (e) => { if (e.target === d) close(); });
  d.addEventListener('close', () => { d.remove(); if (from?.isConnected) from.focus({ preventScroll: true }); });
  document.body.append(d);
  d.showModal();
  const first = d.querySelector('[data-focus]');
  if (first) { first.focus(); first.select?.(); }
  return { close, el: d };
}
export const menu = (title, items) => sheet(title, (close) => h('div', { class: 'menu' },
  items.filter(Boolean).map(([label, fn, cls]) => h('button', { type: 'button', class: cls || '', onclick: () => { close(); fn(); } }, label))), 'menu-sheet');
export const confirmSheet = (title, text, yes, fn) => sheet(title, (close) => [h('p', {}, text), h('div', { class: 'row-end' },
  h('button', { type: 'button', class: 'btn', onclick: close }, 'Cancel'),
  h('button', { type: 'button', class: 'btn danger-fill', onclick: () => { close(); fn(); } }, yes))]);

/** A form that shows its own errors and a busy state. */
export function form(props, submit, kids, button) {
  const err = h('p', { class: 'error', role: 'alert', hidden: true });
  const btn = h('button', { class: 'btn primary', type: 'submit' }, button);
  return h('form', { ...props, novalidate: true, onsubmit: async (e) => {
    e.preventDefault();
    if (btn.disabled) return;
    err.hidden = true; btn.disabled = true;
    try { await submit(new FormData(e.target), e.target); } catch (x) { err.textContent = x.friendly || x.message; err.hidden = false; } finally { btn.disabled = false; }
  } }, kids, err, btn);
}
export const field = (label, attrs) => h('label', { class: 'field' }, h('span', {}, label), h('input', attrs));
export const fail = (msg) => Object.assign(new Error(msg), { friendly: msg });

/** Drag to reorder with finger or mouse, starting from an element with [data-grip]. */
export function sortable(box, rowSel, onDrop) {
  box.addEventListener('pointerdown', (e) => {
    const grip = e.target.closest('[data-grip]');
    if (!grip || e.button) return;
    const row = grip.closest(rowSel);
    e.preventDefault();
    grip.setPointerCapture(e.pointerId);
    let startY = e.clientY, y = e.clientY, moved = false, raf;
    box.dataset.dragging = '1'; row.classList.add('dragging');
    const step = () => {
      const edge = 90, sp = y < edge ? -9 : y > innerHeight - edge ? 9 : 0;
      if (sp) { const before = scrollY; scrollBy(0, sp); startY -= scrollY - before; }
      let dy = y - startY;
      const swap = (o, after) => { const a = row.offsetTop; after ? o.after(row) : o.before(row); startY += row.offsetTop - a; dy = y - startY; moved = true; };
      const next = row.nextElementSibling, prev = row.previousElementSibling;
      if (next?.matches(rowSel) && dy > next.offsetHeight / 2) swap(next, true);
      else if (prev?.matches(rowSel) && dy < -prev.offsetHeight / 2) swap(prev, false);
      row.style.transform = `translateY(${dy}px)`;
      raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    const move = (ev) => { y = ev.clientY; };
    const end = () => {
      cancelAnimationFrame(raf);
      grip.removeEventListener('pointermove', move); grip.removeEventListener('pointerup', end); grip.removeEventListener('pointercancel', end);
      row.style.transform = ''; row.classList.remove('dragging'); delete box.dataset.dragging;
      onDrop(row.dataset.id, [...box.querySelectorAll(rowSel)].map((r) => r.dataset.id), moved);
    };
    grip.addEventListener('pointermove', move); grip.addEventListener('pointerup', end); grip.addEventListener('pointercancel', end);
  });
}
