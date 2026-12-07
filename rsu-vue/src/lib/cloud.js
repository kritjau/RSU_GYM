/* Member data in Firestore (used when Firebase is configured; see firebase.js).
   Collections and who may touch them are defined in /firestore.rules.
   The signed-in member's profile, payments, visits and bookings are kept live in `cloud` with snapshot listeners. */
import { reactive, watch } from 'vue';
import { fb, firebaseEnabled } from './firebase.js';

export const SLOT_CAPACITY = 40;   // same number as in firestore.rules
export const cloud = reactive({ user: null, profile: null, staff: false, role: null, payments: [], visits: [], bookings: [], loaded: false, error: '' });

// Same shape as the demo's getState(): views read pass/payments/visits/bookings from it.
export const cloudState = {
  get pass() { return cloud.profile?.pass ?? null; },
  get payments() { return cloud.payments; },
  get visits() { return cloud.visits; },
  get bookings() { return cloud.bookings; },
};

let resolveReady;
export const cloudReady = firebaseEnabled ? new Promise(r => { resolveReady = r; }) : Promise.resolve();
let profileKnown = cloudReady;           // resolves once the current Google user's profile (or its absence) is known
// After Google sign-in: waits until Firebase reports that account and its profile has loaded; resolves to the profile or null.
export function profileFor(email) {
  return new Promise(resolve => {
    let stop = null, hit = false;
    const check = async e => { if (hit || e !== email) return; hit = true; stop?.(); await profileKnown; resolve(cloud.profile); };
    stop = watch(() => cloud.user?.email, check);
    check(cloud.user?.email);
  });
}
let stops = [];

const newest = (a, b) => (b.date || '').localeCompare(a.date || '') || (b.createdAt?.seconds ?? Infinity) - (a.createdAt?.seconds ?? Infinity);
const rows = snap => snap.docs.map(d => ({ id: d.id, ...d.data() }));
const LOAD_ERROR = 'โหลดข้อมูลไม่สำเร็จ ตรวจสอบอินเทอร์เน็ตแล้วรีเฟรชหน้า';

export async function startCloud() {
  if (!firebaseEnabled) return;
  try {
    const { auth, db, a, f } = await fb();
    a.onAuthStateChanged(auth, user => {
      stops.forEach(stop => stop()); stops = [];
      Object.assign(cloud, { user: null, profile: null, staff: false, role: null, payments: [], visits: [], bookings: [], loaded: false, error: '' });
      if (!user) { resolveReady(); profileKnown = Promise.resolve(); return; }
      const uid = user.uid;
      let waiting = 2, done;                 // profile + role; set up before publishing the user (see profileFor)
      profileKnown = new Promise(r => { done = () => { if (--waiting === 0) { resolveReady(); r(); } }; });
      cloud.user = { uid, email: (user.email || '').toLowerCase(), name: user.displayName || '' };
      let first = true;
      stops.push(f.onSnapshot(f.doc(db, 'members', uid),
        s => { cloud.profile = s.exists() ? { uid, ...s.data() } : null; if (first) { first = false; done(); } },
        e => { console.error(e); cloud.error = LOAD_ERROR; if (first) { first = false; done(); } }));
      // role by email ('staff' | 'admin'), live, so being given or losing a role applies without signing out
      let roleSeen = false;
      const email = (user.email || '').toLowerCase();
      if (!email || !user.emailVerified) done();
      else stops.push(f.onSnapshot(f.doc(db, 'roles', email),
        s => { cloud.role = s.exists() ? s.data().role : null; cloud.staff = !!cloud.role; if (!roleSeen) { roleSeen = true; done(); } },
        e => { console.error(e); if (!roleSeen) { roleSeen = true; done(); } }));

      let lists = 3;
      for (const name of ['payments', 'visits', 'bookings']) {
        let seen = false;
        stops.push(f.onSnapshot(f.query(f.collection(db, name), f.where('uid', '==', uid)),
          s => { cloud[name] = rows(s).sort(newest); if (!seen) { seen = true; cloud.loaded = --lists === 0; } },
          e => { console.error(e); cloud.error = LOAD_ERROR; }));
      }
    });
  } catch (e) {
    console.error(e); cloud.error = LOAD_ERROR; resolveReady();
  }
}

/* Turns Firestore errors into something a member can act on. */
function friendly(e) {
  if (e?.userMessage) return e;
  console.error(e);
  const msg = e?.code === 'permission-denied' ? 'ระบบไม่อนุญาตให้ทำรายการนี้ (อาจยังไม่ได้รับสิทธิ์)'
    : e?.code === 'unavailable' ? 'เชื่อมต่อฐานข้อมูลไม่ได้ ตรวจสอบอินเทอร์เน็ตแล้วลองอีกครั้ง'
    : 'บันทึกไม่สำเร็จ ลองอีกครั้ง';
  return Object.assign(new Error(msg), { userMessage: true });
}
const clean = o => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined && v !== ''));

