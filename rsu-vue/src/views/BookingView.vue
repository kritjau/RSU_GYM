<script setup>
import { ref, reactive, computed, nextTick, watch, onUnmounted } from 'vue';
import { firebaseEnabled } from '../lib/firebase.js';
import { cloudState, watchSlots, book as cloudBook, cancelBooking, SLOT_CAPACITY as CAPACITY } from '../lib/cloud.js';
import { currentUser, isProfessor, canRequestBooking, holidayName, SLOT_LEN, SLOT_STARTS, getState, saveState, bkkNow, addDays, isOpenDay, weekStart, fmtDate, toUTC, hhmm, hash, toast } from '../lib/app.js';

const WINDOW_DAYS = 30, WEEKLY_LIMIT_H = 6;            // book up to 30 days ahead; weekly limit stays (Q-03 default)

const user = currentUser.value;                        // route guard guarantees a signed-in user
const b = isProfessor(user) ? user.booker : null;     // booking is for RSU professors only
const who = b ? `อาจารย์ · ${b.faculty} · ${b.subjects.join(', ')}` : 'หน้านี้สำหรับอาจารย์ที่ใช้ศูนย์ฟิตเนสสอนรายวิชา';
const active = b?.status === 'active';

const state = firebaseEnabled ? cloudState : reactive(getState(user));   // Firestore (live) or the browser demo
const today = bkkNow().date;
// every day, weekends and public holidays included, so professors can book make-up classes when the gym is closed to members
const days = Array.from({ length: WINDOW_DAYS + 1 }, (_, i) => addDays(today, i));
const closedWhy = d => isOpenDay(d) ? '' : holidayName(d) || 'วันเสาร์–อาทิตย์';
const selDay = ref(days[0]), selSlot = ref(null);

// With Firebase: live headcount per slot of the selected day (everyone's bookings). Demo: made-up numbers plus mine.
const counts = ref(null), loadErr = ref('');
let stopSlots = null;
if (firebaseEnabled) {
  watch(selDay, async d => {
    stopSlots?.(); counts.value = null;
    const stop = await watchSlots(d, SLOT_STARTS, c => { if (selDay.value === d) counts.value = c; }, m => { loadErr.value = m; });
    if (selDay.value === d) stopSlots = stop; else stop();   // the day changed while connecting
  }, { immediate: true });
  onUnmounted(() => stopSlots?.());
}
const othersBooked = (d, s) => isOpenDay(d) ? [0, 6, 12, 20, 26, 34, 40][hash(d + '|' + s) % 7] : 0;   // demo numbers; closed days start empty
const mine = (d, s) => state.bookings.filter(x => x.date === d && x.slot === s && x.status === 'confirmed').reduce((a, x) => a + x.headcount, 0);
const spaceLeft = (d, s) => firebaseEnabled
  ? (counts.value ? Math.max(0, CAPACITY - (counts.value[s] ?? 0)) : null)       // null = still loading
  : Math.max(0, CAPACITY - othersBooked(d, s) - mine(d, s));
const started = (d, s) => d < today || (d === today && bkkNow().mins >= s);
const usedHours = d => state.bookings.filter(x => x.status === 'confirmed' && weekStart(x.date) === weekStart(d)).length * SLOT_LEN / 60;

const slots = computed(() => SLOT_STARTS.map(s => {
  const left = spaceLeft(selDay.value, s), past = started(selDay.value, s), full = left === 0, loading = left === null;
  return { s, left, past, full, loading, pct: loading ? 0 : (CAPACITY - left) / CAPACITY * 100, mineHere: mine(selDay.value, s),
    tag: past ? 'ผ่านแล้ว' : loading ? 'กำลังโหลด…' : full ? 'เต็ม' : `ว่าง ${left}/${CAPACITY}` };
}));
const selLeft = computed(() => selSlot.value === null ? 0 : spaceLeft(selDay.value, selSlot.value) ?? 0);
const over = computed(() => usedHours(selDay.value) + SLOT_LEN / 60 > WEEKLY_LIMIT_H);

