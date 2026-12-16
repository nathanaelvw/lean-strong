# Lean & Strong (iPhone)

A home dumbbell coach for **fat loss + getting stronger / toned**. It's the sister app of Home Workout
(Android), built as an installable web app: you add it to the iPhone Home Screen, and from then on it
opens full-screen like a normal app, works offline and keeps all data on the phone. You don't need a
Mac, the App Store or an Apple developer account.

Same equipment as Home Workout: an adjustable bench and adjustable dumbbells (4.0–41.5 kg in 1.5 kg steps).

## What's in it

- **Train**: two programs that share one rolling **five-session cycle** (1 → 5, then back to 1, not tied to weekdays):
  1. Lower · Glutes & Quads
  2. Upper · Push & Pull
  3. Walk & Mobility (brisk walk + mobility + core: an easy day)
  4. Lower · Glutes & Hamstrings
  5. Full-Body Burn

  **Program A · Full** sessions take about 45 minutes (41–47). **Program B · Express** sessions take about 25–30 minutes.
  You can switch program at any time and keep your place in the cycle. There's also an optional
  4-week re-entry phase after a break, and deload sessions.
- **How the program serves fat loss**: moderate loads for 8–15 reps, 1–3 reps short of failure, so
  muscle is kept in a calorie deficit. Supersets (X1 → X2, then rest) and a short finisher in every
  strength session keep the sessions dense. The walking day and a weekly walking goal (150 min) plus a daily
  steps goal add movement that is easy to recover from. Starting weights are deliberately light and
  depend on the lifting experience she enters in her profile.
- **Runner** (shared with Home Workout): a warm-up checklist with animated demos and a guided timer, a ramp-up set,
  prefilled weights and reps, a "Beat it" target from the coach (double progression with the light-load, ceiling, bodyweight
  and stall rules), a RIR picker, undo, swaps to equipment-compatible variations, PR celebrations,
  and a rest timer with a beep. The screen stays on where iOS allows it.
- **Fuel**: Mifflin-St Jeor calorie target with a deficit (−300/−400/−500, never below 1,200 kcal), or
  maintenance for a recomp. Also: protein at 1.8 g/kg, a food log built on the 80-food Indonesian guide with portion
  presets, quick entries, whey, copy-the-day-before, and the three sample days scaled to her target.
- **Progress**: weight with a 7-day average and fat-loss trend coaching (target −0.5 to −1 % a week),
  waist and hips, estimated strength per lift, sessions per week and walking minutes per week.
- **Me**: profile and goal, theme, motion, **backup / restore** (a JSON file saved to Files / iCloud Drive), and delete all.

## Putting it on her iPhone

iOS only installs a web app from an **HTTPS** address, so the `iphone-app` folder has to be hosted once.
It's static files only: no server code and no database, and nobody else's data is ever stored on the host.

The easiest free option is Netlify Drop:

1. On a computer, open <https://app.netlify.com/drop> and sign in (free account).
2. Drag the whole `iphone-app` folder onto the page. You get a link like `https://something.netlify.app`.
   (Under *Site configuration → Change site name* you can rename it to something easier to type.)
3. On her iPhone, open that link **in Safari**, tap **Share → Add to Home Screen → Add**.
4. Open **Lean & Strong** from the Home Screen icon and fill in her profile.

GitHub Pages or Cloudflare Pages work too. Any static host serving the folder over HTTPS does.

**Use the Home Screen icon, not Safari.** On iOS the installed app and Safari keep separate storage,
and only the installed app's data is safe from Safari's automatic clean-up of sites that haven't been visited for a while.

## Updating the app later

Edit the files, then run:

```powershell
node tools/build-sw.mjs
node tools/test.mjs
```

and upload the folder again: on Netlify, open the site, go to *Deploys*, and drag the folder onto it. The
app notices the new version next time it is opened and shows **"A new version of the app is ready → Update"**.
It never reloads in the middle of a workout. Her data is not touched by updates.

`build-sw.mjs` regenerates `sw.js`, the offline cache. If you skip it, phones keep running the old version.

## Her data

Everything is stored on the phone (localStorage of the installed app). There is no account and no sync.
Ask her to **save a backup** now and then (Me → Backup → Save a backup → Save to Files). That's the
only way to move to a new phone or recover after deleting the app. Restoring only adds what is
missing, so restoring the same file twice is safe.

## Limits of a web app on iOS

- **Rest timer in the background**: iOS pauses web apps when the screen locks or you switch apps, so
  the end-of-rest beep can't sound while the app is in the background. The countdown itself is
  based on the clock, so it's always correct when you come back, and it beeps then. During a workout,
  keep the app open; set Auto-Lock to 5 minutes or longer if the screen turns off.
- **Steps** can't be read from Apple Health by a web app. She types today's step count from the Health app (Today → Log walk).
- No vibration on iPhone (Safari doesn't support it). There are beeps and visual cues instead.

## Try it on the computer

```powershell
python -m http.server 8765 --directory iphone-app
```

Then open <http://localhost:8765> (the browser's phone view works well). The offline service worker only
runs on HTTPS, so local testing always shows the latest files.

## Files

```
index.html              app shell (icons sprite, nav, confirm sheet)
manifest.webmanifest    Home Screen name, icon, colours
sw.js                   offline cache (generated by tools/build-sw.mjs)
css/                    styles shared with Home Workout (re-coloured), plus lean.css
js/app.js               start-up, router, service worker
js/data/program.js      THE PROGRAMS and all coaching constants: edit here
js/data/ref.js          exercise library, foods, sample days (reference.json, shared with Home Workout)
js/domain/              workout rotation & plans, coaching rules, nutrition, body trend
js/pages/               the screens
js/illustrations/, js/food/, js/charts/, js/runner/, js/lib/   shared with the Home Workout web app
tools/test.mjs          logic tests (programs, coaching, rotation, nutrition, backup)
```
