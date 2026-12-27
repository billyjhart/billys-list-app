// A pretend backend for ?demo, the public demo. It never loads Firebase, so visitors
// can't reach real accounts or lists. Everything stays in memory and vanishes on reload.
import { newId } from './logic.js';
const me = { uid: 'demo', email: 'you@example.com', name: 'You', admin: true, demo: true };
const make = (rows) => Object.fromEntries(rows.map(([text, done, by, note], n) => [newId(), { text, done: !!done, order: n + 1, by: by || 'You', note: note || '', doneAt: done ? n + 1 : 0 }]));
let n = 0;
const L = (name, color, owner, ownerName, members, rows) => ({ id: 'demo' + ++n, name, color, sort: 'manual', owner, ownerName, members, created: n, items: make(rows) });
let lists = [
  L('Groceries', 'sun', me.email, 'You', [me.email, 'sam@example.com'], [['Milk'], ['Sourdough bread', 0, 'Sam'], ['Bananas', 0, '', 'The greenish ones'], ['Coffee beans'], ['Eggs', 1, 'Sam'], ['Butter', 1]]),
  L('Cabin weekend', 'sky', 'sam@example.com', 'Sam', ['sam@example.com', me.email], [['Sleeping bags', 0, 'Sam'], ['Bug spray', 0, 'Sam'], ['Board games'], ['Firewood', 1, 'Sam']]),
  L('Packing list', 'violet', me.email, 'You', [me.email], [['Phone charger'], ['Toothbrush'], ['Rain jacket'], ['Socks', 1], ['Book', 1]]),
  L('House projects', 'mint', me.email, 'You', [me.email], [['Fix the back gate'], ['Replace furnace filter'], ['Touch up hallway paint']]),
];
lists[2].items._settings = { reusable: true };
let order = [], invites = [{ email: me.email, admin: true }, { email: 'sam@example.com', admin: false }];
const subs = { lists: new Set(), order: new Set(), invites: new Set() };
const tell = () => queueMicrotask(() => { subs.lists.forEach((f) => f(structuredClone(lists), true)); subs.order.forEach((f) => f([...order])); subs.invites.forEach((f) => f([...invites])); });
const sub = (k) => (cb) => { subs[k].add(cb); tell(); return () => subs[k].delete(cb); };
const edit = async (id, fn) => { const l = lists.find((x) => x.id === id); if (l) fn(l); tell(); };
let emit;
export const onSession = (cb) => { emit = cb; cb({ state: 'in', me }); };
export const recheck = async () => {};
export const signOut = async () => { location.href = location.pathname; };
export const setName = async (name) => { me.name = name; emit({ state: 'in', me: { ...me } }); };
export const deleteAccount = signOut;
export const watchLists = sub('lists'), watchOrder = sub('order'), watchInvites = sub('invites');
export const saveOrder = async (o) => { order = o; tell(); };
export function createList({ name, color, sort = 'manual', items = {} }) {
  const id = 'demo' + ++n;
  lists.push({ id, name, color, sort, items: structuredClone(items), owner: me.email, ownerName: me.name, members: [me.email], created: n });
  tell();
  return { id, saved: Promise.resolve() };
}
export const updateList = (id, c) => edit(id, (l) => Object.assign(l, c));
export const deleteList = async (id) => { lists = lists.filter((l) => l.id !== id); tell(); };
export const shareList = (id, e) => edit(id, (l) => { if (!l.members.includes(e)) l.members.push(e); });
export const unshareList = (id, e) => edit(id, (l) => { l.members = l.members.filter((x) => x !== e); });
export const leaveList = deleteList;
export const changeItems = (id, ch) => edit(id, (l) => { for (const [k, c] of Object.entries(ch)) c === null ? delete l.items[k] : (l.items[k] = { ...l.items[k], ...c }); });
export const moveItem = async (from, to, itemId, item, nid) => { await changeItems(to, { [nid]: item }); await changeItems(from, { [itemId]: null }); };
export const isInvited = async (e) => invites.some((i) => i.email === e);
export const invite = async (email) => { invites.push({ email, admin: false }); tell(); };
export const uninvite = async (email) => { invites = invites.filter((i) => i.email !== email); tell(); };

/** Once per visit, "Sam" changes the grocery list while it's open, to show live sharing. */
export function playSam(openId, say) {
  let seen = 0;
  const timer = setInterval(() => {
    const l = lists.find((x) => x.id === 'demo1');
    if (!l || !l.members.includes('sam@example.com')) return clearInterval(timer);
    if (openId() !== l.id || document.hidden || document.querySelector('dialog[open], .toast, [data-dragging]')) { seen = 0; return; }
    if (++seen < 5) return;
    clearInterval(timer);
    const last = Math.max(0, ...Object.values(l.items).map((i) => i.order || 0));
    changeItems(l.id, { [newId()]: { text: 'Oranges', note: '', done: false, doneAt: 0, by: 'Sam', order: last + 1 } });
    say('Sam just added Oranges. Shared lists update live.');
  }, 1000);
}
