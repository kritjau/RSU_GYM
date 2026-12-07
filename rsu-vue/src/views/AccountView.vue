<script setup>
import { ref, reactive, computed, onMounted, onUnmounted } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import MemberEditDialog from '../components/MemberEditDialog.vue';
import { firebaseEnabled } from '../lib/firebase.js';
import { cloud, cloudState, requestProfessorAccess, updateCourses, updateBooking, cancelBooking } from '../lib/cloud.js';
import { currentUser, signOut, saveUser, saveState, getState, isInsider, canRequestBooking, isProfessor, passStatus, fmtLeft, CLOSE_MIN, price, baht, fmtDate, hhmm, daysBetween, bkkNow, fakeQR, toast, TYPE_LABEL, TYPE_TH } from '../lib/app.js';

const router = useRouter();
// route guard guarantees a signed-in user; `?? {}` covers the moment between sign-out and leaving the page
const user = computed(() => currentUser.value ?? {});
const state = firebaseEnabled ? cloudState : getState(user.value);   // Firestore (live) or the browser demo
const ins = computed(() => isInsider(user.value));
const loading = computed(() => firebaseEnabled && !cloud.loaded);

// re-evaluated every second so the pass state and the QR code stay current
const tick = ref(Date.now());
let timer;
onMounted(() => { timer = setInterval(() => { tick.value = Date.now(); }, 1000); });
onUnmounted(() => clearInterval(timer));

const st = computed(() => (tick.value, passStatus(state)));
const PASS_LABEL = { day: 'บัตรรายวัน', monthly: 'สมาชิกรายเดือน' };
// monthly pass is tracked in real time: counts down to closing time on its last day, re-evaluated every second
const meter = computed(() => {
  const s = st.value;
  if (s.p?.type !== 'monthly' || s.state === 'expired') return null;
  const total = daysBetween(s.p.from, s.p.until) + 1;
  return { total, left: s.left + 1, text: fmtLeft(s.msLeft), pct: Math.max(0, Math.min(100, s.msLeft / s.msTotal * 100)) };
});
const monthlyActive = computed(() => st.value.p?.type === 'monthly' && st.value.state !== 'expired');

const qrSlot = computed(() => Math.floor(tick.value / 30000));
const qrSvg = computed(() => fakeQR(user.value.email + '|' + qrSlot.value));
const qrLeft = computed(() => 30 - Math.floor(tick.value / 1000) % 30);
const qrValid = computed(() => st.value.state === 'active' || st.value.state === 'soon');
const door = computed(() => {
  const s = st.value;
  if (!qrValid.value) return { cls: 'no', text: '✕ ไม่มีบัตรที่ใช้ได้ ประตูจะไม่ให้ผ่าน' };
  if (s.startsLater) return { cls: '', text: 'บัตรเริ่มใช้ได้ ' + fmtDate(s.p.from) };
  if (!s.usableNow) return { cls: '', text: '✓ บัตรใช้ได้ · ตอนนี้ยิมปิด' };
  return { cls: 'ok', text: '✓ เข้าได้ · สแกนที่ประตู' };
});

const visits = computed(() => state.visits);
const visitMins = computed(() => visits.value.reduce((a, x) => a + (x.out - x.in), 0));
const visitsThisMonth = computed(() => visits.value.filter(x => x.date.startsWith(bkkNow().date.slice(0, 7))).length);

// booking is for professors only (RSU staff); older athlete/coach requests no longer count
const prof = computed(() => isProfessor(user.value) ? user.value.booker : null);

/* booking-access request */
const req = ref(null);
const rq = reactive({ fac: '', subj: '', err: '', busy: false });
async function sendRequest() {
  if (!canRequestBooking(user.value)) { rq.err = 'สิทธิ์จองเวลาสำหรับอาจารย์ RSU เท่านั้น'; return; }
  const subjects = rq.subj.split(',').map(s => s.trim().toUpperCase()).filter(Boolean);
  if (!rq.fac.trim() || !subjects.length) { rq.err = 'กรอกคณะและรหัสวิชา'; return; }
  if (subjects.length > 10) { rq.err = 'ใส่รหัสวิชาได้ไม่เกิน 10 วิชา'; return; }
  const booker = { kind: 'professor', status: 'active', faculty: rq.fac.trim(), subjects };   // automatic, staff can suspend
  rq.busy = true; rq.err = '';
  try {
    if (firebaseEnabled) await requestProfessorAccess(booker);
    else saveUser({ ...user.value, booker });
    req.value.close(); toast('เปิดสิทธิ์จองแล้ว จองเวลาได้ทันที');
  } catch (e) { rq.err = e.message; } finally { rq.busy = false; }
}

