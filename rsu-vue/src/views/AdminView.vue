<script setup>
import { ref, reactive, computed, nextTick, onMounted, onUnmounted, watch } from 'vue';
import { firebaseEnabled } from '../lib/firebase.js';
import { cloud, watchMembers, setProfessorStatus, watchRoles, setRole, removeRole } from '../lib/cloud.js';
import { allUsers, saveUser, toast, initials, store, baht, FULL_PRICE } from '../lib/app.js';
import { site, saveSettings, SOCIAL } from '../lib/content.js';
import StaffNav from '../components/StaffNav.vue';

// Staff-only (route guard + Firestore rules). Demo: open to anyone, works on the browser's demo accounts.
const version = ref(0);                                   // demo: bumped after a change so the list re-reads storage
const cloudMembers = ref(null), loadErr = ref('');
let stop = null;
onMounted(async () => { if (firebaseEnabled) stop = await watchMembers(list => { cloudMembers.value = list; }, m => { loadErr.value = m; }); });
onUnmounted(() => { stop?.(); stopRoles?.(); });

const loading = computed(() => firebaseEnabled && !cloudMembers.value);
const members = computed(() => firebaseEnabled ? cloudMembers.value ?? [] : (version.value, Object.values(allUsers())));
const professors = computed(() => members.value.filter(m => m.booker?.kind === 'professor' && m.type === 'rsu_staff'));
const GROUPS = [
  { status: 'pending', title: 'รออนุมัติ (คำขอเก่า)', empty: 'ไม่มีคำขอที่รออนุมัติ' },   // from before access became automatic
  { status: 'active', title: 'จองได้', empty: 'ยังไม่มีอาจารย์ที่เปิดสิทธิ์จอง' },
  { status: 'suspended', title: 'ระงับอยู่', empty: 'ไม่มีบัญชีที่ถูกระงับ' },
];
const byStatus = s => professors.value.filter(m => m.booker.status === s).sort((a, b) => a.name.localeCompare(b.name, 'th'));

// Each action: what it sets, its button label, whether it needs a confirm, and the message afterwards.
const ACTIONS = {
  approve: { to: 'active', label: 'อนุมัติ', done: 'อนุมัติแล้ว จองได้ทันที' },
  reject: { to: null, label: 'ปฏิเสธ', confirm: 'ปฏิเสธคำขอของ', done: 'ปฏิเสธคำขอแล้ว (ขอใหม่ได้)' },
  suspend: { to: 'suspended', label: 'ระงับ', confirm: 'ระงับสิทธิ์จองของ', done: 'ระงับสิทธิ์จองแล้ว' },
  restore: { to: 'active', label: 'เปิดใช้อีกครั้ง', done: 'เปิดสิทธิ์จองอีกครั้งแล้ว' },
};
const ROW_ACTIONS = { pending: ['approve', 'reject'], active: ['suspend'], suspended: ['restore'] };

/* ---------- roles by email (admins only) ---------- */
const ROLE_TH = { admin: 'ผู้ดูแลระบบ', staff: 'เจ้าหน้าที่' };
const EMAIL_RE = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;
const isAdmin = computed(() => !firebaseEnabled || cloud.role === 'admin');      // demo: no sign-in, so the panel is open
const myEmail = computed(() => firebaseEnabled ? cloud.user?.email : null);
const cloudRoles = ref(null), demoRoles = ref(store.get('rsu-roles') || {});
let stopRoles = null;
watch(isAdmin, async on => {                                                       // start listening once you're an admin
  stopRoles?.(); stopRoles = null;
  if (on && firebaseEnabled) stopRoles = await watchRoles(list => { cloudRoles.value = list; }, m => { loadErr.value = m; });
}, { immediate: true });
const roles = computed(() => (firebaseEnabled ? cloudRoles.value ?? [] : Object.entries(demoRoles.value).map(([email, r]) => ({ email, ...r })))
  .sort((a, b) => (a.role === 'admin' ? 0 : 1) - (b.role === 'admin' ? 0 : 1) || a.email.localeCompare(b.email)));
