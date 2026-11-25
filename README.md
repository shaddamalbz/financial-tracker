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

## Layout

```
src/
  ds/              design system copy (+ comfort density, bottom sheet, chart formatAxis)
  theme/           Manga theme (tokens + skins) and the ドン! burst effects
  app/
    data/          types, IndexedDB, store, ledger math, backup import/export
    screens/       Home (dashboard), Activity, Accounts, Settings, Onboarding
    sheets/        transaction sheet, dialogs
    ui/            small app parts (keypad, chips, segmented, toast, icons)
  sw/              service worker template (filled in at build time)
scripts/make-icons.mjs   renders the PNG icons with local headless Chrome
```

## Backups

Settings → **Export backup (JSON)** saves everything; **Restore from backup**
replaces everything with a file (after a confirmation). CSV export is for
spreadsheets only. The dashboard reminds you when your last backup is over two
weeks old.
