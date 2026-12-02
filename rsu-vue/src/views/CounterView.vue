<script setup>
import { ref, computed, nextTick, onMounted, onUnmounted, watch } from 'vue';
import { firebaseEnabled } from '../lib/firebase.js';
import { watchMembers, watchPayments, recordPayment, undoPayment } from '../lib/cloud.js';
import { site } from '../lib/content.js';
import StaffNav from '../components/StaffNav.vue';
import { allUsers, getState, saveState, passStatus, passAfterPayment, price, isInsider, initials, baht, fmtDate, bkkNow, toast, csvRow, download, TYPE_TH } from '../lib/app.js';

// Demo: no staff login. With Firebase the route is staff-only (uids in /staff) and the rules enforce it too.
const today = bkkNow().date;
// With Firebase: live member list and today's payments from Firestore.
const cloudMembers = ref(null), cloudPays = ref([]), loadErr = ref(''), busy = ref(false);
const stops = [];
const err = m => { loadErr.value = m; };
onMounted(async () => {
  if (!firebaseEnabled) return;
  stops.push(await watchMembers(list => { cloudMembers.value = list; }, err), await watchPayments(today, today, list => { cloudPays.value = list; }, err));
});
onUnmounted(() => { stops.forEach(stop => stop()); stopMonth?.(); });
const loadingMembers = computed(() => firebaseEnabled && !cloudMembers.value);
const version = ref(0);                     // bumped after every write so the lists re-read storage
const KIND_TH = { day: 'รายวัน', monthly: 'รายเดือน' };

/* 1 · find member */
const q = ref(''), selEmail = ref(null), popOpen = ref(false);   // results float over the page, like the profile card
const searchInput = ref(null), payTitle = ref(null);
const users = computed(() => firebaseEnabled ? cloudMembers.value ?? [] : (version.value, Object.values(allUsers())));
const matches = computed(() => {
  const t = q.value.trim().toLowerCase();
  return t ? users.value.filter(u => u.email.includes(t) || u.name.toLowerCase().includes(t)).slice(0, 8) : [];
});
async function pick(u) { selEmail.value = u.email; kind.value = 'monthly'; q.value = ''; await nextTick(); payTitle.value.focus(); }
async function changeMember() { selEmail.value = null; await nextTick(); searchInput.value.focus(); }

/* 2 · take payment */
const member = computed(() => !selEmail.value ? null : firebaseEnabled ? users.value.find(u => u.email === selEmail.value) ?? null : (version.value, allUsers()[selEmail.value]));
const mState = computed(() => !member.value ? null : firebaseEnabled ? { pass: member.value.pass ?? null } : (version.value, getState(member.value)));
const st = computed(() => mState.value && passStatus(mState.value));
const monthlyLive = computed(() => st.value?.p?.type === 'monthly' && st.value.state !== 'expired');
const kind = ref('monthly');
const options = computed(() => member.value ? ['day', 'monthly'].map(k => ({
  k, amount: price(k, member.value), next: passAfterPayment(mState.value.pass, k, today),
  blocked: k === 'day' && monthlyLive.value,       // a live monthly already covers every day
})) : []);
const chosen = computed(() => options.value.find(o => o.k === kind.value));

