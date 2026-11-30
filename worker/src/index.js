/* Kas stock-price proxy.

   Kas runs entirely on your phone, but Yahoo Finance (the free source of
   IDX prices) refuses requests from web pages. This Worker fetches prices
   on the app's behalf and adds the header browsers need.

   GET /quotes?s=BBCA.JK,TLKM.JK
   → { "quotes": { "BBCA.JK": { "price": 9250, "prevClose": 9200, "currency": "IDR", "time": 1764560400 } },
       "errors": { "XXXX.JK": "not found" } }

   It only ever receives ticker symbols: never quantities, prices you paid,
   or anything else about you. It stores nothing. */

const SYMBOL = /^[A-Z0-9][A-Z0-9.\-=^]{0,19}$/;
const MAX_SYMBOLS = 40;

export default {
  async fetch(request, env) {
    const allowed = String(env?.ALLOWED_ORIGINS ?? "")
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);
    const origin = request.headers.get("Origin") ?? "";
    const cors = {
      "Access-Control-Allow-Origin": allowed.includes(origin) ? origin : (allowed[0] ?? "*"),
      "Access-Control-Allow-Methods": "GET, OPTIONS",
      "Access-Control-Max-Age": "86400",
      Vary: "Origin",
    };
    const json = (body, status = 200, extra = {}) =>
      new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json", ...cors, ...extra } });

    if (request.method === "OPTIONS") return new Response(null, { status: 204, headers: cors });
    if (request.method !== "GET") return json({ error: "GET only" }, 405);

    const url = new URL(request.url);
    if (url.pathname === "/" || url.pathname === "/health") return json({ ok: true, service: "kas-prices" });
    if (url.pathname !== "/quotes") return json({ error: "Not found" }, 404);

    const symbols = [
      ...new Set(
        (url.searchParams.get("s") ?? "")
          .split(",")
          .map((s) => s.trim().toUpperCase())
          .filter(Boolean),
      ),
    ];
    if (symbols.length === 0) return json({ error: "Pass ?s=BBCA.JK,TLKM.JK" }, 400);
    if (symbols.length > MAX_SYMBOLS) return json({ error: `At most ${MAX_SYMBOLS} symbols` }, 400);
    const bad = symbols.filter((s) => !SYMBOL.test(s));
    if (bad.length) return json({ error: `Not a ticker: ${bad.join(", ")}` }, 400);

    const quotes = {};
    const errors = {};
    await Promise.all(
      symbols.map(async (s) => {
        try {
          quotes[s] = await yahooQuote(s);
        } catch (err) {
          errors[s] = err instanceof Error ? err.message : String(err);
        }
      }),
    );
    // Prices move slowly enough: let the browser and Cloudflare reuse an answer for a minute
    return json({ quotes, errors }, 200, { "Cache-Control": "public, max-age=60" });
  },
};

async function yahooQuote(symbol) {
  const path = `/v8/finance/chart/${encodeURIComponent(symbol)}?range=1d&interval=1d`;
  let lastError = "unavailable";
  for (const host of ["query1.finance.yahoo.com", "query2.finance.yahoo.com"]) {
    const res = await fetch(`https://${host}${path}`, {
      headers: { "User-Agent": "Mozilla/5.0 (compatible; kas-prices/1.0)", Accept: "application/json" },
      // Cloudflare edge cache: one upstream request per symbol per minute
      cf: { cacheTtl: 60, cacheEverything: true },
    });
    if (res.status === 404) throw new Error("not found");
    if (!res.ok) {
      lastError = `upstream ${res.status}`;
      continue;
    }
    const body = await res.json();
    const meta = body?.chart?.result?.[0]?.meta;
    if (!meta || typeof meta.regularMarketPrice !== "number") throw new Error("not found");
    return {
      price: meta.regularMarketPrice,
      prevClose: meta.chartPreviousClose ?? meta.previousClose ?? null,
      currency: meta.currency ?? null,
      time: meta.regularMarketTime ?? null,
    };
  }
  throw new Error(lastError);
}
