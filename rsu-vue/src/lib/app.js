/* RSU Fitness Center: shared demo logic (ported from rsuV3/js/app.js).
   DEMO ONLY: accounts, passes and bookings are fake and live in this browser.
   The real build replaces this with an auth provider + database (PLAN.md sections 5.5–5.9). */
import { ref, computed, reactive, watchEffect } from 'vue';
import { TH_HOLIDAYS } from './holidays.js';
import { googleSignOut, firebaseEnabled } from './firebase.js';
import { cloud } from './cloud.js';

export const RSU_DOMAIN = '@rsu.ac.th';
export const FULL_PRICE = reactive({ day: 60, monthly: 600 });   // defaults; admins set them on /staff/admin (settings/site), insiders pay 50% (D7)
export const OPEN_MIN = 12 * 60, CLOSE_MIN = 21 * 60;  // Mon–Fri 12:00–21:00, closed weekends and public holidays
export const SLOT_LEN = 120;                           // professor booking slots; starts must match firestore.rules
export const SLOT_STARTS = Array.from({ length: Math.floor((CLOSE_MIN - OPEN_MIN) / SLOT_LEN) }, (_, i) => OPEN_MIN + i * SLOT_LEN);   // 12:00, 14:00, 16:00, 18:00
// Professors can also teach in the morning, before the gym opens to members: 08:00 … 18:00. Must match firestore.rules.
export const BOOK_OPEN_MIN = 8 * 60;
export const BOOK_STARTS = Array.from({ length: Math.floor((CLOSE_MIN - BOOK_OPEN_MIN) / SLOT_LEN) }, (_, i) => BOOK_OPEN_MIN + i * SLOT_LEN);
console.assert(BOOK_STARTS.join() === '480,600,720,840,960,1080', 'BOOK_STARTS');
export const MONTHLY_DAYS = 30;                        // Q-11 default
export const TYPE_LABEL = { rsu_student: 'RSU Student', rsu_staff: 'RSU Staff', outsider: 'Outsider' };
export const TYPE_TH = { rsu_student: 'นักศึกษา RSU', rsu_staff: 'บุคลากร RSU', outsider: 'บุคคลภายนอก' };

const DEMO_USERS = {
  'somchai.j@rsu.ac.th': { email: 'somchai.j@rsu.ac.th', name: 'สมชาย ใจดี', type: 'rsu_student', rsuId: '6501234', via: 'google', booker: null, note: 'นักศึกษา · มีสมาชิกรายเดือน' },
  'nida.k@rsu.ac.th': { email: 'nida.k@rsu.ac.th', name: 'อ.นิดา แก้วใส', type: 'rsu_staff', rsuId: 'S10452', via: 'google', booker: { kind: 'professor', status: 'active', faculty: 'กายภาพบำบัด', subjects: ['PT 210'] }, note: 'อาจารย์ · ยังไม่มีบัตร · จองได้' },
  'prasert.s@rsu.ac.th': { email: 'prasert.s@rsu.ac.th', name: 'อ.ประเสริฐ ศรีสุข', type: 'rsu_staff', rsuId: 'S20318', via: 'google', booker: { kind: 'professor', status: 'active', faculty: 'วิทยาศาสตร์การกีฬา', subjects: ['EXS 201', 'EXS 305'] }, note: 'อาจารย์ · จองได้' },
  'mali.runner@gmail.com': { email: 'mali.runner@gmail.com', name: 'มาลี วิ่งไว', type: 'outsider', via: 'google', booker: null, note: 'บุคคลภายนอก · รายเดือนใกล้หมด' },
  'wipa.s@rsu.ac.th': { email: 'wipa.s@rsu.ac.th', name: 'วิภา สายสุข', type: 'rsu_staff', rsuId: 'S30777', via: 'google', booker: null, note: 'บุคลากร RSU · ยังไม่ได้ขอสิทธิ์จอง' },
  // staff and admin come from demoRoles below, like the Firestore roles collection on the live site
  'staff.demo@rsu.ac.th': { email: 'staff.demo@rsu.ac.th', name: 'เจ้าหน้าที่ เคาน์เตอร์', type: 'rsu_staff', rsuId: 'S90001', via: 'google', booker: null, note: 'เจ้าหน้าที่ · รับเงิน สมาชิก การจอง เนื้อหาเว็บ' },
  'admin.demo@rsu.ac.th': { email: 'admin.demo@rsu.ac.th', name: 'ผู้ดูแล ระบบ', type: 'rsu_staff', rsuId: 'S90002', via: 'google', booker: null, note: 'ผู้ดูแลระบบ · ทุกหน้า + สิทธิ์ ราคา ดูเว็บในฐานะ' },
  'coach.tan@gmail.com': { email: 'coach.tan@gmail.com', name: 'Coach Tan', type: 'outsider', via: 'password', booker: null, note: 'บุคคลภายนอก · ยังไม่มีบัตร' },
};

