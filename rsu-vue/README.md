# RSU Fitness Center (Vue)

Vue 3 + Vite + Vue Router port of `../rsuV3`. Runs as a browser-only demo (fake accounts in localStorage) until Firebase is configured; then sign-in is Google and member data is in Firestore (see below).

```bash
npm install
npm run dev       # http://localhost:5173
npm run build     # static files in dist/
npm run preview   # serve dist/ locally
```

- `src/lib/app.js`: demo data and logic (dates in Asia/Bangkok, pass status, fake QR, session).
- `src/views/`: Home, Login, Account, Booking, Counter, Admin (`/admin`, professor approvals), Calendar. `src/components/`: header and footer.
- `/calendar`: month view of opening days (design: `../Desktop.png`). Mon–Fri shows opening hours (12:00–21:00, `OPEN_MIN`/`CLOSE_MIN` in `src/lib/app.js`), weekends and Thai public holidays closed, today outlined. The month is in the URL (`?m=2026-07`).
- **Public holidays** live in `src/lib/holidays.js` (2026–2027, from Google's Thai holiday calendar). They close the gym everywhere: calendar, "open now" status, booking days, day-pass dates. **Staff must check and extend this list each year**; 2027 is provisional.
- **Monthly passes run in real time:** a pass ends at closing time (21:00 Bangkok) on its last day; the dashboard counts down by the second and flips to expired at that moment.
- `/counter`: staff page to record cash payments at the counter (find member, day pass or monthly, undo, today's total). Open to anyone in the demo; staff-only with Firebase.
- `src/router.js`: routes, page titles, demo-bar text, and the signed-in guard for the dashboards and `/booking`.
- **Booking the facility is for RSU professors only** (`rsu_staff` accounts with an approved professor request). Students and outsiders don't see the request option and `/booking` tells them it's not available. Rule: `canRequestBooking` / `isProfessor` in `src/lib/app.js`.
- Member dashboards: `/dashboard/rsu` (@rsu.ac.th accounts: RSU price, digital RSU member card, booking panel for staff) and `/dashboard/guest` (other emails: full price). `/dashboard` and the old `/account` send each member to their own; opening the other group's dashboard redirects back.
- Demo shortcut: `?u=<email>` on first load signs in as that demo user.

## Firebase: Google sign-in + Firestore member data

**Two modes, one switch.** Without Firebase settings the site is the browser-only demo (demo accounts, localStorage). With settings, members sign in with Google only and everything about them lives in Firestore: profile, pass, payments, visits, bookings. The demo login and demo account picker are hidden in that mode.

### Set up a Firebase project
1. [Firebase console](https://console.firebase.google.com) → create a project → **Add app → Web**, copy its config.
2. **Authentication → Sign-in method → Google → Enable**.
3. **Authentication → Settings → Authorized domains**: add the live domain (`localhost` is already there).
4. **Firestore Database → Create database** (production mode, region `asia-southeast1` is closest to Thailand).
5. Deploy the security rules: `npm i -g firebase-tools`, `firebase login`, `firebase use --add` (pick the project), then `firebase deploy --only firestore:rules`.
6. `cp .env.example .env.local`, fill in the four `VITE_FIREBASE_*` values, restart `npm run dev`. Add the same variables on the host (e.g. Vercel → Settings → Environment Variables) and redeploy.

### Day-to-day admin (Firebase console → Firestore)
- **Live site:** https://rsu-gym-6405f.web.app (project `rsu-gym-6405f`, Firestore in Bangkok `asia-southeast3`). Redeploy: `npm run build && firebase deploy --only firestore:rules,hosting`.
- **Roles (by email, on the site):** admins open **`/admin`** → "ผู้ดูแลระบบและเจ้าหน้าที่", type the person's Google email and pick **เจ้าหน้าที่** (staff: counter + professor access) or **ผู้ดูแลระบบ** (admin: also manages roles). Works before the person signs up; changes apply live. Admins can't change or remove their own role. The **first admin** (`krit.ja69@rsu.ac.th`) was created at setup; to add one by hand, create `roles/<email>` with field `role` = `admin` in the console.
- **Professor access** is automatic for RSU staff accounts (status "บุคลากร / อาจารย์" + tick the booking box). Staff can **suspend** / **re-enable** on `/admin`; a suspended professor cannot turn it back on.
- Everything else (passes, payments, bookings) is done through the site.

### Data and rules
| Collection | Holds | Member | Staff |
|---|---|---|---|
| `members/{uid}` | name, type, RSU ID, phone, pass, professor request | read own; create once (email and RSU type must match the verified Google email, no pass, request only as `pending`); edit name/phone; request professor access once | read all, set passes, approve |
| `payments` | counter cash | read own | record, undo |
| `visits` | entry log | read own | write |
| `bookings` (`<uid>_<date>_<slot>`) | class bookings | approved professors create/cancel own | read |
| `slots` (`<date>_<slot>`) | headcount per slot | read | — |
| `roles/{email}` | `staff` or `admin` | read own | admins add/change/remove others' (never their own) |

A booking and its slot counter must change together in one transaction and the counter can't pass 40, so two professors can't take the last places at once. The rules are in `firestore.rules`; the app side is `src/lib/cloud.js` (data) and `src/lib/firebase.js` (sign-in). Not enforced by the rules yet: the booking date window, weekends/holidays and the weekly hour limit (the page enforces them).

### Test the rules / develop without a project
- `npm run test:rules` runs 56 security-rule tests on the Firestore emulator (needs `firebase-tools` and Java 11+).
- Set `VITE_FIREBASE_EMULATORS=1` in `.env.local` and run `firebase emulators:start --project demo-rsu` to use local Auth + Firestore emulators: the Google button opens the emulator's fake sign-in page, no real project needed.

**Screen scaling:** below 1440px wide the layout reflows (phone, tablet, laptop). From 1440px up the whole site scales in proportion to the screen, so a 1920px or 4K monitor shows the same layout as the 1440px design (`Desktop.png`). It works because every size is in `rem`; the rule is the `html { font-size }` line in `src/assets/site.css`. Keep new sizes in `rem`, not `px`.

**Hosting:** this uses history-mode URLs (`/account`, `/booking`), so the host must serve `index.html` for unknown paths (Vercel and Netlify do this with a rewrite rule). Without that, reloading `/account` gives a 404.
