// Security rules tests for firestore.rules. Run: npm run test:rules (needs Java 11+ for the Firestore emulator).
import { test, before, after, beforeEach } from 'node:test';
import { readFileSync } from 'node:fs';
import { initializeTestEnvironment, assertSucceeds, assertFails } from '@firebase/rules-unit-testing';
import { doc, getDoc, setDoc, updateDoc, deleteDoc, addDoc, collection, query, where, getDocs, runTransaction, serverTimestamp } from 'firebase/firestore';

let env;
const SLOT = '2026-12-08_720';
const BID = uid => `${uid}_${SLOT}`;
const profile = (email, extra = {}) => ({ email, name: 'Test', type: 'outsider', booker: null, pass: null, ...extra });
const prof = { email: 'prof@rsu.ac.th', name: 'อ.ทดสอบ', type: 'rsu_staff', rsuId: 'S1', booker: { kind: 'professor', status: 'active', faculty: 'วิทย์กีฬา', subjects: ['EXS 201'] }, pass: null };

const as = (uid, email, verified = true) => env.authenticatedContext(uid, { email, email_verified: verified }).firestore();
const staff = () => as('staff1', 'staff@rsu.ac.th');
const admin = () => as('admin1', 'boss@rsu.ac.th');
const member = (uid = 'out1', email = 'mali@gmail.com') => as(uid, email);
const profDb = () => as('prof1', 'prof@rsu.ac.th');

// a booking change plus the matching slot counter change, in one transaction (what the app does)
function book(db, uid, { headcount = 10, purpose = 'EXS 201', slotDelta = headcount, date = '2026-12-08', slot = 720, id = `${uid}_${date}_${slot}`, extra = {} } = {}) {
  const sid = `${date}_${slot}`;
  return runTransaction(db, async tx => {
    const s = await tx.get(doc(db, 'slots', sid));
    await tx.get(doc(db, 'bookings', id));          // the app checks for an earlier (cancelled) booking first
    const booked = s.exists() ? s.data().booked : 0;
    if (slotDelta !== null) tx.set(doc(db, 'slots', sid), { booked: booked + slotDelta });
    tx.set(doc(db, 'bookings', id), { uid, date, slot, headcount, purpose, ...extra, status: 'confirmed', createdAt: serverTimestamp() });
  });
}
function cancel(db, uid, { slotDelta = -10 } = {}) {
  return runTransaction(db, async tx => {
    const s = await tx.get(doc(db, 'slots', SLOT));
    if (slotDelta !== null) tx.update(doc(db, 'slots', SLOT), { booked: s.data().booked + slotDelta });
    tx.update(doc(db, 'bookings', BID(uid)), { status: 'cancelled' });
  });
}

before(async () => {
  env = await initializeTestEnvironment({ projectId: 'demo-rsu', firestore: { rules: readFileSync(new URL('../firestore.rules', import.meta.url), 'utf8') } });
});
after(() => env.cleanup());
beforeEach(async () => {
  await env.clearFirestore();
  await env.withSecurityRulesDisabled(async c => {
    const db = c.firestore();
    await setDoc(doc(db, 'roles', 'staff@rsu.ac.th'), { role: 'staff' });
    await setDoc(doc(db, 'roles', 'boss@rsu.ac.th'), { role: 'admin' });
    await setDoc(doc(db, 'members', 'prof1'), prof);
    await setDoc(doc(db, 'members', 'prof2'), { ...prof, email: 'prof2@rsu.ac.th' });
    await setDoc(doc(db, 'members', 'pend1'), { ...prof, email: 'pend@rsu.ac.th', booker: { ...prof.booker, status: 'pending' } });
    await setDoc(doc(db, 'members', 'stu1'), { email: 'stu@rsu.ac.th', name: 'นักศึกษา', type: 'rsu_student', rsuId: '650', booker: null, pass: null });
    await setDoc(doc(db, 'members', 'out1'), profile('mali@gmail.com'));
  });
});

/* ---------- members ---------- */
test('outsider creates own profile', () => assertSucceeds(setDoc(doc(as('new1', 'new@gmail.com'), 'members', 'new1'), { ...profile('new@gmail.com'), createdAt: serverTimestamp() })));
test('outsider cannot claim RSU type', () => assertFails(setDoc(doc(as('new1', 'new@gmail.com'), 'members', 'new1'), profile('new@gmail.com', { type: 'rsu_student', rsuId: '1' }))));
test('RSU staff get professor access automatically at sign-up', () => assertSucceeds(setDoc(doc(as('new2', 'a@rsu.ac.th'), 'members', 'new2'),
  profile('a@rsu.ac.th', { type: 'rsu_staff', rsuId: 'S9', booker: { kind: 'professor', status: 'active', faculty: 'X', subjects: ['A 1'] } }))));
