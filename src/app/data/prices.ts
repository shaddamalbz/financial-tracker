import type { Holding, Quote } from "./types";
import { USD_KEY, quoteKey } from "./invest";

/* ==========================================================================
   Prices. Only ticker symbols ever leave the phone, never what you hold.
   - Crypto: Binance's public market data (no account, no key) in USDT,
     converted to Rupiah with the USDT/IDR rate from CoinGecko.
   - IDX and US stocks: Yahoo Finance through Kas's own tiny proxy (worker/),
     since Yahoo refuses requests from web pages. US prices come in dollars
     and are converted with Yahoo's USD/IDR rate (IDR=X) from the same call.
   ========================================================================== */

/** The deployed worker (worker/ in this repo). Settings → Investments can override it. */
export const DEFAULT_PRICE_SERVER = "https://kas-prices.shaddam-albz.workers.dev";

export interface FetchResult {
  quotes: Record<string, Quote>;
  /** Readable problems, one per failed source or symbol */
  errors: string[];
  offline?: boolean;
}

const TIMEOUT = 12_000;
const STABLE = new Set(["USDT", "USDC", "FDUSD", "DAI", "TUSD"]);

class HttpError extends Error {
  constructor(readonly status: number) {
    super(`HTTP ${status}`);
  }
}

/* Phones often say they're online with no real connection (no signal, Wi-Fi
   without internet), so "offline" is decided by what happened: no server
   answered at all. Reset at the start of each fetchQuotes(). */
let answered = false;
let unreachable = 0;

async function getJSON(url: string): Promise<unknown> {
  let res: Response;
  try {
    res = await fetch(url, { signal: AbortSignal.timeout(TIMEOUT), cache: "no-store" });
  } catch (err) {
    unreachable++; // no connection, DNS failure or timeout
    throw err;
  }
  answered = true;
  if (!res.ok) throw new HttpError(res.status);
  return res.json();
}

/** Rupiah per 1 USDT. */
async function usdtIdr(): Promise<number> {
  try {
    const j = (await getJSON("https://api.coingecko.com/api/v3/simple/price?ids=tether&vs_currencies=idr")) as { tether?: { idr?: number } };
    if (j.tether?.idr) return j.tether.idr;
  } catch {
    /* fall back to the plain dollar rate */
  }
  const j = (await getJSON("https://open.er-api.com/v6/latest/USD")) as { rates?: { IDR?: number } };
  if (!j.rates?.IDR) throw new Error("no USD rate");
  return j.rates.IDR;
}

interface MiniTicker {
  symbol: string;
  lastPrice: string;
  openPrice: string;
}

const BINANCE = ["https://data-api.binance.vision", "https://api.binance.com"];

/** 24 h tickers for some USDT pairs, trying the market-data host first. */
async function tickers(pairs: string[]): Promise<MiniTicker[]> {
  let last: unknown;
  for (const host of BINANCE) {
    try {
      return (await getJSON(`${host}/api/v3/ticker/24hr?type=MINI&symbols=${encodeURIComponent(JSON.stringify(pairs))}`)) as MiniTicker[];
    } catch (err) {
      if (err instanceof HttpError && err.status === 400) throw err; // unknown pair: same answer on every host
      last = err;
    }
  }
  throw last;
}

/** Binance rejects the whole batch if one pair is unknown, so then ask one by one. */
async function binanceTickers(pairs: string[]): Promise<Map<string, MiniTicker>> {
  const found = new Map<string, MiniTicker>();
  try {
    for (const t of await tickers(pairs)) found.set(t.symbol, t);
  } catch (err) {
    if (!(err instanceof HttpError && err.status === 400)) throw err;
    await Promise.all(
      pairs.map(async (p) => {
        try {
          for (const t of await tickers([p])) found.set(t.symbol, t);
        } catch {
          /* reported as not found */
        }
      }),
    );
  }
  return found;
}

