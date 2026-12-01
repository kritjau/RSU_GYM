# RSU Fitness Center Website — Plan

Website for the fitness center at Rangsit University (RSU).
Sources: the project spec (sections 5.1–5.5), `idea.md` notes, and https://www.fenriz-gym.com/ as the standard gym-site reference.
This file covers **what the site must do**. Visual design comes later (see bottom).

---

## 1. Purpose

1. **Promote** the fitness center: its information, services, news and events.
2. Make it **easy for professors (for their subjects) and athletes to book time** at the fitness center. Everyone else, including outsiders, uses the gym normally as walk-ins with no booking.
3. Let staff manage news, events, bookers and bookings **without a developer**.
4. Track **who enters and leaves** (QR scan now, card tap later). From `idea.md`.
5. Keep **usage data per faculty** for reports. From `idea.md`.
6. Be **easy to hand over**, so the university can keep running it after we finish.

## 2. Users (roles)

| Role | Who | Can do |
|---|---|---|
| Visitor | Anyone | View news, the calendar, fitness center info, and when the gym is booked |
| Gym user | **RSU people** (students, staff, professors) and **outsiders** | Walk in and pay per visit: RSU people pay **half price**, outsiders pay **full price**. No booking and no online account needed. |
| Booker | **Professors** (for their subjects) and **athletes / coaches** | Sign up, book and cancel time slots, see their own bookings |
| Admin | Fitness center staff | Manage news, events, bookers and bookings |

**Login:** only bookers need an account.
- Sign up with **any email**, not only `@rsu.ac.th`, because some coaches and athletes come from outside RSU. Email + password or a Google account both work.
- A new account stays **pending until an admin verifies** the person really is a professor or athlete. Anyone can sign up with any email, so without this check anyone could book.
- Booker type is professor, athlete or coach:
  - A professor enters their faculty and subject code(s).
  - An athlete or coach enters their sport and team.
- Admins can approve, edit or suspend bookers.

> Gym users pay in one of two ways, a **day pass** or a **monthly subscription**. See 4.1.

## 3. Main functions (from the spec)

### 3.1 Homepage
- Photos and an introduction to the fitness center
- Latest news
- Upcoming events
- A small **Staff & professor login** link in the footer only. Booking is for insiders (professors and athletes), so public pages show no booking button. *(This changes spec 5.1.)*

Layout, following the Fenriz reference:
1. Hero: full-width photo or slideshow, slogan, **View pricing** and **Explore the gym** buttons
2. About the center: short intro and key numbers (m², zones, opening hours)
3. Latest news: 3 cards and "All news"
4. Upcoming events: next 3 events and "View calendar"
5. Facilities preview: photos of the zones and a link to the Fitness Center page
6. FAQ and contact: email, LINE OA, map of the center on campus
7. Footer: address, opening hours, social links, privacy policy

### 3.2 News & Events
- News and events list
- **Categories** (e.g. Announcement, Event, Closure, Tournament, Health tips)
- **Search and filter** by keyword, category and date
- Detail page for each news item or event (images; date, time and place for events)

### 3.3 Calendar
- **Monthly calendar** view
- List of events (switch between month view and list view)
- Click an event to see its **date, time and place**
- Also shows closed days, so people know when the center is shut
- Shows **booked slots** (class or team training) too, so walk-in users know when the gym will be busy. This is the "when is it free" board from `idea.md`.

### 3.4 Fitness Center
- Opening hours: Mon–Fri only; **closed Saturday, Sunday** and public holidays
- Equipment
- Rules and dress code
- Facilities (zones, lockers, showers, parking), with photos and capacity
- No booking button, because public visitors walk in. *(This changes spec 5.4.)*

### 3.5 Booking System (professors and athletes only)
- Choose a **date**
- Choose a **time slot** (รอบ), e.g. 08:00–10:00
- Enter the **purpose**:
  - Professor: subject code and number of students
  - Athlete or coach: team or sport and number of people
- See **how much space is left** in that slot
- **Automatic confirmation** if there is room, with no admin approval needed
- **Cancel at any time** before the slot starts, and the space goes back
- "My bookings" page lists upcoming and past bookings, with a cancel button