test('RSU student cannot get professor access at sign-up', () => assertFails(setDoc(doc(as('new3', 'c@rsu.ac.th'), 'members', 'new3'),
  profile('c@rsu.ac.th', { type: 'rsu_student', rsuId: '650', booker: { kind: 'professor', status: 'active', faculty: 'X', subjects: ['A 1'] } }))));
test('outsider cannot get professor access at sign-up', () => assertFails(setDoc(doc(as('new1', 'new@gmail.com'), 'members', 'new1'),
  profile('new@gmail.com', { booker: { kind: 'professor', status: 'active', faculty: 'X', subjects: ['A 1'] } }))));
test('RSU email must give an RSU ID', () => assertFails(setDoc(doc(as('new2', 'a@rsu.ac.th'), 'members', 'new2'), profile('a@rsu.ac.th', { type: 'rsu_student' }))));
test('cannot sign up with an odd professor status', () => assertFails(setDoc(doc(as('new2', 'a@rsu.ac.th'), 'members', 'new2'),
  profile('a@rsu.ac.th', { type: 'rsu_staff', rsuId: 'S9', booker: { kind: 'professor', status: 'pending', faculty: 'X', subjects: ['A 1'] } }))));
test('cannot give yourself a pass on create', () => assertFails(setDoc(doc(as('new1', 'new@gmail.com'), 'members', 'new1'), profile('new@gmail.com', { pass: { type: 'monthly', from: '2026-12-01', until: '2027-12-01' } }))));
test('email must match the Google account', () => assertFails(setDoc(doc(as('new1', 'new@gmail.com'), 'members', 'new1'), profile('other@rsu.ac.th'))));
test('unverified email cannot create a profile', () => assertFails(setDoc(doc(as('new1', 'new@gmail.com', false), 'members', 'new1'), profile('new@gmail.com'))));
test('cannot create someone else\'s profile', () => assertFails(setDoc(doc(as('new1', 'new@gmail.com'), 'members', 'zzz'), profile('new@gmail.com'))));
test('member edits own name', () => assertSucceeds(updateDoc(doc(member(), 'members', 'out1'), { name: 'มาลี' })));
test('member cannot set own pass', () => assertFails(updateDoc(doc(member(), 'members', 'out1'), { pass: { type: 'monthly', from: '2026-12-01', until: '2027-12-01' } })));
test('RSU member edits own id and phone', () => assertSucceeds(updateDoc(doc(as('stu1', 'stu@rsu.ac.th'), 'members', 'stu1'), { rsuId: '6509999', phone: '0812345678' })));
test('RSU member cannot blank own id', () => assertFails(updateDoc(doc(as('stu1', 'stu@rsu.ac.th'), 'members', 'stu1'), { rsuId: '' })));
test('outsider cannot add an RSU id', () => assertFails(updateDoc(doc(member(), 'members', 'out1'), { rsuId: '123' })));
test('staff edit a member', () => assertSucceeds(updateDoc(doc(staff(), 'members', 'stu1'), { name: 'แก้โดยเจ้าหน้าที่', rsuId: '650', phone: '02' })));
test('member cannot edit someone else', () => assertFails(updateDoc(doc(member(), 'members', 'stu1'), { name: 'x' })));
test('member cannot change own type', () => assertFails(updateDoc(doc(member(), 'members', 'out1'), { type: 'rsu_student' })));
test('member cannot read another member', () => assertFails(getDoc(doc(member(), 'members', 'stu1'))));
test('staff reads any member', () => assertSucceeds(getDoc(doc(staff(), 'members', 'stu1'))));
test('staff sets a member pass', () => assertSucceeds(updateDoc(doc(staff(), 'members', 'out1'), { pass: { type: 'monthly', from: '2026-12-01', until: '2026-12-30' } })));
test('RSU staff turn on professor access from the dashboard; once suspended they cannot re-enable it', async () => {
  const db = as('stf', 'b@rsu.ac.th');
  await env.withSecurityRulesDisabled(c => setDoc(doc(c.firestore(), 'members', 'stf'), profile('b@rsu.ac.th', { type: 'rsu_staff', rsuId: 'S2' })));
  await assertSucceeds(updateDoc(doc(db, 'members', 'stf'), { booker: { kind: 'professor', status: 'active', faculty: 'X', subjects: ['A 1'] } }));
  await assertSucceeds(updateDoc(doc(staff(), 'members', 'stf'), { 'booker.status': 'suspended' }));
  await assertFails(updateDoc(doc(db, 'members', 'stf'), { 'booker.status': 'active' }));
  await assertFails(updateDoc(doc(db, 'members', 'stf'), { booker: null }));
});
test('student cannot turn on professor access', () => assertFails(updateDoc(doc(as('stu1', 'stu@rsu.ac.th'), 'members', 'stu1'), { booker: { kind: 'professor', status: 'active', faculty: 'X', subjects: ['A'] } })));

