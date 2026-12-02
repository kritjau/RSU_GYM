<script setup>
import { ref, reactive, computed, nextTick } from 'vue';
import { firebaseEnabled } from '../lib/firebase.js';
import { site, saveContent, deleteContent, importDefaults, byDateDesc, shrinkPhoto } from '../lib/content.js';
import { bkkNow, fmtDate, toast } from '../lib/app.js';
import StaffNav from '../components/StaffNav.vue';

// Staff-only. News, events and equipment zones shown on the public pages. Demo: read-only defaults.
const today = bkkNow().date;
const loading = computed(() => site.posts === null || site.zones === null);
const posts = computed(() => [...(site.posts ?? [])].sort(byDateDesc));
const zones = computed(() => [...(site.zones ?? [])].sort((a, b) => a.order - b.order));
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

async function run(form, fn, done) {
  form.busy = true; form.err = '';
  try { await fn(); toast(done); return true; } catch (e) { form.err = e.message; return false; } finally { form.busy = false; }
}
// from the file chooser or dropped onto the photo field
const dragOver = ref(null);
async function setPhoto(form, file) {
  dragOver.value = null;
  if (!file) return;
  form.err = '';
  try { form.photo = await shrinkPhoto(file); } catch (x) { form.err = x.message; }
}
async function remove(col, x, reset, form) {
  if (!confirm(`ลบ "${x.title}"?`)) return;
  try { await deleteContent(col, x.id); if (form.id === x.id) reset(); toast('ลบแล้ว'); } catch (e) { toast(e.message); }
}

/* news & events */
const blankPost = () => ({ id: null, kind: 'news', tag: '', title: '', date: today, time: '', body: '', photo: '', closedFrom: '', closedTo: '' });
const pf = reactive({ ...blankPost(), err: '', busy: false });
const postTitle = ref(null);
const resetPost = () => Object.assign(pf, blankPost(), { err: '' });
async function editPost(p) { Object.assign(pf, blankPost(), p, { err: '' }); await nextTick(); postTitle.value.focus(); }
async function savePost() {
  const d = { kind: pf.kind, title: pf.title.trim(), date: pf.date, body: pf.body.trim(), ...(pf.photo ? { photo: pf.photo } : {}), ...(pf.kind === 'news' ? { tag: pf.tag.trim() } : { time: pf.time.trim() }), ...(pf.kind === 'news' && (pf.closedFrom || pf.closedTo) ? { closedFrom: pf.closedFrom, closedTo: pf.closedTo } : {}) };
  if (!d.title) { pf.err = 'กรอกหัวข้อ'; return; }
  if (!DATE_RE.test(d.date)) { pf.err = 'เลือกวันที่'; return; }
  if (d.closedFrom !== undefined && !(DATE_RE.test(d.closedFrom) && DATE_RE.test(d.closedTo) && d.closedFrom <= d.closedTo)) { pf.err = 'ใส่วันปิดยิมให้ครบทั้งวันเริ่มและวันสุดท้าย (วันสุดท้ายต้องไม่ก่อนวันเริ่ม)'; return; }
  if (await run(pf, () => saveContent('posts', pf.id, d), pf.id ? 'บันทึกการแก้ไขแล้ว' : 'เผยแพร่แล้ว')) resetPost();
}

/* equipment zones */
const blankZone = () => ({ id: null, order: zones.value.length + 1, title: '', summary: '', items: '', photo: '' });
const zf = reactive({ ...blankZone(), err: '', busy: false });
const zoneTitle = ref(null);
const resetZone = () => Object.assign(zf, blankZone(), { err: '' });
async function editZone(z) { Object.assign(zf, blankZone(), z, { err: '' }); await nextTick(); zoneTitle.value.focus(); }
async function saveZone() {
  const d = { order: Math.trunc(Number(zf.order)) || 0, title: zf.title.trim(), summary: zf.summary.trim(), items: zf.items.trim(), ...(zf.photo ? { photo: zf.photo } : {}) };
  if (!d.title) { zf.err = 'กรอกชื่อโซน'; return; }
  if (await run(zf, () => saveContent('zones', zf.id, d), zf.id ? 'บันทึกการแก้ไขแล้ว' : 'เพิ่มโซนแล้ว')) resetZone();
}

const imp = reactive({ busy: false, err: '' });
const importAll = () => run(imp, importDefaults, 'นำเข้าเนื้อหาเริ่มต้นแล้ว');
</script>