// Booking the facility is for professors only, and professors are RSU staff accounts.
export const canRequestBooking = u => u?.type === 'rsu_staff';
// class types a professor picks when booking; keys must match firestore.rules
export const CLASS_KIND = { lecture: 'บรรยาย', practice: 'ปฏิบัติ', exam: 'สอบ', makeup: 'สอนชดเชย' };
export const isProfessor = u => canRequestBooking(u) && u.booker?.kind === 'professor';

/* ---------- storage (wrapped: storage can be missing or throw) ---------- */
const mem = {};
export const store = {
  get(k) { try { const v = localStorage.getItem(k); if (v !== null) return JSON.parse(v); } catch (e) {} return k in mem ? mem[k] : null; },
  set(k, v) { mem[k] = v; try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} },
  del(k) { delete mem[k]; try { localStorage.removeItem(k); } catch (e) {} },
};

/* ---------- dates (Asia/Bangkok, ISO yyyy-mm-dd strings) ---------- */
export function bkkNow() {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Bangkok', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(new Date()).map(x => [x.type, x.value]));
  return { date: `${p.year}-${p.month}-${p.day}`, mins: +p.hour * 60 + +p.minute };
}
export const toUTC = iso => { const [y, m, d] = iso.split('-').map(Number); return new Date(Date.UTC(y, m - 1, d)); };
const fromUTC = dt => dt.toISOString().slice(0, 10);
export const addDays = (iso, n) => { const d = toUTC(iso); d.setUTCDate(d.getUTCDate() + n); return fromUTC(d); };
export const daysBetween = (a, b) => Math.round((toUTC(b) - toUTC(a)) / 864e5);
export const weekday = iso => toUTC(iso).getUTCDay();                  // 0 = Sun
export const holidayName = iso => TH_HOLIDAYS[iso] || null;
export const isOpenDay = iso => { const w = weekday(iso); return w >= 1 && w <= 5 && !holidayName(iso); };
export const nextOpenDay = iso => { let d = iso; while (!isOpenDay(d)) d = addDays(d, 1); return d; };
export const weekStart = iso => addDays(iso, -((weekday(iso) + 6) % 7));
export const fmtDate = (iso, opt = { day: 'numeric', month: 'short', year: 'numeric' }) => toUTC(iso).toLocaleDateString('th-TH', { timeZone: 'UTC', ...opt });
export const hhmm = mins => `${String(Math.floor(mins / 60)).padStart(2, '0')}:${String(mins % 60).padStart(2, '0')}`;
export const HOURS = `${hhmm(OPEN_MIN)}–${hhmm(CLOSE_MIN)}`;   // "12:00–21:00", shown wherever opening hours appear
export const baht = n => '฿' + n.toLocaleString('en-US');

/* Month grid for the calendar: weeks Mon–Sun, null for padding cells. ym = 'yyyy-mm'. */
export const addMonths = (ym, n) => { const [y, m] = ym.split('-').map(Number); const d = new Date(Date.UTC(y, m - 1 + n, 1)); return d.toISOString().slice(0, 7); };
export function monthWeeks(ym) {
  const first = ym + '-01', len = daysBetween(first, addMonths(ym, 1) + '-01');
  const cells = [...Array((weekday(first) + 6) % 7).fill(null), ...Array.from({ length: len }, (_, i) => addDays(first, i))];
  while (cells.length % 7) cells.push(null);
  return Array.from({ length: cells.length / 7 }, (_, w) => cells.slice(w * 7, w * 7 + 7));
}