const last = ref(null);                     // the payment just recorded, for undo
async function record() {
  const m = member.value, o = chosen.value;
  if (!m || !o || o.blocked || busy.value) return;
  if (!site.settingsLoaded) { toast('กำลังโหลดราคาล่าสุด ลองอีกครั้ง'); return; }
  const payment = { date: today, type: o.k, amount: o.amount, method: 'เงินสด', channel: 'เคาน์เตอร์' };
  if (firebaseEnabled) {
    // payment row and the member's new pass are written together
    busy.value = true;
    try {
      const id = await recordPayment(m, payment, o.next);
      last.value = { uid: m.uid, name: m.name, prevPass: m.pass ?? null, payment, id };
      toast(`บันทึกรับเงินสด ${baht(o.amount)} · ${m.name}`);
    } catch (e) { toast(e.message); } finally { busy.value = false; }
    return;
  }
  const s = getState(m);
  last.value = { email: m.email, name: m.name, prevPass: s.pass, payment };
  s.pass = o.next; s.payments.unshift(payment);
  saveState(m, s); version.value++;
  toast(`บันทึกรับเงินสด ${baht(o.amount)} · ${m.name}`);
}
async function undo() {
  const l = last.value;
  if (firebaseEnabled) {
    busy.value = true;
    try { await undoPayment(l.uid, l.id, l.prevPass); last.value = null; toast(`ยกเลิกรายการ ${baht(l.payment.amount)} · ${l.name} แล้ว`); }
    catch (e) { toast(e.message); } finally { busy.value = false; }
    return;
  }
  const m = allUsers()[l.email], s = getState(m);
  if (JSON.stringify(s.payments[0]) === JSON.stringify(l.payment)) s.payments.shift();
  s.pass = l.prevPass;
  saveState(m, s); version.value++; last.value = null;
  toast(`ยกเลิกรายการ ${baht(l.payment.amount)} · ${l.name} แล้ว`);
}

/* today at this counter */
const todays = computed(() => firebaseEnabled ? cloudPays.value : (version.value, users.value.flatMap(u =>
  getState(u).payments.filter(p => p.date === today && p.channel === 'เคาน์เตอร์').map(p => ({ ...p, name: u.name, email: u.email })))));
const todayTotal = computed(() => todays.value.reduce((a, p) => a + p.amount, 0));
/* payment history by month, with CSV export for accounting */
const month = ref(today.slice(0, 7)), cloudMonth = ref(null);
let stopMonth = null;
watch(month, async ym => {
  if (!/^\d{4}-\d{2}$/.test(ym)) { month.value = today.slice(0, 7); return; }   // the month box was cleared
  if (!firebaseEnabled) return;
  stopMonth?.(); stopMonth = null; cloudMonth.value = null;
  const stop = await watchPayments(ym + '-01', ym + '-31', list => { if (month.value === ym) cloudMonth.value = list; }, err);
  if (month.value === ym) stopMonth = stop; else stop();   // the month changed while connecting
}, { immediate: true });
const monthLoading = computed(() => firebaseEnabled && !cloudMonth.value);
const monthPays = computed(() => firebaseEnabled ? cloudMonth.value ?? [] : (version.value, users.value.flatMap(u =>
  getState(u).payments.filter(p => p.date.startsWith(month.value)).map(p => ({ ...p, name: u.name, email: u.email }))).sort((a, b) => b.date.localeCompare(a.date))));
const sum = list => list.reduce((a, p) => a + p.amount, 0);
const monthTotals = computed(() => ({ all: sum(monthPays.value), day: sum(monthPays.value.filter(p => p.type === 'day')), monthly: sum(monthPays.value.filter(p => p.type === 'monthly')) }));
function exportCsv() {
  const lines = [['วันที่', 'สมาชิก', 'รายการ', 'จำนวน (บาท)', 'ช่องทาง'], ...monthPays.value.map(p => [p.date, p.name, KIND_TH[p.type], p.amount, `${p.method} · ${p.channel}`])];
  download(`rsu-fitness-payments-${month.value}.csv`, '\ufeff' + lines.map(csvRow).join('\r\n'));   // BOM so Excel shows Thai
}
const passText = p => p.type === 'day' ? `รายวัน · ${fmtDate(p.from, { weekday: 'short', day: 'numeric', month: 'short' })}` : `รายเดือน · ${fmtDate(p.from)} – ${fmtDate(p.until)}`;
</script>

