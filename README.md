# Block Maker

A powerlifting block builder. Design Week 1, ramp it across the block, watch
volume and tonnage add up, then export a styled Excel workbook.

Everything is client-side: your training data lives in the browser's
localStorage and never leaves the device. The only network call the app makes is
the optional donation panel.

> ## 🅿️ Status: parked (July 2026)
>
> The app is complete and working. The donation feature is built and verified
> end to end **except** for a real payment — that needs a Stripe account that
> doesn't exist yet. Nothing is half-finished; see *Resuming* below.

---

## Stack

| | |
|---|---|
| Frontend | Angular 22 (standalone, signals, zoneless), Angular Material + Tailwind 4 |
| UI kit | `projects/ui` — presentation-only component library (`@bm/ui`) |
| Export | `exceljs`, loaded on demand (~950 kB, lazy chunk) |
| API | `server/` — Node, no framework, Stripe Checkout. No database |
| Deploy | Caddy + systemd on a VPS — see [deploy/README.md](deploy/README.md) |

### Layout

```
src/app/domain/     pure training logic — no Angular, no IO, no formatting
src/app/state/      ProjectStore (localStorage), theme, donation client
src/app/features/   one folder per screen
projects/ui/        reusable presentation components
server/             donation API (Stripe) — own package.json
deploy/             Caddyfile, systemd unit, deployment runbook
```

The domain layer is deliberately pure and is where the real logic lives
(`ramp.ts`, `load.ts`, `metrics.ts`, `rpe.ts`). Feature components should stay
thin — resolve a view model in a `computed()` and let the template read
properties.

---

## Running it

```bash
npm install
npm start                 # http://localhost:4200
npm test                  # vitest
npm run lint
npm run build
```

With the donation API too:

```bash
cd server && npm install && npm run build
cp .env.example .env      # add a Stripe test key
set -a && . ./.env && set +a && npm start   # 127.0.0.1:3000
```

`proxy.conf.json` forwards `/api` from the dev server to the API, so the app and
API are same-origin and there is no CORS anywhere.

---

## Donations

Voluntary "support development" panel on the Export page. It is deliberately
**not** a paywall: the export is free and always works.

The one architectural rule worth preserving: **the donation path must never be
able to break the export path.** If the API is unreachable the panel hides
itself and the Download button carries on. Don't couple them.

- Amounts are validated **server-side** (`server/src/donation.ts`) — the client
  proposes, the server decides. Presets are 100/250/500 Kč, min 50, max 50 000.
- Redirect to Stripe-hosted Checkout, so no card data touches this server and
  no Stripe.js ships in the bundle (PCI SAQ A).
- The webhook records payments but grants nothing, because nothing is gated.

---

## Resuming

**To finish the Stripe path** (≈15 minutes):

1. Create a Stripe account — test mode needs only an email, no business details.
2. Copy the test secret key into `server/.env`.
3. `stripe listen --forward-to localhost:3000/api/stripe/webhook` for the
   webhook secret.
4. Donate with card `4242 4242 4242 4242`, then with `4000 0027 6000 3184` —
   EU rules make the 3-D Secure challenge mandatory in production and it is the
   one path never yet tested.

**Open decision — Stripe vs. [ComGate](https://apidoc.comgate.cz/en/api/rest/):**
ComGate is likely the better fit for a Czech audience — roughly 0.98% flat with
no fixed fee (vs. Stripe's percentage **plus** a fixed fee, which costs ~7% of a
100 Kč donation), and it offers Czech instant bank transfer, which Stripe has no
equivalent for. Downsides: no signed callbacks (verify by re-querying
`/2.0/status`), `fullName` + email required at creation time so the panel would
need extra fields, a 16-character `label` limit, and merchant onboarding that
takes days rather than minutes.

Swapping providers touches ~2 files (`server/src/checkout.ts`,
`server/src/webhook.ts`) plus config. **The frontend does not change** — it only
knows `POST /api/donate/checkout` → follow the returned `url`.

**Before going live** (either provider): identity verification, a CZK bank
account, and a public site the provider will review. Also worth an accountant's
ten minutes — money received this way is normally taxable income, not a gift.

---

## Known issues

- **12 unit tests fail** in `app.spec.ts` and `project.store.spec.ts` with
  `localStorage.getItem is not a function`. Pre-existing test-environment
  problem, not app code — but it means the store's own tests currently verify
  nothing. Worth fixing first on return. The domain layer is well covered
  (62 passing) and the store's ramp/capping behaviour is pinned indirectly by
  `ramp.spec.ts`.
- **`xlsx` is still in `package.json`** but nothing imports it, left over from
  the move to `exceljs`. Safe to `npm uninstall xlsx`.
- No i18n. UI is English while the currency is CZK; Stripe Checkout is set to
  `locale: 'auto'`.
