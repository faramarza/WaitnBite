# Wait ’n Bite

**Can I afford this meal?**

Wait ’n Bite is not a calorie counter that happens to show a graph. It is a
weight-goal forecasting app built around one question:

> If I eat this, what does it do to my goal?

Every feature exists to turn a number on a plate into an understandable decision
about a target weight and a target date.

Built with Expo (SDK 57) + React Native + TypeScript, with expo-router for
navigation.

---

## Running it

```bash
npm install
npm start          # then press i / a, or scan the QR code with Expo Go
npm run web        # runs in a browser

npm test           # test suite (136 tests)
npm run typecheck  # tsc --noEmit
```

Camera, barcode scanning and audio need a real device or simulator; everything
else, including the full forecasting engine, runs on web.

---

## The product, screen by screen

### Onboarding → the honest plan

Collects age, sex, height, current weight, goal weight, target date and activity
level, then estimates maintenance calories (Mifflin–St Jeor × activity factor)
and derives a daily target.

**It will not hand back a dangerous calorie target.** If a requested timeline
needs an unsafe intake, the app says so and shows the achievable projection
instead. The user's stated goal stays on screen next to the recommendation, so
the two are never confused:

```
WHAT YOU ASKED FOR                      [TOO FAST]
Lose 30 lb by September 14
7.5 lb per week · not physically reachable

RECOMMENDED PROJECTION                  [SAFER PACE]
1,910 cal / day
Maintenance is about 2,542 cal · a 632 daily deficit · 1.3 lb per week

ESTIMATED GOAL DATE
April 14
```

The rails (`src/domain/safety.ts`), all conventional conservative guidance for
healthy adults:

| Limit | Value |
|---|---|
| Absolute daily floor | 1,500 kcal (male) / 1,200 (female) / 1,350 (other) |
| Never below | ~90% of estimated BMR |
| Max deficit | 25% of maintenance |
| Max loss rate | 1% of body weight per week, hard-capped at 2 lb/week |
| Max gain rate | 0.75 lb/week, surplus capped at +500 kcal |

The goal *weight* is never silently changed — only the date moves, and the app
explains why.

### Dashboard

Answers three questions before you finish reading it:

1. **How much can I eat today?** — a large circular progress ring showing the
   day's budget, consumed and remaining. Green comfortably inside budget, amber
   from 85%, red at or above. Going over draws a second inset overflow arc.
2. **Can I afford this meal?** — one large button, always in the same place.
3. **Am I still on track?** — projected weight and projected goal date, with one
   plain-language line explaining any movement.

### “Can I afford this meal?” — the signature flow

Four ways in, one destination:

| Path | Notes |
|---|---|
| Take a photo | `expo-camera` → `VisionService` |
| Upload a photo | `expo-image-picker` → `VisionService` |
| Describe it (typed or spoken) | Voice records with `expo-audio`, transcript is always shown editable before parsing |
| Scan a barcode | `expo-camera` barcode scanner → Open Food Facts |

Then:

1. **Review** — every detected item is editable: re-portion with a stepper,
   rename it, correct its calories, or delete it. Photo estimates always carry a
   range (`likely 1,160–2,010 cal`) and a confidence level, because portion size
   from a 2-D photo is genuinely uncertain.
2. **Verdict (Before-I-Eat)** — the meal is **not** logged. Instead:

```
You can eat this, but you’ll finish approximately 486 calories
above today’s target.

≈ 0.14 lb  of progress — about three-quarters of a day’s deficit

This meal            1,546     (likely 1,160–2,010)
Already eaten          850
Today’s total        2,396
Daily target         1,910
Over target            486

BEFORE THIS MEAL  →  AFTER THIS MEAL
April 14             April 15
```

   Calories are abstract; pounds are not, so the overage is translated into
   **progress forgone** — `overage ÷ 3,500` — and into the share of today's
   planned deficit it represents (which is exactly why the date moves one day
   and not two). The wording is careful: this is loss that doesn't happen, not
   weight that appears on the scale. A single meal doesn't change body weight
   by a precise amount; this is what it does to the *trend*.

