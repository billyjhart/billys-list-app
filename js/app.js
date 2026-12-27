// The screens. Data comes from a "store": Firebase normally, in-memory for ?demo.
import { h, icon, iconBtn, toast, sheet, menu, confirmSheet, form, field, fail, sortable } from './ui.js';
import * as L from './logic.js';

const demo = new URLSearchParams(location.search).has('demo');
const store = await import(demo ? './store-demo.js' : './store-firebase.js');
const root = document.getElementById('app');
const HOME = location.origin + location.pathname;
// Where the demo leads back to. The sign-in page links to ?demo=signin; everyone else came from the website.
const EXIT = new URLSearchParams(location.search).get('demo') === 'signin' ? { href: HOME, label: 'Back to sign in' } : { href: 'https://billyjhart.me/#projects', label: 'Back to billyjhart.me' };

let me = null, lists = null, order = [], stops = [], view = null, showDone = true, authMode = 'signin';
const current = () => lists?.find((l) => l.id === decodeURIComponent(location.hash.match(/^#\/l\/(.+)$/)?.[1] || ''));
const isOwner = (l) => l.owner === me.email;
const plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;
const go = (id) => { location.hash = id ? `#/l/${id}` : '#/'; };

const MESSAGES = {
  'auth/invalid-credential': 'That email and password don\'t match.', 'auth/wrong-password': 'That password isn\'t right.', 'auth/user-not-found': 'That email and password don\'t match.',
  'auth/email-already-in-use': 'There\'s already an account for that email. Try signing in, or use Google.', 'auth/weak-password': 'Use a password with at least 8 characters.',
  'auth/password-does-not-meet-requirements': 'That password is too simple. Try a longer one.',
  'auth/too-many-requests': 'Too many tries. Wait a few minutes, then try again.', 'auth/popup-blocked': 'Your browser blocked the Google window. Allow pop-ups for this site, or sign in with email.',
  'auth/network-request-failed': 'Couldn\'t reach Google\'s sign-in service. Check your connection, turn off any ad blocker for this site, then try again.',
  'auth/unauthorized-domain': `This web address isn't approved yet. In Firebase, go to Authentication > Settings > Authorized domains and add ${location.hostname}.`,
  'auth/operation-not-allowed': 'This way of signing in isn\'t turned on in Firebase yet.', 'permission-denied': 'You don\'t have permission to do that.',
};
const explain = (e) => MESSAGES[e?.code] || 'Something went wrong. Please try again.' + (e?.code ? ` (${e.code})` : '');
const friendly = async (p) => { try { return await p; } catch (e) { console.error(e); throw fail(explain(e)); } };
// Saves are shown at once and sent in the background, so they also work offline.
const save = (p) => { Promise.resolve(p).catch((e) => { console.error(e); toast(`That change wasn't saved. ${explain(e)}`); }); };

/* ---------- Signing in ---------- */
const gate = (...kids) => { view = null; document.title = 'Billy\'s List App'; root.replaceChildren(h('main', { class: 'gate' }, h('div', { class: 'gate-in' }, kids))); };
const logo = () => h('h1', { class: 'wordmark' }, 'Billy\'s', h('br'), 'List App');
const signOutBtn = (label = 'Use a different account') => h('button', { type: 'button', class: 'btn', onclick: () => store.signOut() }, label);

function signInScreen() {
  const err = h('p', { class: 'error', role: 'alert', hidden: true });
  const googleBtn = h('button', { type: 'button', class: 'btn primary big', onclick: async () => {
    err.hidden = true; googleBtn.disabled = true;
    try { await store.signInGoogle(); } catch (e) {
      if (!['auth/popup-closed-by-user', 'auth/cancelled-popup-request'].includes(e.code)) { console.error(e); err.textContent = explain(e); err.hidden = false; }
    } finally { googleBtn.disabled = false; }
  } }, 'Continue with Google');
  const swap = (m, t) => h('button', { type: 'button', class: 'link', onclick: () => { authMode = m; signInScreen(); } }, t);
  const email = field('Email', { type: 'email', name: 'email', autocomplete: 'username', inputmode: 'email', required: true });
  const read = (f) => { const e = L.cleanEmail(f.get('email')); if (!L.isEmail(e)) throw fail('Enter a full email address.'); return e; };
  const forms = {
    signin: () => [form({}, (f) => { const e = read(f); if (!f.get('pw')) throw fail('Enter your password.'); return friendly(store.signInEmail(e, f.get('pw'))); },
      [email, field('Password', { type: 'password', name: 'pw', autocomplete: 'current-password' })], 'Sign in'),
      h('p', { class: 'links' }, swap('signup', 'Create an account'), swap('reset', 'Forgot password?'))],
    signup: () => [form({}, (f) => {
      const e = read(f), name = f.get('name').trim(); if (!name) throw fail('Enter your name.'); if (f.get('pw').length < 8) throw fail(MESSAGES['auth/weak-password']);
      return friendly(store.signUp(name, e, f.get('pw')));
    }, [field('Your name', { name: 'name', autocomplete: 'name', maxlength: 50 }), email, field('Password (8 or more characters)', { type: 'password', name: 'pw', autocomplete: 'new-password' })], 'Create account'),
      h('p', { class: 'links' }, swap('signin', 'I already have an account'))],
    reset: () => [form({}, async (f) => { const e = read(f); await friendly(store.resetPassword(e)); authMode = 'signin'; signInScreen(); toast(`If ${e} has an account, a reset link is on its way.`); }, [email], 'Email me a reset link'),
      h('p', { class: 'links' }, swap('signin', 'Back to sign in'))],
  };
  gate(logo(), h('p', { class: 'lede' }, 'Shared lists for friends and family. You need an invitation to get in.'), googleBtn, err,
    h('details', { open: authMode !== 'signin' }, h('summary', {}, 'Use email and password'), forms[authMode]()),
    h('div', { class: 'try' }, h('p', {}, 'Just looking? The demo has sample lists and needs no account.'), h('a', { class: 'btn', href: '?demo=signin' }, 'Try the demo')));
}

const SCREENS = {
  loading: () => gate(h('p', { class: 'muted' }, 'Loading your lists...')),
  out: signInScreen,
  verify: (s) => gate(h('h1', {}, 'Check your email'), h('p', {}, `We sent a link to ${s.me.email}. Open it, then come back here. If you don't see it, look in your spam folder.`),
    form({}, async () => { await friendly(store.recheck()); toast('Still waiting for that link to be opened.'); }, [], 'I opened the link'),
    h('button', { type: 'button', class: 'btn', onclick: async () => { try { await store.resendVerification(); toast('Sent again.'); } catch (e) { toast(explain(e)); } } }, 'Send it again'), signOutBtn()),
  uninvited: (s) => gate(h('h1', {}, 'You\'re not on the list yet'), h('p', {}, `You're signed in as ${s.me.email}, but that address hasn't been invited. Ask Billy to add it. This page opens by itself once he does.`), signOutBtn()),
  offline: () => gate(h('h1', {}, 'You\'re offline'), h('p', {}, 'Connect to the internet once to load your lists. After that they\'ll open without a signal.'), h('button', { type: 'button', class: 'btn primary', onclick: () => location.reload() }, 'Try again')),
  setup: (s) => gate(h('h1', {}, 'Can\'t open the lists'), h('p', {}, 'You\'re signed in, but the database didn\'t let the app in. If you\'re setting this up, check that Firestore is created and its rules are published. Otherwise, try again in a minute.'),
    h('p', { class: 'muted' }, `Details: ${s.code}`), h('button', { type: 'button', class: 'btn primary', onclick: () => location.reload() }, 'Try again'), signOutBtn()),
};

function onSession(s) {
  if (s.state === 'in') {
    const same = me?.uid === s.me.uid && stops.length;
    me = s.me;
    if (same) return render();
    SCREENS.loading();
    stops = [store.watchLists((l) => { lists = l; render(); }, (e) => { console.error(e); if (me) SCREENS.setup({ me, code: e.code }); }), store.watchOrder((o) => { order = o; if (lists) render(); })];
    return;
  }
  stops.forEach((f) => f()); stops = []; me = null; lists = null; order = [];
  document.querySelectorAll('dialog').forEach((d) => d.close());
  (SCREENS[s.state] || SCREENS.loading)(s);
}

/* ---------- Main layout: lists on one side, the open list on the other ---------- */
function render() {
  if (!me || !lists) return;
  if (!view) buildShell();
  if (view.home.dataset.dragging || view.open?.dataset.dragging) return;
  const list = current();
  document.body.classList.toggle('has-list', !!list);
  renderHome(list);
  renderList(list);
}
function buildShell() {
  view = { home: h('ul', { class: 'cards' }), pane: h('main', { class: 'pane' }), id: null };
  sortable(view.home, 'li', (id, ids, moved) => { if (moved) { order = ids; save(store.saveOrder(ids)); } render(); });
  root.replaceChildren(h('div', { class: 'shell' },
    h('nav', { class: 'side', 'aria-label': 'Your lists' },
      demo && h('p', { class: 'demo' }, h('strong', {}, 'You\'re in the demo.'), ' Try anything. These are sample lists, and they reset when you reload. ', h('a', { href: EXIT.href }, EXIT.label)),
      h('div', { class: 'side-head' }, h('h1', {}, 'Lists'), iconBtn('gear', 'Settings', settings)),
      view.home, h('button', { type: 'button', class: 'btn primary new-list', onclick: () => listSheet() }, icon('plus'), 'New list')),
    view.pane));
}
function renderHome(open) {
  const sorted = L.sortLists(lists, order);
  view.home.replaceChildren(...sorted.map((l) => {
    const { open: todo, done } = L.splitItems(l);
    const status = todo.length ? plural(todo.length, 'item') : done.length ? 'All done' : 'Empty';
    const kind = L.isReusable(l) ? 'Reusable' : '';
    const who = !isOwner(l) ? `From ${l.ownerName}` : l.members.length > 1 ? `Shared with ${l.members.length - 1}` : '';
    return h('li', { 'data-id': l.id, class: `card c-${l.color}` + (l === open ? ' current' : '') },
      h('a', { href: `#/l/${l.id}`, 'aria-current': l === open ? 'page' : null }, h('span', { class: 'card-name' }, l.name), h('span', { class: 'card-sub' }, [status, kind, who].filter(Boolean).join(' · '))),
      sorted.length > 1 && h('span', { class: 'grip', 'data-grip': '', 'aria-hidden': 'true' }, icon('grip')));
  }));
  if (!sorted.length) view.home.replaceChildren(h('li', { class: 'empty' }, h('p', {}, 'No lists yet. Make one for groceries, a trip, or that thing you keep forgetting.')));
}

/* ---------- One list ---------- */
function renderList(list) {
  const p = view.pane;
  if (!list) {
    view.id = null; view.open = null; document.title = 'Billy\'s List App';
    p.className = 'pane'; p.replaceChildren(h('p', { class: 'pick muted' }, lists.length ? 'Pick a list to open it.' : 'Your lists will open here.'));
    return;
  }
  document.title = `${list.name} · Billy's List App`;
  if (view.id !== list.id) {
    Object.assign(view, { id: list.id, head: h('header', { class: 'list-head' }), open: h('ul', { class: 'items' }), done: h('section', { class: 'done' }) });
    sortable(view.open, 'li', (id, ids, moved) => {
      const l = current(); if (!l) return render();
      const ch = L.reorder(L.splitItems(l).open, id, ids.indexOf(id));
      if (moved && Object.keys(ch).length) save(store.changeItems(l.id, Object.fromEntries(Object.entries(ch).map(([k, o]) => [k, { order: o }]))));
      render();
    });
    const input = h('input', { name: 'text', placeholder: 'Add an item', 'aria-label': 'Add an item', maxlength: L.LIMITS.text, autocomplete: 'off', enterkeyhint: 'done',
      onpaste: (e) => { const lines = L.parseLines(e.clipboardData.getData('text')); if (lines.length > 1) { e.preventDefault(); addItems(lines); } } });
    p.replaceChildren(view.head, view.open, view.done, h('form', { class: 'add', onsubmit: (e) => { e.preventDefault(); const t = input.value.trim(); if (t) { input.value = ''; addItems([t]); } input.focus(); } },
      input, h('button', { class: 'icon-btn', 'aria-label': 'Add item' }, icon('plus'))));
    scrollTo(0, 0);
  }
  const { open, done } = L.splitItems(list);
  p.className = `pane c-${list.color}`;
  const people = !isOwner(list) ? `Shared by ${list.ownerName}` : list.members.length > 1 ? `Shared with ${plural(list.members.length - 1, 'person').replace('persons', 'people')}` : 'Only you';
  view.head.replaceChildren(h('div', { class: 'bar' }, iconBtn('back', 'All lists', () => go(), 'only-phone'), demo && h('span', { class: 'demo-tag' }, 'Demo'), h('button', { type: 'button', class: 'who', onclick: () => shareSheet(list.id) }, icon('people'), people), iconBtn('more', 'List options', () => listMenu(list.id))), h('h2', {}, list.name));

  const focused = document.activeElement?.closest?.('.item')?.dataset.id, cls = document.activeElement?.className;
  view.open.replaceChildren(...open.map((i) => row(list, i)));
  if (!open.length) view.open.replaceChildren(h('li', { class: 'empty' }, done.length && L.isReusable(list) ? [h('p', {}, 'All done. Start over whenever you need this list again.'), h('button', { type: 'button', class: 'btn primary', onclick: () => startOver(list.id) }, 'Start over')] : done.length ? h('p', {}, 'All done. Nice work.') : h('p', {}, 'Nothing here yet. Add something below, or paste a whole list at once.')));
  view.done.replaceChildren(...(done.length ? [
    h('div', { class: 'done-head' }, h('button', { type: 'button', class: 'link', 'aria-expanded': String(showDone), onclick: () => { showDone = !showDone; render(); } }, icon('chevron'), `Done (${done.length})`), L.isReusable(list) ? open.length > 0 && h('button', { type: 'button', class: 'link', onclick: () => startOver(list.id) }, 'Start over') : h('button', { type: 'button', class: 'link', onclick: () => clearDone(list.id) }, 'Clear')),
    showDone && h('ul', { class: 'items' }, done.map((i) => row(list, i)))].filter(Boolean) : []));
  if (focused && document.activeElement === document.body) document.querySelector(`.item[data-id="${focused}"] .${cls.split(' ')[0]}`)?.focus({ preventScroll: true });
}
const row = (list, i) => h('li', { class: 'item' + (i.done ? ' is-done' : ''), 'data-id': i.id },
  h('button', { type: 'button', class: 'tick', role: 'checkbox', 'aria-checked': String(i.done), onclick: () => save(store.changeItems(list.id, { [i.id]: { done: !i.done, doneAt: i.done ? 0 : Date.now() } })) },
    h('span', { class: 'box' }, icon('check')), h('span', { class: 'text' }, i.text, i.note && h('small', {}, i.note))),
  iconBtn('more', `Options for ${i.text}`, () => itemSheet(list.id, i.id), 'quiet'),
  !i.done && list.sort !== 'az' && h('span', { class: 'grip', 'data-grip': '', 'aria-hidden': 'true' }, icon('grip')));

const fresh = (text, order, extra) => ({ text, note: '', done: false, doneAt: 0, by: me.name, order, ...extra });
function addItems(texts, force) {
  const list = current(); if (!list) return;
  const all = L.itemsOf(list), changes = {}, seen = new Map(all.map((i) => [L.normalize(i.text), i])), dupes = [], back = [];
  let n = L.nextOrder(list), added = 0;
  for (const text of texts) {
    const hit = !force && seen.get(L.normalize(text));
    if (hit?.done) { changes[hit.id] = { done: false, doneAt: 0, order: n++ }; back.push(hit.text); seen.delete(L.normalize(text)); } // already bought once: bring it back
    else if (hit) dupes.push(text);
    else { const i = fresh(text, n++); changes[L.newId()] = i; seen.set(L.normalize(text), i); added++; }
  }
  if (all.length + added > L.LIMITS.items) return toast(`A list can hold up to ${L.LIMITS.items} items. Clear some done ones first.`);
  if (Object.keys(changes).length) { save(store.changeItems(list.id, changes)); if (added) requestAnimationFrame(() => view.open?.lastElementChild?.scrollIntoView({ block: 'center', behavior: 'smooth' })); }
  if (dupes.length) toast(dupes.length === 1 ? `${dupes[0]} is already on this list.` : `Skipped ${dupes.length} already on this list.`, 'Add anyway', () => { if (current()?.id === list.id) addItems(dupes, true); });
  else if (texts.length > 1) toast(`Added ${plural(added + back.length, 'item')}.`);
  else if (back.length) toast(`${back[0]} is back on the list.`);
}
function removeItems(listId, items, msg) {
  const full = Object.fromEntries(items.map(({ id, ...i }) => [id, i]));
  save(store.changeItems(listId, Object.fromEntries(items.map((i) => [i.id, null]))));
  toast(msg, 'Undo', () => save(store.changeItems(listId, full)));
}
const find = (id) => lists?.find((l) => l.id === id);
const clearDone = (id) => { const d = L.splitItems(find(id)).done; if (d.length) removeItems(id, d, `Cleared ${plural(d.length, 'item')}.`); };

function startOver(id) {
  const { done } = L.splitItems(find(id)); if (!done.length) return;
  save(store.changeItems(id, Object.fromEntries(done.map((i) => [i.id, { done: false, doneAt: 0 }]))));
  toast('Everything is unchecked.', 'Undo', () => {
    const still = new Set(L.itemsOf(find(id)).map((i) => i.id)); // someone may have deleted one since
    save(store.changeItems(id, Object.fromEntries(done.filter((i) => still.has(i.id)).map((i) => [i.id, { done: true, doneAt: i.doneAt }]))));
  });
}

function itemSheet(listId, itemId) {
  const list = find(listId), item = L.itemsOf(list).find((i) => i.id === itemId); if (!item) return;
  const open = L.splitItems(list).open, at = open.findIndex((i) => i.id === itemId);
  const shift = (d) => save(store.changeItems(listId, Object.fromEntries(Object.entries(L.reorder(open, itemId, at + d)).map(([k, o]) => [k, { order: o }]))));
  sheet('Edit item', (close) => [
    form({}, (f) => {
      const text = f.get('text').trim(), note = f.get('note').trim(); if (!text) throw fail('An item needs some text.');
      if (text !== item.text || note !== item.note) save(store.changeItems(listId, { [itemId]: { text, note } }));
      close();
    }, [field('Item', { name: 'text', value: item.text, maxlength: L.LIMITS.text }), field('Note (optional)', { name: 'note', value: item.note, maxlength: L.LIMITS.note })], 'Save'),
    h('div', { class: 'menu' },
      !item.done && list.sort !== 'az' && at > 0 && h('button', { type: 'button', onclick: () => { close(); shift(-1); } }, 'Move up'),
      !item.done && list.sort !== 'az' && at < open.length - 1 && h('button', { type: 'button', onclick: () => { close(); shift(1); } }, 'Move down'),
      lists.length > 1 && ['Move', 'Copy'].map((v) => h('button', { type: 'button', onclick: () => { close(); sendTo(v, listId, item); } }, `${v} to another list`)),
      h('button', { type: 'button', class: 'danger', onclick: () => { close(); removeItems(listId, [item], `Deleted ${item.text}.`); } }, 'Delete')),
    list.members.length > 1 && item.by && h('p', { class: 'muted small' }, `Added by ${item.by}`)]);
}
function sendTo(verb, fromId, item) {
  menu(`${verb} "${item.text}" to`, L.sortLists(lists, order).filter((l) => l.id !== fromId).map((l) => [l.name, () => {
    const target = find(l.id); if (!target) return;
    if (L.itemsOf(target).length >= L.LIMITS.items) return toast(`${target.name} is full.`);
    const copy = fresh(item.text, L.nextOrder(target), { note: item.note }), nid = L.newId();
    save(verb === 'Move' ? store.moveItem(fromId, l.id, item.id, copy, nid) : store.changeItems(l.id, { [nid]: copy }));
    toast(`${verb === 'Move' ? 'Moved' : 'Copied'} to ${l.name}.`);
  }]));
}

/* ---------- List options ---------- */
function listMenu(id) {
  const l = find(id), own = isOwner(l), { done } = L.splitItems(l);
  menu(l.name, [
    own && ['Name, color and options', () => listSheet(id)],
    [own ? 'Share' : 'Who\'s on this list', () => shareSheet(id)],
    [l.sort === 'az' ? 'Sort: use my own order' : 'Sort: A to Z', () => save(store.updateList(id, { sort: l.sort === 'az' ? 'manual' : 'az' }))],
    done.length && [L.isReusable(l) ? 'Start over' : 'Uncheck everything', () => startOver(id)],
    ['Reusable list: ' + (L.isReusable(l) ? 'turn off' : 'turn on'), () => { const on = !L.isReusable(l); save(store.changeItems(id, L.reusable(on))); toast(on ? 'Reusable. Start over keeps every item.' : 'No longer reusable.'); }],
    ['Make a copy', () => {
      const items = { ...Object.fromEntries(L.itemsOf(l).map(({ id: _, ...i }) => [L.newId(), i])), ...(L.isReusable(l) && L.reusable(true)) };
      const r = store.createList({ name: `${l.name.slice(0, L.LIMITS.name - 5)} copy`, color: l.color, sort: l.sort, items }); save(r.saved); go(r.id); toast('Copied. This one is only yours.');
    }],
    ['Copy as text', () => copyText(L.listAsText(l), 'List copied.')],
    ['Print or save as PDF', () => printLists([l])],
    own ? ['Delete list', () => confirmSheet(`Delete ${l.name}?`, l.members.length > 1 ? 'It will disappear for everyone it\'s shared with. This can\'t be undone.' : 'This can\'t be undone.', 'Delete list', () => { go(); save(store.deleteList(id)); }), 'danger']
      : ['Leave this list', () => confirmSheet(`Leave ${l.name}?`, `You'll lose access unless ${l.ownerName} shares it again.`, 'Leave list', () => { go(); save(store.leaveList(id)); }), 'danger'],
  ]);
}
function listSheet(id) {
  const l = id && find(id), color = l?.color || L.COLORS[lists.length % L.COLORS.length];
  sheet(l ? 'List options' : 'New list', (close) => form({}, (f) => {
    const name = f.get('name').trim(); if (!name) throw fail('Give the list a name.');
    const reuse = f.has('reuse');
    if (l) {
      save(store.updateList(id, { name, color: f.get('color') }));
      if (reuse !== L.isReusable(l)) save(store.changeItems(id, L.reusable(reuse)));
    } else { const r = store.createList({ name, color: f.get('color'), items: reuse ? L.reusable(true) : {} }); save(r.saved); go(r.id); }
    close();
  }, [field('Name', { name: 'name', value: l?.name || '', maxlength: L.LIMITS.name, placeholder: 'Groceries', 'data-focus': '' }),
    h('fieldset', { class: 'swatches' }, h('legend', {}, 'Color'), L.COLORS.map((c) => h('label', { class: `c-${c}`, title: c }, h('input', { type: 'radio', name: 'color', value: c, checked: c === color, 'aria-label': c }), h('span', {})))),
    h('div', { class: 'checks' }, h('label', {}, h('input', { type: 'checkbox', name: 'reuse', checked: !!l && L.isReusable(l) }), h('span', {}, 'Reusable', h('small', {}, 'Keeps your items, so you can uncheck them all and start over.')))) ], l ? 'Save' : 'Create list'));
}
function shareSheet(id) {
  const box = h('ul', { class: 'people' });
  const draw = () => {
    const l = find(id); if (!l) return;
    box.replaceChildren(...l.members.map((m) => h('li', {}, h('span', {}, m === me.email ? `${m} (you)` : m, m === l.owner && h('small', {}, 'Owner')),
      isOwner(l) && m !== me.email && h('button', { type: 'button', class: 'link danger', onclick: async () => { save(store.unshareList(id, m)); l.members = l.members.filter((x) => x !== m); draw(); } }, 'Remove'))));
  };
  draw();
  sheet('Who\'s on this list', () => [isOwner(find(id)) && form({ class: 'inline' }, async (f, el) => {
    const e = L.cleanEmail(f.get('email')), l = find(id);
    if (!L.isEmail(e)) throw fail('Enter a full email address.');
    if (l.members.includes(e)) throw fail('They\'re already on this list.');
    if (l.members.length >= L.LIMITS.people) throw fail(`A list can have up to ${L.LIMITS.people} people.`);
    if (!navigator.onLine) throw fail('Connect to the internet to share a list.');
    const known = await friendly(store.isInvited(e));
    if (!known && !me.admin) throw fail('They haven\'t been invited to the app yet. Ask Billy to add them first.');
    if (!known) await friendly(store.invite(e));
    await friendly(store.shareList(id, e));
    if (!l.members.includes(e)) l.members.push(e);
    el.reset(); draw();
    if (known) toast(`Shared with ${e}.`); else inviteNote(e);
  }, [field('Share with', { type: 'email', name: 'email', placeholder: 'name@example.com', inputmode: 'email', autocomplete: 'off' })], 'Share'), box,
  h('p', { class: 'muted small' }, 'Everyone here can add, edit and check off items. Only the owner can rename, share or delete the list.')]);
}
const inviteNote = (e) => demo ? toast(`In the real app, ${e} could now sign in. The demo doesn't contact anyone.`) : toast(`${e} can now sign in. The app doesn't email them.`, 'Copy a message', () => copyText(`I've added you to my list app. Sign in here with ${e}: ${HOME}`, 'Message copied. Paste it into a text or email.'));
async function copyText(t, ok) { try { await navigator.clipboard.writeText(t); toast(ok); } catch { sheet('Copy this', () => h('textarea', { rows: 8, readonly: true, 'data-focus': '', 'aria-label': 'Text to copy' }, t)); } }
function printLists(ls) {
  document.getElementById('print').replaceChildren(...ls.map((l) => { const { open, done } = L.splitItems(l); return h('section', {}, h('h1', {}, l.name), h('ul', {}, [...open, ...done].map((i) => h('li', { class: i.done ? 'x' : '' }, h('i', {}, i.done ? '✓' : ''), h('span', {}, i.text, i.note && h('small', {}, i.note)))))); }));
  setTimeout(() => window.print(), 60);
}

/* ---------- Settings ---------- */
function settings() {
  const theme = document.documentElement.dataset.theme || 'auto';
  sheet('Settings', (close) => [
    h('p', { class: 'muted' }, `Signed in as ${me.email}`),
    form({ class: 'inline' }, async (f) => { const n = f.get('name').trim(); if (!n) throw fail('Enter a name.'); await friendly(store.setName(n)); toast('Name saved.'); }, [field('Your name', { name: 'name', value: me.name, maxlength: 50, autocomplete: 'name' })], 'Save'),
    h('fieldset', { class: 'seg' }, h('legend', {}, 'Appearance'), [['auto', 'Match phone'], ['light', 'Light'], ['dark', 'Dark']].map(([v, t]) => h('label', {}, h('input', { type: 'radio', name: 'theme', value: v, checked: v === theme, onchange: () => {
      if (v === 'auto') delete document.documentElement.dataset.theme; else document.documentElement.dataset.theme = v;
      if (!demo) try { v === 'auto' ? localStorage.removeItem('lists-theme') : localStorage.setItem('lists-theme', v); } catch {}
    } }), h('span', {}, t)))),
    h('div', { class: 'menu' },
      me.admin && h('button', { type: 'button', onclick: () => { close(); peopleSheet(); } }, 'People who can use the app'),
      lists.length > 0 && h('button', { type: 'button', onclick: () => { close(); exportSheet(); } }, 'Print or save lists as PDF'),
      h('button', { type: 'button', onclick: () => { close(); if (demo) location.href = EXIT.href; else store.signOut(); } }, demo ? 'Leave the demo' : 'Sign out'),
      !demo && h('button', { type: 'button', class: 'danger', onclick: () => { close(); deleteSheet(); } }, 'Delete my account'))]);
}
function exportSheet() {
  sheet('Print or save as PDF', (close) => form({}, (f) => { const ids = f.getAll('id'); if (!ids.length) throw fail('Pick at least one list.'); close(); printLists(L.sortLists(lists, order).filter((l) => ids.includes(l.id))); },
    [h('div', { class: 'checks' }, L.sortLists(lists, order).map((l) => h('label', {}, h('input', { type: 'checkbox', name: 'id', value: l.id, checked: true }), h('span', {}, l.name))))], 'Continue'));
}
function peopleSheet() {
  const box = h('ul', { class: 'people' });
  const stop = store.watchInvites((all) => box.replaceChildren(...all.map((p) => h('li', {}, h('span', {}, p.email === me.email ? `${p.email} (you)` : p.email, p.admin && h('small', {}, 'Admin')),
    p.email !== me.email && h('button', { type: 'button', class: 'link danger', onclick: () => confirmSheet(`Remove ${p.email}?`, 'They\'ll be locked out right away. Lists they made are kept, and come back if you invite them again.', 'Remove', () => save(store.uninvite(p.email))) }, 'Remove')))), (e) => toast(explain(e)));
  const s = sheet('People who can use the app', () => [form({ class: 'inline' }, async (f, el) => {
    const e = L.cleanEmail(f.get('email')); if (!L.isEmail(e)) throw fail('Enter a full email address.');
    if (!navigator.onLine) throw fail('Connect to the internet to invite someone.');
    if (await friendly(store.isInvited(e))) throw fail('They\'re already invited.');
    await friendly(store.invite(e)); el.reset(); inviteNote(e);
  }, [field('Invite', { type: 'email', name: 'email', placeholder: 'name@example.com', inputmode: 'email', autocomplete: 'off' })], 'Invite'), box]);
  s.el.addEventListener('close', stop);
}
function deleteSheet() {
  sheet('Delete my account', () => [h('p', {}, 'This deletes your account and every list you own, including for the people you share them with. You\'ll also leave lists others shared with you. It can\'t be undone.'),
    me.admin && h('p', {}, 'You\'re the admin, so nobody could invite people after this.'),
    me.admin ? h('p', { class: 'muted' }, 'To close the app for good, delete the Firebase project instead.') : form({}, async (f) => { if (me.password && !f.get('pw')) throw fail('Enter your password.'); await friendly(store.deleteAccount(f.get('pw'))); toast('Your account is deleted.'); },
      [me.password && field('Your password', { type: 'password', name: 'pw', autocomplete: 'current-password' })].filter(Boolean), me.password ? 'Delete my account' : 'Confirm with Google and delete')]);
}

addEventListener('hashchange', render);
const net = () => document.body.classList.toggle('offline', !navigator.onLine);
addEventListener('online', net); addEventListener('offline', net); net();
store.onSession(onSession);
if (demo) store.playSam(() => current()?.id, toast);
if (!demo && ('serviceWorker' in navigator && location.protocol === 'https:' || location.hostname === 'localhost')) navigator.serviceWorker?.register('sw.js').catch(console.warn);
