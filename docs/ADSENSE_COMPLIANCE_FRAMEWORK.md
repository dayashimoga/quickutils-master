# QuickUtils AdSense Quality & Compliance Framework

> Reusable engineering, content, legal, SEO, and operational checklist for **all current and future QuickUtils websites/projects** to align with Google AdSense Program Policies, Google Publisher Policies, and Google Search Spam Policies.

---

## 1. Non-Negotiable Technical & Policy Gates (Hard Blockers)

Every site submitted to or monetized with Google AdSense MUST pass all of the following before requesting review:

| Gate | Requirement | How to Verify |
| :--- | :--- | :--- |
| **1. Valid `ads.txt`** | Served at `https://<domain>/ads.txt` with HTTP 200 and exact entry `google.com, pub-5193703345853377, DIRECT, f08c47fec0942fa0`. Both apex and `www` (via 301 redirect) must resolve cleanly. | `curl -I https://<domain>/ads.txt` |
| **2. Zero Raw Templates or Build Artifacts** | Never deploy raw Jinja2/Handlebars/Markdown templates (`src/templates/`) to `dist/` or list them in `sitemap.xml`. No literal `{{ ... }}` or `{% ... %}` in any published HTML. | Run `node scripts/audit_adsense_readiness.js` |
| **3. Real HTTP 404 Page (No Soft 404s)** | Include a root `404.html` with `<meta name="robots" content="noindex, follow">`, **zero AdSense scripts/ad slots**, and helpful navigation back to core pages. Exclude `404.html` from `sitemap.xml`. | Request `/non-existent-test-url` → HTTP 404 |
| **4. Consistent Brand Identity** | Zero legacy brand leftovers (`DailyLift`, placeholder names, generic template footers) on any page or generated article. | Automated grep on `dist/` |
| **5. Zero "Coming Soon" / Broken UI** | Never ship placeholder buttons (`alert('Coming soon')`), empty grids, or broken internal links (`/tools/`, `/opensource/`, dead subdomains). | Automated audit + manual click-through |
| **6. Ad Placement Restraint** | Never place AdSense code or ad slots on `404.html`, legal-only pages (`privacy.html`, `terms.html`, `affiliate-disclosure.html`, `contact.html`), or screens with thin/zero content. Never load `adsbygoogle.js` twice on one page. | Automated HTML check |

---

## 2. Essential Trust & Legal Pages (Required on Every Domain)

Every standalone QuickUtils site must link these pages consistently from the global header/footer (including generated blog/article pages):

1. **About (`about.html`)**: Clear mission, editorial/engineering standards, accurate project stats, human accountability. **Avoid** framing the site as "100% automated" or "auto-generated content."
2. **Contact (`contact.html`)**: Direct working email (`contact@quickutils.top`), expected response time, editorial correction process, bug report link, and GDPR/CCPA privacy request instructions.
3. **Privacy Policy (`privacy.html`)**: Discloses Google AdSense advertising cookies, Google Analytics (GA4), opt-out links (`google.com/settings/ads`, `aboutads.info/choices`), GDPR/CCPA rights, data retention, and children's privacy.
4. **Terms of Service (`terms.html`)**: Scope of service, informational/educational disclaimer (especially for financial/health calculators), intellectual property, and limitation of liability.
5. **Affiliate Disclosure (`affiliate-disclosure.html`)**: Required whenever Amazon Associates or other affiliate links appear; all affiliate links must carry `rel="noopener nofollow sponsored"`.
6. **Cookie Consent (`cookie-consent.js`)**: Visible Accept/Reject banner integrated with **Google Consent Mode v2** (`ad_storage`, `ad_user_data`, `ad_personalization`, `analytics_storage`) and link to `privacy.html`. For EEA/UK/Switzerland traffic, also configure a Google-certified CMP in AdSense → **Privacy & messaging**.

---

## 3. Content Quality & Anti-Thin-Content Standards

Google's "Low Value Content" rejection specifically targets sites that lack substantial original value, editorial curation, or genuine user engagement.

### For Interactive Tool / Utility SPAs
Because AdSense crawlers evaluate static HTML text in addition to rendered DOM, every tool page must include:
- **Pre-rendered meaningful HTML**: Never leave `"Loading..."` placeholders in hero text or primary lists.
- **Substantive Original Documentation (300–600+ words)** below the interactive tool:
  - Clear explanation of what the tool does and who it helps
  - Exact mathematical formulas, methodology, or worked examples
  - Step-by-step usage guide
  - 3–5 genuinely useful FAQs
- **Internal Cross-Links to Related Guides**: Link each calculator to 1–2 deep-dive articles (and vice versa) to improve dwell time and reduce bounce rate.
- **No Link-Farm Blocks**: Do not inject 80–90+ subdomain links into every tool page's static DOM. Keep cross-links contextual (3–6 relevant links max) or behind a user-triggered launcher.

### For Articles & Guides
- **Depth**: Target 800–1,500+ words of accurate, structured, original explanation with worked examples, tables, and practical takeaways.
- **Static Discoverability**: Pre-render article cards and `<a href="blog/<slug>.html">` links into `blog.html` and `index.html` at build time so crawlers discover every article without relying on client-side `fetch()`.
- **Clean Metadata**: Unique `<title>`, `<meta name="description">`, `<link rel="canonical">`, Open Graph, Twitter Card, and valid `Article` JSON-LD on every post.

---

## 4. Technical SEO & Production Readiness Checklist

- [ ] `robots.txt` explicitly allows `*` and `Mediapartners-Google` and declares `Sitemap: https://<domain>/sitemap.xml`.
- [ ] `sitemap.xml` includes only indexable, HTTP 200 canonical pages (no `templates/`, no `404.html`).
- [ ] Every HTML page has a self-referencing `<link rel="canonical">`, single `<h1>`, valid semantic HTML (no unclosed tags), and mobile viewport meta.
- [ ] Security headers (`X-Frame-Options`, `X-Content-Type-Options`, `Referrer-Policy`) configured in `_headers`.
- [ ] `www.<domain>` either redirects (301) to apex `https://<domain>` or is cleanly configured in Cloudflare DNS + Pages.
- [ ] Verified in **Google Search Console** with sitemap submitted and zero "Crawled - currently not indexed" template errors.

---

## 5. Traffic, Engagement & Pre-Resubmission Readiness

Google's AdSense rejection explicitly states:
> *"To qualify for ad serving, a site must provide substantial unique value, establish a consistent presence on the web, and show a level of user interest that supports a commercial advertising partnership."*

Before clicking **"Request review"** in AdSense:
1. **Run the automated gate**: `node scripts/audit_adsense_readiness.js projects/boringwebsite/dist` — must exit `0` with zero errors.
2. **Deploy and verify live endpoints** (`/` , `/ads.txt`, `/robots.txt`, `/sitemap.xml`, `/contact`, `/nonexistent-404`, and sample `/blog/<slug>`).
3. **Complete AdSense account prerequisites**: Add payment info in AdSense → **Payments** and configure EEA/UK GDPR consent messaging in **Privacy & messaging**.
4. **Submit updated sitemap in Google Search Console** and request re-indexing of core pages (and removal of any previously indexed `/templates/*` URLs).
5. **Build genuine user engagement first**: Wait until Search Console shows clean indexing and GA4 reflects real organic/referral visits with healthy engagement time (>30–60s) and lower bounce rate (well below 100%) before requesting re-review.