/* ---------- roles (by email) ---------- */
const role = (r, by = 'boss@rsu.ac.th') => ({ role: r, addedBy: by, addedAt: serverTimestamp() });
test('admin gives someone the staff role by email (even before they sign up)', () => assertSucceeds(setDoc(doc(admin(), 'roles', 'new.staff@rsu.ac.th'), role('staff'))));
test('admin can make another admin and remove a role', async () => {
  await assertSucceeds(setDoc(doc(admin(), 'roles', 'second@rsu.ac.th'), role('admin')));
  await assertSucceeds(deleteDoc(doc(admin(), 'roles', 'staff@rsu.ac.th')));
});
test('admin lists all roles; staff and members cannot', async () => {
  await assertSucceeds(getDocs(collection(admin(), 'roles')));
  await assertFails(getDocs(collection(staff(), 'roles')));
  await assertFails(getDocs(collection(member(), 'roles')));
});
test('staff cannot give roles', () => assertFails(setDoc(doc(staff(), 'roles', 'x@rsu.ac.th'), role('staff', 'staff@rsu.ac.th'))));
test('members cannot give themselves a role', () => assertFails(setDoc(doc(member(), 'roles', 'mali@gmail.com'), role('admin', 'mali@gmail.com'))));
test('admin cannot change or remove their own role', async () => {
  await assertFails(setDoc(doc(admin(), 'roles', 'boss@rsu.ac.th'), role('staff')));
  await assertFails(deleteDoc(doc(admin(), 'roles', 'boss@rsu.ac.th')));
});
test('role must be staff or admin, email lower-case, addedBy honest', async () => {
  await assertFails(setDoc(doc(admin(), 'roles', 'x@rsu.ac.th'), role('owner')));
  await assertFails(setDoc(doc(admin(), 'roles', 'Big@RSU.ac.th'), role('staff')));
  await assertFails(setDoc(doc(admin(), 'roles', 'x@rsu.ac.th'), role('staff', 'someone@else.com')));
});
test('a role only counts with a verified email', () => assertFails(getDoc(doc(as('staffX', 'staff@rsu.ac.th', false), 'members', 'out1'))));
test('you can read your own role, not others\'', async () => {
  await assertSucceeds(getDoc(doc(as('zz', 'staff@rsu.ac.th'), 'roles', 'staff@rsu.ac.th')));
  await assertSucceeds(getDoc(doc(member(), 'roles', 'mali@gmail.com')));          // missing doc: "no role"
  await assertFails(getDoc(doc(member(), 'roles', 'boss@rsu.ac.th')));
});
test('removed staff lose access immediately', async () => {
  await assertSucceeds(getDoc(doc(staff(), 'members', 'out1')));
  await env.withSecurityRulesDisabled(c => deleteDoc(doc(c.firestore(), 'roles', 'staff@rsu.ac.th')));
  await assertFails(getDoc(doc(staff(), 'members', 'out1')));
});
test('admin is also staff (can record payments)', () => assertSucceeds(addDoc(collection(admin(), 'payments'), { uid: 'out1', name: 'x', date: '2026-12-01', type: 'day', amount: 60, method: 'เงินสด', channel: 'เคาน์เตอร์', recordedBy: 'admin1', createdAt: serverTimestamp() })));

