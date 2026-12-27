// Pure helpers: no screen, no network. Easy to test.
export const LIMITS = { items: 490, text: 200, note: 500, name: 60, people: 30 };
export const COLORS = ['sun', 'coral', 'pink', 'violet', 'sky', 'mint', 'lime', 'stone'];

export const normalize = (s) => (s || '').toLowerCase().trim().replace(/\s+/g, ' ');
export const cleanEmail = (s) => (s || '').trim().toLowerCase();
export const isEmail = (s) => /^[^\s@/]+@[^\s@/]+\.[^\s@/]+$/.test(s);
export const newId = () => 'i' + Array.from(crypto.getRandomValues(new Uint8Array(12)), (b) => (b % 36).toString(36)).join('');

/** Items live in a map on the list. An entry without text is a leftover from
 *  someone checking an item off just as someone else deleted it: skip it. */
export function itemsOf(list) {
  return Object.entries(list?.items || {})
    .filter(([, i]) => i && typeof i.text === 'string' && i.text)
    .map(([id, i]) => ({ id, text: i.text, note: i.note || '', done: !!i.done, order: Number(i.order) || 0, by: i.by || '', doneAt: i.doneAt || 0 }));
}
/** List options live beside the items under a key that itemsOf() skips, so
 *  anyone on the list can change them and firestore.rules stays the same. */
export const isReusable = (list) => list?.items?._settings?.reusable === true;
export const reusable = (on) => ({ _settings: { reusable: on } });

export function splitItems(list) {
  const all = itemsOf(list);
  const byName = (a, b) => a.text.localeCompare(b.text, undefined, { sensitivity: 'base', numeric: true });
  const byOrder = (a, b) => a.order - b.order || (a.id < b.id ? -1 : 1);
  return {
    open: all.filter((i) => !i.done).sort(list?.sort === 'az' ? byName : byOrder),
    done: all.filter((i) => i.done).sort((a, b) => b.doneAt - a.doneAt || byName(a, b)),
  };
}
export const nextOrder = (list) => itemsOf(list).reduce((m, i) => Math.max(m, i.order), 0) + 1;

/** Order values to write after moving `id` to `index` in the sorted open items. */
export function reorder(open, id, index) {
  const moved = open.find((i) => i.id === id);
  if (!moved) return {};
  const rest = open.filter((i) => i.id !== id);
  const at = Math.max(0, Math.min(index, rest.length));
  const before = rest[at - 1]?.order, after = rest[at]?.order;
  if (before === undefined && after === undefined) return {};
  if (before === undefined) return { [id]: after - 1 };
  if (after === undefined) return { [id]: before + 1 };
  if (after - before > 1e-6) return { [id]: (before + after) / 2 };
  rest.splice(at, 0, moved); // no room left between neighbours: renumber
  return Object.fromEntries(rest.map((i, n) => [i.id, n + 1]));
}
export const parseLines = (s) => (s || '').split(/\r?\n/)
  .map((l) => l.replace(/^\s*(?:[-*•]\s+)?(?:\[[ xX]?\]\s*)?/, '').trim().slice(0, LIMITS.text)).filter(Boolean);
export const listAsText = (list) => {
  const { open, done } = splitItems(list);
  const row = (m) => (i) => `${m} ${i.text}${i.note ? ` (${i.note})` : ''}`;
  return [list.name, ...open.map(row('[ ]')), ...done.map(row('[x]'))].join('\n');
};
export function sortLists(lists, order = []) {
  const rank = new Map(order.map((id, i) => [id, i]));
  return [...lists].sort((a, b) => (rank.get(a.id) ?? 1e9) - (rank.get(b.id) ?? 1e9) || a.created - b.created || (a.id < b.id ? -1 : 1));
}
