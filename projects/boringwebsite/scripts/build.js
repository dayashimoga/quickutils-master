/**
 * build.js — Main build script for QuickUtils (quickutils.top)
 * Copies /src → /dist (excluding unused raw Jinja templates),
 * converts blog Markdown → HTML with full QuickUtils branding & legal links,
 * pre-renders static blog cards & daily quote into dist HTML for SEO/crawlers,
 * and generates blog-index.json, robots.txt, and sitemap.xml.
 * Run via: npm run build
 */

const fs = require('fs');
const path = require('path');
const { marked } = require('marked');
const matter = require('gray-matter');

const SITE_URL = process.env.SITE_URL || 'https://quickutils.top';

const ROOT = path.join(__dirname, '..');
const SRC = path.join(ROOT, 'src');
const DIST = path.join(ROOT, 'dist');
const DATA = path.join(ROOT, 'data');
const CONTENT = path.join(ROOT, 'content', 'blog');

const EXCLUDED_SRC_DIRS = new Set(['templates']);

// ── Helpers ──
function cleanDir(dir) {
  if (process.env.IS_DOCKER) return;

  if (fs.existsSync(dir)) {
    const children = fs.readdirSync(dir);
    for (const file of children) {
      const curPath = path.join(dir, file);
      if (fs.statSync(curPath).isDirectory()) {
        cleanDir(curPath);
        try { fs.rmdirSync(curPath); } catch (e) { /* ignore EBUSY on subdirs if mounted */ }
      } else {
        fs.unlinkSync(curPath);
      }
    }
  } else {
    fs.mkdirSync(dir, { recursive: true });
  }
}

function copyRecursive(src, dest, isRootSrc = false) {
  if (!fs.existsSync(src)) return;
  const stat = fs.statSync(src);

  if (stat.isDirectory()) {
    if (!fs.existsSync(dest)) fs.mkdirSync(dest, { recursive: true });
    for (const entry of fs.readdirSync(src)) {
      if (isRootSrc && EXCLUDED_SRC_DIRS.has(entry)) {
        continue;
      }
      copyRecursive(path.join(src, entry), path.join(dest, entry), false);
    }
  } else {
    const parentDir = path.dirname(dest);
    if (!fs.existsSync(parentDir)) fs.mkdirSync(parentDir, { recursive: true });
    fs.copyFileSync(src, dest);
  }
}

