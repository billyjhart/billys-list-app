// Everything that talks to Firebase. The screens only use the functions below.
import * as fb from '../vendor/firebase.js';
import { firebaseConfig } from './config.js';
import { cleanEmail } from './logic.js';

const app = fb.initializeApp(firebaseConfig);
const auth = fb.initializeAuth(app, {
  persistence: [fb.indexedDBLocalPersistence, fb.browserLocalPersistence],
  popupRedirectResolver: fb.browserPopupRedirectResolver,
});
export const db = fb.initializeFirestore(app, {
  localCache: fb.persistentLocalCache({ tabManager: fb.persistentMultipleTabManager() }),
});
if (location.hostname === 'localhost' && new URLSearchParams(location.search).has('emulator')) {
  fb.connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true });
}

const google = new fb.GoogleAuthProvider();
google.setCustomParameters({ prompt: 'select_account' });
const listRef = (id) => fb.doc(db, 'lists', id);
const inviteRef = (email) => fb.doc(db, 'invites', email);
const myEmail = () => auth.currentUser.email;
const usesPassword = (u) => u.providerData.some((p) => p.providerId === 'password');
const stamp = () => ({ updatedAt: fb.serverTimestamp() });

/* ---------- Session ---------- */
let emit = () => {}, stopInvite = () => {}, timer;
function check(user) {
  stopInvite(); clearTimeout(timer);
  if (!user) return emit({ state: 'out' });
  const me = { uid: user.uid, email: user.email, name: user.displayName || user.email.split('@')[0], password: usesPassword(user) };
  if (!user.emailVerified) return emit({ state: 'verify', me });
  emit({ state: 'loading' });
  timer = setTimeout(() => emit({ state: navigator.onLine ? 'setup' : 'offline', me, code: 'no-response' }), 12000);
  stopInvite = fb.onSnapshot(inviteRef(user.email), { includeMetadataChanges: true }, (snap) => {
    if (!snap.exists() && snap.metadata.fromCache) return; // wait for the server's answer
    clearTimeout(timer);
    emit(snap.exists() ? { state: 'in', me: { ...me, admin: snap.data().admin === true } } : { state: 'uninvited', me });
  }, (error) => { clearTimeout(timer); emit({ state: 'setup', me, code: error.code }); });
}
export function onSession(cb) {
  emit = cb;
  fb.onAuthStateChanged(auth, check);
}
export async function recheck() {
  const u = auth.currentUser;
  if (!u) return check(null);
  await u.reload();
  await u.getIdToken(true); // pick up a freshly verified email
  check(auth.currentUser);
}
export const signInGoogle = () => fb.signInWithPopup(auth, google);
export const signInEmail = (email, pw) => fb.signInWithEmailAndPassword(auth, cleanEmail(email), pw);
export async function signUp(name, email, pw) {
  const { user } = await fb.createUserWithEmailAndPassword(auth, cleanEmail(email), pw);
  await fb.updateProfile(user, { displayName: name });
  await fb.sendEmailVerification(user);
  check(auth.currentUser);
}
export const resendVerification = () => fb.sendEmailVerification(auth.currentUser);
export const resetPassword = (email) => fb.sendPasswordResetEmail(auth, cleanEmail(email));
export const signOut = () => fb.signOut(auth);
export async function setName(name) { await fb.updateProfile(auth.currentUser, { displayName: name }); check(auth.currentUser); }

export async function deleteAccount(password) {
  const u = auth.currentUser, email = u.email;
  if (usesPassword(u)) await fb.reauthenticateWithCredential(u, fb.EmailAuthProvider.credential(email, password));
  else await fb.reauthenticateWithPopup(u, google);
  const mine = await fb.getDocs(fb.query(fb.collection(db, 'lists'), fb.where('members', 'array-contains', email)));
  for (const d of mine.docs) {
    if (d.data().owner === email) await fb.deleteDoc(d.ref);
    else await leaveList(d.id);
  }
  await fb.deleteDoc(fb.doc(db, 'users', u.uid));
  stopInvite();
  await fb.deleteDoc(inviteRef(email));
  await fb.deleteUser(u);
}

/* ---------- Lists ---------- */
const readList = (d) => {
  const x = d.data({ serverTimestamps: 'estimate' });
  return { ...x, id: d.id, created: x.createdAt?.toMillis?.() || 0 };
};
export const watchLists = (cb, err) => fb.onSnapshot(
  fb.query(fb.collection(db, 'lists'), fb.where('members', 'array-contains', myEmail())),
  (s) => cb(s.docs.map(readList), !s.metadata.fromCache), err);
export const watchOrder = (cb) => fb.onSnapshot(fb.doc(db, 'users', auth.currentUser.uid), (s) => cb(s.data()?.order || []), () => {});
export const saveOrder = (order) => fb.setDoc(fb.doc(db, 'users', auth.currentUser.uid), { order });

export function createList({ name, color, sort = 'manual', items = {} }) {
  const ref = fb.doc(fb.collection(db, 'lists'));
  const saved = fb.setDoc(ref, {
    name, color, sort, items, owner: myEmail(), ownerName: auth.currentUser.displayName || myEmail(),
    members: [myEmail()], createdAt: fb.serverTimestamp(), ...stamp(),
  });
  return { id: ref.id, saved };
}
export const updateList = (id, changes) => fb.updateDoc(listRef(id), { ...changes, ...stamp() });
export const deleteList = (id) => fb.deleteDoc(listRef(id));
export const shareList = (id, email) => fb.updateDoc(listRef(id), { members: fb.arrayUnion(email), ...stamp() });
export const unshareList = (id, email) => fb.updateDoc(listRef(id), { members: fb.arrayRemove(email), ...stamp() });
export const leaveList = (id) => unshareList(id, myEmail());

/* ---------- Items: each change touches only its own item ---------- */
const itemChanges = (changes) => {
  const out = stamp();
  for (const [id, c] of Object.entries(changes)) {
    if (c === null) out[`items.${id}`] = fb.deleteField();
    else if ('text' in c && 'order' in c) out[`items.${id}`] = c; // whole item
    else for (const [k, v] of Object.entries(c)) out[`items.${id}.${k}`] = v;
  }
  return out;
};
export const changeItems = (listId, changes) => fb.updateDoc(listRef(listId), itemChanges(changes));
export function moveItem(fromId, toId, itemId, item, newItemId) {
  const b = fb.writeBatch(db);
  b.update(listRef(toId), itemChanges({ [newItemId]: item }));
  b.update(listRef(fromId), itemChanges({ [itemId]: null }));
  return b.commit();
}

/* ---------- Invitations ---------- */
export const isInvited = async (email) => (await fb.getDoc(inviteRef(email))).exists();
export const watchInvites = (cb, err) => fb.onSnapshot(fb.collection(db, 'invites'), (s) => cb(s.docs.map((d) => ({ email: d.id, admin: d.data().admin === true }))), err);
export const invite = (email) => fb.setDoc(inviteRef(email), { admin: false, addedBy: myEmail(), addedAt: fb.serverTimestamp() });
export const uninvite = (email) => fb.deleteDoc(inviteRef(email));