/* ---------- member ---------- */
export async function createProfile({ name, type, rsuId, phone, booker }) {
  const { db, f } = await fb();
  try {
    await f.setDoc(f.doc(db, 'members', cloud.user.uid), clean({ email: cloud.user.email, name, type, rsuId, phone, via: 'google', booker, pass: null, createdAt: f.serverTimestamp() }));
  } catch (e) { throw friendly(e); }
}
export async function requestProfessorAccess(booker) {
  const { db, f } = await fb();
  try { await f.updateDoc(f.doc(db, 'members', cloud.user.uid), { booker }); } catch (e) { throw friendly(e); }
}
// Name, phone and RSU id: members edit their own, staff edit anyone's (firestore.rules).
export async function updateMember(uid, fields) {
  const { db, f } = await fb();
  try { await f.updateDoc(f.doc(db, 'members', uid), fields); } catch (e) { throw friendly(e); }
}
// Staff (admin page): status 'active' approves, 'suspended' stops booking; null removes the request so they can ask again.
export async function setProfessorStatus(uid, status) {
  const { db, f } = await fb();
  try { await f.updateDoc(f.doc(db, 'members', uid), status === null ? { booker: null } : { 'booker.status': status }); } catch (e) { throw friendly(e); }
}

/* ---------- bookings: a booking and its slot counter change together, in one transaction ---------- */
const slotId = (date, slot) => `${date}_${slot}`;

// Live headcount for several days' slots: calls cb({ [date]: { [slotStart]: booked } }). Returns an unsubscribe function.
// One query: Firestore allows up to 30 ids in an 'in' filter, so a week (7 days x 4 slots) fits.
export async function watchSlotsMany(dates, starts, cb, onError) {
  const { db, f } = await fb();
  const ids = dates.flatMap(d => starts.map(s => slotId(d, s)));
  // an 'in' filter takes at most 30 ids, and a week of 6 slots is 42: one listener per chunk, merged
  const chunks = []; for (let i = 0; i < ids.length; i += 30) chunks.push(ids.slice(i, i + 30));
  const got = {}, ready = new Set();
  const emit = () => { if (ready.size === chunks.length) cb(Object.fromEntries(dates.map(d => [d, Object.fromEntries(starts.map(st => [st, got[slotId(d, st)] ?? 0]))]))); };
  const stops = chunks.map((chunk, i) => f.onSnapshot(f.query(f.collection(db, 'slots'), f.where(f.documentId(), 'in', chunk)),
    s => { for (const id of chunk) delete got[id]; for (const d of s.docs) got[d.id] = d.data().booked; ready.add(i); emit(); },
    e => { console.error(e); onError?.(LOAD_ERROR); }));
  return () => stops.forEach(stop => stop());
}
export const watchSlots = (date, starts, cb, onError) => watchSlotsMany([date], starts, m => cb(m[date]), onError);

// details: { purpose (course), section, kind, note, series } — all written every time, so a rebooked slot never keeps old details
export async function book({ date, slot, headcount, purpose, section = '', kind = 'practice', note = '', series = '' }) {
  const { db, f } = await fb();
  const uid = cloud.user.uid, sid = slotId(date, slot);
  const slotRef = f.doc(db, 'slots', sid), bookingRef = f.doc(db, 'bookings', `${uid}_${sid}`);
  try {
    await f.runTransaction(db, async tx => {
      const [s, b] = [await tx.get(slotRef), await tx.get(bookingRef)];
      const booked = s.exists() ? s.data().booked : 0;
      if (booked + headcount > SLOT_CAPACITY) throw Object.assign(new Error(`เหลือที่ว่าง ${SLOT_CAPACITY - booked} คน`), { userMessage: true });
      if (b.exists() && b.data().status === 'confirmed') throw Object.assign(new Error('คุณจองรอบนี้ไว้แล้ว'), { userMessage: true });
      tx.set(slotRef, { booked: booked + headcount });
      const details = { headcount, purpose, section, kind, note, series };
      if (b.exists()) tx.update(bookingRef, { status: 'confirmed', ...details });
      else tx.set(bookingRef, { uid, date, slot, ...details, status: 'confirmed', createdAt: f.serverTimestamp() });
    });
  } catch (e) { throw friendly(e); }
}

export async function cancelBooking(booking) {
  const { db, f } = await fb();
  const slotRef = f.doc(db, 'slots', slotId(booking.date, booking.slot)), bookingRef = f.doc(db, 'bookings', booking.id);
  try {
    await f.runTransaction(db, async tx => {
      const [s, b] = [await tx.get(slotRef), await tx.get(bookingRef)];
      if (!b.exists() || b.data().status !== 'confirmed') return;          // already cancelled elsewhere
      tx.update(slotRef, { booked: Math.max(0, (s.data()?.booked ?? 0) - b.data().headcount) });
      tx.update(bookingRef, { status: 'cancelled' });
    });
  } catch (e) { throw friendly(e); }
}

