// Cloudflare Pages Function: /api/ai-compare
// Uses Cloudflare Workers AI (free tier binding `env.AI`) if bound, or optional BYOK Gemini key,
// with a clean structured JSON response and CORS support.

const HEADERS = {
  'Content-Type': 'application/json; charset=utf-8',
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type'
};

export async function onRequestOptions() {
  return new Response(null, { status: 204, headers: HEADERS });
}

export async function onRequestPost({ request, env }) {
  try {
    const body = await request.json();
    const query = String(body.query || '').trim().slice(0, 160);
    const budget = String(body.budget || '').trim().slice(0, 40);
    const priority = String(body.priority || 'value').trim().slice(0, 40);
    const geminiKey = String(body.geminiKey || '').trim();

    if (!query) {
      return new Response(JSON.stringify({ error: 'Missing product query' }), { status: 400, headers: HEADERS });
    }

    const prompt = `You are a concise, unbiased shopping advisor. Analyze "${query}"${budget ? ` (budget: ${budget})` : ''} prioritizing ${priority}.
Return ONLY valid JSON with this exact shape:
{
  "verdict": "Buy Now | Wait for Sale | Consider Alternative",
  "summary": "2-sentence buying verdict",
  "latestFeatures": ["feature 1", "feature 2", "feature 3"],
  "watchOuts": ["tradeoff 1", "tradeoff 2"],
  "alternatives": [{"name": "Alt 1", "reason": "Why it's a smarter pick"}, {"name": "Alt 2", "reason": "Why it's a smarter pick"}]
}`;

    // 1. User-provided BYOK Gemini API key (never stored server-side)
    if (geminiKey) {
      const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key=${encodeURIComponent(geminiKey)}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [{ parts: [{ text: prompt }] }],
          generationConfig: { responseMimeType: 'application/json' }
        })
      });
      if (r.ok) {
        const d = await r.json();
        const text = d.candidates?.[0]?.content?.parts?.[0]?.text || '{}';
        return new Response(JSON.stringify({ source: 'gemini-byok', advice: JSON.parse(text) }), { headers: HEADERS });
      }
    }

    // 2. Cloudflare Workers AI free tier (if bound as env.AI)
    if (env && env.AI && typeof env.AI.run === 'function') {
      const aiRes = await env.AI.run('@cf/meta/llama-3.1-8b-instruct', {
        messages: [
          { role: 'system', content: 'Output strict JSON only, no markdown fences.' },
          { role: 'user', content: prompt }
        ]
      });
      const raw = aiRes?.response || '';
      const jsonMatch = raw.match(/\{[\s\S]*\}/);
      if (jsonMatch) {
        return new Response(JSON.stringify({ source: 'cloudflare-workers-ai', advice: JSON.parse(jsonMatch[0]) }), { headers: HEADERS });
      }
    }

    // 3. Deterministic structured fallback (zero-cost guaranteed response)
    return new Response(JSON.stringify({
      source: 'smart-heuristic',
      advice: {
        verdict: 'Compare Bank & Exchange Offers Before Buying',
        summary: `Before buying ${query}, compare effective checkout prices across Amazon, Flipkart, and brand stores after HDFC/ICICI/SBI instant discounts and exchange bonuses.`,
        latestFeatures: [
          `Check latest generation specs & warranty coverage for ${query}`,
          'Verify seller rating (>= 4.3★) and open-box delivery eligibility',
          'Compare previous-gen model which often delivers 90% of the experience for 25–35% less'
        ],
        watchOuts: [
          'Watch out for hidden No-Cost EMI processing fees + 18% GST on interest',
          'Verify price history on BuyHatke / PriceHistoryApp to avoid inflated pre-sale MRP'
        ],
        alternatives: [
          { name: `${query} (Previous Gen)`, reason: 'Usually 20–30% cheaper with nearly identical daily performance' },
          { name: 'Value Flagship / Mid-range Rival', reason: 'Compare in the Spec Matrix below to check Value-for-Money score' }
        ]
      }
    }), { headers: HEADERS });
  } catch (err) {
    return new Response(JSON.stringify({ error: err.message }), { status: 500, headers: HEADERS });
  }
}
