<script setup>
import { ref, reactive, computed, nextTick, watch, onUnmounted } from 'vue';
import { firebaseEnabled } from '../lib/firebase.js';
import { cloudState, watchSlotsMany, book as cloudBook, cancelBooking, updateBooking, hideBookings, SLOT_CAPACITY as CAPACITY } from '../lib/cloud.js';
import { CLASS_KIND as KIND, currentUser, isProfessor, canRequestBooking, holidayName, SLOT_LEN, BOOK_STARTS, OPEN_MIN, getState, saveState, bkkNow, addDays, isOpenDay, weekStart, fmtDate, toUTC, hhmm, hash, toast } from '../lib/app.js';

// Single sessions: up to 30 days ahead. A weekly course (semester) may run up to 18 weeks from its first session.
const WINDOW_DAYS = 30, WEEKLY_LIMIT_H = 6, MAX_WEEKS = 18;

const user = currentUser.value;                        // route guard guarantees a signed-in user
const b = isProfessor(user) ? user.booker : null;     // booking is for RSU professors only
const who = b ? `อาจารย์ · ${b.faculty} · ${b.subjects.join(', ')}` : 'หน้านี้สำหรับอาจารย์ที่ใช้ศูนย์ฟิตเนสสอนรายวิชา';
const active = b?.status === 'active';

const state = firebaseEnabled ? cloudState : reactive(getState(user));   // Firestore (live) or the browser demo
const today = bkkNow().date, lastDay = addDays(today, WINDOW_DAYS);
const firstWeek = weekStart(today), lastWeek = weekStart(lastDay);
const closedWhy = d => isOpenDay(d) ? '' : holidayName(d) || 'วันเสาร์–อาทิตย์';
const morning = s => s < OPEN_MIN;                                     // 08:00–12:00: before the gym opens to members
const publicClosed = (d, s) => !!closedWhy(d) || morning(s);           // only the professor's class is in the gym

/* ---------- the week timetable ---------- */
const week = ref(firstWeek);
const weekDays = computed(() => Array.from({ length: 7 }, (_, i) => addDays(week.value, i)));
const weekLabel = computed(() => `${fmtDate(weekDays.value[0], { day: 'numeric', month: 'short' })} – ${fmtDate(weekDays.value[6], { day: 'numeric', month: 'short', year: 'numeric' })}`);
function shiftWeek(n) { week.value = addDays(week.value, 7 * n); }
const sel = ref(null);   // { d, s } picked in the timetable

// With Firebase: live headcount for every slot of the shown week (everyone's bookings). Demo: made-up numbers plus mine.
const counts = ref(null), loadErr = ref('');
let stopSlots = null;
if (firebaseEnabled) {
  watch(week, async w => {
    stopSlots?.(); stopSlots = null; counts.value = null;
    const stop = await watchSlotsMany(weekDays.value, BOOK_STARTS, c => { if (week.value === w) counts.value = c; }, m => { loadErr.value = m; });
    if (week.value === w) stopSlots = stop; else stop();   // the week changed while connecting
  }, { immediate: true });
  onUnmounted(() => stopSlots?.());
}
const othersBooked = (d, s) => publicClosed(d, s) ? 0 : [0, 6, 12, 20, 26, 34, 40][hash(d + '|' + s) % 7];   // demo numbers; closed times start empty
const myBooking = (d, s) => state.bookings.find(x => x.date === d && x.slot === s && x.status === 'confirmed');
const spaceLeft = (d, s) => firebaseEnabled
  ? (counts.value?.[d] ? Math.max(0, CAPACITY - (counts.value[d][s] ?? 0)) : null)   // null = still loading / not this week
  : Math.max(0, CAPACITY - othersBooked(d, s) - (myBooking(d, s)?.headcount ?? 0));
const started = (d, s) => d < today || (d === today && bkkNow().mins >= s);
const usedHours = d => state.bookings.filter(x => x.status === 'confirmed' && weekStart(x.date) === weekStart(d)).length * SLOT_LEN / 60;
const inWindow = d => d >= today && d <= lastDay;