3. **Three choices**: Eat it anyway · Adjust the meal · Find a lighter option.

### Meal adjustment

Ranked, per-item suggestions ("Skip the french fries −420", "Half the burrito
−638"), with the smallest single change that closes the gap flagged *enough on
its own*. A "lighter options" tab offers swaps from the nutrition database. The
forecast, the over/under number and the pounds-of-progress figure all update
instantly with every tap — watching `0.14 lb` fall to `0.00` is what makes a
trim feel worth doing.

### Daily timeline

Everything eaten, grouped by meal, with total / target / remaining and a status.
Any entry is one tap from being corrected — an estimate you can't fix is worse
than no estimate.

### Weight tracking

Start, current (trend), goal, total change, average weekly change and projected
goal date, over a calm trend chart. Readings feed an exponentially weighted
trend line (10-day half-life) so a salty Tuesday doesn't rewrite the goal date.

---

## The forecasting engine

`src/domain/forecast.ts` is the heart of the product. It does **not** divide
pounds by 3,500 once.

**Day-by-day simulation.** Each simulated day recomputes BMR from the current
weight, applies the activity multiplier and a slowly-ramping metabolic
adaptation term (up to 5%, ~60-day time constant), and moves weight by the
energy balance. Projections therefore decelerate the way real weight loss does,
instead of promising a straight line forever. If a goal isn't reachable at the
current intake, the app says so and reports the weight the user would settle at.

**Rolling intake, not single meals.** Future intake is the plan target adjusted
by an exponentially weighted drift over completed logged days (7-day half-life,
21-day window), damped by a confidence factor that reaches full strength after
10 logged days. Two consequences that matter:

- Days with **no logged food are treated as unknown, not as zero-calorie days.**
  Forgetting to log must never fake a huge deficit.
- **Today counts as `max(consumed, target)`.** Logging a small breakfast can't
  make the app promise a faster goal date; going over target does move it.

**Trend weight, not scale weight.** Projections start from the smoothed trend
line, so day-to-day water swings don't move the forecast.

**Before/after comparison.** `assessMealImpact` runs the whole forecast twice —
with and without the candidate meal — and reports the difference in whole days.
Sub-day precision on a body-weight projection would be theatre.

**Progress cost** (`src/domain/progress.ts`) converts an overage into the unit
people actually feel: `overage ÷ 3,500` pounds of planned loss not made, plus
the share of today's deficit that represents. The deficit denominator is
recomputed from current trend weight — maintenance falls as you get lighter, so
a fixed number would drift out of date. The copy never presents this as weight
gained.

Status is derived by comparing the live projection against the plan's promise
(every day exactly on target): on track (±2 days), slightly off (≤7), or a new
projection beyond that.

---

## Tone

The app is a decision assistant, not a diet scold. All user-facing strings live
in `src/domain/copy.ts` so the voice stays consistent. It never says "you
failed" or "you were bad today". It says:

> You’re 240 calories above today’s target. Your overall goal is still achievable.

> At your current pace, your projected goal date moved from October 14 to October 16.

Notifications follow the same rule — informative, at most one per category per
day, and every category individually switchable:

- Before dinner: "You have 720 calories available today."
- Near the budget: "You're at 90% of today's calorie budget."
- After a pattern shift: "Your current eating pattern has shifted your projected goal date by about 4 days."
- When it's going well: "You've been on target 6 of the last 7 days."

---

## Architecture

```
app/                       expo-router routes
  _layout.tsx              providers, hydration, bootstrap
  onboarding/              welcome → setup steps → plan reveal
  (tabs)/                  index (dashboard) · timeline · weight · settings
  afford/                  index · camera · barcode · describe → review → verdict → adjust
  log/                     manual entry · food search
  meal/[id].tsx            correct a logged meal
  forecast.tsx             how the projection is built
  goal.tsx · weigh-in.tsx · paywall.tsx

src/
  domain/                  pure TypeScript, no React, fully unit-tested
    energy · safety · forecast · intake · weightTrend · suggestions
    budget · progress · copy · date · units · types
  services/                every external capability behind an interface
  state/                   store · actions · derived hooks · entitlements
  components/              design-system UI kit
  theme/                   tokens, light/dark palettes
  data/foods.ts            offline food reference (~90 foods)
supabase/schema.sql        tables, RLS policies, scan-quota function
server/                    vision proxy (Cloudflare Worker) — the only server
__tests__/                 136 tests
```

The domain layer has no React and no React Native imports, which is why the
whole forecasting model is testable in plain Node.

### Pluggable services

Every external capability sits behind an interface in `src/services/types.ts`,
selected in one place (`src/services/index.ts`) from
`app.json → expo.extra.waitnbite`. Set an endpoint and the app uses it; leave it
unset and it falls back to a bundled offline implementation so the product is
fully demonstrable without keys.

| Capability | Interface | Bundled default | Production path |
|---|---|---|---|
| Nutrition database | `NutritionService` | Local food table + text parser | `HttpNutritionService` → USDA FoodData Central, Nutritionix, … |
| AI vision | `VisionService` | Deterministic on-device stub | `HttpVisionService` → hosted multimodal model or food-recognition vendor |
| Barcode | `BarcodeService` | Offline sample table | `OpenFoodFactsBarcodeService` (live, no key needed) |
| Speech-to-text | `SpeechService` | Stub transcript | `HttpSpeechService` → any STT endpoint |
| Auth | `AuthService` | Anonymous device identity | `SupabaseAuthService` — Apple, Google, email code |
| Sync | `SyncService` | Unavailable (local only) | `SupabaseSyncService` — last-write-wins over meals, weights, profile |
| Subscriptions | `SubscriptionService` | On-device entitlement | `RevenueCatSubscriptionService` — real receipts and restore |
| Analytics | `AnalyticsService` | Console sink | `HttpAnalyticsService` (Segment-shaped batching) |
| Push & local notifications | `NotificationService` | `expo-notifications` | Same interface for remote push |

Remote implementations fall back to the offline one on failure — a dropped
network degrades the estimate, it doesn't block logging.

---

## Backends: what needs a server, and what doesn't

Wait 'n Bite runs with **zero configuration** — no account, no server, no keys.
Every backend below is optional and additive; each key you set in
`app.json → expo.extra.waitnbite` lights up one capability, and anything left
unset falls back to the bundled offline implementation.

| Capability | Needs a server? | Provider |
|---|---|---|
| Forecasting, logging, timeline, weight trend | **No** — on device | — |
| Barcode scanning | **No** — public, keyless | Open Food Facts |
| Local notifications | **No** | `expo-notifications` |
| Accounts, backup, multi-device sync | Managed, none of your own | Supabase |
| Subscriptions | Managed, none of your own | RevenueCat |
| **AI photo analysis** | **Yes — unavoidably** | `server/` (Cloudflare Worker) |

The vision proxy is the one thing you cannot skip if you want real photo
scanning. A model API key shipped inside the app can be extracted from the
bundle and spent by someone else; there is no client-side fix. See
`server/README.md`.

### Every key, and where it goes

**Nothing below is required to run the app.** With zero keys you get manual
logging, the full forecasting engine, weight tracking, barcode scanning, and a
deterministic demo stand-in for photo analysis.

| Key | Where it lives | Secret? | Needed for |
|---|---|---|---|
| `ANTHROPIC_API_KEY` | Worker secret (`wrangler secret put`) | **Yes — never in the app** | Real AI photo analysis |
| `SUPABASE_SERVICE_KEY` | Worker secret | **Yes — never in the app** | Proxy verifying callers + quota |
| `supabaseUrl` | `app.json → extra.waitnbite` | No | Accounts, backup, sync |
| `supabaseAnonKey` | `app.json → extra.waitnbite` | No — designed to ship | Accounts, backup, sync |
| `visionApiBaseUrl` | `app.json → extra.waitnbite` | No | Pointing the app at your worker |
| `revenueCatIosKey` / `revenueCatAndroidKey` | `app.json → extra.waitnbite` | No — public SDK keys | Real subscriptions |
| `nutritionApiBaseUrl` / `nutritionApiKey` | `app.json` / worker | Key: yes | Only if replacing the bundled food table |
| `analyticsEndpoint` / `analyticsWriteKey` | `app.json → extra.waitnbite` | No | Product analytics |
| *(none)* | — | — | Barcode scanning — Open Food Facts is public and keyless |

Two keys are genuinely secret, and both live only on the worker. Everything in
`app.json` is compiled into the bundle and must be assumed public — the Supabase
anon key and the RevenueCat SDK keys are designed for that; a model API key is
not, which is the entire reason `server/` exists.

Sign in with Apple and Google need **no keys in the app**: their client IDs and
secrets are configured in the Supabase dashboard, and the app only ever handles
the resulting session token.

### Setup

```bash
# 1. Accounts + sync
#    Create a Supabase project, run supabase/schema.sql in the SQL editor, then
#    set supabaseUrl + supabaseAnonKey in app.json.

# 2. Subscriptions
#    Create a RevenueCat project with an entitlement identified as "pro",
#    then set revenueCatIosKey / revenueCatAndroidKey.

# 3. AI photo analysis
cd server && npm install
npx wrangler secret put ANTHROPIC_API_KEY      # the key the app must never see
npx wrangler secret put SUPABASE_SERVICE_KEY
# set SUPABASE_URL in wrangler.toml, then:
npx wrangler deploy
#    finally set visionApiBaseUrl in app.json to the deployed URL.
```

### Where data actually lives

There are four stores, and only one of them is a database:

| Store | What's in it | When it's used |
|---|---|---|
| **AsyncStorage** (on device) | `wnb.state.v1` — profile, plan, every meal, every weigh-in, settings, usage counters. Plus `wnb.auth.user` (device identity) and `wnb.subscription.status` (local billing fallback). | **Always.** This is the working copy. |
| **Postgres** (Supabase) | `meals`, `weight_entries`, `profiles`, `scan_usage` | Only when signed in |
| **Bundled JS** | `src/data/foods.ts` — ~87 foods, compiled into the app | Always, for search and text parsing |
| **Open Food Facts** | Packaged-food lookups by barcode | On each barcode scan |

**The app never queries Postgres to render a screen.** Every read the UI makes
goes to in-memory state hydrated from AsyncStorage, which is why the whole
product works on a plane. The database is a replica the sync service reconciles
with in the background:

```
pull   select * from meals where user_id = auth.uid() and updated_at > <cursor>
merge  last-write-wins in src/domain/merge.ts (pure, tested)
push   upsert the rows whose local copy is newer
```

Four SQL statements total, all through PostgREST via `@supabase/supabase-js`.
No ORM, no migrations framework — `supabase/schema.sql` is the whole schema.

The one server-side write the app can't do itself is the scan counter:
`consume_ai_scan(p_limit)` is a security-definer function the worker calls, so
the free quota is decided in Postgres rather than on a device that could reset
it. Users can read their own count and nothing else.

> **Known limitation.** `updated_at` is stamped by the device's clock. A phone
> with a badly wrong clock can write a future timestamp that wins every merge
> and skips past the pull cursor. Server-authoritative timestamps or a Lamport
> clock would fix it; last-write-wins with client clocks is the accepted
> trade-off for a single-user-per-account app.

> **A trap worth knowing.** Do not leave a config key as `null` and assume the
> code sees `null` — Expo serialises it into the bundle as `{}`, which is
> truthy. `src/services/config.ts` treats only non-empty strings as configured,
> for exactly this reason; there's a regression test pinning it.

### Untrusted input

Three sources feed the app data it doesn't control: persisted storage, synced
rows, and the config block. All three are treated as untrusted:

- **Storage** — `store.hydrate()` cannot throw. Unparseable JSON, a collection
  that isn't an array, or null entries all degrade to empty rather than
  bricking the boot. Records written before sync existed are stamped from
  `loggedAt`, not from "now".
- **Synced rows** — validated on the way in; a row whose `items` isn't an array
  becomes an empty meal instead of crashing every screen that totals a day.
- **Day keys** — validated before formatting, so a malformed one renders as
  `—` rather than the literal `undefined NaN`.

Boot is failure-tolerant end to end: auth, billing and sync are each attempted
independently and a failure is logged, never thrown. The local app works with
all three down.

### Accounts are optional on purpose

Signing in is never forced at onboarding. The app works forever without an
account, and the prompt to create one appears where the value is obvious —
Settings, and the moment someone would lose data. Signing in *adopts* whatever
is on the device; nothing is wiped and nothing uploads until sync runs.

### How sync works

Offline-first, last-write-wins (`src/domain/merge.ts`):

- Every meal and weigh-in carries `updatedAt`. The later stamp wins.
- Deletes are **tombstones**, not absences — otherwise a record deleted on one
  phone would be recreated by the next pull. They're purged after 60 days.
- Ties break toward the remote copy so every device converges on the same
  answer instead of each keeping its own.
- The merge is idempotent, so an interrupted sync is simply retried.
- Syncs run on launch, on foreground, and debounced after edits — never two at
  once.
- **Photos stay on the device.** Only numbers are backed up.
- **Settings are not synced** — appearance and notification times belong to a
  device, not a person.

Security is row-level: the anon key that ships in the app grants nothing, and
every policy in `supabase/schema.sql` is keyed to `auth.uid()`. The free-scan
quota lives in Postgres behind a security-definer function, because a counter
the client owns is a counter the client can reset.

---

## Business model

Freemium, declared in one table (`src/state/entitlements.ts`) so pricing
experiments don't mean hunting through screens.

**Free** — manual food logging · calorie tracking · weight tracking · the plan's
goal date · **5 AI meal scans a month**.

**Wait ’n Bite Pro** — unlimited AI photo analysis · voice logging · barcode
scanning · live goal forecasting · "Can I afford this meal?" goal-date impact ·
meal adjustment recommendations · advanced trends and projections.

The free tier is deliberately a usable app rather than a demo: it keeps the
plan and the daily budget, and Pro adds the *live* forecasting layer on top.
Locks explain what they unlock rather than just blocking.

---

## Testing

```bash
npm test
```

136 tests over the domain layer, the config reader, the malformed-input paths
and the worker↔app contract — the parts that make claims about people's bodies, the part that decides
which backends are live, and the parts fed by data we don't control:

- Mifflin–St Jeor against a hand-computed case; activity scaling
- Safety rails: aggressive timelines are refused, floors respected, deficits
  capped, past dates handled, gain plans limited
- Simulation: reaches goals, decelerates over time, reports unreachable goals
  and a settling weight, honours goal direction
- Forecast: on-track detection, drift from sustained overeating, unlogged days
  not counted as zeroes, trend-not-scale projection
- Meal impact: the 810 kcal / 200 over example end to end, bounded goal-date
  movement, no movement when the meal fits
- Rolling intake: recency weighting, confidence damping, streaks
- Meal adjustments: ranking, phrasing, single-change and stacked recommendations
- Text parsing: quantities, fractions, size words, unit-vs-name disambiguation
- Progress cost: pounds forgone, share of a day's deficit, deficit recomputed
  from current weight, and copy that never claims weight was gained
- Sync merge: last-write-wins, tie-breaking toward remote so devices converge,
  deletes that survive a stale remote copy, idempotency, tombstone retention
- Config reading: the `null`-becomes-`{}` trap that crashed the app on boot
- Chart geometry: a projection with no weigh-ins (the guard that checked the
  wrong array), zero-span scales, points staying inside the canvas
- Boot resilience: hydrating from unparseable JSON, wrong-typed collections,
  null entries, and pre-sync records with no timestamps
- Malformed input: day keys that would render as "undefined NaN", meal items
  that aren't an array
- Vision contract: the worker's real payload contains every field the app
  reads, with ranges repaired and non-numeric calories coerced — the one
  boundary TypeScript can't police, since the two sides are separate projects

---

## Not medical advice

Wait ’n Bite produces estimates from general population formulas. It is not
medical advice and does not diagnose or treat anything. The app says so at
onboarding and in Settings, and refuses to help anyone eat below the safety
floor.