/* a professor's own course list: add, rename (upcoming classes follow), remove (upcoming classes are cancelled) */
const cr = reactive({ add: '', editing: -1, text: '', err: '', busy: false });
const normCode = s => s.trim().toUpperCase().replace(/\s+/g, ' ');
const upcomingOf = code => { const now = bkkNow(); return state.bookings.filter(x => x.status === 'confirmed' && x.purpose === code && (x.date > now.date || (x.date === now.date && x.slot > now.mins))); };
function checkCode(code, except = -1) {
  if (!code) return 'กรอกรหัสวิชา';
  if (code.length > 20) return 'รหัสวิชายาวได้ไม่เกิน 20 ตัวอักษร';
  if (prof.value.subjects.some((c, i) => c === code && i !== except)) return 'มีวิชานี้อยู่แล้ว';
  return '';
}
async function saveCourses(list, after = async () => {}) {
  cr.busy = true; cr.err = '';
  try {
    if (firebaseEnabled) await updateCourses(list);
    else saveUser({ ...user.value, booker: { ...user.value.booker, subjects: list } });
    await after();
    if (!firebaseEnabled) saveState(user.value, state);
    return true;
  } catch (e) { cr.err = e.message; return false; } finally { cr.busy = false; }
}
async function addCourse() {
  const code = normCode(cr.add), bad = checkCode(code) || (prof.value.subjects.length >= 10 ? 'ใส่รายวิชาได้ไม่เกิน 10 วิชา' : '');
  if (bad) { cr.err = bad; return; }
  if (await saveCourses([...prof.value.subjects, code])) { cr.add = ''; toast(`เพิ่ม ${code} แล้ว`); }
}
function startRename(i) { cr.editing = i; cr.text = prof.value.subjects[i]; cr.err = ''; }
async function rename(i) {
  const old = prof.value.subjects[i], code = normCode(cr.text), bad = checkCode(code, i);
  if (bad) { cr.err = bad; return; }
  if (code === old) { cr.editing = -1; return; }
  const moving = upcomingOf(old), list = prof.value.subjects.map((c, j) => j === i ? code : c);
  // the new code must be on the list before the classes can move to it (firestore.rules checks purpose against it)
  if (await saveCourses(list, async () => { for (const x of moving) { if (firebaseEnabled) await updateBooking(x, { purpose: code }); else x.purpose = code; } })) {
    cr.editing = -1; toast(`เปลี่ยนเป็น ${code} แล้ว${moving.length ? ` · คลาสที่จะถึง ${moving.length} ครั้งเปลี่ยนตาม` : ''}`);
  }
}
async function removeCourse(i) {
  const code = prof.value.subjects[i], going = upcomingOf(code);
  if (prof.value.subjects.length === 1) { cr.err = 'ต้องมีอย่างน้อย 1 วิชา เพิ่มวิชาใหม่ก่อนแล้วค่อยลบ'; return; }
  if (!confirm(going.length ? `ลบ ${code}? คลาสที่จองไว้ ${going.length} ครั้งจะถูกยกเลิก` : `ลบ ${code} ออกจากรายวิชาของคุณ?`)) return;
  // cancel first, while the course is still on the list
  try { for (const x of going) { if (firebaseEnabled) await cancelBooking(x); else x.status = 'cancelled'; } } catch (e) { cr.err = e.message; return; }
  if (await saveCourses(prof.value.subjects.filter((_, j) => j !== i))) toast(`ลบ ${code} แล้ว${going.length ? ` · ยกเลิก ${going.length} คลาส` : ''}`);
}

function logout() { signOut(); router.push('/'); }
const edit = ref(null);

// one tab at a time so the dashboard isn't one long page; alerts above the tabs stay visible
// the open tab lives in ?tab= so other pages can link straight to it and reload keeps it
const route = useRoute();
const tab = computed({ get: () => tabs.value.some(t => t.k === route.query.tab) ? route.query.tab : 'pass', set: k => router.replace({ query: k === 'pass' ? {} : { tab: k } }) });
const tabs = computed(() => [
  { k: 'pass', label: 'บัตรและ QR' },
  { k: 'history', label: 'ประวัติ' },
  ...(canRequestBooking(user.value) ? [{ k: 'booking', label: 'การจองสอน' }] : []),
  { k: 'account', label: 'บัญชี' },
]);
</script>

