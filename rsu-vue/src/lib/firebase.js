/* Firebase: Google sign-in (Auth) + member data (Firestore).
   Configure with VITE_FIREBASE_* in .env.local (see .env.example). Without it the site runs as the browser-only demo.
   VITE_FIREBASE_EMULATORS=1 uses the local emulators instead (`firebase emulators:start`), no real project needed. */
const useEmulators = import.meta.env.VITE_FIREBASE_EMULATORS === '1';
const config = useEmulators
  ? { apiKey: 'demo-key', authDomain: 'localhost', projectId: 'demo-rsu', appId: 'demo' }   // "demo-" projects only exist in the emulators
  : {
      apiKey: import.meta.env.VITE_FIREBASE_API_KEY,
      authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN,
      projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID,
      appId: import.meta.env.VITE_FIREBASE_APP_ID,
    };
/* Demo mode: real Google sign-in still works, but no Firestore: sample accounts and data kept in the browser.
   On for the demo build (`--mode demo`, VITE_DEMO=1), or on the real site after "ลองใช้งานเดโม" / ?demo=1 (until "ออกจากเดโม"). */
const DEMO_KEY = 'rsu-demo';
const flag = { get: () => { try { return localStorage.getItem(DEMO_KEY) === '1'; } catch { return false; } },
               set: on => { try { on ? localStorage.setItem(DEMO_KEY, '1') : localStorage.removeItem(DEMO_KEY); } catch { /* storage blocked: demo can't stick */ } } };
if (new URLSearchParams(location.search).get('demo') === '1') flag.set(true);   // shareable link straight into demo mode
export const demoBuild = import.meta.env.VITE_DEMO === '1';
export const demoMode = demoBuild || flag.get();
export const googleAuthEnabled = Object.values(config).every(Boolean);
export const firebaseEnabled = googleAuthEnabled && !demoMode;
// switching reloads the page: every module reads firebaseEnabled once at start
export function setDemoMode(on) { flag.set(on); location.assign(on ? '/login' : '/'); }

// Loaded on first use (app start when enabled), so the demo build never downloads the SDK.
let fbPromise;
export function fb() {
  fbPromise ??= Promise.all([import('firebase/app'), import('firebase/auth'), import('firebase/firestore')]).then(([app, a, f]) => {
    const inst = app.initializeApp(config);
    const auth = a.getAuth(inst), db = f.getFirestore(inst);
    if (useEmulators) {
      a.connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true });
      f.connectFirestoreEmulator(db, '127.0.0.1', 8080);
    }
    return { auth, db, a, f };
  });
  return fbPromise;
}

// Plain-language messages for the errors a person can actually hit; anything else gets a generic one.
const MESSAGES = {
  'auth/popup-blocked': 'เบราว์เซอร์บล็อกหน้าต่าง Google อนุญาตป๊อปอัปสำหรับเว็บนี้แล้วลองอีกครั้ง',
  'auth/network-request-failed': 'เชื่อมต่อ Google ไม่ได้ ตรวจสอบอินเทอร์เน็ตแล้วลองอีกครั้ง',
  'auth/unauthorized-domain': 'โดเมนนี้ยังไม่ได้รับอนุญาตใน Firebase (Authentication → Settings → Authorized domains)',
  'auth/operation-not-allowed': 'ยังไม่ได้เปิดการเข้าสู่ระบบด้วย Google ใน Firebase (Authentication → Sign-in method)',
  'auth/invalid-api-key': 'ค่า Firebase ใน .env.local ไม่ถูกต้อง',
  'auth/api-key-not-valid.-please-pass-a-valid-api-key.': 'ค่า Firebase ใน .env.local ไม่ถูกต้อง',
};
const CANCELLED = ['auth/popup-closed-by-user', 'auth/cancelled-popup-request', 'auth/user-cancelled'];

/* Opens Google's account picker. Resolves to { email, name } for a verified Google account,
   to null if the person closed the window, and throws an Error with a Thai message otherwise. */
export async function googleSignIn() {
  const { auth, a } = await fb();
  const provider = new a.GoogleAuthProvider();
  provider.setCustomParameters({ prompt: 'select_account' });
  try {
    let user;
    try { ({ user } = await a.signInWithPopup(auth, provider)); }
    catch (e) {
      // The popup can close a moment before its result arrives, which Firebase reports as "closed by user"
      // even though sign-in worked. Only treat it as a cancel if nobody is signed in.
      if (!CANCELLED.includes(e.code) || !auth.currentUser) throw e;
      user = auth.currentUser;
    }
    if (!user.email || !user.emailVerified) { await a.signOut(auth); throw Object.assign(new Error(), { code: 'unverified' }); }
    return { email: user.email.toLowerCase(), name: user.displayName || user.email.split('@')[0] };
  } catch (e) {
    if (CANCELLED.includes(e.code)) return null;
    if (e.code === 'unverified') throw new Error('บัญชี Google นี้ยังไม่ยืนยันอีเมล ใช้บัญชีอื่นแทน');
    console.error('Google sign-in failed', e);
    throw new Error(MESSAGES[e.code] || 'เข้าสู่ระบบด้วย Google ไม่สำเร็จ ลองอีกครั้ง');
  }
}

export async function googleSignOut() {
  if (!googleAuthEnabled) return;
  const { auth, a } = await fb();
  await a.signOut(auth);
}