<template>
  <main>
    <section class="page-head">
      <div class="wrap">
        <span class="eyebrow">Staff · เจ้าหน้าที่</span>
        <h1>Counter <em>payments.</em></h1>
        <p class="lead">บันทึกการรับเงินสดที่เคาน์เตอร์ บัตรและวันหมดอายุของสมาชิกอัปเดตทันที</p>
      </div>
    </section>

    <section class="band tight tinted">
      <div class="wrap"><StaffNav /></div>
      <div v-if="loadErr" class="wrap"><div class="notice warn" role="alert" style="margin-bottom:1.5rem">{{ loadErr }}</div></div>
      <div class="wrap acct even">
        <div class="acct-col">
          <div class="panel">
            <h2>1 · ค้นหาสมาชิก</h2>
            <template v-if="!member">
              <div class="search" @focusin="popOpen = true" @focusout="e => { if (!e.currentTarget.contains(e.relatedTarget)) popOpen = false; }" @keydown.esc="popOpen = false">
                <div class="field">
                  <label for="c-search">ชื่อหรืออีเมล</label>
                  <input id="c-search" ref="searchInput" v-model="q" type="search" autocomplete="off" placeholder="เช่น somchai หรือ @gmail.com" aria-controls="c-results" :aria-expanded="popOpen && !!q.trim()" @input="popOpen = true">
                </div>
                <div v-if="popOpen && q.trim()" id="c-results" class="search-pop">
                  <div v-if="matches.length" class="chooser">
                    <button v-for="u in matches" :key="u.email" type="button" :class="{ o: !isInsider(u) }" @click="pick(u)">
                      <i>{{ initials(u.name) }}</i><span>{{ u.name }}<small>{{ u.email }} · {{ TYPE_TH[u.type] }}</small></span>
                    </button>
                  </div>
                  <p v-else class="empty">ไม่พบสมาชิก "{{ q.trim() }}" · ให้ผู้ใช้สมัครบัญชีก่อน หรือขายบัตรรายวันแบบไม่มีบัญชีตามเดิม</p>
                </div>
              </div>
              <p v-if="loadingMembers" class="hint" role="status">กำลังโหลดรายชื่อสมาชิก…</p>
              <p v-else class="hint">พิมพ์ชื่อหรืออีเมลของสมาชิก</p>
            </template>
            <template v-else>
              <dl class="kv">
                <dt>ชื่อ</dt><dd>{{ member.name }}</dd>
                <dt>อีเมล</dt><dd>{{ member.email }}</dd>
                <dt>ประเภท</dt><dd>{{ TYPE_TH[member.type] }} <span class="badge" :class="isInsider(member) ? 'in' : 'out'">{{ isInsider(member) ? 'ราคา RSU 50%' : 'ราคาเต็ม' }}</span></dd>
                <dt>บัตรตอนนี้</dt>
                <dd>
                  <template v-if="st.state === 'none'">ยังไม่มีบัตร</template>
                  <template v-else>{{ passText(st.p) }} <span v-if="st.state === 'expired'" class="badge no">หมดอายุ</span><span v-else-if="st.state === 'soon'" class="badge warn">ใกล้หมดอายุ</span><span v-else class="badge ok">ใช้งานได้</span></template>
                </dd>
              </dl>
              <button class="btn btn-ghost btn-sm" type="button" @click="changeMember">เปลี่ยนสมาชิก</button>
            </template>
          </div>

          <form v-if="member" class="panel" novalidate @submit.prevent="record">
            <h2 ref="payTitle" tabindex="-1">2 · รับชำระเงินสด</h2>
            <div v-if="isInsider(member)" class="notice"><span>ตรวจบัตรนักศึกษาหรือบัตรบุคลากรก่อนคิดราคา RSU</span></div>
            <fieldset>
              <legend class="eyebrow" style="margin-bottom:0.875rem">รายการ</legend>
              <label v-for="o in options" :key="o.k" class="check">
                <input v-model="kind" type="radio" name="kind" :value="o.k" :disabled="o.blocked">
                <span>
                  <b>{{ KIND_TH[o.k] }} · {{ baht(o.amount) }}</b><br>
                  <span class="hint">{{ o.blocked ? 'มีรายเดือนที่ใช้ได้อยู่แล้ว ไม่ต้องซื้อรายวัน' : (o.k === 'monthly' && monthlyLive ? 'ต่ออายุ → ' : '') + passText(o.next) }}</span>
                </span>
              </label>
            </fieldset>
            <button class="btn btn-pink btn-block" type="submit" :disabled="!chosen || chosen.blocked || busy" :aria-busy="busy">{{ busy ? 'กำลังบันทึก…' : `บันทึกรับเงินสด ${chosen ? baht(chosen.amount) : ''}` }}</button>
          </form>
        </div>

        <div class="acct-col">
          <div v-if="last" class="notice pink">
            <span>บันทึกแล้ว: {{ last.name }} · {{ KIND_TH[last.payment.type] }} {{ baht(last.payment.amount) }}</span>
            <button class="btn btn-ghost btn-sm" type="button" :disabled="busy" @click="undo">ยกเลิกรายการนี้</button>
          </div>
          <div class="panel">
            <div class="panel-head"><h2>รายการวันนี้</h2><span class="hint">{{ fmtDate(today, { weekday: 'long', day: 'numeric', month: 'long' }) }}</span></div>
            <div class="stats two" style="grid-template-columns:1fr 1fr">
              <div class="stat"><small>รายการ</small><b>{{ todays.length }}</b></div>
              <div class="stat"><small>เงินสดรวม</small><b>{{ baht(todayTotal) }}</b></div>
            </div>
            <div class="table-scroll">
              <table v-if="todays.length" class="list">
                <thead><tr><th scope="col">สมาชิก</th><th scope="col">รายการ</th><th scope="col" class="r">จำนวน</th></tr></thead>
                <tbody><tr v-for="(p, i) in todays" :key="p.id ?? p.email + i"><td>{{ p.name }}</td><td>{{ KIND_TH[p.type] }}</td><td class="r">{{ baht(p.amount) }}</td></tr></tbody>
              </table>
              <p v-else class="empty">ยังไม่มีการรับเงินวันนี้</p>
            </div>
          </div>
        </div>
      </div>
      <div class="wrap" style="margin-top:1.5rem">
        <div class="panel">
          <div class="panel-head">
            <h2>ประวัติรับเงิน</h2>
            <div class="row">
              <div class="field"><input id="c-month" v-model="month" type="month" aria-label="เดือน" :max="today.slice(0, 7)"></div>
              <button class="btn btn-line btn-sm" type="button" :disabled="!monthPays.length" @click="exportCsv">ดาวน์โหลด CSV</button>
            </div>
          </div>
          <div class="stats">
            <div class="stat"><small>รวมทั้งเดือน · {{ monthPays.length }} รายการ</small><b>{{ baht(monthTotals.all) }}</b></div>
            <div class="stat"><small>รายวัน</small><b>{{ baht(monthTotals.day) }}</b></div>
            <div class="stat"><small>รายเดือน</small><b>{{ baht(monthTotals.monthly) }}</b></div>
          </div>
          <div class="table-scroll" :aria-busy="monthLoading">
            <p v-if="monthLoading" class="empty" role="status">กำลังโหลด…</p>
            <table v-else-if="monthPays.length" class="list">
              <thead><tr><th scope="col">วันที่</th><th scope="col">สมาชิก</th><th scope="col">รายการ</th><th scope="col" class="r">จำนวน</th></tr></thead>
              <tbody><tr v-for="(p, i) in monthPays" :key="p.id ?? p.email + i"><td>{{ fmtDate(p.date, { weekday: 'short', day: 'numeric', month: 'short' }) }}</td><td>{{ p.name }}</td><td>{{ KIND_TH[p.type] }}</td><td class="r">{{ baht(p.amount) }}</td></tr></tbody>
            </table>
            <p v-else class="empty">ไม่มีรายการในเดือนนี้</p>
          </div>
        </div>
      </div>
    </section>
  </main>
</template>