async function cryptoQuotes(symbols: string[], out: FetchResult) {
  const at = Date.now();
  let rate: number;
  try {
    rate = await usdtIdr();
  } catch {
    out.errors.push("Couldn't get the dollar rate for crypto prices.");
    return;
  }
  for (const s of symbols) if (STABLE.has(s)) out.quotes[`crypto:${s}`] = { price: rate, at };
  const coins = symbols.filter((s) => !STABLE.has(s));
  if (!coins.length) return;
  try {
    const found = await binanceTickers(coins.map((s) => `${s}USDT`));
    const missing: string[] = [];
    for (const s of coins) {
      const t = found.get(`${s}USDT`);
      if (t) out.quotes[`crypto:${s}`] = { price: Number(t.lastPrice) * rate, prevClose: Number(t.openPrice) * rate, at };
      else missing.push(s);
    }
    if (missing.length) out.errors.push(`Not found on Binance: ${missing.join(", ")}`);
  } catch {
    out.errors.push("Couldn't reach Binance for crypto prices.");
  }
}

interface ProxyReply {
  quotes?: Record<string, { price: number; prevClose: number | null; currency: string | null }>;
  errors?: Record<string, string>;
}

async function stockQuotes(idx: string[], us: string[], server: string, out: FetchResult) {
  if (!server) {
    out.errors.push("Stock prices need the price server: set it in Settings → Investments.");
    return;
  }
  const at = Date.now();
  // Yahoo symbols: BBCA → BBCA.JK; US tickers as they are; IDR=X is the dollar rate
  const ask = [...idx.map((s) => `${s}.JK`), ...us, ...(us.length ? ["IDR=X"] : [])];
  try {
    const j = (await getJSON(`${server.replace(/\/+$/, "")}/quotes?s=${ask.map(encodeURIComponent).join(",")}`)) as ProxyReply;
    const missing: string[] = [];
    for (const s of idx) {
      const q = j.quotes?.[`${s}.JK`];
      if (q && q.currency === "IDR") out.quotes[`idx:${s}`] = { price: q.price, prevClose: q.prevClose ?? undefined, at };
      else missing.push(s);
    }
    if (us.length) {
      const fx = j.quotes?.["IDR=X"]?.price;
      if (!fx) out.errors.push("Couldn't get the dollar rate for US stocks.");
      else {
        out.quotes[USD_KEY] = { price: fx, at };
        for (const s of us) {
          const q = j.quotes?.[s];
          if (q && q.currency === "USD") out.quotes[`us:${s}`] = { price: q.price * fx, prevClose: q.prevClose ? q.prevClose * fx : undefined, at };
          else missing.push(s);
        }
      }
    }
    if (missing.length) out.errors.push(`No stock price for: ${missing.join(", ")}`);
  } catch {
    out.errors.push("Couldn't reach the stock price server.");
  }
}

export async function fetchQuotes(holdings: Holding[], server?: string): Promise<FetchResult> {
  const out: FetchResult = { quotes: {}, errors: [] };
  const symbolsOf = (kind: Holding["kind"]) => [...new Set(holdings.filter((h) => h.kind === kind).map((h) => quoteKey(h).slice(kind.length + 1)).filter(Boolean))];
  const crypto = symbolsOf("crypto");
  const stocks = symbolsOf("idx");
  const us = symbolsOf("us");
  if (!crypto.length && !stocks.length && !us.length) return out;
  if (!navigator.onLine) return { ...out, offline: true };
  answered = false;
  unreachable = 0;
  await Promise.all([
    crypto.length ? cryptoQuotes(crypto, out) : null,
    stocks.length || us.length ? stockQuotes(stocks, us, server?.trim() || DEFAULT_PRICE_SERVER, out) : null,
  ]);
  // Nothing answered: that's being offline, not a broken source. Keep the last prices.
  if (!answered && unreachable > 0) return { quotes: {}, errors: [], offline: true };
  return out;
}
