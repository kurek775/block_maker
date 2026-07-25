# Deploying Block Maker + donation API

Two artifacts on one VPS behind one domain:

```
                    Internet (443 only)
                           │
                    ┌──────▼──────┐
                    │    Caddy    │  automatic TLS
                    └──┬───────┬──┘
              /api/*   │       │   everything else
                       ▼       ▼
        node dist/index.js   /var/www/block-maker/current/browser
        127.0.0.1:3000       (Angular static bundle)
        systemd
                       │
                       ▼
                 api.stripe.com          no database
```

Same origin for app and API, so there is **no CORS** anywhere. There is no
database: Stripe's dashboard is the system of record for payments.

---

## 1. Local development

Three terminals.

```bash
# 1. API (needs test keys — see server/.env.example)
cd server
cp .env.example .env      # fill in STRIPE_SECRET_KEY
npm install && npm run build
set -a && . ./.env && set +a && npm start

# 2. Stripe CLI: forwards real test events to localhost and prints the
#    webhook signing secret. Paste that whsec_… into .env and restart the API.
stripe listen --forward-to localhost:3000/api/stripe/webhook

# 3. Angular (proxy.conf.json forwards /api → 127.0.0.1:3000)
npm start
```

Then open <http://localhost:4200>, go to a block → Export, and donate.

**Test cards** (any future expiry, any CVC):

| Card | Behaviour |
|---|---|
| `4242 4242 4242 4242` | succeeds immediately |
| `4000 0027 6000 3184` | requires 3-D Secure — **test this one**, EU SCA makes the challenge mandatory in production |
| `4000 0000 0000 9995` | declined (insufficient funds) |

Verify in the API log that `[donate] completed` appears with `livemode:false`.

---

## 2. Server preparation (once)

```bash
sudo adduser --system --group --home /srv/block-maker blockmaker
sudo mkdir -p /srv/block-maker /var/www/block-maker/releases /etc/block-maker
sudo chown -R blockmaker:blockmaker /srv/block-maker /var/www/block-maker
```

Secrets go in a root-owned file, never in the repo:

```bash
sudo tee /etc/block-maker/api.env >/dev/null <<'EOF'
STRIPE_SECRET_KEY=sk_live_…
STRIPE_WEBHOOK_SECRET=whsec_…
PUBLIC_BASE_URL=https://your-domain.tld
HOST=127.0.0.1
PORT=3000
EOF
sudo chown root:blockmaker /etc/block-maker/api.env
sudo chmod 640 /etc/block-maker/api.env
```

Install the unit and the web server config:

```bash
sudo cp deploy/block-maker-api.service /etc/systemd/system/
sudo systemctl daemon-reload && sudo systemctl enable --now block-maker-api
journalctl -u block-maker-api -f          # expect "STRIPE LIVE MODE"

sudo cp deploy/Caddyfile /etc/caddy/Caddyfile   # edit the domain first!
sudo systemctl reload caddy
```

> Point DNS at the box **before** reloading Caddy, or the certificate request fails.

---

## 3. Deploying a new version

Frontend — release directories with a symlink swap, so a bad deploy is one
`ln -sfn` away from being reverted:

```bash
npm ci && npm run build
REL=/var/www/block-maker/releases/$(git rev-parse --short HEAD)
rsync -a --delete dist/block-maker/ user@vps:$REL/
ssh user@vps "ln -sfn $REL /var/www/block-maker/current"
```

Keep the previous 2–3 releases on disk. **This matters:** a browser holding a
cached `index.html` after a deploy will request lazy-chunk filenames
(`chunk-…js` for `export-view`, `xlsx-writer`, `week-designer`) that no longer
exist, which surfaces as "failed to load chunk". The Caddyfile already sets
`no-store` on `index.html` to shrink that window; keeping old releases closes it.

API:

```bash
ssh user@vps 'cd /srv/block-maker && git pull && cd server \
  && npm ci --omit=dev && npm run build \
  && sudo systemctl restart block-maker-api'
```

---

## 4. Going live

Test mode first — get a real end-to-end donation working with `sk_test_` keys
before any of this.

1. **Activate the Stripe account**: business/individual details, identity
   verification, CZK bank account for payouts.
2. **Register the webhook**: Dashboard ▸ Developers ▸ Webhooks ▸
   `https://your-domain.tld/api/stripe/webhook`, events
   `checkout.session.completed` and `checkout.session.expired`.
3. **Copy the *live* signing secret** into `/etc/block-maker/api.env`. It is a
   **different value** from the one `stripe listen` gave you — reusing the test
   secret is the classic "worked locally, 400s in production" failure.
4. `sudo systemctl restart block-maker-api` and confirm `STRIPE LIVE MODE`.
5. Send one real donation, then refund yourself from the dashboard.

### Before you switch on live keys

- **Stripe reviews your public site.** For donations they expect a clear
  description of what the money is for, contact details, terms and a refund
  policy. A page with just a Donate button is a common reason funds get held.
- **Wording**: unless you are a registered nonprofit, "support development" is
  safer than language implying charitable status.
- **Tax**: money received through Stripe by an individual is normally taxable
  income, not a gift, in most jurisdictions. Worth ten minutes with an
  accountant *before* going live, not after.
- **Fees**: roughly 1.4% + a small fixed amount per transaction for EEA cards.
  This is why the minimum is 50 Kč — below that the fee dominates.

---

## 5. Verifying a deployment

```bash
curl -s https://your-domain.tld/api/health          # {"ok":true,"testMode":false}
curl -s https://your-domain.tld/api/donate/config   # presets and limits
curl -s -o /dev/null -w '%{http_code}\n' \
  -X POST https://your-domain.tld/api/stripe/webhook -d '{}'   # 400, not 404
```

That last one is the important check: **404 means Caddy's SPA fallback is
swallowing `/api`** (the `handle /api/*` block must come first). Stripe would
record delivery failures and eventually disable the endpoint.

---

## Failure modes worth knowing

| Symptom | Cause |
|---|---|
| Webhook 400 "Invalid signature" | Test secret in live env (or vice versa) |
| Webhook 404 | `/api` route ordering in Caddy |
| Donate panel missing entirely | API unreachable — deliberate: export must never break |
| `502 Could not reach the payment provider` | Bad/expired `STRIPE_SECRET_KEY`; see `journalctl` |
| "Failed to load chunk" after deploy | Stale `index.html`; keep old release dirs |
| Service won't start | Missing env var — it fails fast and logs which one |