const cell = (d, s) => {
  const mine = myBooking(d, s), left = spaceLeft(d, s), out = !inWindow(d), past = !out && started(d, s);
  const full = left === 0, loading = left === null && !out && !past;
  const label = mine ? `${mine.purpose}${mine.section ? ' · ' + mine.section : ''}` : out ? '—' : past ? 'ผ่านแล้ว' : loading ? '…' : full ? 'เต็ม' : `ว่าง ${left}`;
  return { mine, left, out, past, full, loading, label, disabled: !!mine || out || past || full || loading };
};
const grid = computed(() => BOOK_STARTS.map(s => ({ s, cells: weekDays.value.map(d => ({ d, ...cell(d, s) })) })));
const cellName = (d, s, c) => `${fmtDate(d, { weekday: 'long', day: 'numeric', month: 'long' })} ${hhmm(s)}–${hhmm(s + SLOT_LEN)} น. · ${c.mine ? 'วิชาของคุณ ' + c.label : c.label}${closedWhy(d) ? ' · ' + closedWhy(d) : ''}`;

/* ---------- the booking form ---------- */
const form = reactive({ purpose: b?.subjects[0] ?? '', section: '', kind: 'practice', count: 0, note: '', repeat: false, weeks: 16, err: '', busy: false, result: null });
const selLeft = computed(() => sel.value ? spaceLeft(sel.value.d, sel.value.s) ?? 0 : 0);
function pick(c, s) {
  if (c.disabled) return;
  sel.value = { d: c.d, s };
  form.count = Math.min(c.left, 30);
  if (closedWhy(c.d)) form.kind = 'makeup';
  else if (form.kind === 'makeup') form.kind = 'practice';
  form.err = ''; form.result = null;
}
// every date the booking would cover, with the reason a date is left out
const plan = computed(() => {
  if (!sel.value) return [];
  const n = form.repeat ? Math.min(Math.max(Math.trunc(form.weeks) || 1, 1), MAX_WEEKS) : 1;
  return Array.from({ length: n }, (_, i) => {
    const d = addDays(sel.value.d, 7 * i);
    const skip = i > 0 && holidayName(d) ? `วันหยุด (${holidayName(d)})`     // the first date was picked on purpose, holidays included
      : myBooking(d, sel.value.s) ? 'จองไว้แล้ว'
      : usedHours(d) + SLOT_LEN / 60 > WEEKLY_LIMIT_H ? `เกินโควตา ${WEEKLY_LIMIT_H} ชม./สัปดาห์`
      : null;
    return { d, skip };
  });
});
const toBook = computed(() => plan.value.filter(p => !p.skip));
const over = computed(() => !form.repeat && plan.value[0]?.skip);

async function bookOne(d, s, details) {
  if (firebaseEnabled) return cloudBook({ date: d, slot: s, ...details });
  const left = CAPACITY - othersBooked(d, s) - (myBooking(d, s)?.headcount ?? 0);
  if (details.headcount > left) throw new Error(`เหลือที่ว่าง ${left} คน`);
  state.bookings.push({ id: 'b' + Date.now() + d, date: d, slot: s, ...details, status: 'confirmed' });
}
async function book() {
  const n = +form.count;
  if (!Number.isInteger(n) || n < 1) { form.err = 'กรอกจำนวนนักศึกษาอย่างน้อย 1 คน'; return; }
  if (n > selLeft.value) { form.err = `รอบที่เลือกเหลือที่ว่าง ${selLeft.value} คน`; return; }
  if (form.repeat && !(Number.isInteger(+form.weeks) && form.weeks >= 2 && form.weeks <= MAX_WEEKS)) { form.err = `จำนวนสัปดาห์ต้องอยู่ระหว่าง 2–${MAX_WEEKS}`; return; }
  if (!toBook.value.length) { form.err = 'ไม่มีวันที่จองได้'; return; }
  const { s } = sel.value, dates = toBook.value.map(p => p.d), skipped = plan.value.filter(p => p.skip);   // before booking changes the plan
  const details = { headcount: n, purpose: form.purpose, section: form.section.trim(), kind: form.kind, note: form.note.trim(),
    series: form.repeat ? `${user.email}-${Date.now()}` : '' };
  form.busy = true; form.err = '';
  const failed = [];
  // one at a time: each session is its own capacity check, so a full week doesn't stop the rest of the semester
  for (const d of dates) {
    try { await bookOne(d, s, details); } catch (e) { failed.push({ d, why: e.message }); }
  }
  if (!firebaseEnabled) saveState(user, state);
  form.busy = false;
  const ok = dates.length - failed.length;
  if (!form.repeat && failed.length) { form.err = failed[0].why; return; }
  form.result = { ok, failed, skipped };
  sel.value = null;
  toast(ok ? `จองสำเร็จ ${ok} ครั้ง${firebaseEnabled ? '' : ' · ส่งอีเมลยืนยันแล้ว (จำลอง)'}` : 'จองไม่สำเร็จ');
}

