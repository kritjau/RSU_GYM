<script setup>
import { ref, reactive, computed } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { allUsers, saveUser, signIn, isInsider, detectType, initials, baht, toast, FULL_PRICE } from '../lib/app.js';
import { firebaseEnabled, googleAuthEnabled, googleSignIn, googleSignOut, setDemoMode } from '../lib/firebase.js';
import { cloud, createProfile, profileFor } from '../lib/cloud.js';

const router = useRouter();
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
// after signing in, go back to the page that sent you here (internal paths only), else the dashboard
const nextQ = useRoute().query.next;
const next = typeof nextQ === 'string' && nextQ.startsWith('/') && !nextQ.startsWith('//') ? nextQ : '/dashboard';
const goAccount = email => { signIn(email); router.push(next); };

const tab = ref(useRoute().hash === '#signup' ? 'signup' : 'login');
const users = Object.values(allUsers());

/* Google: real Google sign-in whenever Firebase is configured (also on the demo site); the sample-account picker is separate */
const chooser = ref(null), chEmail = ref(''), chErr = ref('');
const googlePrefill = ref(null), gBusy = ref(false), gErr = ref('');
function openDemo() { chErr.value = ''; chooser.value.showModal(); }
async function google() {
  gErr.value = '';
  if (!googleAuthEnabled) return openDemo();   // no Firebase config at all: only the made-up picker exists
  gBusy.value = true;
  try {
    const g = await googleSignIn();
    if (!g) return;
    if (!firebaseEnabled) return afterGoogle(g.email, g.name);   // demo site: real Gmail, sample data kept in this browser
    if (await profileFor(g.email)) return router.push(next);   // existing member (profile in Firestore)
    afterGoogle(g.email, g.name, true);
  } catch (e) { gErr.value = e.message; } finally { gBusy.value = false; }
}
// Google has verified this email: existing account → dashboard; new one → finish the profile, email locked.
function afterGoogle(email, name, isNew = false) {
  if (!isNew && allUsers()[email]) return goAccount(email);
  googlePrefill.value = email;
  tab.value = 'signup';
  su.email = email; su.name = name;
  toast('Google ยืนยันอีเมลแล้ว กรอกข้อมูลที่เหลือเพื่อสมัคร');
}
function chooseOther() {
  const email = chEmail.value.trim().toLowerCase();
  if (!EMAIL_RE.test(email)) { chErr.value = 'กรอกอีเมลให้ถูกต้อง'; return; }
  chooser.value.close();
  afterGoogle(email, email.split('@')[0]);
}

/* email + password login */
const li = reactive({ email: '', pass: '', err: '', notFound: false });
function login() {
  const email = li.email.trim().toLowerCase();
  li.notFound = false;
  if (!email || !li.pass) { li.err = 'กรอกอีเมลและรหัสผ่าน'; return; }
  if (!allUsers()[email]) { li.err = 'ไม่พบบัญชีนี้'; li.notFound = true; return; }
  goAccount(email);
}
function toSignup() { tab.value = 'signup'; su.email = li.email.trim().toLowerCase(); }

/* sign-up */
const su = reactive({ name: '', email: '', type: 'rsu_student', rsuId: '', phone: '', pass: '', booker: false, fac: '', subj: '', consent: false, err: '' });
const detect = computed(() => {
  const v = su.email.trim();
  if (!v.includes('@')) return null;
  return detectType(v) === 'insider' ? 'in' : 'out';
});
// booking is for professors only: an @rsu.ac.th email registered as staff
const canAskBooking = computed(() => detect.value === 'in' && su.type === 'rsu_staff');
const verify = ref(null), verifyEmail = ref(''), verifyIns = ref(false);
const suBusy = ref(false);

// Signed in with Google earlier but never finished sign-up (reloaded, or closed and came back): start over.
// The privacy policy opens in its own tab and never loads this page, so reading it doesn't reset the form.
if (firebaseEnabled && cloud.user && !cloud.profile) googleSignOut().catch(() => {});