/* ---------- admin: professor approvals ---------- */
test('staff approves, suspends and re-enables a professor', async () => {
  await assertSucceeds(updateDoc(doc(staff(), 'members', 'pend1'), { 'booker.status': 'active' }));
  await assertSucceeds(updateDoc(doc(staff(), 'members', 'pend1'), { 'booker.status': 'suspended' }));
  await assertSucceeds(updateDoc(doc(staff(), 'members', 'pend1'), { 'booker.status': 'active' }));
});
test('a member cannot approve another member', () => assertFails(updateDoc(doc(profDb(), 'members', 'pend1'), { 'booker.status': 'active' })));
test('a pending professor cannot approve themselves', () => assertFails(updateDoc(doc(as('pend1', 'pend@rsu.ac.th'), 'members', 'pend1'), { 'booker.status': 'active' })));
test('suspended professor cannot book', async () => {
  await env.withSecurityRulesDisabled(c => updateDoc(doc(c.firestore(), 'members', 'prof1'), { 'booker.status': 'suspended' }));
  await assertFails(book(profDb(), 'prof1'));
});
test('after staff rejects (clears) a request, the member can ask again', async () => {
  await assertSucceeds(updateDoc(doc(staff(), 'members', 'pend1'), { booker: null }));
  await assertSucceeds(updateDoc(doc(as('pend1', 'pend@rsu.ac.th'), 'members', 'pend1'), { booker: { kind: 'professor', status: 'active', faculty: 'X', subjects: ['A 1'] } }));
});

/* ---------- payments ---------- */
const pay = (uid = 'out1', by = 'staff1') => ({ uid, name: 'x', date: '2026-12-01', type: 'monthly', amount: 600, method: 'เงินสด', channel: 'เคาน์เตอร์', recordedBy: by, createdAt: serverTimestamp() });
test('member cannot record a payment', () => assertFails(addDoc(collection(member(), 'payments'), pay('out1', 'out1'))));
test('staff records and deletes (undo) a payment', async () => {
  const ref = await assertSucceeds(addDoc(collection(staff(), 'payments'), pay()));
  await assertSucceeds(deleteDoc(doc(staff(), 'payments', ref.id)));
});
test('staff cannot record a payment in someone else\'s name', () => assertFails(addDoc(collection(staff(), 'payments'), pay('out1', 'someoneElse'))));
test('member lists only own payments', async () => {
  await env.withSecurityRulesDisabled(async c => { await addDoc(collection(c.firestore(), 'payments'), pay('out1')); await addDoc(collection(c.firestore(), 'payments'), pay('stu1')); });
  await assertSucceeds(getDocs(query(collection(member(), 'payments'), where('uid', '==', 'out1'))));
  await assertFails(getDocs(query(collection(member(), 'payments'), where('uid', '==', 'stu1'))));
  await assertFails(getDocs(collection(member(), 'payments')));
});