const form = reactive({ purpose: '', count: 0, err: '', busy: false });
function pickDay(d) { selDay.value = d; selSlot.value = null; }
function pickSlot(x) {
  if (x.past || x.full || x.loading) return;
  selSlot.value = x.s;
  form.purpose = b.subjects[0];
  form.count = Math.min(x.left, 30);
  form.err = '';
}
async function book() {
  const n = +form.count, left = selLeft.value;
  if (!Number.isInteger(n) || n < 1) { form.err = 'กรอกจำนวนคนอย่างน้อย 1'; return; }
  if (n > left) { form.err = `เหลือที่ว่าง ${left} คน`; return; }
  if (firebaseEnabled) {
    // the space check and the booking happen in one transaction, so two professors can't take the last places at once
    form.busy = true; form.err = '';
    try {
      await cloudBook({ date: selDay.value, slot: selSlot.value, headcount: n, purpose: form.purpose });
      selSlot.value = null; toast('จองสำเร็จ');
    } catch (e) { form.err = e.message; } finally { form.busy = false; }
    return;
  }
  state.bookings.push({ id: 'b' + Date.now(), date: selDay.value, slot: selSlot.value, headcount: n, purpose: form.purpose, status: 'confirmed' });
  saveState(user, state); selSlot.value = null;
  toast('จองสำเร็จ · ส่งอีเมลยืนยันแล้ว (จำลอง)');
}

const sortKey = x => x.date + String(x.slot).padStart(4, '0');
const sorted = computed(() => [...state.bookings].sort((a, c) => sortKey(a).localeCompare(sortKey(c))));
const upcoming = computed(() => sorted.value.filter(x => !started(x.date, x.slot) && x.status === 'confirmed'));
const pastList = computed(() => sorted.value.filter(x => !upcoming.value.includes(x)).reverse());

const mineTitle = ref(null);
async function cancel(x) {
  if (started(x.date, x.slot)) return toast('รอบนี้เริ่มแล้ว ยกเลิกไม่ได้');
  if (!confirm(`ยกเลิกการจอง ${x.purpose} · ${fmtDate(x.date, { weekday: 'short', day: 'numeric', month: 'short' })} ${hhmm(x.slot)}–${hhmm(x.slot + SLOT_LEN)} น.?`)) return;
  if (firebaseEnabled) {
    try { await cancelBooking(x); } catch (e) { return toast(e.message); }
  } else { x.status = 'cancelled'; saveState(user, state); }
  toast('ยกเลิกแล้ว ที่ว่างคืนให้รอบนี้');
  await nextTick(); mineTitle.value.focus();   // the clicked button is gone after re-render
}
</script>