## 4. Extra features

### 4.1 Standard gym pages (from Fenriz, not in the spec; confirm with the professor)
- **Pricing / membership** (confirmed rule: **outsiders pay full price, RSU people pay half price**):
  - **Two separate payment types:**

    | Type | What it covers | RSU (50%) | Outsider (100%) |
    |---|---|---|---|
    | **Day pass** (pay per day) | Use the gym any time that one day | ½ × full | full |
    | **Monthly subscription** | Unlimited use from the start date until the expiry date | ½ × full | full |

  - Day pass: pay at the front desk on the day. It is valid until the gym closes that day.
  - Monthly subscription: pay at the front desk (online payment in phase 3). It gets a start date and an expiry date, and the member renews before it expires.
  - At the front desk, RSU people show their student or staff card to get half price.
  - Admins set only the two full prices, and the site works out the RSU prices as 50%, so the prices can't drift apart.
  - Optional: 10-visit passes, if the center wants them.
- **First visit**: how to start, what to bring, rules
- **About & trainers**: history, plus staff/trainer cards (photo, short bio)
- **Contact / Help**: FAQ, contact channels, map, how to get there
- **Privacy policy**: required under Thailand's privacy law (PDPA), because we store personal data and entry logs
- *Skipped:* online shop. Fenriz has one, but the center doesn't need it.

### 4.2 Add-ons from `idea.md`
- **Booking for athletes and faculties** (จองพื้นที่) is now **merged into 3.5**. `idea.md` wanted admin approval, but the spec says confirm automatically. We follow the spec, and admins can still cancel any booking.
- **Entry and exit log** (จดคนเข้าออก), covering every gym user including walk-ins:
  - Phase 2: staff scan a QR code at the door. One scan checks the person in, the next checks them out. Walk-ins and outsiders would need a quick one-time registration to get a QR code. See the open questions.
  - Phase 3: RSU people tap their student card on an RFID/NFC reader. It uses the same log, only the input changes.
- **Faculty usage reports**: built from professor bookings (faculty and subject) and athlete bookings, broken down by faculty, subject, team and month. Exportable to CSV or Excel. This covers the faculty free-use data (ขอใช้ฟรีของคณะ).

### 4.3 Admin pages
- **Dashboard**: today's bookings and how full each slot is, the number of people inside now (phase 2), and new booker accounts waiting to be verified
- **News & events editor**: create, edit and delete posts, with categories, images, and event date/time/place
- **Bookers**: verify new professor and athlete accounts, then list, search, edit or suspend them
- **Bookings**: see bookings per slot, cancel one for a booker, mark no-shows
- **Time slots**: set the slots and capacity for each day, and close days or slots (closed days override everything)
- **Content**: opening hours, equipment, rules, facilities, prices, trainers, FAQ
- **Entry log and reports** (phase 2)

## 5. Booking rules

```
Sign up (professor / athlete) ─► Pending ─► Admin verifies ─► can book

Booking (3.5):
  Booker picks date + slot + headcount ─► room left? ─yes─► Confirmed ─► can cancel until start
                                                    └─no──► "Full" (pick another slot)

Walk-in users: no booking, just come during opening hours.
```
- **Assumption, to confirm:** each slot has a capacity. A booking uses up its headcount, and whatever is left stays open for walk-ins. The alternative is that a booking takes the whole gym or a whole zone; see the open questions.
- **No overbooking.** The space check and the booking must be one database step, so two bookers can't take the last space at the same moment.
- Limit how much one booker can book (e.g. hours per week). The exact limit is in the open questions.
- Send a confirmation or cancellation email. LINE notifications can come later.
- Closed days and closed slots cannot be booked. If admin closes a slot that already has bookings, those bookers get notified.

## 6. Data (rough)

