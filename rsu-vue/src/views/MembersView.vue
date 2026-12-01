<script setup>
import { ref, computed, onMounted, onUnmounted } from 'vue';
import { firebaseEnabled } from '../lib/firebase.js';
import { watchMembers } from '../lib/cloud.js';
import { allUsers, getState, passStatus, isInsider, fmtDate, TYPE_TH } from '../lib/app.js';
import StaffNav from '../components/StaffNav.vue';
import MemberEditDialog from '../components/MemberEditDialog.vue';

// Staff-only (route guard + Firestore rules). Demo: the browser's demo accounts.
const cloudMembers = ref(null), loadErr = ref(''), version = ref(0);
let stop = null;
onMounted(async () => { if (firebaseEnabled) stop = await watchMembers(list => { cloudMembers.value = list; }, m => { loadErr.value = m; }); });
onUnmounted(() => stop?.());
const loading = computed(() => firebaseEnabled && !cloudMembers.value);

// 'starts later' counts as active; 'soon' = monthly with 3 days or fewer left
const STATUS = { active: ['ใช้งานได้', 'ok'], soon: ['ใกล้หมดอายุ', 'warn'], expired: ['หมดอายุ', 'no'], none: ['ไม่มีบัตร', ''] };
const rows = computed(() => (firebaseEnabled ? cloudMembers.value ?? [] : (version.value, Object.values(allUsers())))
  .map(m => ({ m, st: passStatus(firebaseEnabled ? { pass: m.pass ?? null } : getState(m)) }))
  .sort((a, b) => a.m.name.localeCompare(b.m.name, 'th')));
const counts = computed(() => Object.fromEntries(Object.keys(STATUS).map(k => [k, rows.value.filter(r => r.st.state === k).length])));

const q = ref(''), show = ref('all');
const shown = computed(() => {
  const t = q.value.trim().toLowerCase();
  return rows.value.filter(({ m, st }) => (show.value === 'all' || st.state === show.value)
    && (!t || m.name.toLowerCase().includes(t) || m.email.includes(t) || (m.rsuId || '').toLowerCase().includes(t) || (m.phone || '').includes(t)));
});
const edit = ref(null);
</script>

<template>
  <main>
    <section class="page-head">
      <div class="wrap">
        <span class="eyebrow">Staff · เจ้าหน้าที่</span>
        <h1>Members <em>list.</em></h1>
        <p class="lead">สมาชิกทั้งหมด สถานะบัตร และวันหมดอายุ แก้ไขชื่อ เบอร์โทร และรหัส RSU ได้</p>
      </div>
    </section>

    <section class="band tight tinted">
      <div class="wrap" style="display:grid;gap:1.5rem">
        <StaffNav />
        <div v-if="loadErr" class="notice warn" role="alert">{{ loadErr }}</div>
        <div class="panel">
          <div class="panel-head"><h2>สมาชิก</h2><span class="badge in">{{ rows.length }}</span></div>
          <div class="row2">
            <div class="field"><label for="m-q">ค้นหา</label><input id="m-q" v-model="q" type="search" autocomplete="off" placeholder="ชื่อ อีเมล รหัส หรือเบอร์โทร"></div>
            <div class="field">
              <label for="m-show">สถานะบัตร</label>
              <select id="m-show" v-model="show">
                <option value="all">ทั้งหมด ({{ rows.length }})</option>
                <option v-for="(s, k) in STATUS" :key="k" :value="k">{{ s[0] }} ({{ counts[k] }})</option>
              </select>
            </div>
          </div>
          <div class="table-scroll" :aria-busy="loading">
            <p v-if="loading" class="empty" role="status">กำลังโหลดรายชื่อ…</p>
            <table v-else-if="shown.length" class="list">
              <thead><tr><th scope="col">สมาชิก</th><th scope="col">ประเภท</th><th scope="col">บัตร</th><th scope="col">หมดอายุ</th><th scope="col"><span class="hint">แก้ไข</span></th></tr></thead>
              <tbody>
                <tr v-for="{ m, st } in shown" :key="m.email">
                  <td><b>{{ m.name }}</b><br><span class="hint">{{ m.email }}{{ m.phone ? ' · ' + m.phone : '' }}</span></td>
                  <td>{{ TYPE_TH[m.type] }}<template v-if="isInsider(m)"><br><span class="hint">{{ m.rsuId || '—' }}</span></template></td>
                  <td><span class="badge" :class="STATUS[st.state][1]">{{ STATUS[st.state][0] }}</span><template v-if="st.p"><br><span class="hint">{{ st.p.type === 'day' ? 'รายวัน' : 'รายเดือน' }}</span></template></td>
                  <td>{{ st.p ? fmtDate(st.p.until) : '—' }}</td>
                  <td><button class="btn btn-ghost btn-sm" type="button" :aria-label="`แก้ไข ${m.name}`" @click="edit.open(m)">แก้ไข</button></td>
                </tr>
              </tbody>
            </table>
            <p v-else class="empty">ไม่พบสมาชิก</p>
          </div>
        </div>
      </div>
    </section>
    <MemberEditDialog ref="edit" @saved="version++" />
  </main>
</template>
