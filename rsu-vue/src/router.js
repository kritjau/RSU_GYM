import { createRouter, createWebHistory } from 'vue-router';
import { currentUser, isInsider } from './lib/app.js';
import HomeView from './views/HomeView.vue';
import { firebaseEnabled } from './lib/firebase.js';
import { cloud, cloudReady } from './lib/cloud.js';

const SITE = 'RSU Fitness Center';
const AccountView = () => import('./views/AccountView.vue');
const myDashboard = () => isInsider(currentUser.value) ? '/dashboard/rsu' : '/dashboard/guest';
const router = createRouter({
  history: createWebHistory(import.meta.env.BASE_URL),
  routes: [
    { path: '/', component: HomeView, meta: { title: SITE, demo: firebaseEnabled ? '' : 'เดโม: บัญชี ราคา และการจองทั้งหมดเป็นข้อมูลตัวอย่าง', fullFooter: true } },
    { path: '/login', component: () => import('./views/LoginView.vue'), meta: { title: `เข้าสู่ระบบ · ${SITE}`, demo: firebaseEnabled ? '' : 'เดโม: ไม่มีการเชื่อมต่อ Google หรือส่งอีเมลจริง เลือกบัญชีตัวอย่างหรือสมัครใหม่ได้เลย', noAuth: true, guestOnly: true } },
    // RSU and outsider members each get their own dashboard; /dashboard (and the old /account) send you to yours
    { path: '/dashboard', redirect: () => myDashboard() },
    { path: '/account', redirect: '/dashboard' },
    { path: '/dashboard/rsu', component: AccountView, meta: { title: `แดชบอร์ดคน RSU · ${SITE}`, demo: firebaseEnabled ? '' : 'เดโม: ข้อมูลการเข้าใช้และสถานะบัตรเป็นข้อมูลจำลอง', auth: true, rsu: true } },
    { path: '/dashboard/guest', component: AccountView, meta: { title: `แดชบอร์ดสมาชิก · ${SITE}`, demo: firebaseEnabled ? '' : 'เดโม: ข้อมูลการเข้าใช้และสถานะบัตรเป็นข้อมูลจำลอง', auth: true, rsu: false } },
    { path: '/booking', component: () => import('./views/BookingView.vue'), meta: { title: `จองเวลา · ${SITE}`, demo: firebaseEnabled ? '' : 'เดโม: ที่ว่างในแต่ละรอบเป็นตัวเลขตัวอย่าง', auth: true } },
    { path: '/calendar', component: () => import('./views/CalendarView.vue'), meta: { title: `ปฏิทิน · ${SITE}`, demo: 'เดโม: วันหยุดนักขัตฤกษ์ 2569–2570 จากปฏิทินวันหยุดไทย ปี 2570 อาจเปลี่ยนตามประกาศ ครม.' } },
    { path: '/counter', component: () => import('./views/CounterView.vue'), meta: { title: `เคาน์เตอร์ · ${SITE}`, demo: firebaseEnabled ? '' : 'เดโม: หน้าเจ้าหน้าที่ ระบบจริงต้องล็อกอินเจ้าหน้าที่ก่อน · ไม่มีการรับเงินจริง', staff: true } },
    { path: '/admin', component: () => import('./views/AdminView.vue'), meta: { title: `ผู้ดูแลระบบ · ${SITE}`, demo: firebaseEnabled ? '' : 'เดโม: หน้าเจ้าหน้าที่ ระบบจริงต้องล็อกอินเจ้าหน้าที่ก่อน', staff: true } },
    { path: '/staff/members', component: () => import('./views/MembersView.vue'), meta: { title: `สมาชิก · ${SITE}`, demo: firebaseEnabled ? '' : 'เดโม: หน้าเจ้าหน้าที่ แสดงบัญชีตัวอย่าง', staff: true } },
    { path: '/staff/bookings', component: () => import('./views/StaffBookingsView.vue'), meta: { title: `การจองของอาจารย์ · ${SITE}`, demo: firebaseEnabled ? '' : 'เดโม: หน้าเจ้าหน้าที่ แสดงการจองตัวอย่าง', staff: true } },
    { path: '/staff/content', component: () => import('./views/ContentView.vue'), meta: { title: `เนื้อหาเว็บ · ${SITE}`, demo: firebaseEnabled ? '' : 'เดโม: เนื้อหาตัวอย่าง แก้ไขไม่ได้', staff: true } },
    { path: '/news/:id?', component: () => import('./views/NewsView.vue'), meta: { title: `ข่าวและกิจกรรม · ${SITE}` } },
    { path: '/privacy', component: () => import('./views/PrivacyView.vue'), meta: { title: `นโยบายความเป็นส่วนตัว · ${SITE}` } },
    { path: '/equipment', component: () => import('./views/EquipmentView.vue'), meta: { title: `อุปกรณ์ · ${SITE}` } },
    { path: '/:pathMatch(.*)*', redirect: '/' },
  ],
  // sticky header is ~4.5rem tall, so anchor jumps leave room for it
  scrollBehavior: (to, from, saved) => saved || (to.hash ? { el: to.hash, top: 80 } : { top: 0 }),
});

router.beforeEach(async to => {
  await cloudReady;   // with Firebase: wait until the saved Google session (if any) and its profile are restored
  // signed in with Google but no profile yet → finish sign-up
  if (to.meta.auth && !currentUser.value) return firebaseEnabled && cloud.user ? { path: '/login', hash: '#signup' } : '/login';
  if (to.meta.staff && firebaseEnabled && !cloud.staff) return cloud.user ? '/' : '/login';
  if (to.meta.guestOnly && currentUser.value) return '/dashboard';
  if ('rsu' in to.meta && to.meta.rsu !== isInsider(currentUser.value)) return myDashboard();   // can't open the other group's dashboard
});
router.afterEach(to => { document.title = to.meta.title; });

export default router;
