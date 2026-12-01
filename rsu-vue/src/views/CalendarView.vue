<script setup>
import { computed } from 'vue';
import { useRoute } from 'vue-router';
import { bkkNow, monthWeeks, addMonths, isOpenDay, holidayName, toUTC, fmtDate, HOURS } from '../lib/app.js';

const route = useRoute();
const today = bkkNow().date, thisMonth = today.slice(0, 7);
// the shown month lives in the URL (?m=2026-07) so it can be shared and survives reload
const month = computed(() => /^\d{4}-(0[1-9]|1[0-2])$/.test(route.query.m) ? route.query.m : thisMonth);
const weeks = computed(() => monthWeeks(month.value));
const title = computed(() => toUTC(month.value + '-01').toLocaleDateString('en-US', { timeZone: 'UTC', month: 'long', year: 'numeric' }));
const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const DAYS_TH = ['วันจันทร์', 'วันอังคาร', 'วันพุธ', 'วันพฤหัสบดี', 'วันศุกร์', 'วันเสาร์', 'วันอาทิตย์'];
const holidays = computed(() => weeks.value.flat().filter(d => d && holidayName(d)));
const to = ym =>({ path: '/calendar', query: ym === thisMonth ? {} : { m: ym } });
</script>

<template>
  <main>
    <section class="page-head">
      <div class="wrap">
        <span class="eyebrow">RSU Fitness Center / Plan your next session.</span>
        <h1>Available</h1>
        <p class="sub">ปฏิทินศูนย์ฟิตเนส</p>
        <p class="lead">ตรวจสอบวันเปิดให้บริการ และวางแผนการออกกำลังกายของคุณ</p>
      </div>
    </section>

    <section class="band">
      <div class="wrap">
        <div class="cal-head">
          <div>
            <h2 id="cal-title" aria-live="polite">{{ title }}</h2>
            <p class="hint">รวมวันหยุดนักขัตฤกษ์ • วันปิดพิเศษของศูนย์ฟิตเนสจะประกาศในหน้าข่าวสาร</p>
          </div>
          <nav class="cal-nav" aria-label="เลือกเดือน">
            <RouterLink :to="to(addMonths(month, -1))" aria-label="เดือนก่อนหน้า"><span aria-hidden="true">←</span></RouterLink>
            <RouterLink :to="to(thisMonth)" :aria-current="month === thisMonth ? 'date' : null">เดือนนี้</RouterLink>
            <RouterLink :to="to(addMonths(month, 1))" aria-label="เดือนถัดไป"><span aria-hidden="true">→</span></RouterLink>
          </nav>
        </div>

        <table class="cal" aria-labelledby="cal-title">
          <thead><tr><th v-for="(d, i) in DAYS" :key="d" scope="col"><abbr :title="DAYS_TH[i]">{{ d }}</abbr></th></tr></thead>
          <tbody>
            <tr v-for="(week, w) in weeks" :key="w">
              <td v-for="(d, i) in week" :key="i" :class="{ we: i >= 5 || (d && holidayName(d)), blank: !d }" :aria-current="d === today ? 'date' : null">
                <template v-if="d">
                  <b>{{ d.slice(8) }}</b>
                  <span v-if="isOpenDay(d)" class="hrs">{{ HOURS }}</span>
                  <span v-else class="hrs shut">ปิด</span>
                  <span v-if="holidayName(d)" class="hol" :title="holidayName(d)">{{ holidayName(d) }}</span>
                </template>
              </td>
            </tr>
          </tbody>
        </table>

        <div class="cal-legend">
          <span class="hrs">เวลาทำการปกติ: จ.–ศ. {{ HOURS }}</span>
          <span class="hint">ส.–อา. และวันหยุด ปิด</span>
        </div>

        <div v-if="holidays.length" class="cal-hols">
          <h3>วันหยุดนักขัตฤกษ์เดือนนี้</h3>
          <ul>
            <li v-for="d in holidays" :key="d"><b>{{ fmtDate(d, { weekday: 'short', day: 'numeric', month: 'short' }) }}</b> {{ holidayName(d) }}</li>
          </ul>
        </div>
      </div>
    </section>
  </main>
</template>
