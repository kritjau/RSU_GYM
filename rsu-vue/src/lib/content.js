/* Public site content: prices, social links, news & events, equipment zones.
   With Firebase they live in Firestore (settings/site, posts, zones); anyone can read them, staff edit them on
   /staff/content and admins set prices and links on /staff/admin. The demo shows the defaults below. */
import { reactive } from 'vue';
import { fb, firebaseEnabled } from './firebase.js';
import { FULL_PRICE, toUTC } from './app.js';

// The content the site launched with. A new Firebase project starts empty; staff can import these on /staff/content.
export const DEFAULT_ZONES = [
  { order: 1, title: 'Free Weights', summary: 'ดัมเบล 2–40 กก. บาร์เบล แผ่นน้ำหนัก และม้านั่งปรับระดับ', items: 'ดัมเบล 2–40 กก.\nบาร์เบล\nแผ่นน้ำหนัก\nม้านั่งปรับระดับ' },
  { order: 2, title: 'Racks & Platforms', summary: 'Power rack 4 ตัว Smith machine และแพลตฟอร์มเดดลิฟต์', items: 'Power rack 4 ตัว\nSmith machine\nแพลตฟอร์มเดดลิฟต์' },
  { order: 3, title: 'Weight Machines', summary: 'เครื่องเวท 12 สถานี ครบทุกกล้ามเนื้อ อก หลัง ขา ไหล่ แขน', items: 'เครื่องเวท 12 สถานี: อก หลัง ขา ไหล่ แขน' },
  { order: 4, title: 'Cardio Machines', summary: 'ลู่วิ่ง จักรยาน เครื่องเดินวงรี และเครื่องกรรเชียงบก รวม 20 เครื่อง', items: 'ลู่วิ่ง\nจักรยาน\nเครื่องเดินวงรี\nเครื่องกรรเชียงบก' },
  { order: 5, title: 'Cable & Functional', summary: 'Cable crossover, kettlebell, TRX และลูกบอลน้ำหนัก', items: 'Cable crossover\nKettlebell\nTRX\nลูกบอลน้ำหนัก' },
  { order: 6, title: 'Stretching Area', summary: 'เสื่อ โฟมโรลเลอร์ และยางยืด สำหรับวอร์มอัพและคูลดาวน์', items: 'เสื่อ\nโฟมโรลเลอร์\nยางยืด' },
];
export const DEFAULT_POSTS = [
  { kind: 'news', tag: 'Announcement', title: 'ปิดปรับปรุงโซนคาร์ดิโอ 1–3 ธ.ค.', date: '2026-11-18', body: '' },
  { kind: 'news', tag: 'Closure', title: 'เวลาเปิด-ปิดช่วงวันหยุดปีใหม่', date: '2026-11-15', body: '' },
  { kind: 'news', tag: 'Health tips', title: 'เริ่มเวทครั้งแรก ควรเล่นท่าไหนก่อน', date: '2026-11-10', body: '' },
  { kind: 'event', title: 'Equipment Orientation สำหรับมือใหม่', date: '2026-12-05', time: '13:00–16:00 · Weight Zone' },
  { kind: 'event', title: 'Inter-Faculty Fitness Challenge', date: '2026-12-12', time: '10:00–17:00 · ศูนย์ฟิตเนส และลานกีฬา' },
  { kind: 'event', title: 'RSU Open Gym Day', date: '2026-12-19', time: '09:00–15:00 · ศูนย์ฟิตเนส ชั้น 1' },
];
export const SOCIAL = [['facebook', 'Facebook'], ['instagram', 'Instagram'], ['tiktok', 'TikTok'], ['line', 'LINE OA']];