<template>
  <main>
    <section class="page-head">
      <div class="wrap">
        <span class="eyebrow">{{ ins ? 'RSU member · แดชบอร์ดคน RSU' : 'Member · แดชบอร์ดสมาชิกทั่วไป' }}</span>
        <h1>สวัสดี, <em>{{ user.name }}</em></h1>
        <div class="row">
          <span class="badge" :class="ins ? 'in' : 'out'">{{ TYPE_LABEL[user.type] }}</span>
          <span class="badge" :class="ins ? 'in' : 'out'">{{ ins ? 'ราคา RSU 50%' : 'ราคาเต็ม' }}</span>
        </div>
      </div>
    </section>

    <section class="band tight tinted">
      <div class="wrap" style="display:grid;gap:1.5rem">
        <div style="display:grid;gap:0.625rem">
          <div v-if="cloud.error" class="notice warn" role="alert">{{ cloud.error }}</div>
          <div v-if="st.state === 'soon'" class="notice pink"><span>สมาชิกรายเดือนเหลืออีก <b>{{ st.left }} วัน</b> (หมดอายุ {{ fmtDate(st.p.until) }})</span><span class="hint">ต่ออายุได้ด้วยเงินสดที่เคาน์เตอร์</span></div>
          <div v-if="st.state === 'expired'" class="notice warn"><span>บัตรหมดอายุแล้วเมื่อ {{ fmtDate(st.p.until) }}</span><span class="hint">ชำระเงินสดที่เคาน์เตอร์เพื่อต่ออายุ</span></div>
          <div v-if="!ins" class="notice"><span>เป็นนักศึกษาหรือบุคลากร RSU? แสดงบัตรนักศึกษา/บุคลากรที่เคาน์เตอร์เพื่อรับสิทธิ์ราคาครึ่งหนึ่ง</span></div>
        </div>

        <div class="tabs" role="tablist" aria-label="แดชบอร์ด">
          <button v-for="t in tabs" :id="`tab-${t.k}`" :key="t.k" role="tab" type="button" :aria-selected="tab === t.k" :aria-controls="`pane-${t.k}`" @click="tab = t.k">{{ t.label }}</button>
        </div>
        <div id="pane-pass" role="tabpanel" aria-labelledby="tab-pass" :hidden="tab !== 'pass'" class="acct">
          <div class="acct-col">
            <div class="panel">
              <template v-if="st.state === 'none'">
                <div class="panel-head"><h2>บัตรของฉัน</h2><span class="badge no">ยังไม่มีบัตร</span></div>
                <p class="empty">ยังไม่มีบัตรที่ใช้งานได้ ติดต่อชำระเงินสดเพื่อเริ่มใช้งานรายวันหรือรายเดือนได้ที่เคาน์เตอร์ศูนย์ฟิตเนส</p>
              </template>
              <template v-else>
                <div class="panel-head">
                  <h2>บัตรของฉัน</h2>
                  <span v-if="st.state === 'expired'" class="badge no">หมดอายุ</span>
                  <span v-else-if="st.state === 'soon'" class="badge warn">ใกล้หมดอายุ</span>
                  <span v-else-if="st.startsLater" class="badge in">เริ่มใช้ได้เร็ว ๆ นี้</span>
                  <span v-else class="badge ok">ใช้งานได้</span>
                </div>
                <div class="pass-main"><span class="eyebrow">{{ st.p.type === 'day' ? 'Day pass' : 'Monthly' }}</span><b>{{ PASS_LABEL[st.p.type] }}</b></div>
                <div class="pass-dates">
                  <template v-if="st.p.type === 'day'"><div><small>ใช้ได้วันที่</small><span>{{ fmtDate(st.p.from) }}</span></div><div><small>ถึงเวลา</small><span>{{ hhmm(CLOSE_MIN) }} น.</span></div></template>
                  <template v-else><div><small>เริ่ม</small><span>{{ fmtDate(st.p.from) }}</span></div><div><small>หมดอายุ</small><span>{{ fmtDate(st.p.until) }} {{ hhmm(CLOSE_MIN) }} น.</span></div></template>
                </div>
                <template v-if="meter">
                  <p class="countdown">เหลือ <b>{{ meter.text }}</b></p>
                  <div class="meter" :class="{ warn: st.state === 'soon' }" role="img" :aria-label="`ใช้ได้อีก ${meter.left} จาก ${meter.total} วัน`"><i :style="{ width: meter.pct + '%' }"></i></div>
                  <p class="hint">วันที่ใช้ได้ {{ meter.left }} จาก {{ meter.total }} วัน · นับถึงเวลาปิด {{ hhmm(CLOSE_MIN) }} น. ของวันหมดอายุ</p>
                </template>
              </template>
            </div>
            <div class="panel">
              <div class="panel-head"><h2>อัตราค่าบริการ (ชำระเงินสดที่เคาน์เตอร์)</h2><span class="hint">{{ ins ? 'ราคา RSU (ครึ่งหนึ่ง)' : 'ราคาบุคคลภายนอก' }}</span></div>
              <div class="buy">
                <div style="border:1px solid var(--line);padding:1rem;display:grid;gap:0.375rem;background:var(--tint)">
                  <small style="font:600 0.75rem/1.3 var(--body);letter-spacing:.1em;text-transform:uppercase;color:var(--muted)">Day pass · รายวัน (เงินสด)</small>
                  <b style="font:800 1.75rem/1 var(--display);color:var(--ink)">{{ baht(price('day', user)) }}</b>
                  <span style="font-size:0.8125rem;color:var(--muted)">ชำระเงินสดที่เคาน์เตอร์ ใช้ได้ 1 วันทำการ</span>
                </div>
                <div style="border:2px solid var(--pink);padding:1rem;display:grid;gap:0.375rem;background:#fff">
                  <small style="font:600 0.75rem/1.3 var(--body);letter-spacing:.1em;text-transform:uppercase;color:var(--pink)">Monthly · รายเดือน (เงินสด)</small>
                  <b style="font:800 1.75rem/1 var(--display);color:var(--pink)">{{ baht(price('monthly', user)) }}</b>
                  <span style="font-size:0.8125rem;color:var(--muted)">{{ monthlyActive ? `ต่ออายุได้ที่เคาน์เตอร์ (หมดอายุ ${fmtDate(st.p.until, { day: 'numeric', month: 'short' })})` : 'ชำระเงินสดที่เคาน์เตอร์ ใช้งานได้ 30 วัน' }}</span>
                </div>
              </div>
              <p class="hint">ศูนย์ฟิตเนสรับชำระด้วยเงินสดที่เคาน์เตอร์เท่านั้น · เจ้าหน้าที่จะบันทึกอัปเดตสถานะและต่ออายุบัตรในระบบให้ทันที</p>
            </div>
          </div>
          <div class="acct-col">
            <div class="panel qr-panel">
              <span class="eyebrow">QR เข้ายิม</span>
              <div class="qr-box" :class="{ dim: !qrValid }" v-html="qrSvg"></div>
              <p class="door" :class="door.cls">{{ door.text }}</p>
              <p class="qr-meta">รหัสใหม่ใน {{ qrLeft }} วินาที · ตัวอย่าง สแกนไม่ได้</p>
              <p class="hint">ให้เจ้าหน้าที่สแกนตอนเข้าและตอนออก QR เปลี่ยนทุก 30 วินาที ใช้ภาพหน้าจอแทนไม่ได้</p>
            </div>
            <div v-if="ins" class="panel">
              <div class="panel-head"><h2>บัตรสมาชิก RSU</h2><span class="badge in">ราคา RSU 50%</span></div>
              <dl class="kv">
                <dt>ชื่อ</dt><dd>{{ user.name }}</dd>
                <dt>สถานะ</dt><dd>{{ TYPE_TH[user.type] }}</dd>
                <dt>{{ user.type === 'rsu_student' ? 'รหัสนักศึกษา' : 'รหัสบุคลากร' }}</dt><dd>{{ user.rsuId || '—' }}</dd>
                <dt>อีเมล</dt><dd>{{ user.email }}</dd>
              </dl>
              <p class="hint">แสดงหน้านี้คู่กับบัตรนักศึกษาหรือบัตรบุคลากรตอนชำระเงินสดที่เคาน์เตอร์ เพื่อรับราคา RSU</p>
            </div>
          </div>
        </div>
        <div id="pane-history" role="tabpanel" aria-labelledby="tab-history" :hidden="tab !== 'history'" class="acct">
          <div class="acct-col">
            <div class="panel">
              <div class="panel-head"><h2>ประวัติการเข้าใช้</h2><span class="hint">{{ visits.length ? `ล่าสุด ${visits.length} ครั้ง` : '' }}</span></div>
              <div class="stats">
                <div class="stat"><small>เดือนนี้</small><b>{{ visitsThisMonth }}</b></div>
                <div class="stat"><small>เฉลี่ย/ครั้ง</small><b>{{ visits.length ? Math.round(visitMins / visits.length) : 0 }}<span class="hint"> นาที</span></b></div>
                <div class="stat"><small>รวม</small><b>{{ (visitMins / 60).toFixed(1) }}<span class="hint"> ชม.</span></b></div>
              </div>
              <div class="table-scroll" :aria-busy="loading">
                <p v-if="loading" class="empty" role="status">กำลังโหลด…</p>
                <table v-else-if="visits.length" class="list">
                  <thead><tr><th scope="col">วันที่</th><th scope="col">เข้า</th><th scope="col">ออก</th><th scope="col" class="r">เวลา</th></tr></thead>
                  <tbody><tr v-for="x in visits" :key="x.date + x.in"><td>{{ fmtDate(x.date, { weekday: 'short', day: 'numeric', month: 'short' }) }}</td><td>{{ hhmm(x.in) }}</td><td>{{ hhmm(x.out) }}</td><td class="r">{{ x.out - x.in }} นาที</td></tr></tbody>
                </table>
                <p v-else class="empty">ยังไม่มีประวัติการเข้าใช้</p>
              </div>
            </div>
          </div>
          <div class="acct-col">
            <div class="panel">
              <h2>ประวัติการชำระเงิน</h2>
              <div class="table-scroll" :aria-busy="loading">
                <p v-if="loading" class="empty" role="status">กำลังโหลด…</p>
                <table v-else-if="state.payments.length" class="list">
                  <thead><tr><th scope="col">วันที่</th><th scope="col">รายการ</th><th scope="col">ช่องทาง</th><th scope="col" class="r">จำนวน</th></tr></thead>
                  <tbody><tr v-for="(x, i) in state.payments" :key="i"><td>{{ fmtDate(x.date) }}</td><td>{{ x.type === 'day' ? 'รายวัน' : 'รายเดือน' }}</td><td>{{ x.method }} · {{ x.channel }}</td><td class="r">{{ baht(x.amount) }}</td></tr></tbody>
                </table>
                <p v-else class="empty">ยังไม่มีรายการ</p>
              </div>
            </div>
          </div>
        </div>
        <div id="pane-booking" role="tabpanel" aria-labelledby="tab-booking" :hidden="tab !== 'booking'" v-if="canRequestBooking(user)" style="max-width:44rem">
          <div class="panel">
              <template v-if="!prof">
                <h2>จองพื้นที่สำหรับสอน</h2>
                <p class="hint">สำหรับอาจารย์ที่ใช้ศูนย์ฟิตเนสสอนรายวิชา ผู้ใช้ทั่วไปไม่ต้องจอง</p>
                <button class="btn btn-line" type="button" @click="rq.err = ''; req.showModal()">เปิดสิทธิ์จองเวลา</button>
              </template>
              <template v-else-if="prof.status === 'active'">
                <div class="panel-head"><h2>จองพื้นที่สำหรับสอน</h2><span class="badge ok">อนุมัติแล้ว</span></div>
                <p class="hint">อาจารย์ · {{ prof.faculty }}</p>
                <RouterLink class="btn btn-pink" to="/booking">จองเวลา / การจองของฉัน</RouterLink>
                <div class="courses">
                  <h3>รายวิชาของฉัน <span class="hint">({{ prof.subjects.length }}/10)</span></h3>
                  <ul>
                    <li v-for="(c, i) in prof.subjects" :key="c">
                      <form v-if="cr.editing === i" class="row" novalidate @submit.prevent="rename(i)">
                        <input v-model="cr.text" :aria-label="`รหัสวิชาใหม่แทน ${c}`" maxlength="20">
                        <button class="btn btn-pink btn-sm" type="submit" :disabled="cr.busy">บันทึก</button>
                        <button class="btn btn-ghost btn-sm" type="button" @click="cr.editing = -1">ยกเลิก</button>
                      </form>
                      <template v-else>
                        <b>{{ c }}</b>
                        <span class="row" style="gap:.375rem">
                          <button class="btn btn-ghost btn-sm" type="button" :aria-label="`แก้ไข ${c}`" :disabled="cr.busy" @click="startRename(i)">แก้ไข</button>
                          <button class="btn btn-ghost btn-sm" type="button" :aria-label="`ลบ ${c}`" :disabled="cr.busy" @click="removeCourse(i)">ลบ</button>
                        </span>
                      </template>
                    </li>
                  </ul>
                  <form class="row" novalidate @submit.prevent="addCourse">
                    <input v-model="cr.add" aria-label="รหัสวิชาใหม่" placeholder="เช่น EXS 210" maxlength="20">
                    <button class="btn btn-line btn-sm" type="submit" :disabled="cr.busy || prof.subjects.length >= 10">เพิ่มวิชา</button>
                  </form>
                  <p v-if="cr.err" class="error" role="alert">{{ cr.err }}</p>
                  <p class="hint">เปลี่ยนรหัสวิชา: คลาสที่จองไว้เปลี่ยนตาม · ลบวิชา: คลาสที่จะถึงของวิชานั้นถูกยกเลิก</p>
                </div>
              </template>
              <template v-else-if="prof.status === 'suspended'">
                <div class="panel-head"><h2>จองพื้นที่สำหรับสอน</h2><span class="badge no">ระงับอยู่</span></div>
                <p class="hint">อาจารย์ · {{ prof.faculty }} · {{ prof.subjects.join(', ') }}</p>
                <div class="notice warn">สิทธิ์จองถูกระงับชั่วคราว ติดต่อเจ้าหน้าที่ศูนย์ฟิตเนส</div>
              </template>
              <template v-else>
                <div class="panel-head"><h2>จองพื้นที่สำหรับสอน</h2><span class="badge warn">รออนุมัติ</span></div>
                <p class="hint">อาจารย์ · {{ prof.faculty }} · {{ prof.subjects.join(', ') }}</p>
                <div class="notice warn">เจ้าหน้าที่กำลังตรวจสอบสิทธิ์ จะแจ้งทางอีเมลเมื่ออนุมัติ</div>
              </template>
            </div>
        </div>
        <div id="pane-account" role="tabpanel" aria-labelledby="tab-account" :hidden="tab !== 'account'" style="max-width:44rem">
          <div class="panel">
              <h2>ข้อมูลบัญชี</h2>
              <dl class="kv">
                <dt>ชื่อ</dt><dd>{{ user.name }}</dd>
                <dt>เบอร์โทร</dt><dd>{{ user.phone || '—' }}</dd>
                <dt>อีเมล</dt><dd>{{ user.email }}</dd>
                <dt>ประเภท</dt><dd>{{ TYPE_TH[user.type] }}</dd>
                <dt>ยืนยันโดย</dt><dd>{{ user.via === 'google' ? 'Google' : 'ลิงก์ในอีเมล' }}</dd>
              </dl>
              <div class="row">
                <button class="btn btn-line" type="button" @click="edit.open(user)">แก้ไขข้อมูล</button>
                <button class="btn btn-ghost" type="button" @click="logout">ออกจากระบบ</button>
              </div>
            </div>
        </div>
      </div>
    </section>

    <MemberEditDialog ref="edit" />

    <dialog ref="req" aria-labelledby="req-title">
      <form class="dlg" novalidate @submit.prevent="sendRequest">
        <div><span class="eyebrow">Booking access · อาจารย์</span><h2 id="req-title">เปิดสิทธิ์จองเวลา</h2></div>
        <div class="row2"><div class="field"><label for="rq-fac">คณะ</label><input id="rq-fac" v-model="rq.fac" maxlength="100"></div><div class="field"><label for="rq-subj">รหัสวิชา</label><input id="rq-subj" v-model="rq.subj" placeholder="EXS 201, EXS 305"></div></div>
        <p v-if="rq.err" class="error" role="alert">{{ rq.err }}</p>
        <button class="btn btn-pink btn-block" type="submit" :disabled="rq.busy" :aria-busy="rq.busy">{{ rq.busy ? 'กำลังบันทึก…' : 'เปิดสิทธิ์' }}</button>
        <button class="btn btn-ghost btn-block" type="button" @click="req.close()">ยกเลิก</button>
      </form>
    </dialog>
  </main>
</template>