- `users`: name, email, phone, role (booker / admin), booker type (professor / athlete / coach), faculty, sport or team, status (pending / active / suspended)
- `slots`: date, start, end, room or zone, capacity, status (open / closed)
- `bookings`: user, slot, headcount, purpose (subject code or team), faculty, status (confirmed / cancelled / no-show), created_at
- `rooms`: name, capacity, photo, equipment
- `closures`: room (or all), start, end, reason
- `gym_users` (phase 2): name, phone, type (rsu_student / rsu_staff / outsider), student or staff ID
- `payments` (phase 2): gym user, type (day / monthly), amount, rate (rsu / outsider), paid_at, valid_from, valid_until, method (cash / PromptPay / online), recorded by (admin)
- `entries`: gym user, check-in, check-out, method (qr / card). At the door, the system checks for a valid day pass for today or a monthly subscription that hasn't expired.
- `posts`: title, body, images, category, type (news / event), event start, event end, place, published_at
- `categories`: name
- `content`: hours, rules, equipment, facilities, prices, trainers, FAQ

## 7. Tech (suggested; confirm with the university's IT team)

| Option | Pros | Cons |
|---|---|---|
| **Next.js + Supabase** (database, login, file storage) | Fast to build, free tier, handles any-email login and Google login, the database can stop overbooking | Changes to the code need a developer |
| WordPress + booking plugin | Staff may already know it, easy news posting | Slot capacity limits, QR scanning and reports need custom work |
| The university's own servers | Their IT team can maintain it | Unknown, ask first |

Recommendation: **Next.js + Supabase**, unless the university's IT team requires its own hosting.

## 8. Phases

| Phase | Scope |
|---|---|
| **1 — MVP (spec 5.1–5.5)** | Homepage, News & Events, Calendar (with booked slots), Fitness Center, Booking System for professors and athletes, booker sign-up with any email and admin verification, admin (news/events, bookers, bookings, slots, content), Pricing, Contact, Privacy policy |
| **2** | Gym-user records, front-desk payment recording (day pass and monthly), monthly expiry tracking and renewal reminders, QR check-in/out that checks the pass, entry log, income and faculty/subject reports and export |
| **3** | Online payment and renewal of monthly subscriptions, card-tap entry, LINE notifications |

## 9. Open questions (for พี่ไม้ฟืน / the professor)

- [ ] Slot times (e.g. 2 hours each?) and the capacity of each slot?
- [ ] Does a booking take **part** of the gym (its headcount, with the rest left for walk-ins) or the **whole** gym or zone for that time?
- [ ] Booking limits: how many hours per booker per week? How many days ahead can they book?
- [ ] Should cancelling be allowed right up to the start time? Is there a penalty for not showing up?
- [ ] How do we verify professors and athletes: staff ID, team list from the sports office, or an admin check?
- [ ] Is auto-confirm OK (as the spec says), or should admin approve bookings (as `idea.md` said)?
- [ ] Do walk-ins need to register at the front desk (needed for the phase 2 entry log)? Do they pay in cash, by QR PromptPay, or online?
- [ ] News categories we should use?
- [ ] Equipment list, rules, facilities, photos?
- [ ] Full price of a **day pass** and of a **monthly subscription** (RSU pays half)? Do bookings by professors and athletes cost anything?
- [ ] Monthly subscription: is it a calendar month (e.g. 1–31 Dec) or 30 days from the day it is paid? Is there a grace period after it expires?
- [ ] Full equipment list with counts and photos? Who are the staff/trainers, and are they OK being shown on the site?
- [ ] Hosting: will the university's IT team host it, or can we use cloud services (Vercel/Supabase)?
- [ ] Who maintains the site after handover, and what is their technical level?
- [ ] Thai only, or Thai + English?
- [ ] Social media accounts and LINE OA?

---

## 10. Design discussion (later, for the redesign)

Inspiration:
- https://www.fenriz-gym.com/
- https://www.zrk.technology/

Topics to decide:
- Mood: bold and dark "performance gym" vs. clean and bright "university facility"
- RSU brand colors and logo rules
- Fonts: a Thai + Latin pair (e.g. Noto Sans Thai / IBM Plex Sans Thai)
- Mobile-first, because most people will book from their phone
- Calendar look: month grid on desktop, list on mobile
- Booking screen: how to show space left (number, bar, color)
- Photos: real photos of the center are needed
- Motion: the inspiration sites use a lot of animation, but the booking pages should stay simple and fast
