<script setup>
import { ref, computed, onMounted, onUnmounted } from 'vue';
import { RouterLink } from 'vue-router';
import { bkkNow, gymStatus, baht, hhmm, isOpenDay, HOURS, FULL_PRICE, OPEN_MIN, CLOSE_MIN, SLOT_STARTS, SLOT_LEN } from '../lib/app.js';
import { site, enDate, latestNews, upcomingEvents } from '../lib/content.js';
import { firebaseEnabled } from '../lib/firebase.js';
import { watchSlots } from '../lib/cloud.js';

const now = bkkNow();   // shortcut: read once per page load, so the badge and "now" line don't move while the tab stays open; tick it if people leave Home open
// a news post with closure dates covering today closes the gym (staff set them on /staff/content)
const closure = computed(() => latestNews().find(p => p.closedFrom <= now.date && now.date <= p.closedTo));
const status = computed(() => gymStatus(now.date, now.mins, closure.value?.closedTo));
const openToday = computed(() => isOpenDay(now.date) && !closure.value);

// today's professor bookings: headcount per slot, public (no names). Demo has no shared bookings.
const slots = ref(firebaseEnabled ? null : {}), slotErr = ref('');
const booked = computed(() => SLOT_STARTS.filter(s => slots.value?.[s] > 0).map(s => ({ s, n: slots.value[s] })));
const pos = m => `${(m - OPEN_MIN) / (CLOSE_MIN - OPEN_MIN) * 100}%`;
const nowIn = now.mins >= OPEN_MIN && now.mins < CLOSE_MIN;
const tlLabel = computed(() => booked.value.length ? 'คลาสที่อาจารย์จองวันนี้: ' + booked.value.map(b => `${hhmm(b.s)}–${hhmm(b.s + SLOT_LEN)} ${b.n} คน`).join(', ') : 'วันนี้ไม่มีคลาสจอง');
let stop, gone = false;
onMounted(async () => {
  if (!firebaseEnabled || !isOpenDay(now.date)) return;
  try { const s = await watchSlots(now.date, SLOT_STARTS, v => { slots.value = v; }, e => { slotErr.value = e; }); if (gone) s(); else stop = s; }
  catch (e) { console.error(e); slotErr.value = 'โหลดการจองวันนี้ไม่สำเร็จ ลองรีเฟรชหน้า'; }
});
onUnmounted(() => { gone = true; stop?.(); });

// hero video: a pause control (WCAG 2.2.2), and no motion for people who asked for less
const video = ref(null), playing = ref(false);
onMounted(() => { if (!matchMedia('(prefers-reduced-motion: reduce)').matches) toggleVideo(); });
function toggleVideo() {
  const v = video.value;
  if (v.paused) v.play().then(() => { playing.value = true; }, () => {}); else { v.pause(); playing.value = false; }
}
const zones = computed(() => [...(site.zones ?? [])].sort((a, b) => a.order - b.order));
const news = computed(() => latestNews().slice(0, 3));
const upcoming = computed(() => upcomingEvents(now.date).slice(0, 5));
</script>