<template>
  <main>
    <section class="page-head">
      <div class="wrap">
        <span class="eyebrow">Booking · อาจารย์</span>
        <h1>Book a <em>slot.</em></h1>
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
              <div class="panel-head"><h2>1 · เลือกวัน</h2><span class="hint">จองล่วงหน้าได้ {{ WINDOW_DAYS }} วัน · รวมวันหยุด (สอนชดเชย)</span></div>
              <div class="days" role="group" aria-label="วัน">
                <button v-for="d in days" :key="d" type="button" class="day" :class="{ off: closedWhy(d) }" :aria-pressed="d === selDay" :title="closedWhy(d) || null" @click="pickDay(d)">
                  <small>{{ fmtDate(d, { weekday: 'short' }) }}</small><b>{{ toUTC(d).getUTCDate() }}</b><span>{{ fmtDate(d, { month: 'short' }) }}</span><em v-if="closedWhy(d)">วันหยุด</em>
                </button>
              </div>
              <div v-if="closedWhy(selDay)" class="notice pink"><span><b>{{ closedWhy(selDay) }}</b> · ยิมปิดสำหรับสมาชิกทั่วไป จองได้สำหรับสอนชดเชย</span></div>
              <div class="panel-head"><h2>2 · เลือกรอบ</h2><span class="hint">สัปดาห์นี้ใช้ไป {{ usedHours(selDay) }}/{{ WEEKLY_LIMIT_H }} ชม.</span></div>
              <div class="slots" role="group" aria-label="รอบ">
                <button v-for="x in slots" :key="x.s" type="button" class="slotbtn" :aria-pressed="x.s === selSlot" :disabled="x.past || x.full || x.loading" @click="pickSlot(x)">
                  <b>{{ hhmm(x.s) }}–{{ hhmm(x.s + SLOT_LEN) }}</b>
                  <span class="meter" :class="{ full: x.full }" aria-hidden="true"><i :style="{ width: x.pct + '%' }"></i></span>
                  <span class="left">{{ x.tag }}{{ x.mineHere ? ' · ของคุณ ' + x.mineHere : '' }}</span>
                </button>
              </div>
            </div>

            <div class="acct-col">
              <form class="panel" novalidate @submit.prevent="book">
                <h2>3 · รายละเอียด</h2>
                <p v-if="selSlot === null" class="empty">เลือกวันและรอบก่อน</p>
                <template v-else>
                  <dl class="kv"><dt>วัน</dt><dd>{{ fmtDate(selDay, { weekday: 'long', day: 'numeric', month: 'long' }) }}</dd><dt>รอบ</dt><dd>{{ hhmm(selSlot) }}–{{ hhmm(selSlot + SLOT_LEN) }} น.</dd><dt>ที่ว่าง</dt><dd>{{ selLeft }} คน</dd></dl>
                  <div class="field"><label for="f-purpose">รายวิชา</label><select id="f-purpose" v-model="form.purpose"><option v-for="s in b.subjects" :key="s">{{ s }}</option></select></div>
                  <div class="field"><label for="f-count">จำนวนนักศึกษา</label><input id="f-count" v-model.number="form.count" type="number" inputmode="numeric" min="1" :max="selLeft"><span class="hint">ไม่เกิน {{ selLeft }} คน{{ closedWhy(selDay) ? '' : ' ที่เหลือยังเปิดให้ผู้ใช้ทั่วไป' }}</span></div>
                  <div v-if="over" class="notice warn">เกินโควตา {{ WEEKLY_LIMIT_H }} ชม./สัปดาห์</div>
                  <p v-if="form.err" class="error" role="alert">{{ form.err }}</p>
                  <button class="btn btn-pink btn-block" type="submit" :disabled="!active || over || form.busy" :aria-busy="form.busy">{{ !active ? (b.status === 'suspended' ? 'สิทธิ์จองถูกระงับ' : 'รออนุมัติสิทธิ์') : form.busy ? 'กำลังจอง…' : 'ยืนยันการจอง' }}</button>
                  <p class="hint">ยืนยันทันทีถ้ามีที่ว่าง ยกเลิกได้ก่อนเริ่มรอบ</p>
                </template>
              </form>

              <div class="panel">
                <h2 ref="mineTitle" tabindex="-1">การจองของฉัน</h2>
                <div>
                  <div v-for="x in upcoming" :key="x.id" class="bk-item">
                    <div class="date"><b>{{ toUTC(x.date).getUTCDate() }}</b><span>{{ fmtDate(x.date, { month: 'short' }) }}</span></div>
                    <div><h3>{{ x.purpose }} · {{ x.headcount }} คน</h3><p class="meta">{{ fmtDate(x.date, { weekday: 'short' }) }} {{ hhmm(x.slot) }}–{{ hhmm(x.slot + SLOT_LEN) }}</p></div>
                    <button class="btn btn-ghost btn-sm" type="button" :aria-label="`ยกเลิก ${x.purpose} ${fmtDate(x.date)} ${hhmm(x.slot)}`" @click="cancel(x)">ยกเลิก</button>
                  </div>
                  <p v-if="!upcoming.length" class="empty">ยังไม่มีการจองที่จะถึง</p>
                  <template v-if="pastList.length">
                    <p class="eyebrow" style="margin-top:1.125rem">ที่ผ่านมา / ยกเลิก</p>
                    <div v-for="x in pastList" :key="x.id" class="bk-item past">
                      <div class="date"><b>{{ toUTC(x.date).getUTCDate() }}</b><span>{{ fmtDate(x.date, { month: 'short' }) }}</span></div>
                      <div><h3>{{ x.purpose }} · {{ x.headcount }} คน</h3><p class="meta">{{ fmtDate(x.date, { weekday: 'short' }) }} {{ hhmm(x.slot) }}–{{ hhmm(x.slot + SLOT_LEN) }} <span v-if="x.status === 'cancelled'" class="badge no">ยกเลิกแล้ว</span></p></div>
                    </div>
                  </template>
                </div>
              </div>
            </div>
          </div>
        </template>
      </div>
    </section>
  </main>
</template>