async function signup() {
  const fail = m => { su.err = m; };
  const name = su.name.trim(), email = su.email.trim().toLowerCase();
  if (!name) return fail('กรอกชื่อ');
  if (!EMAIL_RE.test(email)) return fail('กรอกอีเมลให้ถูกต้อง');
  if (!firebaseEnabled && allUsers()[email]) return fail('อีเมลนี้มีบัญชีแล้ว ไปที่แท็บเข้าสู่ระบบ');
  if (firebaseEnabled && !googlePrefill.value) return fail('กด "สมัครด้วย Google" ก่อน');
  if (!googlePrefill.value && su.pass.length < 8) return fail('รหัสผ่านอย่างน้อย 8 ตัวอักษร');
  const ins = detectType(email) === 'insider';
  if (ins && !su.rsuId.trim()) return fail('กรอกรหัสนักศึกษาหรือบุคลากร');
  let booker = null;
  if (su.booker && canAskBooking.value) {
    const subjects = su.subj.split(',').map(s => s.trim().toUpperCase()).filter(Boolean);
    if (!su.fac.trim() || !subjects.length) return fail('กรอกคณะและรหัสวิชาอย่างน้อย 1 วิชา');
    if (subjects.length > 10) return fail('ใส่รหัสวิชาได้ไม่เกิน 10 วิชา');
    booker = { kind: 'professor', status: 'active', faculty: su.fac.trim(), subjects };   // automatic, staff can suspend
  }
  if (!su.consent) return fail('ต้องยอมรับนโยบายความเป็นส่วนตัวก่อนสมัคร');
  su.err = '';
  if (firebaseEnabled) {
    suBusy.value = true;
    try {
      await createProfile({ name, type: ins ? su.type : 'outsider', rsuId: ins ? su.rsuId.trim() : undefined, phone: su.phone.trim(), booker });
      await profileFor(email);
      return router.push(next);
    } catch (e) { return fail(e.message); } finally { suBusy.value = false; }
  }
  saveUser({ email, name, type: ins ? su.type : 'outsider', rsuId: ins ? su.rsuId.trim() : undefined, via: googlePrefill.value ? 'google' : 'password', phone: su.phone.trim(), booker });
  if (googlePrefill.value) return goAccount(email);
  verifyEmail.value = email; verifyIns.value = ins;
  verify.value.showModal();
}
</script>