const nameOf = email => members.value.find(m => m.email === email)?.name;

const rf = reactive({ email: '', role: 'staff', err: '', busy: false });
const roleInput = ref(null);
async function saveRole(email, role) {
  if (firebaseEnabled) await setRole(email, role);
  else { demoRoles.value = { ...demoRoles.value, [email]: { role, addedBy: 'demo', addedAt: new Date().toISOString() } }; store.set('rsu-roles', demoRoles.value); }
}
async function addRole() {
  const email = rf.email.trim().toLowerCase();
  if (!EMAIL_RE.test(email)) { rf.err = 'กรอกอีเมลให้ถูกต้อง'; return; }
  if (email === myEmail.value) { rf.err = 'เปลี่ยนสิทธิ์ของตัวเองไม่ได้ ให้ผู้ดูแลระบบคนอื่นทำแทน'; return; }
  rf.busy = true; rf.err = '';
  const typed = rf.email, role = rf.role;
  try {
    const had = roles.value.find(r => r.email === email);
    await saveRole(email, role);
    toast(`${email}: ${had ? 'เปลี่ยนเป็น' : 'เพิ่มเป็น'}${ROLE_TH[role]}แล้ว`);
    if (rf.email === typed) rf.email = '';   // don't wipe an address typed while this one was saving
    roleInput.value?.focus();
  } catch (e) { rf.err = e.message; } finally { rf.busy = false; }
}
async function changeRole(r, role) {
  try { await saveRole(r.email, role); toast(`${r.email}: เปลี่ยนเป็น${ROLE_TH[role]}แล้ว`); } catch (e) { toast(e.message); }
}
async function dropRole(r) {
  if (!confirm(`ลบสิทธิ์${ROLE_TH[r.role]}ของ ${r.email}? (บัญชีสมาชิกยังอยู่)`)) return;
  try {
    if (firebaseEnabled) await removeRole(r.email);
    else { const { [r.email]: _, ...rest } = demoRoles.value; demoRoles.value = rest; store.set('rsu-roles', rest); }
    toast(`ลบสิทธิ์ของ ${r.email} แล้ว`); roleInput.value?.focus();
  } catch (e) { toast(e.message); }
}

/* ---------- prices and social links (admins only) ---------- */
const sf = reactive({ day: 0, monthly: 0, facebook: '', instagram: '', tiktok: '', line: '', err: '', busy: false });
watch(() => site.settingsLoaded, on => { if (on) Object.assign(sf, { day: FULL_PRICE.day, monthly: FULL_PRICE.monthly, ...site.social }); }, { immediate: true });
const okPrice = n => Number.isInteger(n) && n > 0 && n <= 100000 && n % 2 === 0;   // same check as firestore.rules
async function saveSite() {
  const day = Number(sf.day), monthly = Number(sf.monthly);
  if (!okPrice(day) || !okPrice(monthly)) { sf.err = 'ราคาต้องเป็นจำนวนเต็มบาท และเป็นเลขคู่ (ราคา RSU ครึ่งหนึ่งจะได้เป็นจำนวนเต็ม)'; return; }
  const links = Object.fromEntries(SOCIAL.map(([k]) => [k, sf[k].trim()]));
  const bad = SOCIAL.find(([k]) => links[k] && !/^https:\/\/\S+$/.test(links[k]));
  if (bad) { sf.err = `ลิงก์ ${bad[1]} ต้องขึ้นต้นด้วย https://`; return; }
  sf.busy = true; sf.err = '';
  try {
    if (firebaseEnabled) await saveSettings({ day, monthly, ...links });
    else { Object.assign(FULL_PRICE, { day, monthly }); site.social = links; }
    toast('บันทึกราคาและลิงก์แล้ว');
  } catch (e) { sf.err = e.message; } finally { sf.busy = false; }
}