// Edit a booked class (course, section, kind, note, headcount). A headcount change moves the slot counter in the same transaction.
export async function updateBooking(booking, changes) {
  const { db, f } = await fb();
  const slotRef = f.doc(db, 'slots', slotId(booking.date, booking.slot)), bookingRef = f.doc(db, 'bookings', booking.id);
  try {
    await f.runTransaction(db, async tx => {
      const [s, b] = [await tx.get(slotRef), await tx.get(bookingRef)];
      if (!b.exists() || b.data().status !== 'confirmed') throw Object.assign(new Error('การจองนี้ถูกยกเลิกแล้ว'), { userMessage: true });
      const delta = (changes.headcount ?? b.data().headcount) - b.data().headcount, booked = s.data()?.booked ?? 0;
      if (booked + delta > SLOT_CAPACITY) throw Object.assign(new Error(`เหลือที่ว่าง ${SLOT_CAPACITY - booked} คน`), { userMessage: true });
      if (delta) tx.update(slotRef, { booked: booked + delta });
      tx.update(bookingRef, changes);
    });
  } catch (e) { throw friendly(e); }
}
// Take finished/cancelled classes off my list. Staff still see them.
export async function hideBookings(list) {
  const { db, f } = await fb();
  const batch = f.writeBatch(db);
  for (const x of list) batch.update(f.doc(db, 'bookings', x.id), { hidden: true });
  try { await batch.commit(); } catch (e) { throw friendly(e); }
}
// A professor's own course list (1–10 course codes).
export async function updateCourses(subjects) {
  const { db, f } = await fb();
  try { await f.updateDoc(f.doc(db, 'members', cloud.user.uid), { 'booker.subjects': subjects }); } catch (e) { throw friendly(e); }
}

/* ---------- admin: roles by email ---------- */
export async function watchRoles(cb, onError) {
  const { db, f } = await fb();
  return f.onSnapshot(f.collection(db, 'roles'), s => cb(s.docs.map(d => ({ email: d.id, ...d.data() }))), e => { console.error(e); onError?.(LOAD_ERROR); });
}
export async function setRole(email, role) {
  const { db, f } = await fb();
  try { await f.setDoc(f.doc(db, 'roles', email), { role, addedBy: cloud.user.email, addedAt: f.serverTimestamp() }); } catch (e) { throw friendly(e); }
}
export async function removeRole(email) {
  const { db, f } = await fb();
  try { await f.deleteDoc(f.doc(db, 'roles', email)); } catch (e) { throw friendly(e); }
}

/* ---------- staff (counter page) ---------- */
export async function watchMembers(cb, onError) {
  const { db, f } = await fb();
  return f.onSnapshot(f.collection(db, 'members'), s => cb(rows(s).map(m => ({ uid: m.id, ...m }))), e => { console.error(e); onError?.(LOAD_ERROR); });
}
// Payments dated from..to (inclusive, 'YYYY-MM-DD'), newest first.
export async function watchPayments(from, to, cb, onError) {
  const { db, f } = await fb();
  return f.onSnapshot(f.query(f.collection(db, 'payments'), f.where('date', '>=', from), f.where('date', '<=', to)), s => cb(rows(s).sort(newest)), e => { console.error(e); onError?.(LOAD_ERROR); });
}
export async function watchBookingsOn(date, cb, onError) {
  const { db, f } = await fb();
  return f.onSnapshot(f.query(f.collection(db, 'bookings'), f.where('date', '==', date)), s => cb(rows(s)), e => { console.error(e); onError?.(LOAD_ERROR); });
}
// Records the cash and updates the member's pass together; returns the payment id for undo.
export async function recordPayment(member, payment, nextPass) {
  const { db, f } = await fb();
  const ref = f.doc(f.collection(db, 'payments'));
  const batch = f.writeBatch(db);
  batch.set(ref, { ...payment, uid: member.uid, name: member.name, recordedBy: cloud.user.uid, createdAt: f.serverTimestamp() });
  batch.update(f.doc(db, 'members', member.uid), { pass: nextPass });
  try { await batch.commit(); return ref.id; } catch (e) { throw friendly(e); }
}
export async function undoPayment(memberUid, paymentId, prevPass) {
  const { db, f } = await fb();
  const batch = f.writeBatch(db);
  batch.delete(f.doc(db, 'payments', paymentId));
  batch.update(f.doc(db, 'members', memberUid), { pass: prevPass ?? null });
  try { await batch.commit(); } catch (e) { throw friendly(e); }
}
