<script setup>
import { computed } from 'vue';
import { RouterLink } from 'vue-router';
import { bkkNow, gymStatus, baht, HOURS, FULL_PRICE } from '../lib/app.js';
import { site, enDate, latestNews, upcomingEvents } from '../lib/content.js';

const now = bkkNow();
const status = gymStatus(now.date, now.mins);
const zones = computed(() => [...(site.zones ?? [])].sort((a, b) => a.order - b.order));
const news = computed(() => latestNews().slice(0, 3));
const upcoming = computed(() => upcomingEvents(now.date).slice(0, 5));
</script>

<template>
  <main id="top">
    <section class="hero">
      <video class="hero-video" autoplay muted loop playsinline poster="/img/rsu-logo.png">
        <source src="/video.mp4" type="video/mp4">
      </video>
      <div class="hero-overlay"></div>
      <div class="wrap">
        <span class="status" :class="{ closed: !status.open }"><i></i><span>{{ status.text }}</span></span>
        <h1>Train<br>at <em>RSU.</em></h1>
        <p class="lead">ศูนย์ฟิตเนสของมหาวิทยาลัยรังสิต เปิดให้นักศึกษา บุคลากร และบุคคลภายนอก เดินเข้ามาใช้ได้ทุกวันจันทร์–ศุกร์ ชำระเงินสดที่เคาน์เตอร์ คน RSU แสดงบัตรนักศึกษาหรือบัตรบุคลากรรับราคาครึ่งหนึ่ง</p>
        <div class="cta">
          <a class="btn btn-pink" href="#pricing">ดูราคา</a>
          <a class="btn btn-line" href="#center">Explore the gym</a>
        </div>
      </div>
    </section>
  
    <div class="facts wrap" aria-label="Quick facts">
      <div><b>{{ HOURS }}</b><span>จันทร์–ศุกร์</span></div>
      <div><b>Closed</b><span>เสาร์–อาทิตย์ และวันหยุดนักขัตฤกษ์</span></div>
      <div><b>50%</b><span>ส่วนลดสำหรับคน RSU</span></div>
      <div><b>80+ machines</b><span>เวท คาร์ดิโอ และฟรีเวท</span></div>
    </div>
  
    <section class="band" id="center">
      <div class="wrap">
        <div class="head">
          <div>
            <span class="eyebrow">Fitness Center</span>
            <h2>Equipment</h2>
            <p class="lead">อุปกรณ์ครบสำหรับเล่นเอง ตั้งแต่มือใหม่จนถึงนักกีฬามหาวิทยาลัย</p>
          </div>
        </div>
        <div class="zones">
          <RouterLink v-for="z in zones" :key="z.id" class="card" :to="{ path: '/equipment', hash: `#z-${z.id}` }"><img v-if="z.photo" class="ph" :src="z.photo" alt="" loading="lazy"><div v-else class="ph" :data-label="`Photo: ${z.title}`"></div><h3>{{ z.title }}</h3><p>{{ z.summary }}</p><span class="more">See list</span></RouterLink>
        </div>
      </div>
    </section>
  
    <section class="band today" id="today">
      <div class="wrap">
        <div class="head">
          <div>
            <span class="eyebrow">Example day · Mon</span>
            <h2>When it's busy</h2>
            <p class="lead">ช่วงที่อาจารย์จองใช้สอนรายวิชา ยิมจะคนเยอะขึ้น ช่วงอื่นเดินเข้ามาใช้ได้ตามปกติ</p>
          </div>
          <RouterLink class="link" to="/calendar">Full calendar</RouterLink>
        </div>
        <div class="tl-scroll">
          <div class="tl" role="img" aria-label="Example class bookings today: EXS 201 12:00 to 14:00 and EXS 305 16:00 to 18:00 in the weight zone, PT 210 14:00 to 16:00 in the boxing zone.">
            <div class="tl-hours"><span></span><div><span>12</span><span>15</span><span>18</span><span>21</span></div></div>
            <!-- position = (hour - 12) / 9 -->
            <div class="tl-row"><span>Weight Zone</span><div class="track"><div class="slot" style="left:0%;width:22.2%">EXS 201 · 35 คน</div><div class="slot" style="left:44.4%;width:22.2%">EXS 305 · 28 คน</div><div class="now" style="left:50%"></div></div></div>
            <div class="tl-row"><span>Cardio</span><div class="track"><div class="now" style="left:50%"></div></div></div>
            <div class="tl-row"><span>Boxing</span><div class="track"><div class="slot" style="left:22.2%;width:22.2%">PT 210 · 20 คน</div><div class="now" style="left:50%"></div></div></div>
          </div>
        </div>
        <p class="hint scroll-hint">← เลื่อนซ้าย–ขวาเพื่อดูทั้งวัน →</p>
        <div class="legend"><span><i style="background:var(--sky-ink)"></i>Class booking (professor)</span><span><i style="background:var(--ink)"></i>Now</span><span>Example data</span></div>
      </div>
    </section>
  
    <section class="band" id="news">
      <div class="wrap">
        <div class="head">
          <div>
            <span class="eyebrow">News &amp; Events</span>
            <h2>Latest news</h2>
          </div>
          <RouterLink class="link" to="/news">All news</RouterLink>
        </div>
        <div class="news">
          <RouterLink v-for="n in news" :key="n.id" class="card" :to="`/news/${n.id}`"><img v-if="n.photo" class="ph" :src="n.photo" alt="" loading="lazy"><div v-else class="ph" data-label="Photo"></div><span class="chip">{{ n.tag || 'News' }}</span><h3>{{ n.title }}</h3><p class="meta">{{ enDate(n.date) }}</p></RouterLink>
        </div>
        <p v-if="site.posts && !news.length" class="empty">ยังไม่มีข่าว</p>
  
        <div class="head" style="margin-top:4.5rem">
          <div>
            <span class="eyebrow">Coming up</span>
            <h2>Events</h2>
          </div>
          <RouterLink class="link" to="/calendar">View calendar</RouterLink>
        </div>
        <div class="events">
          <RouterLink v-for="e in upcoming" :key="e.id" class="event" :to="`/news/${e.id}`"><div class="date"><b>{{ e.date.slice(8) }}</b><span>{{ enDate(e.date, { month: 'short' }) }}</span></div><div><h3>{{ e.title }}</h3><p class="meta">{{ e.time }}</p></div><span class="link">Details</span></RouterLink>
          <p v-if="site.posts && !upcoming.length" class="empty">ยังไม่มีกิจกรรมที่จะถึง</p>
        </div>
      </div>
    </section>
  
    <section class="band pricing" id="pricing">
      <div class="wrap">
        <div class="head">
          <div>
            <span class="eyebrow">Pricing</span>
            <h2>Pay your way</h2>
            <p class="lead">ชำระเงินสดได้โดยตรงที่เคาน์เตอร์ศูนย์ฟิตเนส · นักศึกษา บุคลากร และอาจารย์ RSU แสดงบัตรหรือยืนยันบัญชี @rsu.ac.th รับสิทธิ์จ่ายครึ่งราคา บุคคลภายนอกจ่ายราคาเต็ม</p>
          </div>
        </div>
        <div class="plans">
          <div class="plan">
            <div><span class="eyebrow">Day pass</span><h3>รายวัน</h3></div>
            <p>ใช้ได้ทุกโซนตลอดวัน จนถึงเวลาปิด ชำระเงินสดที่เคาน์เตอร์</p>
            <div class="prices">
              <div class="rsu"><small>RSU (เงินสด)</small><b>{{ baht(FULL_PRICE.day / 2) }}<sub> /วัน</sub></b></div>
              <div><small>บุคคลภายนอก</small><b>{{ baht(FULL_PRICE.day) }}<sub> /วัน</sub></b></div>
            </div>
            <ul><li>ไม่ต้องสมัครล่วงหน้า เดินเข้ามาติดต่อได้เลย</li><li>รวมตู้ล็อกเกอร์และห้องอาบน้ำ</li></ul>
          </div>
          <div class="plan featured">
            <div><span class="eyebrow">Monthly</span><h3>สมาชิกรายเดือน</h3></div>
            <p>เข้าได้ไม่จำกัดรอบตลอด 30 วัน ชำระเงินสดที่เคาน์เตอร์เพื่ออัปเดตสิทธิ์ในระบบ</p>
            <div class="prices">
              <div class="rsu"><small>RSU (เงินสด)</small><b>{{ baht(FULL_PRICE.monthly / 2) }}<sub> /เดือน</sub></b></div>
              <div><small>บุคคลภายนอก</small><b>{{ baht(FULL_PRICE.monthly) }}<sub> /เดือน</sub></b></div>
            </div>
            <ul><li>คุ้มกว่าเมื่อใช้บริการมากกว่า 10 วันต่อเดือน</li><li>ตรวจสอบสถานะและวันหมดอายุผ่านหน้าแดชบอร์ด</li></ul>
            <p style="font-size:0.8125rem">เดโม: ราคาและเนื้อหาเป็นข้อมูลตัวอย่าง</p>
          </div>
        </div>
        <p class="note">ศูนย์ฟิตเนสรับชำระด้วยเงินสดที่เคาน์เตอร์เท่านั้น เจ้าหน้าที่จะอัปเดตสถานะและวันหมดอายุในระบบแดชบอร์ดของคุณ</p>
      </div>
    </section>
  
    <section class="band" id="contact">
      <div class="wrap split">
        <div>
          <span class="eyebrow">FAQ</span>
          <h2 style="margin:0.875rem 0 1.25rem">Good to know</h2>
          <details><summary>คนนอกเข้าใช้ได้ไหม</summary><p>ได้ บุคคลภายนอกเข้าใช้ได้ตามเวลาเปิด จ่ายราคาเต็ม แบบรายวันหรือรายเดือน</p></details>
          <details><summary>ต้องจองก่อนเข้าใช้ไหม</summary><p>ไม่ต้อง ระบบจองมีไว้สำหรับอาจารย์ RSU ที่ใช้สอนรายวิชาเท่านั้น ผู้ใช้ทั่วไปเดินเข้ามาได้เลย</p></details>
          <details><summary>ต้องเตรียมอะไรมาบ้าง</summary><p>รองเท้ากีฬาที่สะอาด ผ้าเช็ดตัว ขวดน้ำ และบัตรนักศึกษาหรือบัตรบุคลากรถ้าต้องการราคา RSU</p></details>
          <details><summary>จ่ายเงินแบบไหนได้บ้าง</summary><p>ชำระด้วยเงินสดได้โดยตรงที่เคาน์เตอร์ของศูนย์ฟิตเนส เมื่อชำระแล้วเจ้าหน้าที่จะบันทึกอัปเดตวันหมดอายุและสถานะสมาชิกในระบบแดชบอร์ดของคุณ</p></details>
          <details><summary>คน RSU ได้ราคาครึ่งหนึ่งยังไง</summary><p>ตอนชำระเงินสดที่เคาน์เตอร์ ให้แสดงบัตรนักศึกษาหรือบัตรบุคลากร หรือหน้าบัญชีที่ยืนยันด้วยอีเมล @rsu.ac.th เจ้าหน้าที่จะคิดราคา RSU ให้</p></details>
          <details><summary>เข้ายิมยังไง</summary><p>เปิดหน้าบัญชีของฉัน แล้วให้เจ้าหน้าที่สแกน QR ที่ประตูตอนเข้าและตอนออก QR เปลี่ยนทุก 30 วินาที จึงใช้ภาพหน้าจอแทนไม่ได้</p></details>
        </div>
        <div class="contact">
          <span class="eyebrow">Contact</span>
          <!-- shortcut: pins the university's Google place, not the gym building; swap q= for the gym's exact Google place once confirmed -->
          <iframe class="map" src="https://maps.google.com/maps?q=Rangsit%20University&hl=th&z=16&output=embed" title="แผนที่ Google: มหาวิทยาลัยรังสิต" loading="lazy" referrerpolicy="no-referrer-when-downgrade"></iframe>
          <a class="link" style="justify-self:start" href="https://www.google.com/maps/search/?api=1&query=Rangsit%20University" target="_blank" rel="noopener">เปิดใน Google Maps</a>
          <dl>
            <dt>Address</dt><dd>มหาวิทยาลัยรังสิต 52/347 ถ.พหลโยธิน ต.หลักหก อ.เมือง จ.ปทุมธานี 12000</dd>
            <dt>Email</dt><dd>fitness@rsu.ac.th</dd>
            <dt>LINE</dt><dd>@rsufitness</dd>
          </dl>
        </div>
      </div>
    </section>
  </main>
</template>
