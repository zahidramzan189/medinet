# MediNet — v1.3 launch fixes (Nov 2026)

Fixes for the problems found in customer and pharmacy testing.

| Problem | Cause | Fix |
|---|---|---|
| No message after "Create account"; no error for an existing email | Only a brief toast, after a ~10 s slow response | Success and errors now show **inside the form**: a green "Account created" panel with the verify link and a "Sign in" button, or a red "Account not created" box with the server's reason, and the taken field (email / phone / licence) is highlighted. Login shows "Your account was created" and pre-fills the email. Same for pharmacy registration. |
| Login ~12 s, dashboards ~3–18 s | Redis wasn't running, so every rate-limit check waited for a connection timeout (on Windows `localhost` is tried twice) | Redis is optional: a circuit breaker switches to in-memory limits after one failure (50 checks: 0.25 s, previously 25–50 s). Local `.env` uses `RATE_LIMIT_BACKEND=memory` and `127.0.0.1`. |
| "1 error" / `createRadialGradient … r1 is less than 0` in NetworkGlobe | A hidden (0 px) canvas and a first animation frame with negative time gave negative radii | Drawing is skipped until the canvas has a size; time and every radius are clamped. Tested at 320 px, 390 px and 1440 px with zero console errors. |
| Logged out, or switched to another account by itself | Two refreshes with the same rotating cookie (two tabs, or React dev double effects) were treated as token theft, which revoked the session | 30-second grace window for a token that was just rotated (theft detection still applies after logout or outside the window). Refreshes are serialised across tabs (Web Locks), and sign-in/sign-out is broadcast to all tabs so they always agree. |
| "[Sample] … Pharmacy" shown to customers | Seed data wasn't filtered | One rule, `live_pharmacy()`, hides sample pharmacies from search, lists, detail pages, the assistant and statistics (`SHOW_SAMPLE_DATA=false`). Run `python -m scripts.purge_sample_data` to remove existing sample data. |
| One search counted twice | The results page searched before and after the saved location loaded | Location-based pages wait for the saved location, and the server ignores the same user's identical search within 60 s. |
| "0 m away" | Pharmacy pin and customer location were set from the same spot | Shown as "Under 50 m". |
| framer-motion "non-static position" warning | Scroll container had no position | Fixed. |
| A JWT-looking key in localStorage | Not written by MediNet: the app only stores your saved location and the last registration notice. `localStorage` is shared by every app you've run on `localhost:3000`, so another project put it there. | Nothing to change in MediNet. Clear site data for localhost:3000 once if you like. |

The home page now shows only real data: "Trending on MediNet" (real searches) replaces the made-up activity ticker. Statistics and the cities card only appear once real pharmacies exist. The animated demo tiles are labelled "Example" and no longer use real pharmacy chain names.

# MediNet — v1.2 premium design (Nov 2026)

- **Live 3D network globe** (canvas, no WebGL needed): Pakistan's cities glow and pulse, with stock arcs rising off the
  surface and data pulses travelling along them. Drag to spin it. It pauses when off-screen and stays still if the device
  asks for reduced motion. Used on the home page, the sign-in screens and dashboard welcome banners.
- **Landing page rebuilt**:
  - Moving aurora lighting and a word-by-word headline reveal.
  - A search bar with a rotating light-beam border, plus count-up statistics.
  - Self-running feature tiles: typing search, live map pins, reservation timeline, AI chat and stock bars.
  - Cursor-spotlight tiles, a category marquee, a scroll-driven "four steps" story, a 3D-cross call to action and an
    animated footer.
- **Navigation**: a floating glass bar that condenses on scroll, with a sliding active pill.
- **Dashboards (all 5 roles)**:
  - Dark sidebar with an animated active highlight, breadcrumbs, and a **Ctrl+K command palette** (jump to any page or
    search a medicine).
  - Animated page transitions and a pinging notification badge.
  - Stat cards with spotlight hover, gradient icons and count-up numbers; shimmer loading skeletons; brand-coloured charts.
- **Sign-in and registration**: globe panel plus a frosted form card.
- **Fixed**: headings on dark banners were rendering dark-on-dark.
- Checked by rendering the real components in Chrome (desktop and phone): no runtime errors and no sideways scrolling on mobile.

# MediNet — fixes & improvements (v1.1, Nov 2026)

