# Kas

An offline money tracker PWA built on the design system from `design-system-v1`
(copied into `src/ds`). Shows how your accounts grow, payday to payday.
All data stays on the phone, in IndexedDB.

Live: https://shaddamalbz.github.io/financial-tracker/

## Run

```
npm install
npm run dev        # http://localhost:5288
npm run build      # type-check + production build into dist/
npm run preview    # serve dist/ (service worker active here, not in dev)
```

## Install on your phone

The app must be served over HTTPS to install. The included workflow
(`.github/workflows/deploy.yml`) publishes `dist/` to GitHub Pages on every push
to `main`:

1. Create a GitHub repo, push this folder.
2. Repo **Settings → Pages → Source: GitHub Actions**.
3. Open `https://<you>.github.io/<repo>/` on the phone.
   - Android Chrome: **Install app** (or Settings → Install Kas).
   - iPhone Safari: **Share → Add to Home Screen**.

The app works offline from the first visit. When a new version is deployed,
it shows an **Update** button instead of reloading by itself.

## How the money works

| Thing | Rule |
|---|---|
| Transfer | Moves money, never counts as spending. Its optional fee does. |
| Adjustment | "Match balance": the difference from your bank app. Neither income nor spending. |
| Cycle | Payday to the day before the next payday. Payday on a weekend → the Friday before. A salary logged 12 days early to 6 days late starts the cycle on its real date. |
| Kept | Income − spending + adjustments in a cycle (= net worth change). |
| Daily budget | Salary account balance (minus a pending payday transfer) ÷ days to payday. |
| Opening balance | Balance at the start of the account's start date. Older transactions are treated as history already inside it. |

All derived numbers are computed in `src/app/data/ledger.ts`; nothing derived is stored.

## Investments (Ajaib, Binance)

Kas never logs in to Ajaib or Binance. You type what you hold (stock: lots
and average price; crypto: amount and optional average price; anything else:
its current value) and Kas fetches **prices only**, sending nothing but ticker
symbols.

| Thing | Rule |
|---|---|
| Money put in | The investment account's ledger balance: starting balance + transfers in − transfers out. |
| Market value | Holdings × last fetched price (IDX: 1 lot = 100 shares). Counted in net worth. |
| US stocks | Shares (fractions allowed) × dollar price × today's USD/IDR rate. Profit splits into the stock's move and the dollar's move when you enter the Rupiah you paid. |
| Profit | Market value − money put in (or, if none is recorded, − cost from average prices). |
| History | One snapshot per day prices refresh; the growth chart uses them for past days. |
| Offline | The last prices are kept and shown with their time. |

Price sources: crypto from Binance's public market data, converted to Rupiah
with CoinGecko's USDT rate (both callable straight from the phone). IDX stocks
from Yahoo Finance, which blocks web pages, so they go through a tiny
Cloudflare Worker in [`worker/`](worker/src/index.js) (free plan):

```
cd worker
npx wrangler@4 login     # opens Cloudflare in the browser, once
npx wrangler@4 deploy    # prints https://kas-prices.<you>.workers.dev
```

Put that address in Settings → Investments (or in `DEFAULT_PRICE_SERVER` in
`src/app/data/prices.ts`). The worker answers only the origins in
`worker/wrangler.toml`, caches each price for a minute and stores nothing.

## Layout

```
src/
  ds/              design system copy (+ comfort density, bottom sheet, chart formatAxis)
  theme/           Manga theme (tokens + skins) and the ドン! burst effects
  app/
    data/          types, IndexedDB, store, ledger math, investments + prices, backup
    screens/       Home (dashboard), Activity, Accounts, Settings, Onboarding
    sheets/        transaction sheet, dialogs
    ui/            small app parts (keypad, chips, segmented, toast, icons)
  sw/              service worker template (filled in at build time)
scripts/make-icons.mjs   renders the PNG icons with local headless Chrome
worker/                  stock-price proxy (Cloudflare Worker)
```

## Backups

Settings → **Export backup (JSON)** saves everything; **Restore from backup**
replaces everything with a file (after a confirmation). CSV export is for
spreadsheets only. The dashboard reminds you when your last backup is over two
weeks old.