/* ---------- my bookings ---------- */
const sortKey = x => x.date + String(x.slot).padStart(4, '0');
const sorted = computed(() => state.bookings.filter(x => !x.hidden).sort((a, c) => sortKey(a).localeCompare(sortKey(c))));
const upcoming = computed(() => sorted.value.filter(x => !started(x.date, x.slot) && x.status === 'confirmed'));
const pastList = computed(() => sorted.value.filter(x => !upcoming.value.includes(x)).reverse());
// a weekly course shows as one entry with its dates folded away; one-off bookings stay single
const groups = computed(() => {
  const out = [], bySeries = {};
  for (const x of upcoming.value) {
    if (!x.series) { out.push({ key: x.id, items: [x] }); continue; }
    if (!bySeries[x.series]) out.push(bySeries[x.series] = { key: x.series, series: true, items: [] });
    bySeries[x.series].items.push(x);
  }
  return out;
});
// finished / cancelled: a weekly course is one entry; it can leave the list once none of its weeks are still coming
const pastGroups = computed(() => {
  const out = [], bySeries = {};
  for (const x of pastList.value) {
    if (!x.series) { out.push({ key: x.id, items: [x] }); continue; }
    if (!bySeries[x.series]) out.push(bySeries[x.series] = { key: x.series, series: true, items: [] });
    bySeries[x.series].items.push(x);
  }
  return out.map(g => ({ ...g, done: !g.series || !upcoming.value.some(x => x.series === g.key) }));
});
async function hideGroup(g) {
  if (!confirm(`ลบ ${title(g.items[0])}${g.series ? ` (${g.items.length} ครั้ง)` : ''} ออกจากรายการของคุณ? เจ้าหน้าที่ยังเห็นประวัติการจอง`)) return;
  try {
    if (firebaseEnabled) await hideBookings(g.items);
    else { g.items.forEach(x => { x.hidden = true; }); saveState(user, state); }
    toast('ลบออกจากรายการแล้ว');
  } catch (e) { toast(e.message); }
}