const busy = ref(null), headings = ref([]);
async function act(m, key, groupIndex) {
  const a = ACTIONS[key];
  if (a.confirm && !confirm(`${a.confirm} ${m.name}?`)) return;
  busy.value = m.email;
  try {
    if (firebaseEnabled) await setProfessorStatus(m.uid, a.to);
    else { saveUser({ ...m, booker: a.to === null ? null : { ...m.booker, status: a.to } }); version.value++; }
    toast(`${m.name}: ${a.done}`);
    await nextTick(); headings.value[groupIndex]?.focus();   // the row moved to another list; keep keyboard focus nearby
  } catch (e) { toast(e.message); } finally { busy.value = null; }
}
</script>

<template>
  <main>
    <section class="page-head">
      <div class="wrap">
        <span class="eyebrow">Staff · เจ้าหน้าที่</span>
        <h1>Staff <em>admin.</em></h1>
        <p class="lead">จัดการสิทธิ์เจ้าหน้าที่ด้วยอีเมล และสิทธิ์จองของอาจารย์ (อาจารย์ RSU เปิดสิทธิ์จองได้เองทันที ระงับบัญชีที่ไม่ใช่อาจารย์ได้ที่นี่)</p>
      </div>
    </section>

    <section class="band tight tinted">
      <div class="wrap" style="display:grid;gap:1.5rem">
        <StaffNav />
        <div v-if="loadErr" class="notice warn" role="alert">{{ loadErr }}</div>
        <p v-if="loading" class="panel empty" role="status">กำลังโหลดรายชื่อ…</p>

        <template v-else>
          <div v-if="isAdmin" class="panel">
            <div class="panel-head"><h2>ผู้ดูแลระบบและเจ้าหน้าที่</h2><span class="badge in">{{ roles.length }}</span></div>
            <p class="hint">เพิ่มสิทธิ์ด้วยอีเมลที่ใช้เข้าสู่ระบบ (บัญชี Google) เพิ่มได้ก่อนที่เขาจะสมัคร · เจ้าหน้าที่: หน้าเคาน์เตอร์และสิทธิ์อาจารย์ · ผู้ดูแลระบบ: ทุกอย่าง รวมถึงจัดการสิทธิ์ในส่วนนี้</p>
            <form class="role-form" novalidate @submit.prevent="addRole">
              <div class="field"><label for="r-email">อีเมล</label><input id="r-email" ref="roleInput" v-model="rf.email" type="email" autocomplete="off" placeholder="name@rsu.ac.th" maxlength="120"></div>
              <div class="field"><label for="r-role">สิทธิ์</label><select id="r-role" v-model="rf.role"><option value="staff">เจ้าหน้าที่</option><option value="admin">ผู้ดูแลระบบ</option></select></div>
              <button class="btn btn-pink" type="submit" :disabled="rf.busy" :aria-busy="rf.busy">{{ rf.busy ? 'กำลังบันทึก…' : 'เพิ่ม / เปลี่ยนสิทธิ์' }}</button>
            </form>
            <p v-if="rf.err" class="error" role="alert">{{ rf.err }}</p>
            <ul v-if="roles.length" class="appr">
              <li v-for="r in roles" :key="r.email">
                <i aria-hidden="true">{{ r.email.charAt(0).toUpperCase() }}</i>
                <div>
                  <b>{{ r.email }} <span v-if="r.email === myEmail" class="badge in">คุณ</span></b>
                  <span class="hint">{{ nameOf(r.email) || 'ยังไม่ได้สมัครสมาชิก' }}{{ r.addedBy && r.addedBy !== 'demo' ? ' · เพิ่มโดย ' + r.addedBy : '' }}</span>
                </div>
                <div class="appr-actions">
                  <select :value="r.role" :disabled="r.email === myEmail" :aria-label="`สิทธิ์ของ ${r.email}`" @change="changeRole(r, $event.target.value)">
                    <option value="staff">เจ้าหน้าที่</option><option value="admin">ผู้ดูแลระบบ</option>
                  </select>
                  <button type="button" class="btn btn-ghost btn-sm" :disabled="r.email === myEmail" :aria-label="`ลบสิทธิ์ ${r.email}`" @click="dropRole(r)">ลบสิทธิ์</button>
                </div>
              </li>
            </ul>
            <p v-else class="empty">ยังไม่มีผู้ดูแลระบบหรือเจ้าหน้าที่</p>
          </div>

          <form v-if="isAdmin" class="panel" novalidate @submit.prevent="saveSite">
            <div class="panel-head"><h2>ราคาและลิงก์โซเชียล</h2><span class="hint">ขึ้นหน้าเว็บทันทีหลังบันทึก</span></div>
            <div class="row2">
              <div class="field"><label for="s-day">รายวัน ราคาเต็ม (บาท)</label><input id="s-day" v-model.number="sf.day" type="number" min="2" step="2" inputmode="numeric"><span class="hint">คน RSU จ่าย {{ okPrice(Number(sf.day)) ? baht(sf.day / 2) : '—' }}</span></div>
              <div class="field"><label for="s-mon">รายเดือน ราคาเต็ม (บาท)</label><input id="s-mon" v-model.number="sf.monthly" type="number" min="2" step="2" inputmode="numeric"><span class="hint">คน RSU จ่าย {{ okPrice(Number(sf.monthly)) ? baht(sf.monthly / 2) : '—' }}</span></div>
            </div>
            <p class="hint">ราคาใหม่ใช้กับการรับเงินครั้งถัดไป รายการที่บันทึกไปแล้วไม่เปลี่ยน</p>
            <div class="row2">
              <div v-for="[k, label] in SOCIAL" :key="k" class="field"><label :for="`s-${k}`">{{ label }}</label><input :id="`s-${k}`" v-model="sf[k]" type="url" placeholder="https://" maxlength="300"></div>
            </div>
            <p class="hint">เว้นว่างไว้ถ้ายังไม่มี ลิงก์ที่ว่างจะไม่แสดงที่ท้ายเว็บ</p>
            <p v-if="sf.err" class="error" role="alert">{{ sf.err }}</p>
            <button class="btn btn-pink" type="submit" style="justify-self:start" :disabled="sf.busy || !site.settingsLoaded" :aria-busy="sf.busy">{{ sf.busy ? 'กำลังบันทึก…' : 'บันทึกราคาและลิงก์' }}</button>
          </form>

          <div v-for="(g, gi) in GROUPS" v-show="g.status !== 'pending' || byStatus('pending').length" :key="g.status" class="panel">
            <div class="panel-head">
              <h2 :ref="el => { headings[gi] = el; }" tabindex="-1">{{ g.title }}</h2>
              <span class="badge" :class="{ pending: 'warn', active: 'ok', suspended: 'no' }[g.status]">{{ byStatus(g.status).length }}</span>
            </div>
            <ul v-if="byStatus(g.status).length" class="appr">
              <li v-for="m in byStatus(g.status)" :key="m.email">
                <i aria-hidden="true">{{ initials(m.name) }}</i>
                <div>
                  <b>{{ m.name }}</b>
                  <span class="hint">{{ m.email }} · รหัส {{ m.rsuId || '—' }}</span>
                  <span class="hint">{{ m.booker.faculty }} · {{ m.booker.subjects.join(', ') }}</span>
                </div>
                <div class="appr-actions">
                  <button v-for="k in ROW_ACTIONS[g.status]" :key="k" type="button" class="btn btn-sm" :class="k === 'approve' || k === 'restore' ? 'btn-pink' : 'btn-ghost'"
                    :disabled="busy === m.email" :aria-label="`${ACTIONS[k].label} ${m.name}`" @click="act(m, k, gi)">{{ ACTIONS[k].label }}</button>
                </div>
              </li>
            </ul>
            <p v-else class="empty">{{ g.empty }}</p>
          </div>
        </template>
      </div>
    </section>
  </main>
</template>