/* ---------- users and session ---------- */
export function allUsers() { return { ...DEMO_USERS, ...(store.get('rsu-users') || {}) }; }
const usersVersion = ref(0);   // bumped on save so currentUser re-reads the stored profile
export function saveUser(u) { const extra = store.get('rsu-users') || {}; extra[u.email] = u; store.set('rsu-users', extra); usersVersion.value++; }

// ?u= on first load is a fallback for browsers that block storage. Demo only: a real session is a secure cookie.
const sessionEmail = ref(store.get('rsu-session') || new URLSearchParams(location.search).get('u'));
// With Firebase: the signed-in Google account's Firestore profile. Demo: the picked demo account.
// Demo: who is staff or admin (the admin page edits this list). Live site: the Firestore roles collection.
export const demoRoles = ref(store.get('rsu-roles') || { 'staff.demo@rsu.ac.th': { role: 'staff', addedBy: 'demo' }, 'admin.demo@rsu.ac.th': { role: 'admin', addedBy: 'demo' } });
const realUser = computed(() => firebaseEnabled ? cloud.profile : (usersVersion.value, sessionEmail.value && allUsers()[sessionEmail.value]) || null);

/* "View as": admins preview the site as another kind of member. Display only: Firestore still checks the real
   account, so e.g. booking as a pretend professor works only if the real account is one. */
export const VIEW_AS = { rsu_student: 'นักศึกษา RSU', professor: 'อาจารย์ (จองยิมได้)', outsider: 'บุคคลภายนอก' };
export const canViewAs = computed(() => cloud.role === 'admin');
export const viewAs = ref(store.get('rsu-view-as'));
export function setViewAs(v) { if (v) store.set('rsu-view-as', v); else store.del('rsu-view-as'); viewAs.value = v || null; }
export const asRole = (u, r) => r === 'professor'
  ? { ...u, type: 'rsu_staff', booker: { kind: 'professor', status: 'active', faculty: u.booker?.faculty || '—', subjects: u.booker?.subjects?.length ? u.booker.subjects : ['—'] } }
  : { ...u, type: r, booker: null };
console.assert(asRole({ type: 'rsu_staff', booker: { kind: 'professor' } }, 'outsider').booker === null && asRole({ type: 'outsider' }, 'professor').type === 'rsu_staff' && asRole({ type: 'outsider' }, 'professor').booker.status === 'active', 'asRole');
export const viewingAs = computed(() => canViewAs.value && VIEW_AS[viewAs.value] ? viewAs.value : null);
export const currentUser = computed(() => realUser.value && viewingAs.value ? asRole(realUser.value, viewingAs.value) : realUser.value);
// demo: the signed-in demo account's role fills cloud.role/staff, so the staff pages and guards behave like the live site
// (sync, so the router guard right after signIn already sees it)
if (!firebaseEnabled) watchEffect(() => { cloud.role = demoRoles.value[realUser.value?.email]?.role ?? null; cloud.staff = !!cloud.role; }, { flush: 'sync' });
export function signIn(email) { store.set('rsu-session', email); sessionEmail.value = email; }
/* Accounts that are both a member and staff use one area at a time: staff area (default after login) or member pages
   as themselves. Opening any /staff page switches back to staff mode (router.js). */
export const staffMode = ref(store.get('rsu-staff-mode') !== false);
export function setStaffMode(on) { store.set('rsu-staff-mode', on); staffMode.value = on; }
export function signOut() { setViewAs(null); setStaffMode(true); store.del('rsu-session'); sessionEmail.value = null; googleSignOut().catch(() => {}); }

export function isInsider(u) { return !!u && u.type !== 'outsider'; }
export function detectType(email) { return email.trim().toLowerCase().endsWith(RSU_DOMAIN) ? 'insider' : 'outsider'; }
export function price(kind, u) { return isInsider(u) ? FULL_PRICE[kind] / 2 : FULL_PRICE[kind]; }
export function initials(name) { return name.replace(/^อ\./, '').trim().charAt(0).toUpperCase(); }