/* edit a booked class: one session, or every remaining week of a weekly course */
const edDlg = ref(null);
const ed = reactive({ list: [], purpose: '', section: '', kind: 'practice', count: 1, note: '', err: '', busy: false });
function openEdit(g) {
  const x = g.items[0];
  Object.assign(ed, { list: g.items, purpose: b.subjects.includes(x.purpose) ? x.purpose : b.subjects[0], section: x.section ?? '', kind: x.kind ?? 'practice', count: x.headcount, note: x.note ?? '', err: '' });
  edDlg.value.showModal();
}
async function saveEdit() {
  const n = +ed.count;
  if (!Number.isInteger(n) || n < 1 || n > CAPACITY) { ed.err = `จำนวนนักศึกษา 1–${CAPACITY} คน`; return; }
  const details = { purpose: ed.purpose, section: ed.section.trim(), kind: ed.kind, note: ed.note.trim() };
  ed.busy = true; ed.err = '';
  const failed = [];
  for (const x of ed.list) {
    try {
      if (firebaseEnabled) await updateBooking(x, { ...details, headcount: n });
      else {
        const room = CAPACITY - othersBooked(x.date, x.slot);
        if (n > room) throw new Error(`เหลือที่ว่าง ${room} คน`);
        Object.assign(x, details, { headcount: n });
      }
    } catch (e) { failed.push(`${fmtDate(x.date, { day: 'numeric', month: 'short' })} (${e.message})`); }
  }
  if (!firebaseEnabled) saveState(user, state);
  ed.busy = false;
  if (failed.length) { ed.err = `แก้ไขแล้ว ${ed.list.length - failed.length} ครั้ง · ไม่สำเร็จ: ${failed.join(', ')}`; return; }
  edDlg.value.close(); toast(ed.list.length > 1 ? `แก้ไขทุกสัปดาห์ที่เหลือแล้ว (${ed.list.length} ครั้ง)` : 'แก้ไขแล้ว');
}
const seriesLeft = series => upcoming.value.filter(x => x.series && x.series === series);
const title = x => `${x.purpose}${x.section ? ' · sec ' + x.section : ''}`;

const mineTitle = ref(null);
async function cancelList(list, question) {
  if (!confirm(question)) return;
  let failed = 0;
  for (const x of list) {
    if (started(x.date, x.slot)) { failed++; continue; }
    if (firebaseEnabled) { try { await cancelBooking(x); } catch { failed++; } }
    else x.status = 'cancelled';
  }
  if (!firebaseEnabled) saveState(user, state);
  toast(failed ? `ยกเลิกไม่ได้ ${failed} รายการ ลองอีกครั้ง` : 'ยกเลิกแล้ว ที่ว่างคืนให้รอบนั้น');
  await nextTick(); mineTitle.value.focus();   // the clicked button is gone after re-render
}
const cancel = x => cancelList([x], `ยกเลิก ${title(x)} · ${fmtDate(x.date, { weekday: 'short', day: 'numeric', month: 'short' })} ${hhmm(x.slot)}–${hhmm(x.slot + SLOT_LEN)} น.?`);
const cancelSeries = x => { const list = seriesLeft(x.series); cancelList(list, `ยกเลิก ${title(x)} ทุกสัปดาห์ที่เหลือ (${list.length} ครั้ง)?`); };
</script>

