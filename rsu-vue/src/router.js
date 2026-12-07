import { createRouter, createWebHistory } from 'vue-router';
import { currentUser, isInsider, viewingAs, staffMode, setStaffMode } from './lib/app.js';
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
    { path: '/dashboard', redirect: to => ({ path: myDashboard(), query: to.query }) },   // keeps ?tab=
    { path: '/account', redirect: '/dashboard' },
    { path: '/dashboard/rsu', component: AccountView, meta: { title: `แดชบอร์ดคน RSU · ${SITE}`, demo: firebaseEnabled ? '' : 'เดโม: ข้อมูลการเข้าใช้และสถานะบัตรเป็นข้อมูลจำลอง', auth: true, rsu: true } },
    { path: '/dashboard/guest', component: AccountView, meta: { title: `แดชบอร์ดสมาชิก · ${SITE}`, demo: firebaseEnabled ? '' : 'เดโม: ข้อมูลการเข้าใช้และสถานะบัตรเป็นข้อมูลจำลอง', auth: true, rsu: false } },
    { path: '/booking', component: () => import('./views/BookingView.vue'), meta: { title: `จองเวลา · ${SITE}`, demo: firebaseEnabled ? '' : 'เดโม: ที่ว่างในแต่ละรอบเป็นตัวเลขตัวอย่าง', auth: true } },
    { path: '/calendar', component: () => import('./views/CalendarView.vue'), meta: { title: `ปฏิทิน · ${SITE}`, demo: 'เดโม: วันหยุดนักขัตฤกษ์ 2569–2570 จากปฏิทินวันหยุดไทย ปี 2570 อาจเปลี่ยนตามประกาศ ครม.' } },
    { path: '/staff', redirect: '/staff/counter' },
    { path: '/counter', redirect: '/staff/counter' },
    { path: '/admin', redirect: '/staff/admin' },
    { path: '/staff/counter', component: () => import('./views/CounterView.vue'), meta: { title: `เคาน์เตอร์ · ${SITE}`, demo: firebaseEnabled ? '' : 'เดโม: หน้าเจ้าหน้าที่ · ไม่มีการรับเงินจริง', staff: true } },
    { path: '/staff/admin', component: () => import('./views/AdminView.vue'), meta: { title: `ผู้ดูแลระบบ · ${SITE}`, demo: firebaseEnabled ? '' : 'เดโม: หน้าเจ้าหน้าที่ · การเปลี่ยนแปลงเก็บไว้ในเบราว์เซอร์นี้เท่านั้น', staff: true } },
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
  // ?next= brings them back to the page they asked for after signing in
  if (to.meta.auth && !currentUser.value) return { path: '/login', hash: firebaseEnabled && cloud.user ? '#signup' : '', query: { next: to.fullPath } };
  if (to.meta.staff && !cloud.staff) return cloud.user || currentUser.value ? '/' : { path: '/login', query: { next: to.fullPath } };
  if (to.meta.staff && !staffMode.value) setStaffMode(true);   // opening a staff page = back to staff mode
  // staff mode keeps staff in the staff area; "หน้าสมาชิก" (member mode) or an admin's View as opens the member site
  if (cloud.staff && staffMode.value && !viewingAs.value && !to.meta.staff && to.path !== '/privacy') return '/staff/counter';
  if (to.meta.guestOnly && currentUser.value) return '/dashboard';
  if ('rsu' in to.meta && to.meta.rsu !== isInsider(currentUser.value)) return myDashboard();   // can't open the other group's dashboard
});
router.afterEach(to => { document.title = to.meta.title; });

export default router;
