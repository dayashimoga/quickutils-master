// Cloudflare Pages Function: /api/market
// Proxies public Yahoo Finance quote/chart endpoints and RSS market news to JSON.

const CORS_HEADERS = {
  'Content-Type': 'application/json; charset=utf-8',
  'Access-Control-Allow-Origin': '*',
  'Cache-Control': 'public, max-age=300'
};

function parseRssItems(xml, source) {
  const items = [];
  const itemMatches = xml.match(/<item[\s\S]*?<\/item>/gi) || [];
  for (const raw of itemMatches.slice(0, 12)) {
    const title = (raw.match(/<title>(?:<!\[CDATA\[)?([\s\S]*?)(?:\]\]>)?<\/title>/i) || [])[1] || '';
    const link = (raw.match(/<link>([\s\S]*?)<\/link>/i) || [])[1] || '';
    const pubDate = (raw.match(/<pubDate>([\s\S]*?)<\/pubDate>/i) || [])[1] || '';
    if (title && link) {
      items.push({
        title: title.replace(/<[^>]+>/g, '').trim(),
        link: link.trim(),
        pubDate: pubDate.trim(),
        source
      });
    }
  }
  return items;
}

export async function onRequestGet({ request }) {
  const url = new URL(request.url);
  const type = url.searchParams.get('type') || 'news';
  const symbol = (url.searchParams.get('symbol') || '^GSPC').trim();
  const range = (url.searchParams.get('range') || '1mo').trim();
  const interval = range === '1d' ? '15m' : range === '5d' ? '1h' : '1d';

  try {
    if (type === 'chart') {
      const api = `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(symbol)}?range=${encodeURIComponent(range)}&interval=${interval}`;
      const r = await fetch(api, { headers: { 'User-Agent': 'Mozilla/5.0 MarketDigest/2.0' } });
      if (!r.ok) return new Response(JSON.stringify({ error: 'Upstream chart error' }), { status: 502, headers: CORS_HEADERS });
      const data = await r.json();
      const result = data.chart?.result?.[0];
      if (!result) return new Response(JSON.stringify({ error: 'No chart data' }), { status: 404, headers: CORS_HEADERS });
      const ts = result.timestamp || [];
      const closes = result.indicators?.quote?.[0]?.close || [];
      const points = [];
      for (let i = 0; i < ts.length; i++) {
        if (closes[i] != null) points.push({ time: ts[i], value: Number(closes[i].toFixed(2)) });
      }
      return new Response(JSON.stringify({
        symbol: result.meta?.symbol || symbol,
        price: result.meta?.regularMarketPrice ?? null,
        previousClose: result.meta?.chartPreviousClose ?? null,
        points
      }), { headers: CORS_HEADERS });
    }

    if (type === 'quotes') {
      const syms = (url.searchParams.get('symbols') || '^GSPC,^IXIC,^NSEI,^BSESN,GC=F,CL=F').split(',').slice(0, 10);
      const settled = await Promise.allSettled(syms.map(async (s) => {
        const api = `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(s.trim())}?range=1d&interval=1d`;
        const r = await fetch(api, { headers: { 'User-Agent': 'Mozilla/5.0 MarketDigest/2.0' } });
        if (!r.ok) return null;
        const d = await r.json();
        const meta = d.chart?.result?.[0]?.meta;
        if (!meta) return null;
        const price = meta.regularMarketPrice ?? 0;
        const prev = meta.chartPreviousClose ?? price;
        const pct = prev ? ((price - prev) / prev) * 100 : 0;
        return { symbol: meta.symbol || s, price, changePct: Number(pct.toFixed(2)) };
      }));
      const quotes = settled.map((x) => (x.status === 'fulfilled' ? x.value : null)).filter(Boolean);
      return new Response(JSON.stringify({ quotes }), { headers: CORS_HEADERS });
    }

    // Default: RSS news
    const feeds = [
      { url: 'https://feeds.finance.yahoo.com/rss/2.0/headline?s=%5EGSPC,BTC-USD&region=US&lang=en-US', source: 'Yahoo Finance' },
      { url: 'https://www.cnbc.com/id/100003114/device/rss/rss.html', source: 'CNBC Markets' }
    ];
    const settled = await Promise.allSettled(feeds.map(async (f) => {
      const r = await fetch(f.url, { headers: { 'User-Agent': 'Mozilla/5.0 MarketDigest/2.0' } });
      if (!r.ok) return [];
      return parseRssItems(await r.text(), f.source);
    }));
    const news = settled.flatMap((x) => (x.status === 'fulfilled' ? x.value : [])).slice(0, 15);
    return new Response(JSON.stringify({ news }), { headers: CORS_HEADERS });
  } catch (err) {
    return new Response(JSON.stringify({ error: err.message }), { status: 500, headers: CORS_HEADERS });
  }
}