// posts/zones: null while loading. settingsLoaded: the counter waits for it so it never charges an old price.
export const site = reactive({
  posts: firebaseEnabled ? null : DEFAULT_POSTS.map((p, i) => ({ id: 'p' + i, ...p })),
  zones: firebaseEnabled ? null : DEFAULT_ZONES.map((z, i) => ({ id: 'z' + i, ...z })),
  social: {}, settingsLoaded: !firebaseEnabled, error: '',
});
export const byDateDesc = (a, b) => b.date.localeCompare(a.date);
export const enDate = (iso, opt = { day: 'numeric', month: 'short', year: 'numeric' }) => toUTC(iso).toLocaleDateString('en-GB', { timeZone: 'UTC', ...opt });   // "18 Nov 2026"
export const upcomingEvents = today => (site.posts ?? []).filter(p => p.kind === 'event' && p.date >= today).sort((a, b) => a.date.localeCompare(b.date));
export const latestNews = () => (site.posts ?? []).filter(p => p.kind === 'news').sort(byDateDesc);

export async function startContent() {
  if (!firebaseEnabled) return;
  const fail = e => { console.error(e); site.error = 'โหลดเนื้อหาไม่สำเร็จ ลองรีเฟรชหน้า'; };
  try {
    const { db, f } = await fb();
    f.onSnapshot(f.doc(db, 'settings', 'site'), s => {
      const d = s.data() ?? {};
      if (d.day) FULL_PRICE.day = d.day;
      if (d.monthly) FULL_PRICE.monthly = d.monthly;
      site.social = Object.fromEntries(SOCIAL.map(([k]) => [k, d[k] || '']));
      site.settingsLoaded = true;
    }, fail);
    for (const name of ['posts', 'zones']) {
      f.onSnapshot(f.collection(db, name), s => { site[name] = s.docs.map(d => ({ id: d.id, ...d.data() })); }, e => { fail(e); site[name] ??= []; });
    }
  } catch (e) { fail(e); }
}

/* ---------- staff / admin writes ---------- */
async function write(fn) {
  try { return await fn(await fb()); }
  catch (e) {
    console.error(e);
    throw new Error(e?.code === 'permission-denied' ? 'ระบบไม่อนุญาตให้บันทึก (ตรวจสอบสิทธิ์หรือข้อมูลที่กรอก)' : 'บันทึกไม่สำเร็จ ลองอีกครั้ง');
  }
}
export const saveSettings = data => write(({ db, f }) => f.setDoc(f.doc(db, 'settings', 'site'), data));
// id null = new document
export const saveContent = (col, id, data) => write(({ db, f }) => id ? f.setDoc(f.doc(db, col, id), data) : f.addDoc(f.collection(db, col), data));
export const deleteContent = (col, id) => write(({ db, f }) => f.deleteDoc(f.doc(db, col, id)));
export const importDefaults = () => write(({ db, f }) => {
  const batch = f.writeBatch(db);
  for (const p of DEFAULT_POSTS) batch.set(f.doc(f.collection(db, 'posts')), p);
  for (const z of DEFAULT_ZONES) batch.set(f.doc(f.collection(db, 'zones')), z);
  return batch.commit();
});

/* Turns a picked image file into a small JPEG data URL for the photo field (firestore.rules caps it at 800,000 chars).
   shortcut: photos live inside the Firestore documents, so every visitor downloads all of them with the content;
   fine for a few dozen items, move to Firebase Storage (Blaze plan) if news grows into the hundreds. */
export async function shrinkPhoto(file) {
  if (!file?.type.startsWith('image/')) throw new Error('เลือกไฟล์รูปภาพ (JPG, PNG หรือ WebP)');
  let bmp;
  try { bmp = await createImageBitmap(file); } catch { throw new Error('เปิดไฟล์รูปนี้ไม่ได้ ลองรูปอื่น'); }
  for (const [max, q] of [[1000, 0.75], [800, 0.65], [600, 0.6]]) {
    const k = Math.min(1, max / Math.max(bmp.width, bmp.height));
    const c = Object.assign(document.createElement('canvas'), { width: Math.round(bmp.width * k), height: Math.round(bmp.height * k) });
    c.getContext('2d').drawImage(bmp, 0, 0, c.width, c.height);
    const url = c.toDataURL('image/jpeg', q);
    if (url.length <= 700000) return url;
  }
  throw new Error('รูปใหญ่เกินไป ลองรูปที่เล็กลง');
}