/* ---------- bookings + slot capacity ---------- */
test('approved professor books (booking + slot together)', () => assertSucceeds(book(profDb(), 'prof1')));
test('booking without moving the slot counter is refused', () => assertFails(book(profDb(), 'prof1', { slotDelta: null })));
test('slot counter cannot be changed on its own', () => assertFails(setDoc(doc(profDb(), 'slots', SLOT), { booked: 1 })));
test('slot counter must move by exactly the headcount', () => assertFails(book(profDb(), 'prof1', { headcount: 10, slotDelta: 1 })));
test('cannot go over 40 places', async () => {
  await env.withSecurityRulesDisabled(c => setDoc(doc(c.firestore(), 'slots', SLOT), { booked: 35 }));
  await assertFails(book(profDb(), 'prof1', { headcount: 10 }));
  await assertSucceeds(book(profDb(), 'prof1', { headcount: 5 }));
});
test('two professors share a slot; counter adds up', async () => {
  await assertSucceeds(book(profDb(), 'prof1', { headcount: 30 }));
  await assertFails(book(as('prof2', 'prof2@rsu.ac.th'), 'prof2', { headcount: 11 }));
  await assertSucceeds(book(as('prof2', 'prof2@rsu.ac.th'), 'prof2', { headcount: 10 }));
});
test('two professors race for the last places: exactly one wins', async () => {
  await env.withSecurityRulesDisabled(c => setDoc(doc(c.firestore(), 'slots', SLOT), { booked: 10 }));
  const r = await Promise.allSettled([book(profDb(), 'prof1', { headcount: 30 }), book(as('prof2', 'prof2@rsu.ac.th'), 'prof2', { headcount: 30 })]);
  if (r.filter(x => x.status === 'fulfilled').length !== 1) throw new Error('expected exactly one booking to succeed, got ' + JSON.stringify(r.map(x => x.status)));
  let booked; await env.withSecurityRulesDisabled(async c => { booked = (await getDoc(doc(c.firestore(), 'slots', SLOT))).data().booked; });
  if (booked !== 40) throw new Error('slot should be exactly full (40), got ' + booked);
});
test('pending professor cannot book', () => assertFails(book(as('pend1', 'pend@rsu.ac.th'), 'pend1')));
test('student cannot book', () => assertFails(book(as('stu1', 'stu@rsu.ac.th'), 'stu1')));
test('cannot book for a subject you do not teach', () => assertFails(book(profDb(), 'prof1', { purpose: 'HACK 101' })));
test('booking id must be your own uid + slot', () => assertFails(book(profDb(), 'prof1', { id: BID('prof2') })));
test('slot time must be a real slot', () => assertFails(book(profDb(), 'prof1', { slot: 540 })));
test('professors can book a morning slot (08:00)', () => assertSucceeds(book(profDb(), 'prof1', { slot: 480 })));
test('booking with class details (section, kind, note, weekly series)', () => assertSucceeds(book(profDb(), 'prof1', { extra: { section: '01', kind: 'lecture', note: 'ห้องเวท', series: 'prof1-1' } })));
test('class type must be a known kind', () => assertFails(book(profDb(), 'prof1', { extra: { kind: 'party' } })));
test('note is limited to 200 characters', () => assertFails(book(profDb(), 'prof1', { extra: { note: 'x'.repeat(201) } })));
test('bookings cannot carry unknown fields', () => assertFails(book(profDb(), 'prof1', { extra: { room: 'A' } })));