/* ---------- per-user state: pass, payments, visits, bookings ---------- */
function seedVisits(today, n, seed) {
  const out = []; let d = addDays(today, -1), i = 0;
  while (out.length < n && i < 60) {
    if (isOpenDay(d) && (hash(seed + d) % 3 !== 0)) {
      const start = OPEN_MIN + (hash(d + seed) % 7) * 60 + (hash(seed + d + 'm') % 4) * 15;
      const len = 45 + (hash(d) % 6) * 15;
      out.push({ date: d, in: start, out: Math.min(start + len, CLOSE_MIN) });
    }
    d = addDays(d, -1); i++;
  }
  return out;
}
function seedState(u) {
  const t = bkkNow().date;
  const s = { pass: null, payments: [], visits: [], bookings: [] };
  if (u.email === 'somchai.j@rsu.ac.th') {
    s.pass = { type: 'monthly', from: addDays(t, -10), until: addDays(t, 19) };
    s.payments.push({ date: addDays(t, -10), type: 'monthly', amount: 300, method: 'เงินสด', channel: 'เคาน์เตอร์' });
    s.visits = seedVisits(t, 6, u.email);
  } else if (u.email === 'prasert.s@rsu.ac.th') {
    s.pass = { type: 'day', from: addDays(t, -6), until: addDays(t, -6) };
    s.payments.push({ date: addDays(t, -6), type: 'day', amount: 30, method: 'เงินสด', channel: 'เคาน์เตอร์' });
    s.visits = seedVisits(t, 1, u.email);
    const d1 = nextOpenDay(addDays(t, 2)), d0 = addDays(t, -3);
    s.bookings.push({ id: 'b1', date: d1, slot: OPEN_MIN, headcount: 35, purpose: 'EXS 201', status: 'confirmed' });
    s.bookings.push({ id: 'b0', date: isOpenDay(d0) ? d0 : addDays(d0, -2), slot: OPEN_MIN + 120, headcount: 28, purpose: 'EXS 305', status: 'confirmed' });
  } else if (u.email === 'mali.runner@gmail.com') {
    s.pass = { type: 'monthly', from: addDays(t, -27), until: addDays(t, 2) };
    s.payments.push({ date: addDays(t, -27), type: 'monthly', amount: 600, method: 'เงินสด', channel: 'เคาน์เตอร์' });
    s.payments.push({ date: addDays(t, -57), type: 'monthly', amount: 600, method: 'เงินสด', channel: 'เคาน์เตอร์' });
    s.visits = seedVisits(t, 8, u.email);
  }
  return s;
}
export function getState(u) { const k = 'rsu-state-' + u.email; let s = store.get(k); if (!s) { s = seedState(u); store.set(k, s); } return s; }
export function saveState(u, s) { store.set('rsu-state-' + u.email, s); }

/* Real-time pass window, in ms. Bangkok is UTC+7 all year (no daylight saving).
   A pass starts at 00:00 on its first day and ends at closing time on its last day. */
const BKK_OFFSET = 7 * 3600e3;
export const passStartsAt = p => toUTC(p.from).getTime() - BKK_OFFSET;
export const passEndsAt = p => toUTC(p.until).getTime() + CLOSE_MIN * 60e3 - BKK_OFFSET;
export function fmtLeft(ms) {
  const s = Math.max(0, Math.floor(ms / 1000)), d = Math.floor(s / 86400), h = Math.floor(s / 3600) % 24, m = Math.floor(s / 60) % 60;
  return `${d ? d + ' วัน ' : ''}${h} ชม. ${String(m).padStart(2, '0')} นาที ${String(s % 60).padStart(2, '0')} วินาที`;
}