<template>
  <main>
    <section class="page-head">
      <div class="wrap">
        <span class="eyebrow">Account</span>
        <h1>Log <em>in.</em></h1>
        <p class="lead">บัญชีเดียวสำหรับทุกคน: ดูบัตรสมาชิกและวันหมดอายุ ใช้ QR เข้ายิม อาจารย์เปิดสิทธิ์จองพื้นที่สำหรับสอนได้จากบัญชีเดียวกัน</p>
      </div>
    </section>

    <section class="band tight tinted">
      <div class="wrap auth-layout">
        <aside class="auth-side">
          <h2 style="font-size:clamp(1.75rem,4vw,2.5rem)">Insider or outsider?</h2>
          <ul>
            <li><b>1</b><div><h3>อีเมล @rsu.ac.th = คน RSU</h3><p class="hint">นักศึกษา บุคลากร และอาจารย์ที่ยืนยันอีเมล RSU แล้ว ได้ราคาครึ่งหนึ่ง แสดงหน้าบัญชีหรือบัตรตอนชำระเงินสดที่เคาน์เตอร์</p></div></li>
            <li><b>2</b><div><h3>อีเมลอื่น = บุคคลภายนอก</h3><p class="hint">สมัครด้วย Gmail หรืออีเมลอื่นได้ ใช้ราคาเต็ม</p></div></li>
            <li><b>3</b><div><h3>อาจารย์ RSU</h3><p class="hint">เลือกสถานะ "บุคลากร / อาจารย์" แล้วติ๊ก "เปิดสิทธิ์จองพื้นที่สำหรับสอน" จองได้ทันทีหลังสมัคร</p></div></li>
          </ul>
          <div class="notice">ไม่อยากสมัคร? เดินเข้ามาซื้อบัตรรายวันที่เคาน์เตอร์ได้ตามปกติ</div>
        </aside>

        <div class="panel">
          <div class="tabs" role="tablist">
            <button id="tab-login" role="tab" type="button" :aria-selected="tab === 'login'" aria-controls="pane-login" @click="tab = 'login'">เข้าสู่ระบบ</button>
            <button id="tab-signup" role="tab" type="button" :aria-selected="tab === 'signup'" aria-controls="pane-signup" @click="tab = 'signup'">สมัครสมาชิก</button>
          </div>

          <div id="pane-login" role="tabpanel" aria-labelledby="tab-login" :hidden="tab !== 'login'" style="display:grid;gap:1rem">
            <button class="btn btn-google btn-block" type="button" :disabled="gBusy" :aria-busy="gBusy" @click="google">
              <svg viewBox="0 0 48 48" aria-hidden="true"><path fill="#EA4335" d="M24 9.5c3.5 0 6.6 1.2 9 3.5l6.7-6.7C35.6 2.4 30.2 0 24 0 14.6 0 6.6 5.4 2.6 13.3l7.8 6C12.3 13.5 17.6 9.5 24 9.5z"/><path fill="#4285F4" d="M46.5 24.5c0-1.6-.1-3.1-.4-4.5H24v9h12.7c-.6 3-2.3 5.5-4.8 7.2l7.6 5.9c4.4-4.1 7-10.1 7-17.6z"/><path fill="#FBBC05" d="M10.4 28.7c-.5-1.5-.8-3-.8-4.7s.3-3.2.8-4.7l-7.8-6C1 16.6 0 20.2 0 24s1 7.4 2.6 10.7l7.8-6z"/><path fill="#34A853" d="M24 48c6.5 0 11.9-2.1 15.9-5.8l-7.6-5.9c-2.1 1.4-4.9 2.3-8.3 2.3-6.4 0-11.7-4-13.6-9.6l-7.8 6C6.6 42.6 14.6 48 24 48z"/></svg>
              {{ gBusy ? 'กำลังเชื่อมต่อ Google…' : googleAuthEnabled && !firebaseEnabled ? 'ดำเนินการต่อด้วย Google (Gmail จริง)' : 'ดำเนินการต่อด้วย Google' }}
            </button>
            <p v-if="gErr" class="error" role="alert">{{ gErr }}</p>
            <template v-if="googleAuthEnabled && !firebaseEnabled">
              <p class="hint">ใช้บัญชี Google จริงของคุณ · ข้อมูลในเว็บเดโมเก็บไว้ในเบราว์เซอร์นี้เท่านั้น ไม่บันทึกลงระบบจริง</p>
              <div class="divider">หรือ</div>
              <button class="btn btn-line btn-block" type="button" @click="openDemo">เข้าสู่ระบบด้วยบัญชีเดโม (เลือกบทบาท)</button>
              <p class="hint">นักศึกษา · บุคลากร · อาจารย์ · บุคคลภายนอก · เจ้าหน้าที่ · ผู้ดูแลระบบ</p>
            </template>
            <p v-if="firebaseEnabled" class="hint">สมาชิกเข้าสู่ระบบด้วยบัญชี Google · คน RSU ใช้อีเมล @rsu.ac.th เพื่อรับราคา RSU</p>
            <p v-if="firebaseEnabled" class="hint">อยากลองดูก่อน? <button class="link" type="button" @click="setDemoMode(true)">ลองใช้งานเดโม (บัญชีตัวอย่างทุกบทบาท)</button></p>
            <div v-if="!googleAuthEnabled" class="divider">หรือใช้อีเมล</div>
            <form v-if="!googleAuthEnabled" novalidate style="display:grid;gap:0.875rem" @submit.prevent="login">
              <div class="field"><label for="li-email">อีเมล</label><input id="li-email" v-model="li.email" type="email" name="email" autocomplete="email" required placeholder="name@rsu.ac.th"></div>
              <div class="field"><label for="li-pass">รหัสผ่าน</label><input id="li-pass" v-model="li.pass" type="password" name="password" autocomplete="current-password" required></div>
              <p v-if="li.err" class="error" role="alert">{{ li.err }} <a v-if="li.notFound" href="#signup" @click.prevent="toSignup">สมัครสมาชิก</a></p>
              <button class="btn btn-pink btn-block" type="submit">เข้าสู่ระบบ</button>
              <p class="hint">บัญชีตัวอย่าง: <b>coach.tan@gmail.com</b> รหัสผ่านอะไรก็ได้ · <a href="#" @click.prevent="toast('จะส่งลิงก์ตั้งรหัสผ่านใหม่ไปทางอีเมล (จำลอง)')">ลืมรหัสผ่าน?</a></p>
            </form>
          </div>

          <div id="pane-signup" role="tabpanel" aria-labelledby="tab-signup" :hidden="tab !== 'signup'" style="display:grid;gap:1rem">
            <button class="btn btn-google btn-block" type="button" :disabled="gBusy" :aria-busy="gBusy" @click="google">
              <svg viewBox="0 0 48 48" aria-hidden="true"><path fill="#EA4335" d="M24 9.5c3.5 0 6.6 1.2 9 3.5l6.7-6.7C35.6 2.4 30.2 0 24 0 14.6 0 6.6 5.4 2.6 13.3l7.8 6C12.3 13.5 17.6 9.5 24 9.5z"/><path fill="#4285F4" d="M46.5 24.5c0-1.6-.1-3.1-.4-4.5H24v9h12.7c-.6 3-2.3 5.5-4.8 7.2l7.6 5.9c4.4-4.1 7-10.1 7-17.6z"/><path fill="#FBBC05" d="M10.4 28.7c-.5-1.5-.8-3-.8-4.7s.3-3.2.8-4.7l-7.8-6C1 16.6 0 20.2 0 24s1 7.4 2.6 10.7l7.8-6z"/><path fill="#34A853" d="M24 48c6.5 0 11.9-2.1 15.9-5.8l-7.6-5.9c-2.1 1.4-4.9 2.3-8.3 2.3-6.4 0-11.7-4-13.6-9.6l-7.8 6C6.6 42.6 14.6 48 24 48z"/></svg>
              {{ gBusy ? 'กำลังเชื่อมต่อ Google…' : 'สมัครด้วย Google' }}
            </button>
            <p v-if="gErr" class="error" role="alert">{{ gErr }}</p>
            <p v-if="googleAuthEnabled && !googlePrefill" class="hint">กด "สมัครด้วย Google" เพื่อยืนยันอีเมล แล้วกรอกข้อมูลที่เหลือ</p>
            <div v-if="!googleAuthEnabled" class="divider">หรือกรอกข้อมูล</div>
            <form v-if="!googleAuthEnabled || googlePrefill" novalidate style="display:grid;gap:0.875rem" @submit.prevent="signup">
              <div class="field"><label for="su-name">ชื่อ–นามสกุล</label><input id="su-name" v-model="su.name" name="name" autocomplete="name" required maxlength="100"></div>
              <div class="field"><label for="su-email">อีเมล</label><input id="su-email" v-model="su.email" type="email" name="email" autocomplete="email" required :readonly="!!googlePrefill" placeholder="name@rsu.ac.th หรืออีเมลอื่น"></div>
              <div class="detect" :class="detect" aria-live="polite">
                <template v-if="detect === 'in'"><b>คน RSU</b> · ราคาครึ่งหนึ่ง (รายวัน {{ baht(FULL_PRICE.day / 2) }} · รายเดือน {{ baht(FULL_PRICE.monthly / 2) }}) หลังยืนยันอีเมล</template>
                <template v-else-if="detect === 'out'"><b>บุคคลภายนอก</b> · ราคาเต็ม (รายวัน {{ baht(FULL_PRICE.day) }} · รายเดือน {{ baht(FULL_PRICE.monthly) }})</template>
                <template v-else>พิมพ์อีเมลเพื่อดูประเภทสมาชิก</template>
              </div>
              <fieldset v-if="detect === 'in'">
                <div class="row2">
                  <div class="field"><label for="su-type">สถานะ</label><select id="su-type" v-model="su.type"><option value="rsu_student">นักศึกษา</option><option value="rsu_staff">บุคลากร / อาจารย์</option></select></div>
                  <div class="field"><label for="su-id">รหัสนักศึกษา / บุคลากร</label><input id="su-id" v-model="su.rsuId" inputmode="numeric" maxlength="20"></div>
                </div>
              </fieldset>
              <div class="row2">
                <div class="field"><label for="su-phone">เบอร์โทร</label><input id="su-phone" v-model="su.phone" type="tel" name="tel" autocomplete="tel" maxlength="30"></div>
                <div v-if="!googlePrefill" class="field"><label for="su-pass">รหัสผ่าน</label><input id="su-pass" v-model="su.pass" type="password" name="new-password" autocomplete="new-password" required minlength="8"></div>
              </div>
              <template v-if="canAskBooking">
                <label class="check"><input v-model="su.booker" type="checkbox"><span>ฉันเป็นอาจารย์ และต้องการ<b>เปิดสิทธิ์จองพื้นที่สำหรับสอน</b></span></label>
                <fieldset v-if="su.booker">
                  <div class="row2">
                    <div class="field"><label for="su-fac">คณะ</label><input id="su-fac" v-model="su.fac" placeholder="เช่น วิทยาศาสตร์การกีฬา" maxlength="100"></div>
                    <div class="field"><label for="su-subj">รหัสวิชา</label><input id="su-subj" v-model="su.subj" placeholder="EXS 201, EXS 305"></div>
                  </div>
                  <p class="hint">จองได้ทันทีหลังสมัคร ใช้ได้กับบัญชีบุคลากร RSU เท่านั้น</p>
                </fieldset>
              </template>
              <label class="check"><input v-model="su.consent" type="checkbox" required><span>ยอมรับ<RouterLink to="/privacy" target="_blank" rel="noopener">นโยบายความเป็นส่วนตัว (PDPA)</RouterLink> รวมถึงการบันทึกเวลาเข้า–ออกยิม</span></label>
              <p v-if="su.err" class="error" role="alert">{{ su.err }}</p>
              <button class="btn btn-pink btn-block" type="submit" :disabled="suBusy" :aria-busy="suBusy">{{ suBusy ? 'กำลังบันทึก…' : 'สมัครสมาชิก' }}</button>
            </form>
          </div>
        </div>
      </div>
    </section>

    <dialog ref="chooser" aria-labelledby="ch-title">
      <div class="dlg">
        <div><span class="eyebrow">{{ googleAuthEnabled ? 'บัญชีเดโม' : 'Google (จำลอง)' }}</span><h2 id="ch-title">{{ googleAuthEnabled ? 'เลือกบทบาท' : 'เลือกบัญชี' }}</h2></div>
        <div class="chooser">
          <button v-for="u in users" :key="u.email" type="button" :class="{ o: !isInsider(u) }" @click="goAccount(u.email)">
            <i>{{ initials(u.name) }}</i><span>{{ u.name }}<small>{{ u.email }}{{ u.note ? ' · ' + u.note : '' }}</small></span>
          </button>
        </div>
        <template v-if="!googleAuthEnabled">
        <div class="divider">หรือบัญชี Google อื่น</div>
        <form style="display:grid;gap:0.625rem" novalidate @submit.prevent="chooseOther">
          <div class="field"><label for="ch-email">อีเมล Google</label><input id="ch-email" v-model="chEmail" type="email" autocomplete="email" placeholder="you@rsu.ac.th หรือ you@gmail.com"></div>
          <p v-if="chErr" class="error" role="alert">{{ chErr }}</p>
          <button class="btn btn-line btn-block" type="submit">ดำเนินการต่อ</button>
        </form>
        </template>
        <button class="btn btn-ghost btn-block" type="button" @click="chooser.close()">ยกเลิก</button>
      </div>
    </dialog>

    <dialog ref="verify" aria-labelledby="vf-title">
      <div class="dlg">
        <div><span class="eyebrow">ยืนยันอีเมล</span><h2 id="vf-title">เช็กกล่องจดหมาย</h2></div>
        <p>เราส่งลิงก์ยืนยันไปที่ <b>{{ verifyEmail }}</b> แล้ว {{ verifyIns ? 'สถานะคน RSU (ราคาครึ่งหนึ่ง) จะเริ่มใช้หลังกดยืนยัน' : '' }}</p>
        <button class="btn btn-pink btn-block" type="button" @click="goAccount(verifyEmail)">กดลิงก์ในอีเมล (จำลอง)</button>
      </div>
    </dialog>
  </main>
</template>