<template>
  <main>
    <section class="page-head">
      <div class="wrap">
        <span class="eyebrow">Booking · อาจารย์</span>
        <h1>Book a <em>class.</em></h1>
        <p class="lead">{{ who }}</p>
      </div>
    </section>

    <section class="band tight tinted">
      <div class="wrap" style="display:grid;gap:1.5rem">
        <div v-if="!b" class="panel">
          <h2>บัญชีนี้ยังไม่มีสิทธิ์จอง</h2>
          <p class="hint">การจองพื้นที่มีไว้สำหรับอาจารย์ RSU ที่ใช้สอนรายวิชาเท่านั้น ผู้ใช้ทั่วไปเดินเข้ามาใช้ได้เลยโดยไม่ต้องจอง ถ้าคุณเป็นอาจารย์ ขอสิทธิ์ได้ที่แท็บ “การจองสอน” ในแดชบอร์ด</p>
          <RouterLink v-if="canRequestBooking(user)" class="btn btn-pink" :to="{ path: '/dashboard', query: { tab: 'booking' } }">ขอสิทธิ์จองในแดชบอร์ด</RouterLink>
          <RouterLink v-else class="btn btn-pink" to="/dashboard">ไปที่แดชบอร์ด</RouterLink>
        </div>

        <template v-else>
          <div v-if="loadErr" class="notice warn" role="alert">{{ loadErr }}</div>
          <div v-if="!active" class="notice warn"><span v-if="b.status === 'suspended'"><b>สิทธิ์จองถูกระงับ</b> · ติดต่อเจ้าหน้าที่ศูนย์ฟิตเนส</span><span v-else><b>รออนุมัติสิทธิ์จอง</b> · ดูรอบที่ว่างได้ แต่จะจองได้หลังเจ้าหน้าที่อนุมัติ</span><RouterLink class="btn btn-ghost btn-sm" :to="{ path: '/dashboard', query: { tab: 'booking' } }">ดูสถานะในแดชบอร์ด</RouterLink></div>
          <div class="book">
            <div class="panel">
              <div class="panel-head"><h2>1 · เลือกเวลาในตาราง</h2><span class="hint">สัปดาห์นี้ใช้ไป {{ usedHours(week) }}/{{ WEEKLY_LIMIT_H }} ชม.</span></div>
              <div class="wk-nav">
                <button class="btn btn-ghost btn-sm" type="button" aria-label="สัปดาห์ก่อนหน้า" :disabled="week <= firstWeek" @click="shiftWeek(-1)">←</button>
                <b aria-live="polite">{{ weekLabel }}</b>
                <button class="btn btn-ghost btn-sm" type="button" aria-label="สัปดาห์ถัดไป" :disabled="week >= lastWeek" @click="shiftWeek(1)">→</button>
              </div>
              <div class="table-scroll">
                <table class="tt">
                  <caption class="sr-only">ตารางรอบว่างสัปดาห์ {{ weekLabel }}</caption>
                  <thead>
                    <tr>
                      <th scope="col">เวลา</th>
                      <th v-for="d in weekDays" :key="d" scope="col" :class="{ off: closedWhy(d), 'is-today': d === today }" :title="closedWhy(d) || null">
                        <small>{{ fmtDate(d, { weekday: 'short' }) }}</small><b>{{ toUTC(d).getUTCDate() }}</b><em v-if="closedWhy(d)">วันหยุด</em>
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr v-for="row in grid" :key="row.s">
                      <th scope="row">{{ hhmm(row.s) }}<br><small>–{{ hhmm(row.s + SLOT_LEN) }}</small><small v-if="morning(row.s)" class="tt-am">เฉพาะอาจารย์</small></th>
                      <td v-for="c in row.cells" :key="c.d" :class="{ off: publicClosed(c.d, row.s) }">
                        <button type="button" class="tt-cell" :class="{ mine: c.mine, full: c.full && !c.mine }" :aria-pressed="sel?.d === c.d && sel?.s === row.s" :disabled="c.disabled" :aria-label="cellName(c.d, row.s, c)" @click="pick(c, row.s)">{{ c.label }}</button>
                      </td>
                    </tr>
                  </tbody>
                </table>
              </div>
              <p class="hint tt-legend"><span class="key free"></span>ว่าง (จำนวนที่เหลือ) <span class="key mine"></span>วิชาของคุณ <span class="key off"></span>วันหยุด / ช่วงเช้า 08:00–12:00 (ยิมยังไม่เปิดให้สมาชิก จองได้เฉพาะอาจารย์) · จองล่วงหน้าได้ {{ WINDOW_DAYS }} วัน</p>
              <div v-if="sel && closedWhy(sel.d)" class="notice pink"><span><b>{{ closedWhy(sel.d) }}</b> · ยิมปิดสำหรับสมาชิกทั่วไป จองได้สำหรับสอนชดเชย</span></div>
              <div v-else-if="sel && morning(sel.s)" class="notice pink"><span><b>ช่วงเช้า</b> · ยิมยังไม่เปิดให้สมาชิก ใช้ได้เฉพาะคลาสของอาจารย์</span></div>
            </div>

            <div class="acct-col">
              <form class="panel" novalidate @submit.prevent="book">
                <h2>2 · รายละเอียดคลาส</h2>
                <template v-if="form.result">
                  <div class="notice" :class="form.result.failed.length ? 'warn' : 'pink'" role="status">
                    <span><b>จองสำเร็จ {{ form.result.ok }} ครั้ง</b><template v-if="form.result.failed.length || form.result.skipped.length"> · ไม่ได้จอง {{ form.result.failed.length + form.result.skipped.length }} ครั้ง</template></span>
                  </div>
                  <ul v-if="form.result.failed.length || form.result.skipped.length" class="tt-skips">
                    <li v-for="f in form.result.failed" :key="f.d">{{ fmtDate(f.d, { weekday: 'short', day: 'numeric', month: 'short' }) }} · {{ f.why }}</li>
                    <li v-for="p in form.result.skipped" :key="p.d">{{ fmtDate(p.d, { weekday: 'short', day: 'numeric', month: 'short' }) }} · {{ p.skip }}</li>
                  </ul>
                </template>
                <p v-if="!sel" class="empty">เลือกช่องว่างในตารางก่อน</p>
                <template v-else>
                  <dl class="kv"><dt>เริ่ม</dt><dd>{{ fmtDate(sel.d, { weekday: 'long', day: 'numeric', month: 'long' }) }}</dd><dt>เวลา</dt><dd>{{ hhmm(sel.s) }}–{{ hhmm(sel.s + SLOT_LEN) }} น.</dd><dt>ที่ว่าง</dt><dd>{{ selLeft }} คน</dd></dl>
                  <div class="row2">
                    <div class="field"><label for="f-purpose">รายวิชา</label><select id="f-purpose" v-model="form.purpose"><option v-for="s in b.subjects" :key="s">{{ s }}</option></select><RouterLink class="hint" :to="{ path: '/dashboard', query: { tab: 'booking' } }">เพิ่ม / แก้ไขรายวิชา</RouterLink></div>
                    <div class="field"><label for="f-section">กลุ่มเรียน (Section)</label><input id="f-section" v-model="form.section" maxlength="20" placeholder="เช่น 01"></div>
                  </div>
                  <div class="row2">
                    <div class="field"><label for="f-kind">ประเภทคลาส</label><select id="f-kind" v-model="form.kind"><option v-for="(label, k) in KIND" :key="k" :value="k">{{ label }}</option></select></div>
                    <div class="field"><label for="f-count">จำนวนนักศึกษา</label><input id="f-count" v-model.number="form.count" type="number" inputmode="numeric" min="1" :max="selLeft"></div>
                  </div>
                  <span class="hint">ไม่เกิน {{ selLeft }} คน{{ publicClosed(sel.d, sel.s) ? '' : ' ที่เหลือยังเปิดให้ผู้ใช้ทั่วไป' }}</span>
                  <div class="field"><label for="f-note">หมายเหตุถึงเจ้าหน้าที่ (ไม่บังคับ)</label><input id="f-note" v-model="form.note" maxlength="200" placeholder="เช่น ขอใช้โซนฟรีเวท"></div>
                  <label class="check"><input v-model="form.repeat" type="checkbox"><span>สอนทุกสัปดาห์ (ทั้งภาคเรียน) · ทุก<b>{{ fmtDate(sel.d, { weekday: 'long' }) }}</b> {{ hhmm(sel.s) }} น.</span></label>
                  <template v-if="form.repeat">
                    <div class="field"><label for="f-weeks">จำนวนสัปดาห์</label><input id="f-weeks" v-model.number="form.weeks" type="number" inputmode="numeric" min="2" :max="MAX_WEEKS"><span class="hint">ถึง{{ fmtDate(plan[plan.length - 1].d, { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' }) }} · ข้ามวันหยุดนักขัตฤกษ์ให้อัตโนมัติ</span></div>
                    <p class="hint">จะจอง <b>{{ toBook.length }} ครั้ง</b><template v-if="plan.length > toBook.length"> · ข้าม {{ plan.length - toBook.length }}: {{ plan.filter(p => p.skip).map(p => `${fmtDate(p.d, { day: 'numeric', month: 'short' })} (${p.skip})`).join(', ') }}</template></p>
                  </template>
                  <div v-if="over" class="notice warn">{{ over }}</div>
                  <p v-if="form.err" class="error" role="alert">{{ form.err }}</p>
                  <button class="btn btn-pink btn-block" type="submit" :disabled="!active || !!over || form.busy" :aria-busy="form.busy">{{ !active ? (b.status === 'suspended' ? 'สิทธิ์จองถูกระงับ' : 'รออนุมัติสิทธิ์') : form.busy ? 'กำลังจอง…' : form.repeat ? `ยืนยันการจอง ${toBook.length} ครั้ง` : 'ยืนยันการจอง' }}</button>
                  <p class="hint">ยืนยันทันทีถ้ามีที่ว่าง ยกเลิกได้ทีละครั้งหรือทั้งชุด ก่อนเริ่มรอบ</p>
                </template>
              </form>

              <div class="panel">
                <h2 ref="mineTitle" tabindex="-1">การจองของฉัน</h2>
                <div>
                  <template v-for="g in groups" :key="g.key">
                    <div class="bk-item">
                      <div class="date"><b>{{ toUTC(g.items[0].date).getUTCDate() }}</b><span>{{ fmtDate(g.items[0].date, { month: 'short' }) }}</span></div>
                      <div>
                        <h3>{{ title(g.items[0]) }} · {{ g.items[0].headcount }} คน</h3>
                        <p v-if="g.series" class="meta" style="white-space:normal">ทุก{{ fmtDate(g.items[0].date, { weekday: 'long' }) }} {{ hhmm(g.items[0].slot) }}–{{ hhmm(g.items[0].slot + SLOT_LEN) }} · อีก {{ g.items.length }} ครั้ง ถึง {{ fmtDate(g.items[g.items.length - 1].date, { day: 'numeric', month: 'short' }) }}</p>
                        <p v-else class="meta">{{ fmtDate(g.items[0].date, { weekday: 'short' }) }} {{ hhmm(g.items[0].slot) }}–{{ hhmm(g.items[0].slot + SLOT_LEN) }}</p>
                        <p class="row" style="gap:.375rem;margin-top:.375rem"><span class="badge in">{{ KIND[g.items[0].kind] ?? KIND.practice }}</span><span v-if="g.series" class="badge out">ทุกสัปดาห์</span></p>
                        <p v-if="g.items[0].note" class="hint">{{ g.items[0].note }}</p>
                      </div>
                      <div style="display:grid;gap:.375rem">
                        <button class="btn btn-ghost btn-sm" type="button" :disabled="!active" :aria-label="`แก้ไข ${title(g.items[0])}${g.series ? ' ทุกสัปดาห์ที่เหลือ' : ''}`" @click="openEdit(g)">แก้ไข</button>
                        <button v-if="g.series" class="btn btn-ghost btn-sm" type="button" :aria-label="`ยกเลิก ${title(g.items[0])} ทุกสัปดาห์ที่เหลือ`" @click="cancelSeries(g.items[0])">ยกเลิกทั้งชุด</button>
                        <button v-else class="btn btn-ghost btn-sm" type="button" :aria-label="`ยกเลิก ${title(g.items[0])} ${fmtDate(g.items[0].date)} ${hhmm(g.items[0].slot)}`" @click="cancel(g.items[0])">ยกเลิก</button>
                      </div>
                    </div>
                    <details v-if="g.series" class="bk-dates">
                      <summary>ดูทุกวันที่ / ยกเลิกบางสัปดาห์ ({{ g.items.length }})</summary>
                      <ul>
                        <li v-for="x in g.items" :key="x.id">
                          <span>{{ fmtDate(x.date, { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' }) }}</span>
                          <button class="btn btn-ghost btn-sm" type="button" :aria-label="`ยกเลิก ${title(x)} ${fmtDate(x.date)}`" @click="cancel(x)">ยกเลิก</button>
                        </li>
                      </ul>
                    </details>
                  </template>
                  <p v-if="!upcoming.length" class="empty">ยังไม่มีการจองที่จะถึง</p>
                  <template v-if="pastGroups.length">
                    <p class="eyebrow" style="margin-top:1.125rem">จบแล้ว / ยกเลิก</p>
                    <div v-for="g in pastGroups" :key="g.key" class="bk-item past">
                      <div class="date"><b>{{ toUTC(g.items[g.items.length - 1].date).getUTCDate() }}</b><span>{{ fmtDate(g.items[g.items.length - 1].date, { month: 'short' }) }}</span></div>
                      <div>
                        <h3>{{ title(g.items[0]) }} · {{ g.items[0].headcount }} คน</h3>
                        <p v-if="g.items.length > 1" class="meta" style="white-space:normal">ทุก{{ fmtDate(g.items[0].date, { weekday: 'long' }) }} {{ hhmm(g.items[0].slot) }} · {{ g.items.length }} ครั้ง · {{ fmtDate(g.items[g.items.length - 1].date, { day: 'numeric', month: 'short' }) }} – {{ fmtDate(g.items[0].date, { day: 'numeric', month: 'short', year: 'numeric' }) }}<template v-if="!g.done"> · ยังมีสัปดาห์ที่จะถึง</template></p>
                        <p v-else class="meta">{{ fmtDate(g.items[0].date, { weekday: 'short' }) }} {{ hhmm(g.items[0].slot) }}–{{ hhmm(g.items[0].slot + SLOT_LEN) }} <span v-if="g.items[0].status === 'cancelled'" class="badge no">ยกเลิกแล้ว</span><span v-if="!g.done" class="badge out">ทุกสัปดาห์</span></p>
                      </div>
                      <button v-if="g.done" class="btn btn-ghost btn-sm" type="button" :aria-label="`ลบ ${title(g.items[0])} ออกจากรายการ`" @click="hideGroup(g)">ลบออกจากรายการ</button>
                    </div>
                  </template>
                </div>
              </div>
            </div>
          </div>
        </template>
      </div>
    </section>
    <dialog ref="edDlg" aria-labelledby="ed-title">
      <form class="dlg" novalidate @submit.prevent="saveEdit">
        <div><span class="eyebrow">{{ ed.list.length > 1 ? `ทุกสัปดาห์ที่เหลือ · ${ed.list.length} ครั้ง` : 'ครั้งนี้' }}</span><h2 id="ed-title">แก้ไขคลาส</h2></div>
        <div class="row2">
          <div class="field"><label for="ed-purpose">รายวิชา</label><select id="ed-purpose" v-model="ed.purpose"><option v-for="s in b?.subjects ?? []" :key="s">{{ s }}</option></select></div>
          <div class="field"><label for="ed-section">กลุ่มเรียน (Section)</label><input id="ed-section" v-model="ed.section" maxlength="20"></div>
        </div>
        <div class="row2">
          <div class="field"><label for="ed-kind">ประเภทคลาส</label><select id="ed-kind" v-model="ed.kind"><option v-for="(label, k) in KIND" :key="k" :value="k">{{ label }}</option></select></div>
          <div class="field"><label for="ed-count">จำนวนนักศึกษา</label><input id="ed-count" v-model.number="ed.count" type="number" inputmode="numeric" min="1" :max="CAPACITY"></div>
        </div>
        <div class="field"><label for="ed-note">หมายเหตุถึงเจ้าหน้าที่</label><input id="ed-note" v-model="ed.note" maxlength="200"></div>
        <p class="hint">เปลี่ยนวันหรือเวลา: ยกเลิกแล้วจองใหม่</p>
        <p v-if="ed.err" class="error" role="alert">{{ ed.err }}</p>
        <button class="btn btn-pink btn-block" type="submit" :disabled="ed.busy" :aria-busy="ed.busy">{{ ed.busy ? 'กำลังบันทึก…' : 'บันทึก' }}</button>
        <button class="btn btn-ghost btn-block" type="button" @click="edDlg.close()">ปิด</button>
      </form>
    </dialog>
  </main>
</template>