export function passStatus(s, now = Date.now()) {
  const { date: today, mins } = bkkNow(), p = s.pass;
  if (!p) return { state: 'none' };
  const msLeft = passEndsAt(p) - now;
  if (msLeft <= 0) return { state: 'expired', p };
  const left = daysBetween(today, p.until);
  const startsLater = p.from > today;
  const usableNow = !startsLater && isOpenDay(today) && mins >= OPEN_MIN && mins < CLOSE_MIN;
  return { state: p.type === 'monthly' && left <= 3 ? 'soon' : 'active', p, left, startsLater, usableNow, msLeft, msTotal: passEndsAt(p) - passStartsAt(p) };
}
// 1 Dec 2026 14:00 Bangkok = 07:00 UTC. A monthly ending 1 Dec has 7 h left; one ending 30 Nov has expired.
console.assert(passEndsAt({ from: '2026-12-01', until: '2026-12-01' }) - Date.UTC(2026, 11, 1, 7) === 7 * 3600e3, 'pass ends 21:00 Bangkok');
console.assert(passStatus({ pass: { type: 'monthly', from: '2026-11-01', until: '2026-11-30' } }, Date.UTC(2026, 11, 1, 7)).state === 'expired', 'expired after last day');
console.assert(fmtLeft(((2 * 24 + 3) * 3600 + 4 * 60 + 5) * 1000) === '2 วัน 3 ชม. 04 นาที 05 วินาที' && fmtLeft(-5) === '0 ชม. 00 นาที 00 วินาที', 'fmtLeft');

/* The pass a member holds after paying for `kind` on `today` (counter payments).
   Day pass: the next open day. Monthly: renewing a live monthly adds 30 days to its end and keeps its start
   (so no days are lost); otherwise 30 days from today. */
export function passAfterPayment(pass, kind, today) {
  if (kind === 'day') { const d = nextOpenDay(today); return { type: 'day', from: d, until: d }; }
  if (pass?.type === 'monthly' && pass.until >= today) return { type: 'monthly', from: pass.from, until: addDays(pass.until, MONTHLY_DAYS) };
  return { type: 'monthly', from: today, until: addDays(today, MONTHLY_DAYS - 1) };
}
console.assert(JSON.stringify(passAfterPayment(null, 'monthly', '2026-12-01')) === '{"type":"monthly","from":"2026-12-01","until":"2026-12-30"}', 'new monthly');
console.assert(passAfterPayment({ type: 'monthly', from: '2026-11-21', until: '2026-12-20' }, 'monthly', '2026-12-01').until === '2027-01-19', 'renew adds 30 days');
console.assert(passAfterPayment({ type: 'monthly', from: '2026-10-31', until: '2026-11-30' }, 'monthly', '2026-12-01').from === '2026-12-01', 'expired monthly starts fresh');
// Sat 5 Dec 2026 is Father's Day and Mon 7 Dec its substitution holiday, so the next open day is Tue 8 Dec
console.assert(passAfterPayment(null, 'day', '2026-12-05').from === '2026-12-08', 'day pass skips weekend and holidays');

/* ---------- small helpers ---------- */
// One CSV line. Quotes every cell, and defuses cells a spreadsheet would run as a formula (names come from members).
export const csvRow = cells => cells.map(v => '"' + String(v ?? '').replace(/^([=+\-@\t\r])/, "'$1").replace(/"/g, '""') + '"').join(',');
console.assert(csvRow(['a"b', '=1+1', 30, null]) === '"a""b","\'=1+1","30",""', 'csvRow');
// Saves text as a file in the browser.
export function download(name, text, type = 'text/csv') {
  const url = URL.createObjectURL(new Blob([text], { type }));
  Object.assign(document.createElement('a'), { href: url, download: name }).click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
export function hash(str) { let h = 2166136261; for (const c of String(str)) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619); } return h >>> 0; }

export const toastMsg = ref(''), toastShow = ref(false);
let toastTimer;
export function toast(msg) { toastMsg.value = msg; toastShow.value = true; clearTimeout(toastTimer); toastTimer = setTimeout(() => { toastShow.value = false; }, 2800); }

/* Fake QR-looking pattern (NOT scannable). Real build: a signed, 30-second token rendered with a QR library (MEM-03). */
export function fakeQR(seed, n = 29) {
  const finder = (x, y) => { const f = (a, b) => a >= 0 && a < 7 && b >= 0 && b < 7; for (const [ox, oy] of [[0, 0], [n - 7, 0], [0, n - 7]]) if (f(x - ox, y - oy)) { const a = x - ox, b = y - oy; return a === 0 || a === 6 || b === 0 || b === 6 || (a >= 2 && a <= 4 && b >= 2 && b <= 4) ? 1 : 0; } return -1; };
  const near = (x, y) => (x < 8 && y < 8) || (x >= n - 8 && y < 8) || (x < 8 && y >= n - 8);
  let r = '';
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const f = finder(x, y);
    const on = f === 1 || (f === -1 && !near(x, y) && hash(seed + ':' + x + ',' + y) % 2 === 0);
    if (on) r += `M${x} ${y}h1v1h-1z`;
  }
  return `<svg viewBox="-1 -1 ${n + 2} ${n + 2}" shape-rendering="crispEdges" aria-hidden="true"><rect x="-1" y="-1" width="${n + 2}" height="${n + 2}" fill="#fff"/><path d="${r}" fill="#0b2540"/></svg>`;
}

