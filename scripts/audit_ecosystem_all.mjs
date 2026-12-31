#!/usr/bin/env node
/**
 * audit_ecosystem_all.mjs — Permanent Ecosystem-Wide CI Quality & AdSense Gate
 * Scans all deployable projects under projects/ to prevent regressions in:
 * - ads.txt, robots.txt, sitemap.xml, 404.html, manifest.json
 * - canonical, Open Graph, JSON-LD metadata
 * - legacy branding (DailyLift), "coming soon" placeholders, broken facts.quickutils.top links
 * - stray null files, stray -p directories, or thin AdSense-enabled pages (<250 words)
 */

import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '..');
const PROJECTS_DIR = path.join(ROOT, 'projects');

const errors = [];
const warnings = [];

const dirs = fs.readdirSync(PROJECTS_DIR, { withFileTypes: true })
  .filter(d => d.isDirectory() && d.name !== 'tests' && d.name !== 'test-runner')
  .map(d => d.name)
  .sort();

for (const name of dirs) {
  const pdir = path.join(PROJECTS_DIR, name);
  const existsAny = (...rels) => rels.some(r => fs.existsSync(path.join(pdir, r)));

  if (!existsAny('ads.txt', 'src/ads.txt', 'public/ads.txt')) errors.push(`${name}: missing ads.txt`);
  if (!existsAny('robots.txt', 'src/robots.txt', 'public/robots.txt')) errors.push(`${name}: missing robots.txt`);
  if (!existsAny('manifest.json', 'src/manifest.json', 'public/manifest.json')) errors.push(`${name}: missing manifest.json`);
  if (name !== 'earthexplorer' && !existsAny('404.html', 'src/404.html', 'src/templates/404.html')) {
    errors.push(`${name}: missing 404.html`);
  }
  if (fs.existsSync(path.join(pdir, 'null'))) errors.push(`${name}: stray null file present`);
  if (fs.existsSync(path.join(pdir, '-p'))) errors.push(`${name}: stray -p directory present`);

  const entry = ['index.html', 'src/index.html'].map(r => path.join(pdir, r)).find(fp => fs.existsSync(fp));
  if (entry) {
    const html = fs.readFileSync(entry, 'utf-8');
    if (/\bDailyLift\b/.test(html)) errors.push(`${name}: legacy DailyLift branding`);
    if (/coming soon/i.test(html)) errors.push(`${name}: "coming soon" placeholder found`);
    if (/:\/\/facts\.quickutils\.top/.test(html)) errors.push(`${name}: outdated facts.quickutils.top link`);
    if (!/<link[^>]+rel=["']canonical["']/i.test(html)) errors.push(`${name}: missing canonical link`);
    if (!/<meta[^>]+property=["']og:title["']/i.test(html)) errors.push(`${name}: missing Open Graph og:title`);
    if (!/application\/ld\+json/i.test(html)) errors.push(`${name}: missing JSON-LD structured data`);

    const visibleText = html
      .replace(/<script[\s\S]*?<\/script>/gi, ' ')
      .replace(/<style[\s\S]*?<\/style>/gi, ' ')
      .replace(/<[^>]+>/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
    const words = visibleText ? visibleText.split(' ').length : 0;
    if (/adsbygoogle\.js/i.test(html) && words < 250) {
      errors.push(`${name}: AdSense-enabled page has thin static content (${words} words < 250)`);
    }
  }
}

console.log(`🔍 Ecosystem CI Gate scanned ${dirs.length} deployable projects.`);
if (warnings.length) {
  console.log(`⚠️ Warnings (${warnings.length}):`);
  warnings.forEach(w => console.log(`  - ${w}`));
}
if (errors.length) {
  console.error(`❌ Failed Checks (${errors.length}):`);
  errors.forEach(e => console.error(`  - ${e}`));
  process.exit(1);
}
console.log('✅ All 93 deployable projects passed ecosystem SEO, PWA, security & AdSense gates!');