<template>
  <main id="top">
    <section class="hero">
      <video ref="video" class="hero-video" muted loop playsinline preload="metadata" poster="/img/rsu-logo.png">
        <source src="/video.mp4" type="video/mp4">
      </video>
      <div class="hero-overlay"></div>
      <div class="wrap">
        <span class="status" :class="{ closed: !status.open }"><i></i><span>{{ status.text }}</span><RouterLink v-if="closure" :to="`/news/${closure.id}`">ประกาศ</RouterLink></span>
        <h1>Train<br>at <em>RSU.</em></h1>
        <p class="lead">ศูนย์ฟิตเนสของมหาวิทยาลัยรังสิต เปิดให้นักศึกษา บุคลากร และบุคคลภายนอก เดินเข้ามาใช้ได้ทุกวันจันทร์–ศุกร์ ชำระเงินสดที่เคาน์เตอร์ คน RSU แสดงบัตรนักศึกษาหรือบัตรบุคลากรรับราคาครึ่งหนึ่ง</p>
        <div class="cta">
          <a class="btn btn-pink" href="#pricing">ดูราคา</a>
          <a class="btn btn-line" href="#center">ดูอุปกรณ์</a>
        </div>
      </div>
      <button class="btn btn-line btn-sm hero-pause" type="button" @click="toggleVideo">{{ playing ? 'หยุดวิดีโอ' : 'เล่นวิดีโอ' }}</button>
    </section>
  
    <div class="facts wrap" aria-label="Quick facts">
      <div><b>{{ HOURS }}</b><span>จันทร์–ศุกร์</span></div>
      <div><b>Weekdays only</b><span>ปิดเสาร์–อาทิตย์ และวันหยุดนักขัตฤกษ์</span></div>
      <div><b>50%</b><span>ส่วนลดสำหรับคน RSU</span></div>
      <div><b>80+ machines</b><span>เวท คาร์ดิโอ และฟรีเวท</span></div>
    </div>
    <div v-if="site.error" class="wrap" style="margin-top:1.5rem"><div class="notice warn" role="alert">{{ site.error }}</div></div>
  
    <section class="band" id="center">
      <div class="wrap">
        <div class="head">
          <div>
            <h2>Equipment</h2>
            <p class="lead">อุปกรณ์ครบสำหรับเล่นเอง ตั้งแต่มือใหม่จนถึงนักกีฬามหาวิทยาลัย</p>
          </div>
        </div>
        <p v-if="site.zones === null" class="empty" role="status">กำลังโหลด…</p>
        <div class="zones">
          <RouterLink v-for="z in zones" :key="z.id" class="card" :aria-label="z.title" :to="{ path: '/equipment', hash: `#z-${z.id}` }"><img v-if="z.photo" class="ph" :src="z.photo" alt="" loading="lazy"><div v-else class="ph" :data-label="`Photo: ${z.title}`"></div><h3>{{ z.title }}</h3><p>{{ z.summary }}</p><span class="more">See list</span></RouterLink>
        </div>
      </div>
    </section>
  
    <section class="band today" id="today">
      <div class="wrap">
        <div class="head">
          <div>
            <h2>When it's busy</h2>
            <p class="lead">ช่วงที่อาจารย์จองใช้สอนรายวิชา ยิมจะคนเยอะขึ้น ช่วงอื่นเดินเข้ามาใช้ได้ตามปกติ</p>
          </div>
          <RouterLink class="link" to="/calendar">Full calendar</RouterLink>
        </div>
        <p v-if="!openToday" class="empty">วันนี้ยิมปิด จึงไม่มีคลาสจอง</p>
        <div v-else-if="slotErr" class="notice warn" role="alert">{{ slotErr }}</div>
        <p v-else-if="!slots" class="empty" role="status">กำลังโหลดการจองวันนี้…</p>
        <template v-else>
          <div class="tl" role="img" :aria-label="tlLabel">
            <div class="tl-hours"><span></span><div><span>12</span><span>15</span><span>18</span><span>21</span></div></div>
            <div class="tl-row"><span>Today</span><div class="track"><div v-for="b in booked" :key="b.s" class="slot" :style="{ left: pos(b.s), width: pos(OPEN_MIN + SLOT_LEN) }">{{ b.n }} คน</div><div v-if="nowIn" class="now" :style="{ left: pos(now.mins) }"></div></div></div>
          </div>
          <p v-if="!booked.length" class="empty">วันนี้ไม่มีคลาสจอง เดินเข้ามาใช้ได้ทั้งวัน</p>
          <div class="legend"><span><i style="background:var(--sky-ink)"></i>Class booking (professor), people booked</span><span v-if="nowIn"><i style="background:var(--ink)"></i>Now</span></div>
        </template>
        <p class="pro-cta">อาจารย์ RSU จองยิมสำหรับสอนรายวิชาได้ล่วงหน้า <RouterLink class="link" to="/booking">จองเวลา</RouterLink></p>
      </div>
    </section>
  
    <section class="band" id="news">
      <div class="wrap">
        <div class="head">
          <div>
            <h2>Latest news</h2>
          </div>
          <RouterLink class="link" to="/news">All news</RouterLink>
        </div>
        <p v-if="site.posts === null" class="empty" role="status">กำลังโหลด…</p>
        <div class="news">
          <RouterLink v-for="n in news" :key="n.id" class="card" :aria-label="n.title" :to="`/news/${n.id}`"><img v-if="n.photo" class="ph" :src="n.photo" alt="" loading="lazy"><div v-else class="ph" data-label="Photo"></div><span class="chip">{{ n.tag || 'News' }}</span><h3>{{ n.title }}</h3><p class="meta">{{ enDate(n.date) }}</p></RouterLink>
        </div>
        <p v-if="site.posts && !news.length" class="empty">ยังไม่มีข่าว</p>
  
        <div class="head" style="margin-top:4.5rem">
          <div>
            <h2>Events</h2>
          </div>
        </div>
        <div class="events">
          <RouterLink v-for="e in upcoming" :key="e.id" class="event" :aria-label="`${e.title}, ${enDate(e.date)}`" :to="`/news/${e.id}`"><div class="date"><b>{{ e.date.slice(8) }}</b><span>{{ enDate(e.date, { month: 'short' }) }}</span></div><div><h3>{{ e.title }}</h3><p class="meta">{{ e.time }}</p></div><span class="link">Details</span></RouterLink>
          <p v-if="site.posts && !upcoming.length" class="empty">ยังไม่มีกิจกรรมที่จะถึง</p>
        </div>
      </div>
    </section>
  
    <section class="band pricing" id="pricing">
      <div class="wrap">
        <div class="head">
          <div>
            <h2>Pay at the counter</h2>
            <p class="lead">ชำระเงินสดได้โดยตรงที่เคาน์เตอร์ศูนย์ฟิตเนส · นักศึกษา บุคลากร และอาจารย์ RSU แสดงบัตรหรือยืนยันบัญชี @rsu.ac.th รับสิทธิ์จ่ายครึ่งราคา บุคคลภายนอกจ่ายราคาเต็ม</p>
          </div>
        </div>
        <div class="plans">
          <div class="plan">
            <h3>รายวัน</h3>
            <p>ใช้ได้ทุกโซนตลอดวัน จนถึงเวลาปิด ชำระเงินสดที่เคาน์เตอร์</p>
            <div class="prices">
              <div class="rsu"><small>RSU (เงินสด)</small><b>{{ baht(FULL_PRICE.day / 2) }}<sub> /วัน</sub></b></div>
              <div><small>บุคคลภายนอก</small><b>{{ baht(FULL_PRICE.day) }}<sub> /วัน</sub></b></div>
            </div>
            <ul><li>ไม่ต้องสมัครล่วงหน้า เดินเข้ามาติดต่อได้เลย</li><li>รวมตู้ล็อกเกอร์และห้องอาบน้ำ</li></ul>
          </div>
          <div class="plan featured">
            <h3>สมาชิกรายเดือน</h3>
            <p>เข้าได้ไม่จำกัดรอบตลอด 30 วัน ชำระเงินสดที่เคาน์เตอร์เพื่ออัปเดตสิทธิ์ในระบบ</p>
            <div class="prices">
              <div class="rsu"><small>RSU (เงินสด)</small><b>{{ baht(FULL_PRICE.monthly / 2) }}<sub> /เดือน</sub></b></div>
              <div><small>บุคคลภายนอก</small><b>{{ baht(FULL_PRICE.monthly) }}<sub> /เดือน</sub></b></div>
            </div>
            <ul><li>คุ้มกว่าเมื่อใช้บริการมากกว่า 10 วันต่อเดือน</li><li>ตรวจสอบสถานะและวันหมดอายุผ่านหน้าแดชบอร์ด</li></ul>
            <p v-if="!firebaseEnabled" style="font-size:0.8125rem">เดโม: ราคาและเนื้อหาเป็นข้อมูลตัวอย่าง</p>
          </div>
        </div>
        <p class="note">ศูนย์ฟิตเนสรับชำระด้วยเงินสดที่เคาน์เตอร์เท่านั้น เจ้าหน้าที่จะอัปเดตสถานะและวันหมดอายุในระบบแดชบอร์ดของคุณ</p>
      </div>
    </section>
  
    <section class="band" id="contact">
      <div class="wrap split">
        <div>
          <h2 style="margin-bottom:1.25rem">Good to know</h2>
          <details><summary>คนนอกเข้าใช้ได้ไหม</summary><p>ได้ บุคคลภายนอกเข้าใช้ได้ตามเวลาเปิด จ่ายราคาเต็ม แบบรายวันหรือรายเดือน</p></details>
          <details><summary>ต้องจองก่อนเข้าใช้ไหม</summary><p>ไม่ต้อง ระบบจองมีไว้สำหรับอาจารย์ RSU ที่ใช้สอนรายวิชาเท่านั้น ผู้ใช้ทั่วไปเดินเข้ามาได้เลย</p></details>
          <details><summary>ต้องเตรียมอะไรมาบ้าง</summary><p>รองเท้ากีฬาที่สะอาด ผ้าเช็ดตัว ขวดน้ำ และบัตรนักศึกษาหรือบัตรบุคลากรถ้าต้องการราคา RSU</p></details>
          <details><summary>จ่ายเงินแบบไหนได้บ้าง</summary><p>ชำระด้วยเงินสดได้โดยตรงที่เคาน์เตอร์ของศูนย์ฟิตเนส เมื่อชำระแล้วเจ้าหน้าที่จะบันทึกอัปเดตวันหมดอายุและสถานะสมาชิกในระบบแดชบอร์ดของคุณ</p></details>
          <details><summary>คน RSU ได้ราคาครึ่งหนึ่งยังไง</summary><p>ตอนชำระเงินสดที่เคาน์เตอร์ ให้แสดงบัตรนักศึกษาหรือบัตรบุคลากร หรือหน้าบัญชีที่ยืนยันด้วยอีเมล @rsu.ac.th เจ้าหน้าที่จะคิดราคา RSU ให้</p></details>
          <details><summary>เข้ายิมยังไง</summary><p>เปิดหน้าบัญชีของฉัน แล้วให้เจ้าหน้าที่สแกน QR ที่ประตูตอนเข้าและตอนออก QR เปลี่ยนทุก 30 วินาที จึงใช้ภาพหน้าจอแทนไม่ได้</p></details>
        </div>
        <div class="contact">
          <h2>Contact</h2>
          <!-- shortcut: pins the university's Google place, not the gym building; swap q= for the gym's exact Google place once confirmed -->
          <iframe class="map" src="https://maps.google.com/maps?q=Rangsit%20University&hl=th&z=16&output=embed" title="แผนที่ Google: มหาวิทยาลัยรังสิต" loading="lazy" referrerpolicy="no-referrer-when-downgrade"></iframe>
          <a class="link" style="justify-self:start" href="https://www.google.com/maps/search/?api=1&query=Rangsit%20University" target="_blank" rel="noopener">เปิดใน Google Maps</a>
          <dl>
            <dt>Address</dt><dd>มหาวิทยาลัยรังสิต 52/347 ถ.พหลโยธิน ต.หลักหก อ.เมือง จ.ปทุมธานี 12000</dd>
            <dt>Email</dt><dd><a href="mailto:fitness@rsu.ac.th">fitness@rsu.ac.th</a></dd>
            <dt>LINE</dt><dd><a :href="site.social.line || 'https://line.me/R/ti/p/@rsufitness'" target="_blank" rel="noopener">@rsufitness</a></dd>
          </dl>
        </div>
      </div>
    </section>
  </main>
</template>