function escapeHtmlAttr(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function renderBlogCardsHtml(posts) {
  return posts.map(post => `
        <a href="blog/${post.slug}.html" class="glass-card blog-card">
          <div class="blog-image" style="background: linear-gradient(135deg, hsl(${post.hue || 265}, 40%, 20%), hsl(${post.hue || 200}, 30%, 15%));">
            <div style="display:flex;align-items:center;justify-content:center;height:100%;font-size:3rem;">${post.emoji || '📝'}</div>
          </div>
          <div class="blog-body">
            <div class="blog-meta">
              <span>${post.date}</span>
              <span>${post.readTime || '5 min read'}</span>
            </div>
            <h3>${escapeHtmlAttr(post.title)}</h3>
            <p class="blog-excerpt">${escapeHtmlAttr(post.description)}</p>
          </div>
        </a>`).join('\n');
}

// ── Blog Processing ──
function processBlogPosts() {
  console.log('📝 Processing blog posts...');

  if (!fs.existsSync(CONTENT)) {
    console.log('ℹ️ No blog content directory found, skipping');
    return [];
  }

  const mdFiles = fs.readdirSync(CONTENT).filter(f => f.endsWith('.md'));
  const blogDir = path.join(DIST, 'blog');
  fs.mkdirSync(blogDir, { recursive: true });

  const blogIndex = [];

  const postTemplate = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>{{title}} | QuickUtils Blog</title>
  <link rel="canonical" href="${SITE_URL}/blog/{{slug}}.html">
  <meta name="description" content="{{description}}">
  <meta name="keywords" content="{{keywords}}">
  <meta name="author" content="QuickUtils Editorial Team">
  <meta name="robots" content="index, follow">
  <meta property="og:type" content="article">
  <meta property="og:site_name" content="QuickUtils">
  <meta property="og:title" content="{{title}}">
  <meta property="og:description" content="{{description}}">
  <meta property="og:url" content="${SITE_URL}/blog/{{slug}}.html">
  <meta property="og:image" content="${SITE_URL}/images/og-image.png">
  <meta name="twitter:card" content="summary_large_image">
  <meta name="twitter:title" content="{{title}}">
  <meta name="twitter:description" content="{{description}}">
  <meta name="twitter:image" content="${SITE_URL}/images/og-image.png">
  <link rel="icon" href="data:image/svg+xml,<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 100 100'><text y='.9em' font-size='90'>⚡</text></svg>">
  <link rel="stylesheet" href="../css/style.css">
  <script type="application/ld+json">
  {
    "@context": "https://schema.org",
    "@type": "Article",
    "headline": "{{titleJson}}",
    "description": "{{descriptionJson}}",
    "datePublished": "{{date}}",
    "mainEntityOfPage": "${SITE_URL}/blog/{{slug}}.html",
    "image": "${SITE_URL}/images/og-image.png",
    "author": {"@type": "Organization", "name": "QuickUtils", "url": "${SITE_URL}"},
    "publisher": {"@type": "Organization", "name": "QuickUtils", "url": "${SITE_URL}"}
  }
  </script>
  <!-- Google Analytics GA4 -->
  <script async src="https://www.googletagmanager.com/gtag/js?id=G-QPDP38ZCCV"></script>
  <script>
    window.dataLayer = window.dataLayer || [];
    function gtag() { dataLayer.push(arguments); }
    gtag('js', new Date());
    gtag('config', 'G-QPDP38ZCCV');
  </script>
  <!-- Google AdSense -->
  <script async src="https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=ca-pub-5193703345853377" crossorigin="anonymous"></script>
</head>
<body>
  <div class="bg-glow" aria-hidden="true"></div>
  <nav class="navbar" role="navigation" aria-label="Main navigation">
    <div class="container">
      <a href="../index.html" class="nav-brand"><span class="brand-icon">⚡</span> QuickUtils</a>
      <div class="nav-links" id="navLinks">
        <a href="../index.html">Home</a>
        <a href="../tools.html">Tools</a>
        <a href="../blog.html" class="active">Blog</a>
        <a href="../about.html">About</a>
        <a href="../contact.html">Contact</a>
      </div>
      <button class="nav-toggle" id="navToggle" aria-label="Toggle navigation" aria-expanded="false">
        <span></span><span></span><span></span>
      </button>
    </div>
  </nav>

  <article class="section blog-post-page">
    <div class="container">
      <div class="blog-post-content">
        <div class="blog-post-meta">
          <span>📅 {{date}}</span>
          <span>⏱️ {{readTime}}</span>
          <span>✍️ QuickUtils Editorial</span>
        </div>
        <h1>{{title}}</h1>
        <div class="blog-post-body">
          {{content}}
        </div>

        <div class="glass-card" style="margin-top: var(--space-2xl); padding: var(--space-xl);">
          <h3 style="margin-bottom: var(--space-sm);">Try Our Free Interactive Calculators</h3>
          <p style="color: var(--clr-text-muted); margin-bottom: var(--space-md);">
            Put this guide into practice immediately with our privacy-first browser calculators — Loan EMI, Tax, BMI, Currency, Bill Splitter, and Unit Converter.
          </p>
          <div style="display: flex; gap: var(--space-sm); flex-wrap: wrap;">
            <a href="../tools.html" class="btn btn-primary">Open Free Calculators →</a>
            <a href="../blog.html" class="btn btn-secondary">← All Articles</a>
          </div>
        </div>
      </div>
    </div>
  </article>

  <!-- Ad Slot -->
  <div class="container" style="margin: var(--space-lg) auto;">
    <div class="ad-slot">
      <ins class="adsbygoogle"
           style="display:block"
           data-ad-client="ca-pub-5193703345853377"
           data-ad-slot="8571762456"
           data-ad-format="auto"
           data-full-width-responsive="true"></ins>
      <script>
           (adsbygoogle = window.adsbygoogle || []).push({});
      </script>
    </div>
  </div>

  <footer class="footer">
    <div class="container">
      <div class="footer-grid">
        <div class="footer-brand">
          <a href="../index.html" class="nav-brand"><span class="brand-icon">⚡</span> QuickUtils</a>
          <p>Free, privacy-first online calculators, guides, and specialized developer resource directories.</p>
        </div>
        <div class="footer-col">
          <h4>Pages</h4>
          <a href="../index.html">Home</a>
          <a href="../tools.html">Tools</a>
          <a href="../blog.html">Blog</a>
          <a href="../about.html">About</a>
          <a href="../contact.html">Contact</a>
        </div>
        <div class="footer-col">
          <h4>Network</h4>
          <a href="https://apistatus.quickutils.top">API Status</a>
          <a href="https://tools.quickutils.top">Tools</a>
          <a href="https://boilerplates.quickutils.top">Boilerplates</a>
          <a href="https://cheatsheets.quickutils.top">Cheatsheets</a>
          <a href="https://dailyfacts.quickutils.top">Daily Facts</a>
          <a href="https://prompts.quickutils.top">Prompts</a>
        </div>
        <div class="footer-col">
          <h4>Legal &amp; Social</h4>
          <a href="../privacy.html">Privacy Policy</a>
          <a href="../terms.html">Terms of Use</a>
          <a href="../affiliate-disclosure.html">Affiliate Disclosure</a>
          <a href="../contact.html">Contact Us</a>
          <a href="https://github.com/dayashimoga" target="_blank" rel="noopener">GitHub</a>
        </div>
      </div>
      <div class="footer-bottom">
        <p>&copy; 2026 QuickUtils. All rights reserved.</p>
      </div>
    </div>
  </footer>

  <script src="../js/app.js"></script>
  <script src="../js/cookie-consent.js"></script>
</body>
</html>`;

  for (const mdFile of mdFiles) {
    const raw = fs.readFileSync(path.join(CONTENT, mdFile), 'utf-8');
    const { data: frontmatter, content } = matter(raw);

    const slug = mdFile.replace('.md', '');
    const htmlContent = marked(content);
    const wordCount = content.split(/\s+/).length;
    const readTime = Math.max(1, Math.ceil(wordCount / 200)) + ' min read';
    const title = frontmatter.title || slug;
    const description = frontmatter.description || '';

    const html = postTemplate
      .replace(/\{\{titleJson\}\}/g, JSON.stringify(title).slice(1, -1))
      .replace(/\{\{descriptionJson\}\}/g, JSON.stringify(description).slice(1, -1))
      .replace(/\{\{title\}\}/g, escapeHtmlAttr(title))
      .replace(/\{\{description\}\}/g, escapeHtmlAttr(description))
      .replace(/\{\{keywords\}\}/g, escapeHtmlAttr((frontmatter.keywords || []).join(', ')))
      .replace(/\{\{date\}\}/g, escapeHtmlAttr(frontmatter.date || ''))
      .replace(/\{\{slug\}\}/g, slug)
      .replace(/\{\{readTime\}\}/g, readTime)
      .replace('{{content}}', htmlContent);

    fs.writeFileSync(path.join(blogDir, slug + '.html'), html);

    blogIndex.push({
      slug,
      title,
      description,
      date: frontmatter.date || '',
      readTime,
      emoji: frontmatter.emoji || '📝',
      hue: frontmatter.hue || 265
    });

    console.log(`  ✅ ${slug}.html`);
  }

  blogIndex.sort((a, b) => new Date(b.date) - new Date(a.date));

  return blogIndex;
}

// ── Pre-render Static Blog Links into dist/blog.html & dist/index.html ──
function prerenderBlogGrids(blogIndex) {
  if (!blogIndex || blogIndex.length === 0) return;

  const distBlogPath = path.join(DIST, 'blog.html');
  if (fs.existsSync(distBlogPath)) {
    const blogHtml = fs.readFileSync(distBlogPath, 'utf-8');
    const updatedBlog = blogHtml.replace(
      /(<div class="blog-grid" id="blogGridFull">)[\s\S]*?(<\/div>\s*<!-- \/blogGridFull -->)/,
      `$1\n${renderBlogCardsHtml(blogIndex)}\n      $2`
    );
    fs.writeFileSync(distBlogPath, updatedBlog);
  }

  const distIndexPath = path.join(DIST, 'index.html');
  if (fs.existsSync(distIndexPath)) {
    const indexHtml = fs.readFileSync(distIndexPath, 'utf-8');
    const updatedIndex = indexHtml.replace(
      /(<div class="blog-grid" id="blogGrid">)[\s\S]*?(<\/div>\s*<!-- \/blogGrid -->)/,
      `$1\n${renderBlogCardsHtml(blogIndex.slice(0, 3))}\n      $2`
    );
    fs.writeFileSync(distIndexPath, updatedIndex);
  }
}

// ── Main Build ──
function build() {
  console.log('🔨 Building QuickUtils...\n');

  if (!process.env.IS_DOCKER) {
    cleanDir(DIST);
    console.log('🧹 Cleaned dist/');
  } else {
    console.log('🧹 Skipped cleaning dist/ (Docker environment)');
  }

  // Copy src → dist (excluding src/templates raw Jinja files)
  copyRecursive(SRC, DIST, true);
  console.log('📁 Copied src/ → dist/ (excluded templates/)');

  copyRecursive(path.join(__dirname, '../src/css'), path.join(DIST, 'css'));
  if (fs.existsSync(path.join(__dirname, '../src/images'))) {
    copyRecursive(path.join(__dirname, '../src/images'), path.join(DIST, 'images'));
  }
  console.log('📁 Copied src/css/ and src/images/ → dist/');

  if (fs.existsSync(path.join(__dirname, '../src/ads.txt'))) {
    fs.copyFileSync(path.join(__dirname, '../src/ads.txt'), path.join(DIST, 'ads.txt'));
    console.log('📑 Copied ads.txt to root');
  }

  copyRecursive(DATA, path.join(DIST, 'data'));
  console.log('📊 Copied data/ → dist/data/');

  const blogIndex = processBlogPosts();

  const blogIndexPath = path.join(DIST, 'data', 'blog-index.json');
  fs.mkdirSync(path.dirname(blogIndexPath), { recursive: true });
  fs.writeFileSync(blogIndexPath, JSON.stringify(blogIndex, null, 2));
  console.log(`📑 Generated blog-index.json (${blogIndex.length} posts)`);

  prerenderBlogGrids(blogIndex);

  let robotsTxt = '';
  if (fs.existsSync(path.join(SRC, 'robots.txt'))) {
    robotsTxt = fs.readFileSync(path.join(SRC, 'robots.txt'), 'utf-8');
  } else {
    robotsTxt = `User-agent: *\nAllow: /\n\nUser-agent: Mediapartners-Google\nAllow: /\n`;
  }

  if (!robotsTxt.includes('Sitemap:')) {
    robotsTxt += `\nSitemap: ${SITE_URL}/sitemap.xml`;
  } else {
    robotsTxt = robotsTxt.replace(/Sitemap: .*/, `Sitemap: ${SITE_URL}/sitemap.xml`);
  }

  fs.writeFileSync(path.join(DIST, 'robots.txt'), robotsTxt.trim());
  console.log('🤖 Generated robots.txt');

  require('./generate-sitemap.js');

  const headers = `/*
  X-Frame-Options: DENY
  X-Content-Type-Options: nosniff
  Referrer-Policy: strict-origin-when-cross-origin

/css/*
  Cache-Control: public, max-age=31536000, immutable

/js/*
  Cache-Control: public, max-age=31536000, immutable

/data/*
  Cache-Control: public, max-age=3600`;

  fs.writeFileSync(path.join(DIST, '_headers'), headers);
  fs.writeFileSync(path.join(DIST, '_redirects'), '');
  console.log('☁️ Generated Cloudflare Pages _headers and _redirects');

  console.log('\n✅ Build complete! Output: dist/');
}

build();