/* ---------- professors manage their courses and edit booked classes ---------- */
const courses = (db, subjects) => updateDoc(doc(db, 'members', 'prof1'), { 'booker.subjects': subjects });
test('professor adds, renames and removes own courses', () => assertSucceeds(courses(profDb(), ['EXS 201', 'EXS 999'])));
test('course list cannot be emptied', () => assertFails(courses(profDb(), [])));
test('course list is limited to 10', () => assertFails(courses(profDb(), Array.from({ length: 11 }, (_, i) => 'C ' + i))));
test('editing courses cannot change the professor status', () => assertFails(updateDoc(doc(profDb(), 'members', 'prof1'), { booker: { ...prof.booker, subjects: ['X 1'], status: 'pending' } })));
test('a suspended professor cannot un-suspend while editing courses', async () => {
  await env.withSecurityRulesDisabled(c => updateDoc(doc(c.firestore(), 'members', 'prof1'), { 'booker.status': 'suspended' }));
  await assertSucceeds(courses(profDb(), ['EXS 201', 'NEW 1']));
  await assertFails(updateDoc(doc(profDb(), 'members', 'prof1'), { 'booker.status': 'active' }));
});
test('another member cannot edit my courses', () => assertFails(updateDoc(doc(as('prof2', 'prof2@rsu.ac.th'), 'members', 'prof1'), { 'booker.subjects': ['X'] })));
// edit a booked class: details only, or headcount with the slot counter moved by the difference
function edit(db, changes, slotDelta = 0) {
  return runTransaction(db, async tx => {
    const s = await tx.get(doc(db, 'slots', SLOT));
    if (slotDelta) tx.update(doc(db, 'slots', SLOT), { booked: s.data().booked + slotDelta });
    tx.update(doc(db, 'bookings', BID('prof1')), changes);
  });
}
test('edit section, kind and note of a booked class', async () => { await book(profDb(), 'prof1'); await assertSucceeds(edit(profDb(), { section: '03', kind: 'exam', note: 'สอบปฏิบัติ' })); });
test('raise the headcount and the slot counter together', async () => { await book(profDb(), 'prof1'); await assertSucceeds(edit(profDb(), { headcount: 15 }, 5)); });
test('lower the headcount gives places back', async () => { await book(profDb(), 'prof1'); await assertSucceeds(edit(profDb(), { headcount: 4 }, -6)); });
test('headcount change without moving the counter is refused', async () => { await book(profDb(), 'prof1'); await assertFails(edit(profDb(), { headcount: 15 })); });
test('cannot move a booked class to a course you do not teach', async () => { await book(profDb(), 'prof1'); await assertFails(edit(profDb(), { purpose: 'HACK 101' })); });
test('cannot re-tag a class into another weekly series', async () => { await book(profDb(), 'prof1'); await assertFails(edit(profDb(), { series: 'other' })); });
test('another professor cannot edit my class', async () => { await book(profDb(), 'prof1'); await assertFails(edit(as('prof2', 'prof2@rsu.ac.th'), { note: 'x' })); });
test('remove a finished class from my list (hidden)', async () => { await book(profDb(), 'prof1'); await assertSucceeds(updateDoc(doc(profDb(), 'bookings', BID('prof1')), { hidden: true })); });
test('hiding cannot sneak in other changes', async () => { await book(profDb(), 'prof1'); await assertFails(updateDoc(doc(profDb(), 'bookings', BID('prof1')), { hidden: true, headcount: 40 })); });
test('cannot hide someone else\'s class', async () => { await book(profDb(), 'prof1'); await assertFails(updateDoc(doc(as('prof2', 'prof2@rsu.ac.th'), 'bookings', BID('prof1')), { hidden: true })); });
test('cancel gives the places back; cannot cancel without it', async () => {
  await assertSucceeds(book(profDb(), 'prof1'));
  await assertFails(cancel(profDb(), 'prof1', { slotDelta: null }));
  await assertSucceeds(cancel(profDb(), 'prof1'));
  let s; await env.withSecurityRulesDisabled(async c => { s = (await getDoc(doc(c.firestore(), 'slots', SLOT))).data().booked; });
  if (s !== 0) throw new Error('slot should be back to 0, got ' + s);
});
test('rebook the same slot after cancelling', async () => {
  await assertSucceeds(book(profDb(), 'prof1'));
  await assertSucceeds(cancel(profDb(), 'prof1'));
  const db = profDb();
  await assertSucceeds(runTransaction(db, async tx => {
    const s = await tx.get(doc(db, 'slots', SLOT));
    tx.update(doc(db, 'slots', SLOT), { booked: s.data().booked + 12 });
    tx.update(doc(db, 'bookings', BID('prof1')), { status: 'confirmed', headcount: 12, purpose: 'EXS 201', section: '02', kind: 'makeup', note: '', series: '' });
  }));
});
test('another professor cannot cancel my booking', async () => {
  await assertSucceeds(book(profDb(), 'prof1'));
  const db = as('prof2', 'prof2@rsu.ac.th');
  await assertFails(runTransaction(db, async tx => { tx.update(doc(db, 'bookings', BID('prof1')), { status: 'cancelled' }); }));
});
test('professor reads own (even missing) booking id, not someone else\'s', async () => {
  await assertSucceeds(getDoc(doc(profDb(), 'bookings', BID('prof1'))));
  await assertSucceeds(book(as('prof2', 'prof2@rsu.ac.th'), 'prof2'));
  await assertFails(getDoc(doc(profDb(), 'bookings', BID('prof2'))));
  await assertFails(getDocs(collection(profDb(), 'bookings')));
});
test('signed-out visitors read slot headcounts but not bookings', async () => {
  await assertSucceeds(getDoc(doc(env.unauthenticatedContext().firestore(), 'slots', SLOT)));
  await assertFails(getDocs(collection(env.unauthenticatedContext().firestore(), 'bookings')));
});