<template>
  <main>
    <section class="page-head">
      <div class="wrap">
        <span class="eyebrow">Staff · เจ้าหน้าที่</span>
        <h1>Site <em>content.</em></h1>
        <p class="lead">ข่าว ประกาศปิด กิจกรรม และรายการอุปกรณ์ที่แสดงบนหน้าเว็บ แก้แล้วขึ้นเว็บทันที</p>
      </div>
    </section>

    <section class="band tight tinted">
      <div class="wrap" style="display:grid;gap:1.5rem">
        <StaffNav />
        <div v-if="!firebaseEnabled" class="notice">เดโม: แสดงเนื้อหาตัวอย่าง แก้ไขได้เมื่อเชื่อมต่อ Firebase</div>
        <div v-if="site.error" class="notice warn" role="alert">{{ site.error }}</div>
        <p v-if="loading" class="panel empty" role="status">กำลังโหลด…</p>

        <template v-else>
          <div v-if="firebaseEnabled && !posts.length && !zones.length" class="notice pink">
            <span>ยังไม่มีเนื้อหาในระบบ นำเข้าข่าว กิจกรรม และอุปกรณ์ชุดเดิมของเว็บเพื่อเริ่มแก้ไขได้</span>
            <button class="btn btn-pink btn-sm" type="button" :disabled="imp.busy" :aria-busy="imp.busy" @click="importAll">นำเข้าเนื้อหาเริ่มต้น</button>
            <p v-if="imp.err" class="error" role="alert">{{ imp.err }}</p>
          </div>

          <div class="acct even">
            <form class="panel" novalidate @submit.prevent="savePost">
              <div class="panel-head"><h2 ref="postTitle" tabindex="-1">{{ pf.id ? 'แก้ไขข่าว / กิจกรรม' : 'เพิ่มข่าว / กิจกรรม' }}</h2></div>
              <div class="row2">
                <div class="field"><label for="p-kind">ประเภท</label><select id="p-kind" v-model="pf.kind"><option value="news">ข่าว / ประกาศ</option><option value="event">กิจกรรม</option></select></div>
                <div class="field"><label for="p-date">{{ pf.kind === 'news' ? 'วันที่ประกาศ' : 'วันที่จัด' }}</label><input id="p-date" v-model="pf.date" type="date" required></div>
              </div>
              <div class="field"><label for="p-title">หัวข้อ</label><input id="p-title" v-model="pf.title" required maxlength="150"></div>
              <div v-if="pf.kind === 'news'" class="field"><label for="p-tag">ป้าย</label><input id="p-tag" v-model="pf.tag" maxlength="40" list="p-tags" placeholder="เช่น Announcement, Closure"><datalist id="p-tags"><option value="Announcement"></option><option value="Closure"></option><option value="Health tips"></option></datalist></div>
              <div v-if="pf.kind === 'news'" class="row2">
                <div class="field"><label for="p-cfrom">ปิดยิมตั้งแต่ <span class="hint">(ไม่บังคับ)</span></label><input id="p-cfrom" v-model="pf.closedFrom" type="date" aria-describedby="p-chint"></div>
                <div class="field"><label for="p-cto">ถึงวันที่</label><input id="p-cto" v-model="pf.closedTo" type="date" :min="pf.closedFrom || undefined" aria-describedby="p-chint"></div>
              </div>
              <p v-if="pf.kind === 'news'" id="p-chint" class="hint">ใส่เมื่อประกาศนี้คือการปิดยิมทั้งหมด ป้ายสถานะบนหน้าแรกจะขึ้นว่าปิดในช่วงนี้</p>
              <div v-else class="field"><label for="p-time">เวลาและสถานที่</label><input id="p-time" v-model="pf.time" maxlength="100" placeholder="เช่น 13:00–16:00 · Weight Zone"></div>
              <div class="field"><label for="p-body">รายละเอียด</label><textarea id="p-body" v-model="pf.body" rows="6" maxlength="5000"></textarea></div>
              <div class="field drop" :class="{ over: dragOver === 'pf' }" @dragover.prevent="dragOver = 'pf'" @dragleave.self="dragOver = null" @drop.prevent="setPhoto(pf, $event.dataTransfer.files[0])">
                <label for="p-photo">รูปภาพ <span class="hint">(ไม่บังคับ · ลากรูปมาวางตรงนี้ หรือเลือกไฟล์ · ย่อขนาดให้อัตโนมัติ)</span></label>
                <img v-if="pf.photo" :src="pf.photo" alt="รูปที่เลือก" class="ph" style="max-width:20rem;filter:none">
                <input id="p-photo" type="file" accept="image/*" @change="setPhoto(pf, $event.target.files[0]); $event.target.value = ''">
                <button v-if="pf.photo" class="btn btn-ghost btn-sm" type="button" style="justify-self:start" @click="pf.photo = ''">ลบรูป</button>
              </div>
              <p v-if="pf.err" class="error" role="alert">{{ pf.err }}</p>
              <div class="row">
                <button class="btn btn-pink" type="submit" :disabled="!firebaseEnabled || pf.busy" :aria-busy="pf.busy">{{ pf.busy ? 'กำลังบันทึก…' : pf.id ? 'บันทึกการแก้ไข' : 'เผยแพร่' }}</button>
                <button v-if="pf.id" class="btn btn-ghost" type="button" @click="resetPost">ยกเลิกการแก้ไข</button>
              </div>
            </form>

            <div class="panel">
              <div class="panel-head"><h2>ข่าวและกิจกรรม</h2><span class="badge in">{{ posts.length }}</span></div>
              <ul v-if="posts.length" class="appr plain">
                <li v-for="p in posts" :key="p.id">
                  <div>
                    <b>{{ p.title }}</b>
                    <span class="hint">{{ p.kind === 'news' ? (p.tag || 'ข่าว') : 'กิจกรรม' }} · {{ fmtDate(p.date) }}{{ p.kind === 'event' && p.date < today ? ' · ผ่านไปแล้ว' : '' }}</span>
                  </div>
                  <div class="appr-actions">
                    <button class="btn btn-ghost btn-sm" type="button" :disabled="!firebaseEnabled" :aria-label="`แก้ไข ${p.title}`" @click="editPost(p)">แก้ไข</button>
                    <button class="btn btn-ghost btn-sm" type="button" :disabled="!firebaseEnabled" :aria-label="`ลบ ${p.title}`" @click="remove('posts', p, resetPost, pf)">ลบ</button>
                  </div>
                </li>
              </ul>
              <p v-else class="empty">ยังไม่มีข่าวหรือกิจกรรม</p>
            </div>
          </div>

          <div class="acct even">
            <form class="panel" novalidate @submit.prevent="saveZone">
              <div class="panel-head"><h2 ref="zoneTitle" tabindex="-1">{{ zf.id ? 'แก้ไขโซนอุปกรณ์' : 'เพิ่มโซนอุปกรณ์' }}</h2></div>
              <div class="row2">
                <div class="field"><label for="z-title">ชื่อโซน</label><input id="z-title" v-model="zf.title" required maxlength="80"></div>
                <div class="field"><label for="z-order">ลำดับที่แสดง</label><input id="z-order" v-model="zf.order" type="number" step="1"></div>
              </div>
              <div class="field"><label for="z-sum">คำอธิบายสั้น (บนการ์ดหน้าแรก)</label><input id="z-sum" v-model="zf.summary" maxlength="300"></div>
              <div class="field"><label for="z-items">รายการอุปกรณ์ (บรรทัดละ 1 รายการ)</label><textarea id="z-items" v-model="zf.items" rows="6" maxlength="3000"></textarea></div>
              <div class="field drop" :class="{ over: dragOver === 'zf' }" @dragover.prevent="dragOver = 'zf'" @dragleave.self="dragOver = null" @drop.prevent="setPhoto(zf, $event.dataTransfer.files[0])">
                <label for="z-photo">รูปภาพ <span class="hint">(ไม่บังคับ · ลากรูปมาวางตรงนี้ หรือเลือกไฟล์ · ย่อขนาดให้อัตโนมัติ)</span></label>
                <img v-if="zf.photo" :src="zf.photo" alt="รูปที่เลือก" class="ph" style="max-width:20rem;filter:none">
                <input id="z-photo" type="file" accept="image/*" @change="setPhoto(zf, $event.target.files[0]); $event.target.value = ''">
                <button v-if="zf.photo" class="btn btn-ghost btn-sm" type="button" style="justify-self:start" @click="zf.photo = ''">ลบรูป</button>
              </div>
              <p v-if="zf.err" class="error" role="alert">{{ zf.err }}</p>
              <div class="row">
                <button class="btn btn-pink" type="submit" :disabled="!firebaseEnabled || zf.busy" :aria-busy="zf.busy">{{ zf.busy ? 'กำลังบันทึก…' : zf.id ? 'บันทึกการแก้ไข' : 'เพิ่มโซน' }}</button>
                <button v-if="zf.id" class="btn btn-ghost" type="button" @click="resetZone">ยกเลิกการแก้ไข</button>
              </div>
            </form>

            <div class="panel">
              <div class="panel-head"><h2>โซนอุปกรณ์</h2><span class="badge in">{{ zones.length }}</span></div>
              <ul v-if="zones.length" class="appr plain">
                <li v-for="z in zones" :key="z.id">
                  <div><b>{{ z.order }} · {{ z.title }}</b><span class="hint">{{ z.summary }}</span></div>
                  <div class="appr-actions">
                    <button class="btn btn-ghost btn-sm" type="button" :disabled="!firebaseEnabled" :aria-label="`แก้ไข ${z.title}`" @click="editZone(z)">แก้ไข</button>
                    <button class="btn btn-ghost btn-sm" type="button" :disabled="!firebaseEnabled" :aria-label="`ลบ ${z.title}`" @click="remove('zones', z, resetZone, zf)">ลบ</button>
                  </div>
                </li>
              </ul>
              <p v-else class="empty">ยังไม่มีโซนอุปกรณ์</p>
            </div>
          </div>
        </template>
      </div>
    </section>
  </main>
</template>
