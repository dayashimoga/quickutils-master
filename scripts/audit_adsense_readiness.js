#!/usr/bin/env node
/**
 * audit_adsense_readiness.js — Automated AdSense & SEO Readiness Gate
 * Validates a built static site (default: projects/boringwebsite/dist) for
 * critical AdSense policy and technical SEO blockers before deployment/review.
 *
 * Usage: node scripts/audit_adsense_readiness.js [distDir]
 */

import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const targetDir = path.resolve(
  process.argv[2] || path.join(__dirname, '..', 'projects', 'boringwebsite', 'dist')
);

const errors = [];
const warnings = [];

function fail(msg) { errors.push(msg); }
function warn(msg) { warnings.push(msg); }

function walkHtml(dir, base = '') {
  const results = [];
  if (!fs.existsSync(dir)) return results;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    const rel = path.join(base, entry.name).replace(/\\/g, '/');
    if (entry.isDirectory()) {
      results.push(...walkHtml(full, rel));
    } else if (entry.name.endsWith('.html')) {
      results.push({ full, rel });
    }
  }
  return results;
}

if (!fs.existsSync(targetDir)) {
  console.error(`❌ Build directory not found: ${targetDir}`);
  process.exit(1);
}

console.log(`🔍 Auditing AdSense & SEO readiness in: ${targetDir}\n`);

// 1. ads.txt
const adsPath = path.join(targetDir, 'ads.txt');
if (!fs.existsSync(adsPath)) {
  fail('Missing ads.txt in dist root');
} else {
  const adsTxt = fs.readFileSync(adsPath, 'utf-8');
  if (!adsTxt.includes('google.com, pub-5193703345853377, DIRECT, f08c47fec0942fa0')) {
    fail('ads.txt does not contain the verified publisher ID pub-5193703345853377');
  }
}

// 2. robots.txt
const robotsPath = path.join(targetDir, 'robots.txt');
if (!fs.existsSync(robotsPath)) {
  fail('Missing robots.txt in dist root');
} else {
  const robots = fs.readFileSync(robotsPath, 'utf-8');
  if (!/Mediapartners-Google/i.test(robots)) warn('robots.txt does not explicitly allow Mediapartners-Google');
  if (!/Sitemap:\s*https:\/\//i.test(robots)) fail('robots.txt missing HTTPS Sitemap directive');
}

// 3. Essential trust & error pages
for (const reqFile of ['index.html', 'about.html', 'contact.html', 'privacy.html', 'terms.html', '404.html']) {
  if (!fs.existsSync(path.join(targetDir, reqFile))) {
    fail(`Missing required page: ${reqFile}`);
  }
}

// 4. Raw templates leak check
if (fs.existsSync(path.join(targetDir, 'templates'))) {
  fail('Raw templates/ directory was leaked into dist/!');
}

// 5. sitemap.xml checks
const sitemapPath = path.join(targetDir, 'sitemap.xml');
if (!fs.existsSync(sitemapPath)) {
  fail('Missing sitemap.xml in dist root');
} else {
  const sitemap = fs.readFileSync(sitemapPath, 'utf-8');
  if (sitemap.includes('/templates/')) fail('sitemap.xml contains raw /templates/ URLs!');
  if (sitemap.includes('404.html')) fail('sitemap.xml should not index 404.html!');
  if (!sitemap.includes('contact.html')) warn('sitemap.xml does not include contact.html');
}

// 6. Per-HTML page checks
const htmlFiles = walkHtml(targetDir);
const NO_AD_PAGES = new Set(['404.html', 'privacy.html', 'terms.html', 'affiliate-disclosure.html', 'contact.html']);

for (const { full, rel } of htmlFiles) {
  const html = fs.readFileSync(full, 'utf-8');

  // Unrendered template tokens
  if (/\{\{\s*[a-zA-Z0-9_]+\s*\}\}|\{%\s*block\s+/i.test(html)) {
    fail(`${rel}: contains unrendered template syntax ({{ ... }} or {% block %})`);
  }

  // Legacy branding
  if (/\bDailyLift\b/.test(html)) {
    fail(`${rel}: contains legacy "DailyLift" branding`);
  }

  // Coming soon placeholders
  if (/coming soon/i.test(html)) {
    fail(`${rel}: contains "coming soon" placeholder text`);
  }

  // Broken legacy links
  if (/href="\/(tools|opensource)\/"/.test(html)) {
    fail(`${rel}: contains broken internal link (/tools/ or /opensource/)`);
  }
  if (/https:\/\/facts\.quickutils\.top/.test(html)) {
    warn(`${rel}: links to facts.quickutils.top instead of dailyfacts.quickutils.top`);
  }

  // Canonical tag (required on all indexable pages except 404)
  if (rel !== '404.html' && !/<link[^>]+rel=["']canonical["']/i.test(html)) {
    fail(`${rel}: missing <link rel="canonical"> tag`);
  }

  // Duplicate adsbygoogle.js script tag
  const adScriptCount = (html.match(/pagead2\.googlesyndication\.com\/pagead\/js\/adsbygoogle\.js/g) || []).length;
  if (adScriptCount > 1) {
    fail(`${rel}: loads adsbygoogle.js ${adScriptCount} times (must be at most once)`);
  }

  // No AdSense on legal/error pages
  if (NO_AD_PAGES.has(rel) && adScriptCount > 0) {
    fail(`${rel}: should not load AdSense script on legal/utility/error page`);
  }

  // Blog posts must include legal links and cookie-consent
  if (rel.startsWith('blog/')) {
    if (!html.includes('privacy.html')) fail(`${rel}: missing privacy.html link in footer`);
    if (!html.includes('terms.html')) fail(`${rel}: missing terms.html link in footer`);
    if (!html.includes('cookie-consent.js')) fail(`${rel}: missing cookie-consent.js`);
  }
}

console.log(`Scanned ${htmlFiles.length} HTML files.`);
if (warnings.length > 0) {
  console.log(`\n⚠️ Warnings (${warnings.length}):`);
  warnings.forEach(w => console.log(`  - ${w}`));
}
if (errors.length > 0) {
  console.error(`\n❌ Failed Checks (${errors.length}):`);
  errors.forEach(e => console.error(`  - ${e}`));
  process.exit(1);
}

console.log('\n✅ All AdSense & SEO readiness gates passed!');
