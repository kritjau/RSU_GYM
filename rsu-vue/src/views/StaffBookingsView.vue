<script setup>
import { ref, computed, watch, onMounted, onUnmounted } from 'vue';
import { firebaseEnabled } from '../lib/firebase.js';
import { watchMembers, watchBookingsOn, SLOT_CAPACITY } from '../lib/cloud.js';
import { CLASS_KIND as KIND, allUsers, getState, bkkNow, addDays, nextOpenDay, fmtDate, hhmm, holidayName, isOpenDay, SLOT_LEN, BOOK_STARTS } from '../lib/app.js';
import StaffNav from '../components/StaffNav.vue';

// Staff-only. Who booked which slot on a day. Demo: bookings of the browser's demo accounts.
const today = bkkNow().date;
const day = ref(nextOpenDay(today));
const loadErr = ref(''), err = m => { loadErr.value = m; };
const cloudMembers = ref(null), cloudBookings = ref(null);
let stopMembers = null, stopDay = null;
onMounted(async () => { if (firebaseEnabled) stopMembers = await watchMembers(list => { cloudMembers.value = list; }, err); });
watch(day, async d => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(d)) { day.value = today; return; }   // the date box was cleared
  if (!firebaseEnabled) return;
  stopDay?.(); stopDay = null; cloudBookings.value = null;
  const stop = await watchBookingsOn(d, list => { if (day.value === d) cloudBookings.value = list; }, err);
  if (day.value === d) stopDay = stop; else stop();   // the day changed while connecting
}, { immediate: true });
onUnmounted(() => { stopMembers?.(); stopDay?.(); });

const loading = computed(() => firebaseEnabled && (!cloudBookings.value || !cloudMembers.value));
const bookings = computed(() => firebaseEnabled
  ? (cloudBookings.value ?? []).map(b => ({ ...b, who: cloudMembers.value?.find(m => m.uid === b.uid) }))
  : Object.values(allUsers()).flatMap(u => getState(u).bookings.filter(b => b.date === day.value).map(b => ({ ...b, who: u }))));
const slots = computed(() => BOOK_STARTS.map(s => {   // 08:00–18:00 starts, mornings included
  const list = bookings.value.filter(b => b.slot === s).sort((a, b) => (a.status === 'cancelled') - (b.status === 'cancelled'));
  return { s, list, booked: list.filter(b => b.status === 'confirmed').reduce((a, b) => a + b.headcount, 0) };
}));
const shift = n => { day.value = addDays(day.value, n); };
</script>

<template>
  <main>
    <section class="page-head">
      <div class="wrap">
        <span class="eyebrow">Staff · เจ้าหน้าที่</span>
        <h1>Class <em>bookings.</em></h1>
        <p class="lead">อาจารย์ที่จองพื้นที่สอนในแต่ละรอบ รอบละไม่เกิน {{ SLOT_CAPACITY }} คน</p>
      </div>
    </section>

    <section class="band tight tinted">
      <div class="wrap" style="display:grid;gap:1.5rem">
        <StaffNav />
        <div v-if="loadErr" class="notice warn" role="alert">{{ loadErr }}</div>
        <div class="panel">
          <div class="panel-head">
            <h2>{{ fmtDate(day, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }) }}</h2>
            <div class="row">
              <button class="btn btn-ghost btn-sm" type="button" aria-label="วันก่อนหน้า" @click="shift(-1)">←</button>
              <div class="field"><input v-model="day" type="date" aria-label="วันที่" required></div>
              <button class="btn btn-ghost btn-sm" type="button" aria-label="วันถัดไป" @click="shift(1)">→</button>
            </div>
          </div>
          <div v-if="!isOpenDay(day)" class="notice">{{ holidayName(day) ? `วันหยุด: ${holidayName(day)}` : 'วันเสาร์–อาทิตย์' }} · ยิมปิดสำหรับสมาชิก อาจารย์จองสอนชดเชยได้ ถ้ามีการจองต้องเปิดยิมให้รอบนั้น</div>
          <p v-if="loading" class="empty" role="status">กำลังโหลด…</p>
          <template v-else>
            <div v-for="x in slots" :key="x.s" style="display:grid;gap:0.5rem">
              <div class="panel-head">
                <h3>{{ hhmm(x.s) }}–{{ hhmm(x.s + SLOT_LEN) }}</h3>
                <span class="badge" :class="x.booked >= SLOT_CAPACITY ? 'no' : x.booked ? 'in' : ''">{{ x.booked }}/{{ SLOT_CAPACITY }} คน</span>
              </div>
              <div class="table-scroll">
                <table v-if="x.list.length" class="list">
                  <thead><tr><th scope="col">อาจารย์</th><th scope="col">วิชา</th><th scope="col" class="r">จำนวน</th><th scope="col">สถานะ</th></tr></thead>
                  <tbody>
                    <tr v-for="b in x.list" :key="b.id" :style="b.status === 'cancelled' ? 'color:var(--muted)' : ''">
                      <td>{{ b.who?.name ?? 'ไม่พบบัญชี' }}<br><span class="hint">{{ b.who?.email }}{{ b.who?.phone ? ' · ' + b.who.phone : '' }}</span></td>
                      <td>{{ b.purpose }}{{ b.section ? ' · sec ' + b.section : '' }}<br><span class="hint">{{ KIND[b.kind] ?? KIND.practice }}{{ b.series ? ' · ทุกสัปดาห์' : '' }}{{ b.note ? ' · ' + b.note : '' }}</span></td>
                      <td class="r">{{ b.headcount }}</td>
                      <td><span class="badge" :class="b.status === 'confirmed' ? 'ok' : 'no'">{{ b.status === 'confirmed' ? 'ยืนยัน' : 'ยกเลิกแล้ว' }}</span></td>
                    </tr>
                  </tbody>
                </table>
                <p v-else class="empty">ไม่มีการจอง</p>
              </div>
            </div>
          </template>
        </div>
      </div>
    </section>
  </main>
</template>