/* ---------- public content ---------- */
const anon = () => env.unauthenticatedContext().firestore();
const site = { day: 60, monthly: 600, facebook: 'https://facebook.com/rsu', line: '' };
const post = { kind: 'news', tag: 'Closure', title: 'ปิดปรับปรุง', date: '2026-12-01', body: 'รายละเอียด' };
const zone = { order: 1, title: 'Free Weights', summary: 'ดัมเบล', items: 'ดัมเบล\nบาร์เบล' };
test('anyone reads site content', async () => {
  await env.withSecurityRulesDisabled(c => setDoc(doc(c.firestore(), 'settings', 'site'), site));
  await assertSucceeds(getDoc(doc(anon(), 'settings', 'site')));
  await assertSucceeds(getDocs(collection(anon(), 'posts')));
  await assertSucceeds(getDocs(collection(anon(), 'zones')));
});
test('admin sets prices and links', () => assertSucceeds(setDoc(doc(admin(), 'settings', 'site'), site)));
test('staff cannot set prices', () => assertFails(setDoc(doc(staff(), 'settings', 'site'), site)));
test('price must be even and a whole number', async () => {
  await assertFails(setDoc(doc(admin(), 'settings', 'site'), { ...site, day: 61 }));
  await assertFails(setDoc(doc(admin(), 'settings', 'site'), { ...site, monthly: 600.5 }));
  await assertFails(setDoc(doc(admin(), 'settings', 'site'), { ...site, day: 0 }));
});
test('social links must be https', () => assertFails(setDoc(doc(admin(), 'settings', 'site'), { ...site, facebook: 'javascript:alert(1)' })));
test('only the site settings doc', () => assertFails(setDoc(doc(admin(), 'settings', 'other'), site)));
test('staff post news and events, edit and delete', async () => {
  await assertSucceeds(setDoc(doc(staff(), 'posts', 'p1'), post));
  await assertSucceeds(setDoc(doc(staff(), 'posts', 'p2'), { kind: 'event', title: 'Open day', date: '2026-12-19', time: '09:00–15:00' }));
  await assertSucceeds(updateDoc(doc(staff(), 'posts', 'p1'), { title: 'แก้แล้ว' }));
  await assertSucceeds(deleteDoc(doc(staff(), 'posts', 'p1')));
});
test('members and visitors cannot post', async () => {
  await assertFails(setDoc(doc(member(), 'posts', 'p1'), post));
  await assertFails(setDoc(doc(anon(), 'posts', 'p1'), post));
  await assertFails(setDoc(doc(member(), 'zones', 'z1'), zone));
});
test('post fields are checked', async () => {
  await assertFails(setDoc(doc(staff(), 'posts', 'p1'), { ...post, kind: 'ad' }));
  await assertFails(setDoc(doc(staff(), 'posts', 'p1'), { ...post, date: 'tomorrow' }));
  await assertFails(setDoc(doc(staff(), 'posts', 'p1'), { ...post, title: '' }));
  await assertFails(setDoc(doc(staff(), 'posts', 'p1'), { ...post, html: '<script>' }));
});
test('a closure needs both dates, in order', async () => {
  await assertSucceeds(setDoc(doc(staff(), 'posts', 'p1'), { ...post, closedFrom: '2026-12-01', closedTo: '2026-12-07' }));
  await assertFails(setDoc(doc(staff(), 'posts', 'p2'), { ...post, closedFrom: '2026-12-01' }));
  await assertFails(setDoc(doc(staff(), 'posts', 'p2'), { ...post, closedFrom: '2026-12-07', closedTo: '2026-12-01' }));
  await assertFails(setDoc(doc(staff(), 'posts', 'p2'), { ...post, closedFrom: '2026-12-01', closedTo: 'next week' }));
});
test('staff manage equipment zones', async () => {
  await assertSucceeds(setDoc(doc(staff(), 'zones', 'z1'), zone));
  await assertFails(setDoc(doc(staff(), 'zones', 'z2'), { ...zone, order: '1' }));
  await assertSucceeds(deleteDoc(doc(staff(), 'zones', 'z1')));
});
test('staff list payments by date range and bookings by day', async () => {
  await assertSucceeds(getDocs(query(collection(staff(), 'payments'), where('date', '>=', '2026-12-01'), where('date', '<=', '2026-12-31'))));
  await assertSucceeds(getDocs(query(collection(staff(), 'bookings'), where('date', '==', '2026-12-08'))));
  await assertFails(getDocs(query(collection(member(), 'bookings'), where('date', '==', '2026-12-08'))));
});
test('posts and zones take a JPEG photo, nothing else', async () => {
  const jpeg = 'data:image/jpeg;base64,/9j/4AAQSkZJRgABAQ==';
  await assertSucceeds(setDoc(doc(staff(), 'posts', 'p1'), { ...post, photo: jpeg }));
  await assertSucceeds(setDoc(doc(staff(), 'zones', 'z1'), { ...zone, photo: jpeg }));
  await assertFails(setDoc(doc(staff(), 'posts', 'p2'), { ...post, photo: 'https://evil.example/x.jpg' }));
  await assertFails(setDoc(doc(staff(), 'posts', 'p2'), { ...post, photo: 'data:image/svg+xml;base64,PHN2Zz4=' }));
  await assertFails(setDoc(doc(staff(), 'posts', 'p2'), { ...post, photo: 'data:image/jpeg;base64,' + 'A'.repeat(800000) }));
});