## 1–2. Verification emails "sent" but never received (customers and pharmacies)
**Cause:** `SMTP_HOST` was empty, so the API only printed the email in its terminal, yet the UI still said
"email sent". Separately, emails were queued on Celery, so without a running worker they were silently dropped
even when SMTP was set.

**Fix:**
- Emails are now sent immediately (`EMAIL_DELIVERY=inline`) and the API reports the **real** result.
- After registering, the new **/check-email** page shows "sent", the exact error (wrong Gmail password, cannot
  connect…), or, in development without SMTP, a **"Verify my email now" button** with the link.
- Resend works when signed out too (`/verify-email` → enter email).
- HTML emails with a button; supports port 587 (STARTTLS) and 465 (SSL); Gmail App Password spaces are handled;
  the From address is matched to the Gmail account automatically.
- **Admin → Settings → Email delivery** shows SMTP status and sends a test email with the exact error.
- Pharmacy owners now get an email when their pharmacy is approved, rejected or suspended.

### Gmail setup (to deliver real emails)
1. Turn on 2-Step Verification: https://myaccount.google.com/security
2. Create an App Password: https://myaccount.google.com/apppasswords
3. In `apps/api/.env`:
   ```
   SMTP_HOST=smtp.gmail.com
   SMTP_PORT=587
   SMTP_USER=yourname@gmail.com
   SMTP_PASSWORD=your16charapppassword
   SMTP_FROM=MediNet <yourname@gmail.com>
   ```
4. Restart the API, then use **Admin → Settings → Send test email**.

## 3. AI assistant showed an error
**Causes:** (a) any server error was returned outside the CORS layer, so the browser hid it and the widget could only
say "trouble connecting"; (b) the site's Content-Security-Policy and CORS only allowed `localhost` exactly, so opening
the site at `127.0.0.1` or a LAN IP blocked every API call; (c) phrases like "how much is Panadol" were wrongly
treated as medical-advice requests.

**Fix:** errors now keep CORS headers; dev mode accepts localhost/127.0.0.1/LAN origins; the web app talks to the API on
the same host it was opened from; the chat endpoint can no longer crash (safe fallback reply); the widget shows the real
error with **Try again**, and still gives useful links if the API is down.

**New:** the assistant now answers with **live data**: stock count, lowest price, nearest pharmacy and distance as
tappable cards; nearest pharmacies (with "delivery" / "24 hours" filters); your latest reservation status; Roman-Urdu
phrases ("panadol kahan milegi"); role-aware help for pharmacists.

## 4. Design
New identity: deep ink with pharmacy green, using the green pharmacy cross as the brand mark. Cartoon doctors, neon
glows and floating capsules were removed. 3D: an extruded, rotating CSS-3D pharmacy cross (hero, sign-in and info pages)
and a pointer-tracking 3D tilt panel on the home page. Both are pure CSS, with no WebGL needed, and they stop when the
OS "reduce motion" setting is on. Dashboards use a light, bordered sidebar with a green active rail, quieter stat cards,
icon-based empty states and cleaner tables and forms.

## 6. Exact location
**Causes:** GPS ran in low-accuracy mode with a 5-minute cache (often off by kilometres); the location was kept only for the
current tab and never saved to the profile; browsers block GPS on `http://192.168.x.x` (only https or localhost).

**Fix / new:**
- High-accuracy GPS that keeps refining for up to 20 s and shows **± accuracy in metres**.
- **Map pin picker**: tap the map or drag the pin to the exact shop or door; address search (OpenStreetMap); the
  address, city and province fill in automatically.
- Pharmacy registration now **requires** an exact pin (no more city-centre coordinates). Pharmacy profile, profile
  setup and **Customer → Settings → My saved location** use the same picker.
- Customers' GPS/map choices are saved to their profile and reused for search, the map and the assistant.
- Clear messages for blocked permission, GPS off, timeout, and non-https access.

## Checks run
- TypeScript (`tsc --noEmit`) and ESLint (Next rules): clean.
- Every frontend API call matched against backend routes: 127 calls, 0 missing.
- Ruff (undefined names, bug patterns) on the API: clean.
- Email engine tested against a local SMTP server (send, HTML part, connection-failure message, dev link).
- Assistant intent tests (14 phrases, including medical-advice refusal and emergency): all pass.
- New API tests in `tests/test_auth.py` for email status, dev link verification, no account enumeration, and chat stability.
- Not run here (dependencies could not be installed in this environment): `pytest`, `next build`, Playwright. Run
  them locally: `make test-api`, `cd apps/web && npm run build`.