/* ---------- live open/closed text (homepage) ---------- */
export function gymStatus(iso, mins, closedTo) { // iso = Bangkok date, mins since midnight, closedTo = last day of a posted closure covering today
  const open = hhmm(OPEN_MIN), close = hhmm(CLOSE_MIN);
  if (closedTo >= iso) {
    const next = nextOpenDay(addDays(closedTo, 1));
    return { open: false, text: `ปิดชั่วคราวถึง ${fmtDate(closedTo, { day: 'numeric', month: 'short' })} · เปิด${fmtDate(next, { weekday: 'long', day: 'numeric', month: 'short' })} ${open} น.` };
  }
  if (isOpenDay(iso) && mins >= OPEN_MIN && mins < CLOSE_MIN) return { open: true, text: `เปิดอยู่ตอนนี้ · ปิด ${close} น.` };
  if (isOpenDay(iso) && mins < OPEN_MIN) return { open: false, text: `ปิดอยู่ · เปิดวันนี้ ${open} น.` };
  const tomorrow = addDays(iso, 1), next = nextOpenDay(tomorrow);
  const why = holidayName(iso) ? `ปิดวันหยุด (${holidayName(iso)})` : isOpenDay(iso) ? 'ปิดแล้ว' : 'ปิดเสาร์–อาทิตย์';
  const when = next === tomorrow ? 'พรุ่งนี้' : fmtDate(next, { weekday: 'long', day: 'numeric', month: 'short' });
  return { open: false, text: `${why} · เปิด${when} ${open} น.` };
}
console.assert(gymStatus('2026-11-30', 13 * 60).open && !gymStatus('2026-11-30', 11 * 60).open && gymStatus('2026-11-30', 11 * 60).text.includes('เปิดวันนี้ 12:00'), 'gymStatus weekday');
console.assert(!gymStatus('2026-12-02', 21 * 60).open && gymStatus('2026-12-02', 21 * 60).text.includes('พรุ่งนี้'), 'gymStatus after close');
console.assert(gymStatus('2026-12-04', 22 * 60).text.includes('8 ธ.ค.'),'Fri 4 Dec: next open is Tue 8 Dec (weekend + substitution holiday)');
console.assert(!gymStatus('2026-12-02', 13 * 60, '2026-12-07').open && gymStatus('2026-12-02', 13 * 60, '2026-12-07').text.includes('8 ธ.ค.'), 'closure 1–7 Dec: closed, reopens Tue 8 Dec');
console.assert(gymStatus('2026-12-02', 13 * 60, '2026-12-01').open, 'a past closure is ignored');
console.assert(gymStatus('2026-12-10', 13 * 60).text.startsWith('ปิดวันหยุด (วันรัฐธรรมนูญ)'), 'gymStatus on a public holiday');
console.assert(addDays('2026-11-28', 3) === '2026-12-01' && nextOpenDay('2026-11-28') === '2026-11-30' && weekStart('2026-12-02') === '2026-11-30' && daysBetween('2026-11-28', '2026-12-28') === 30);
// July 2026 starts on a Wednesday (2 blank cells, 5 weeks, ends Fri 31); Feb 2027 has 28 days; month math crosses the year
console.assert((w => w.length === 5 && w[0][0] === null && w[0][2] === '2026-07-01' && w[4][4] === '2026-07-31' && w[4][5] === null)(monthWeeks('2026-07')), 'monthWeeks July 2026');
console.assert(monthWeeks('2027-02').flat().filter(Boolean).length === 28 && addMonths('2026-12', 1) === '2027-01' && addMonths('2026-01', -1) === '2025-12', 'monthWeeks/addMonths');
