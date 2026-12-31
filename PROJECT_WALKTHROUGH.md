# QuickUtils Monorepo — Comprehensive Project Walkthrough

> Complete technical walkthrough of the `quickutils-master` monorepo, its architecture, shared libraries, CI/CD & Cloudflare distribution pipeline, automation scripts, testing setup, and **all 94 projects** in [`projects/`](file:///j:/quickutils/quickutils-master/projects).

---

## 1. Executive Summary & Ecosystem Snapshot

**QuickUtils** is a horizontally scaled monorepo hosting **94 web application directories** under `projects/` (excluding the shared fixture folder `projects/tests/`), deployed individually to **Cloudflare Pages** under subdomains of `quickutils.top` (with `boringwebsite` serving the apex domain `https://quickutils.top`).

| Metric | Value | Source |
| :--- | :--- | :--- |
| Project directories on disk (`projects/`, excl. `tests/`) | **94** | Verified on disk |
| Entries in [`project_config.json`](file:///j:/quickutils/quickutils-master/project_config.json) | **99** (6 legacy/planned not on disk) | Root config |
| Entries in [`terraform/projects.json`](file:///j:/quickutils/quickutils-master/terraform/projects.json) | **93** (`test-runner` omitted) | Terraform map |
| Total project files (excl. `node_modules`, `.git`, `__pycache__`, caches) | **1,741** | Inventory scan |
| Total project source size (excl. `node_modules`/caches) | **24.82 MB** | Inventory scan |
| Projects with `*-utils.js` testable logic modules | **8** | `chessmaster-ai`, `ip-lookup`, `market-digest`, `music-maker`, `network-tools`, `solar-system`, `speed-test`, `web-chess` |
| Projects with `premium_injection.js` | **8** | `city-pathfinding`, `cyber-defense`, `earthquake-explorer`, `logic-simulator`, `procedural-planet`, `quantum-sandbox`, `solar-system`, `space-mission-control` |
| Projects with pre-built `dist/` folder committed | **2** | `chessmaster-ai`, `quickutils-directory` |
| Root Python automation scripts (`scripts/`) | **45** | Root `scripts/` |
| GitHub Actions workflows (`.github/workflows/`) | **6** | Root `.github/` |
| Root test files (`tests/`, excl. `__pycache__`) | **59** (22 `.js` incl. `jsdom-setup.js`, 37 `.py` incl. `conftest.py` & `__init__.py`) | Root `tests/` |
| Analytics & Monetization defaults | GA4, AdSense (`ca-pub-5193703345853377`), Amazon (`quickutils-20`), Ko-fi (`dayatin`), Pinterest verify | [`project_config.json`](file:///j:/quickutils/quickutils-master/project_config.json) |

### Archetype Breakdown (94 Projects)

| Archetype | Count | Description |
| :--- | ---: | :--- |
| **Vanilla JS SPA** | 62 | Frameworkless `index.html` + `style.css` + `script.js` + shared `quickutils-core.{js,css}` + `data/` |
| **Vanilla JS + Py Scripts** | 11 | Interactive browser apps bundled with Python SEO/build `scripts/` and `requirements.txt` (23–25 files each) |
| **Python SEO Directory** | 9 | Jinja2 programmatic SEO static-site generators with `src/`, `data/`, `scripts/`, `tests/`, Docker, and `.github/` |
| **Vanilla JS + Utils** | 6 | Standalone apps separating pure testable logic into `*-utils.js` (note: `market-digest` and `music-maker` also have `*-utils.js`, bringing the total to 8) |
| **Dashboard + Playwright/Vitest** | 2 | `market-digest` and `price-comparator` with dedicated Vitest + Playwright E2E setups and Python data pipelines |
| **Node.js SSG** | 2 | `boringwebsite` and `dailyfacts` — Node.js static-site generators with Jest 90%-coverage suites |
| **Next.js 14 / Three.js** | 1 | `earthexplorer` — TypeScript + Next.js 14 + React Three Fiber + `satellite.js` + Cloudflare Pages Function |
| **Test Fixture** | 1 | `test-runner` — Minimal directory containing `data/database.json` and shared core assets |

---

## 2. Monorepo Top-Level Structure

```text
quickutils-master/
├── .github/workflows/          # 6 CI, deploy, data refresh, domain & orphan cleanup workflows
├── data/                       # Shared root database.json
├── docs/                       # 20 architecture, TRD, setup, SEO, testing, and status docs
├── projects/                   # 94 project directories + tests/ fixture + run_tests.ps1
├── scripts/                    # 45 Python/PowerShell/Bash build, deploy, SEO, & social scripts
├── shared/                     # Shared QuickUtils Core JS v2.3 + CSS design systems
├── terraform/                  # Terraform Cloud config (Cloudflare Pages, DNS CNAMEs, Email Routing)
├── tests/                      # Root Vitest (JS) and Pytest (Python) test suites
├── project_config.json         # Global monetization/analytics defaults + 99 project overrides
├── package.json                # Root Vitest test harness (vitest 3.2, jsdom 26, @vitest/coverage-v8)
├── vitest.config.js            # 8 JS test suites, 90% coverage thresholds across 7 utils modules
├── requirements.txt            # Root Python deps (jinja2, requests, htmlmin, Pillow, pytest, etc.)
├── pytest.ini                  # Pytest config with XML + term-missing coverage on scripts/
├── .coveragerc                 # Coverage exclusion/source rules
├── Dockerfile / Dockerfile.test# Containerized Python/test runners
├── docker-compose.yml / .test  # Local container orchestration
├── ads.txt / robots.txt        # Root monetization and crawler config
├── run_tests_isolated.ps1      # Isolated PowerShell test runner
├── test.ps1                    # Root test entry script
└── *.md / scratch / patches    # Plans (chess_plan.md, chess1_plan.md, chessoverhaul23jun26_plan.md,
                                # plan_adsense_resolution.md) and root utility/patch scripts
```

### Key Root Config & Documentation Files
- [`package.json`](file:///j:/quickutils/quickutils-master/package.json): Defines `test`, `test:coverage`, `test:watch`, and `test:docker` scripts using Vitest 3.2.1 and JSDOM 26.1.0.
- [`vitest.config.js`](file:///j:/quickutils/quickutils-master/vitest.config.js): Runs 8 test suites (`speed-test`, `ip-lookup`, `network-tools`, `market-digest`, `solar-system`, `music-maker`, `web-chess`, `chessmaster-ai`) and enforces **90%** lines/functions/branches/statements thresholds on 7 `*-utils.js` files.
- [`pytest.ini`](file:///j:/quickutils/quickutils-master/pytest.ini): Runs `tests/` with `--cov=scripts --cov-report=term-missing --cov-report=xml`.
- [`requirements.txt`](file:///j:/quickutils/quickutils-master/requirements.txt): `jinja2`, `requests`, `htmlmin`, `Pillow`, `pytest`, `pytest-cov`, `responses`, `aiohttp`, `beautifulsoup4`.
- [`docs/ARCHITECTURE.md`](file:///j:/quickutils/quickutils-master/docs/ARCHITECTURE.md): High-level architecture overview (note: predates the latest growth from 83 to 94 projects).
- [`docs/PROJECT_STATUS.md`](file:///j:/quickutils/quickutils-master/docs/PROJECT_STATUS.md): Status matrix highlighting Cloudflare overhaul, Circuit Designer MNA upgrade, Coloring Books 160-page expansion, and Country Explorer overhaul.
- [`docs/README_PROJECT.md`](file:///j:/quickutils/quickutils-master/docs/README_PROJECT.md): Original QuickUtils API Directory README.

---

## 3. Architecture, Shared Layer & Deployment Pipeline

### High-Level Deployment Flow

```mermaid
flowchart LR
    DEV["Monorepo Commit (main)"] --> DETECT["CI: detect job (git diff)"]
    DETECT -->|"changed projects / ALL"| SYNC["Sync to per-project GitHub repos (github_distribute.py)"]
    SYNC --> CLEAN["Cleanup orphans & cancel queued builds"]
    CLEAN --> DEPLOY["Wrangler Pages Deploy (8 parallel workers)"]
    DEPLOY --> DOMAINS["Assign custom domains (assign_domains_bulk.py)"]
    TF["Terraform Cloud (terraform/main.tf)"] -.->|"Pages projects, CNAMEs, Email Routing"| DEPLOY
    SCHED["Daily cron: 00:00 UTC"] --> MKT["market_data_refresh.yaml"]
    MKT -->|"commits data.json & dispatches"| DETECT
```

### 3.1 Shared Core Layer (`shared/`)
All vanilla and directory-wrapped interactive apps copy and consume the shared design system and runtime library:
- [`shared/quickutils-core.js`](file:///j:/quickutils/quickutils-master/shared/quickutils-core.js) *(v2.3, 538 lines)* — Exposes the `QU` IIFE namespace:
  - DOM helpers (`$`, `$$`)
  - Formatting & safety (`escapeHtml`, `generateId`, `debounce`, `throttle`, `formatNumber`, `formatMoney`, `clamp`)
  - Persistence (`saveState`, `loadState` backed by `localStorage`)
  - Dark/light theme toggle (`initTheme` reading/writing `qu_theme`)
  - UI components (`showToast`, `copyToClipboard` with legacy fallback)
  - Analytics, cross-network promotion, and shared widget initialization
- [`shared/quickutils-core.css`](file:///j:/quickutils/quickutils-master/shared/quickutils-core.css) *(543 lines)* — Design tokens (`--font-sans: Inter`, `--font-mono: JetBrains Mono`, spacing, radii, shadows, z-index scale), `[data-theme="dark"]` (default `#0f0f14` / `#6366f1` indigo accent) and `[data-theme="light"]` themes, glassmorphism vars, and component styles.
- [`shared/premium-design.css`](file:///j:/quickutils/quickutils-master/shared/premium-design.css) — Extended premium visual styles.

### 3.2 GitHub Actions Workflows (`.github/workflows/`)

| Workflow | Trigger | Purpose |
| :--- | :--- | :--- |
| [`ci.yml`](file:///j:/quickutils/quickutils-master/.github/workflows/ci.yml) | Push/PR to `main` (ignores `*.md`, `docs/**`) | Runs `pytest tests/`, enforces **>= 90%** line coverage from `coverage.xml`, then runs `npx vitest run` on Node 20 and uploads coverage artifacts. |
| [`provision_network.yaml`](file:///j:/quickutils/quickutils-master/.github/workflows/provision_network.yaml) | Push to `main` / `workflow_dispatch` (`trigger_all`) | 4-job orchestrator: (1) `detect` changed projects via `git diff` (forces `ALL` when `shared/`, `terraform/projects.json`, or deploy scripts change); (2) `deploy` runs `sync_project_scripts.py`, `generate_projects_json.py`, `github_distribute.py`, `cf_cleanup_orphans.py`, `cf_extinguisher.py`, `cancel_cf_builds.py`, and `redeploy_cloudflare.py` via Wrangler; (3) `domains` runs `assign_domains_bulk.py`; (4) `skip` if unchanged. |
| [`market_data_refresh.yaml`](file:///j:/quickutils/quickutils-master/.github/workflows/market_data_refresh.yaml) | Daily cron `0 0 * * *` / manual | Runs `projects/market-digest/fetch_data.py`, commits updated `data.json` (with 3 rebase-push retries), and dispatches `provision_network.yaml`. |
| [`assign_domains.yaml`](file:///j:/quickutils/quickutils-master/.github/workflows/assign_domains.yaml) | Daily cron `0 2 * * *` / manual | Runs `scripts/assign_domains_bulk.py` in configurable batches (`batch_size`, `delay`, `dry_run`) and uploads `domain_report.json`. |
| [`cleanup_orphans.yaml`](file:///j:/quickutils/quickutils-master/.github/workflows/cleanup_orphans.yaml) | Weekly Sunday cron `0 0 * * 0` / manual | Runs `scripts/cf_cleanup_orphans.py` to prune orphaned Cloudflare Pages projects and free slots under the 100-project account limit. |
| [`cancel_cf_builds.yaml`](file:///j:/quickutils/quickutils-master/.github/workflows/cancel_cf_builds.yaml) | Manual (`confirm: YES`) | Runs `scripts/cancel_cf_builds.py` to cancel queued Cloudflare builds and disable auto-deploy. |

### 3.3 Terraform Infrastructure (`terraform/`)
- [`terraform/main.tf`](file:///j:/quickutils/quickutils-master/terraform/main.tf): Uses Terraform Cloud (`organization = "quickutils"`, `workspace = "quickutils_wn"`) to manage:
  - `cloudflare_pages_project.quickutils_projects` (`for_each = local.projects`, `ignore_changes = [source]`) with Python 3.11 and GA/AdSense/Amazon env vars.
  - `cloudflare_record.quickutils_cnames`: Proxied `CNAME` records (`allow_overwrite = true`) under `quickutils.top` (using `@` for the apex domain).
  - `cloudflare_pages_domain.quickutils_domains`: Custom domain bindings depending on DNS records.
  - `cloudflare_email_routing_address` + `cloudflare_email_routing_rule`: Forwards `contact@quickutils.top` to `var.email_destination`.
- Other files: `providers.tf`, `variables.tf`, `terraform.tfvars.example`, and generated `projects.json`.

### 3.4 Distribution & Deploy Mechanics (`scripts/`)
- [`scripts/github_distribute.py`](file:///j:/quickutils/quickutils-master/scripts/github_distribute.py): Dynamically discovers projects inside `projects/` (excluding `quickutils-directory`), auto-creates public GitHub repos under `dayashimoga` if `GH_PAT` is present, and syncs each project into its own repo to avoid monorepo parallel-build throttling.
- [`scripts/redeploy_cloudflare.py`](file:///j:/quickutils/quickutils-master/scripts/redeploy_cloudflare.py): Reads `terraform/projects.json`, runs each project's `build_command`, and executes `wrangler pages deploy` across **8 parallel worker threads**, with automatic missing-project creation and exponential backoff on HTTP `429` rate limits (up to 8 retries).

---

## 4. Automation & Utility Scripts Catalog (`scripts/`)

| Group | Scripts |
| :--- | :--- |
| **Scaffolding & Local Builds** | `create_project.py`, `generate_new_sites.py`, `build_all_local.py`, `build_directory.py`, `build_interactive.py`, `sync_project_scripts.py`, `generate_projects_json.py`, `utils.py` |
| **Distribution & Cloudflare Ops** | `github_distribute.py`, `github_restore.py`, `redeploy_cloudflare.py`, `assign_domains_bulk.py`, `cancel_cf_builds.py`, `cf_cleanup_orphans.py`, `cf_extinguisher.py`, `adopt_cloudflare.ps1`, `cleanup_cf.ps1`, `verify_repos.py`, `_cf_delete.py`, `_debug_cf.py`, `_delete_dangling.py` |
| **Content, SEO & Growth** | `apply_features.py`, `apply_network_promo.py`, `apply_seo.py`, `expand_data.py`, `fetch_data.py`, `fetch_puzzles.py`, `fix_slugs.py`, `fix_syntax.py`, `generate_pins.py`, `generate_sitemap.py`, `generate_social_images.py`, `indexnow_submit.py`, `mass_enhance.py`, `pinterest_automation.py`, `post_pinterest.py`, `post_social.py`, `cleanup.py` |
| **Testing & Link Checking** | `check_links.py`, `verify_links_local.py`, `smoke_test.py`, `run_global_tests.py`, `run_tests.ps1`, `run_tests.sh` |

---

## 5. Deep-Dive Spotlight on Flagship & Complex Projects

### 5.1 [`earthexplorer`](file:///j:/quickutils/quickutils-master/projects/earthexplorer) — Next.js 14 / Three.js 3D Globe
The only full React/TypeScript/Next.js application in the monorepo (`https://earthexplorer.quickutils.top`).
- **Stack**: Next.js `^14.2.5`, React 18, Three.js `^0.167.1`, `@react-three/fiber`, `@react-three/drei`, `satellite.js` (orbital propagation), `zustand`, `framer-motion`, Tailwind CSS, TypeScript.
- **Key Source Modules**:
  - `src/app/page.tsx`, `src/app/layout.tsx`, `src/app/validation/page.tsx`
  - `src/components/globe/EarthScene.tsx` — Interactive 3D globe rendering flights & satellite constellations
  - `src/components/ui/{Education,Panels,Shared}.tsx` — Controls, overlays, educational panels
  - `src/lib/data.ts`, `src/stores/stores.ts`, `src/types/index.ts`
- **Edge API Proxy**:
  - `src/app/api/aircraft/route.ts` (local dev route)
  - [`functions/api/aircraft.ts`](file:///j:/quickutils/quickutils-master/projects/earthexplorer/functions/api/aircraft.ts) — Cloudflare Pages Function proxying `https://opensky-network.org/api/states/all` with optional `bounds=lamin,lomin,lamax,lomax`, 15s edge caching, and permissive CORS.
- **Build Workaround**: [`scripts/build.js`](file:///j:/quickutils/quickutils-master/projects/earthexplorer/scripts/build.js) temporarily renames `src/app/api` → `src/app/_api` during `NEXT_EXPORT=true npx next build` so Next.js static export succeeds while Cloudflare Pages uses `functions/api/aircraft.ts`.
- **Testing**: Jest 30 + Testing Library (`src/__tests__/{api,components,lib,stores}/*.test.ts(x)`).

### 5.2 [`chessmaster-ai`](file:///j:/quickutils/quickutils-master/projects/chessmaster-ai) — "ChessOS" Adaptive Chess Platform
- **URL**: `https://chessmaster.quickutils.top` (also has a pre-built `dist/` mirror).
- **Architecture**: Vanilla JS SPA with extracted testable engine module `chessmaster-ai-utils.js` (covered by root Vitest suite `tests/chessmaster-ai.test.js`).
- **Scope**: Zero-cost adaptive chess learning platform featuring personal AI coach, knowledge graph, weakness detection, and Grandmaster roadmap (493.6 KB across 14 files).

### 5.3 [`boringwebsite`](file:///j:/quickutils/quickutils-master/projects/boringwebsite) — Apex Domain (`https://quickutils.top`)
- **Stack**: Node.js SSG (`marked`, `gray-matter`), `content/` (18 blog/content files), `src/{css,images,js,templates,tools}`, Docker, `.github/`, and Jest tests with 90% coverage thresholds.
- **Built-in Tools (`src/tools/`)**: `bill-splitter.js`, `bmi-calculator.js`, `currency-converter.js`, `insurance-estimator.js`, `loan-emi.js`, `tax-calculator.js`, `unit-converter.js`.
- **Size**: Largest non-Next.js project (112 files, 1,972.9 KB).

### 5.4 [`dailyfacts`](file:///j:/quickutils/quickutils-master/projects/dailyfacts) — Daily WTF Facts SSG
- **URL**: `https://dailyfacts.quickutils.top`.
- **Stack**: Node.js SSG with `data/database.json` (165.6 KB), `src/{blog,css,images,js,templates}`, Docker, and Jest 90%-coverage suite (53 files, 1,177.5 KB).

### 5.5 [`market-digest`](file:///j:/quickutils/quickutils-master/projects/market-digest) — Automated Daily Financial Dashboard
- **URL**: `https://market.quickutils.top`.
- **Data Pipeline**: [`fetch_data.py`](file:///j:/quickutils/quickutils-master/projects/market-digest/fetch_data.py) fetches 1-year Yahoo Finance price history, computes SMA(10)/SMA(30) buy/sell signals, RSI(14), and MACD(12,26,9), and writes `data.json` daily via `.github/workflows/market_data_refresh.yaml`.
- **Testing**: `market-digest-utils.js` tested by root Vitest **plus** local Vitest and Playwright E2E configs.

### 5.6 [`price-comparator`](file:///j:/quickutils/quickutils-master/projects/price-comparator) — Indian E-Commerce Price Comparator
- **URL**: `https://prices.quickutils.top`.
- **Scope**: Compares prices across Flipkart, Amazon, Myntra, Meesho, Blinkit, Zepto, and Swiggy Instamart. Includes local Vitest + Playwright E2E tests and Python `scripts/`.

### 5.7 [`quickutils-directory`](file:///j:/quickutils/quickutils-master/projects/quickutils-directory) — Master Hub Directory
- **URL**: `https://directory.quickutils.top`.
- **Template Blueprint**: 10 Jinja2 templates (`404`, `about`, `base`, `category`, `index`, `item`, `kofi_widget`, `listicle`, `privacy`, `terms`), Fuse.js client search, RSS/Atom feeds, OG/Pinterest cover images, and full docs suite. The 8 vertical `*-directory` projects follow this same Python SEO directory blueprint.

### 5.8 Other Notable Technical Highlights
- **`solar-system`**: Deep-space galaxy explorer with constellations & exoplanets, `solar-system-utils.js`, `rover.js`, `premium_injection.js`, and root Vitest tests.
- **`web-chess`**: Play against Stockfish AI & analyze PGNs with eval bar; includes `web-chess-utils.js` and Vitest tests.
- **`circuit-designer`**: Upgraded with Modified Nodal Analysis (MNA) solver (`tests/circuit-solver.test.js`).
- **`coloring-books`**: Expanded to 160 coloring pages across multiple themes (`drawings.js`) with PDF/PNG export.
- **`country-explorer`**: 250+ countries (flags, capitals, currencies, languages, time zones) with interactive map & comparison.
- **`speed-test`, `ip-lookup`, `network-tools`, `music-maker`**: Each exports a dedicated `*-utils.js` verified at >= 90% coverage by the root Vitest harness.

---

## 6. Complete Catalog of All 94 Projects in `projects/`

> Every single directory in `projects/` (excluding `projects/tests/`) is listed below, organized into 12 functional groups (`9 + 2 + 5 + 9 + 13 + 13 + 12 + 7 + 11 + 7 + 5 + 1 = 94`).

### 6.1 Directories & Programmatic SEO Hubs (9)

| Project | Purpose | Live URL | Archetype | Files / Size | Notes & Extras |
| :--- | :--- | :--- | :--- | :--- | :--- |
| [`quickutils-directory`](file:///j:/quickutils/quickutils-master/projects/quickutils-directory) | QuickUtils Master Directory hub uniting the ecosystem | https://directory.quickutils.top | Python SEO Directory | 76 / 2,509.8 KB | Pre-built `dist/`, 10 Jinja2 templates, Pinterest covers, stray `-p/` dir |
| [`apistatus-directory`](file:///j:/quickutils/quickutils-master/projects/apistatus-directory) | Monitor API availability and documentation links | https://apistatus.quickutils.top | Python SEO Directory | 77 / 1,025.6 KB | TF key: `apistatus`; Docker, `.github/`, `tests/` |
| [`boilerplates-directory`](file:///j:/quickutils/quickutils-master/projects/boilerplates-directory) | Ready-to-use project templates and boilerplates | https://boilerplates.quickutils.top | Python SEO Directory | 77 / 1,028.8 KB | TF key: `boilerplates`; Docker, `.github/`, `tests/` |
| [`cheatsheets-directory`](file:///j:/quickutils/quickutils-master/projects/cheatsheets-directory) | Quick reference guides for programming languages & tools | https://cheatsheets.quickutils.top | Python SEO Directory | 77 / 1,027.8 KB | TF key: `cheatsheets`; Docker, `.github/`, `tests/` |
| [`datasets-directory`](file:///j:/quickutils/quickutils-master/projects/datasets-directory) | Free datasets for machine learning and data science | https://datasets.quickutils.top | Python SEO Directory | 77 / 1,075.9 KB | TF key: `datasets`; Docker, `.github/`, `tests/` |
| [`jobs-directory`](file:///j:/quickutils/quickutils-master/projects/jobs-directory) | Remote developer job boards and career resources | https://jobs.quickutils.top | Python SEO Directory | 77 / 1,025.0 KB | TF key: `jobs`; Docker, `.github/`, `tests/` |
| [`opensource-directory`](file:///j:/quickutils/quickutils-master/projects/opensource-directory) | Discover popular open source projects and libraries | https://opensource.quickutils.top | Python SEO Directory | 77 / 1,016.2 KB | TF key: `opensource`; Docker, `.github/`, `tests/` |
| [`prompts-directory`](file:///j:/quickutils/quickutils-master/projects/prompts-directory) | AI prompt templates for ChatGPT, Claude, and more | https://prompts.quickutils.top | Python SEO Directory | 78 / 1,031.3 KB | TF key: `prompts`; includes local `pytest.ini`, Docker, `.github/` |
| [`tools-directory`](file:///j:/quickutils/quickutils-master/projects/tools-directory) | Curated collection of developer tools and utilities | https://tools.quickutils.top | Python SEO Directory | 77 / 1,029.2 KB | TF key: `tools`; Docker, `.github/`, `tests/` |

### 6.2 Flagship Sites & Daily Content SSGs (2)

| Project | Purpose | Live URL | Archetype | Files / Size | Notes & Extras |
| :--- | :--- | :--- | :--- | :--- | :--- |
| [`boringwebsite`](file:///j:/quickutils/quickutils-master/projects/boringwebsite) | Automated static site with daily quotes, 7 calculators/tools, blog (18 posts), and monetization | https://quickutils.top | Node.js SSG | 112 / 1,972.9 KB | Apex domain; `marked`, `gray-matter`, Jest 90% threshold, `.github/`, Docker |
| [`dailyfacts`](file:///j:/quickutils/quickutils-master/projects/dailyfacts) | Daily WTF Facts — 1,000+ mind-blowing trivia facts refreshed daily with search & categories | https://dailyfacts.quickutils.top | Node.js SSG | 53 / 1,177.5 KB | `data/database.json` (165 KB), Jest 90% threshold, Docker |

### 6.3 Finance, Markets & Commerce (5)

| Project | Purpose | Live URL | Archetype | Files / Size | Notes & Extras |
| :--- | :--- | :--- | :--- | :--- | :--- |
| [`budget-tracker`](file:///j:/quickutils/quickutils-master/projects/budget-tracker) | Local-first personal expense, income & budget visualizer | https://budget.quickutils.top | Vanilla JS + Py Scripts | 23 / 161.7 KB | `scripts/`, `requirements.txt` |
| [`fire-simulator`](file:///j:/quickutils/quickutils-master/projects/fire-simulator) | Financial Independence (FIRE) calculator with 40-year compound projections | https://firesimulator.quickutils.top | Vanilla JS SPA | 7 / 51.8 KB | Standard SPA layout |
| [`loan-calculator`](file:///j:/quickutils/quickutils-master/projects/loan-calculator) | Loan calculator with amortization schedules, extra payments & charts | https://loan.quickutils.top | Vanilla JS SPA | 7 / 57.5 KB | Standard SPA layout |
| [`market-digest`](file:///j:/quickutils/quickutils-master/projects/market-digest) | Daily Indian market dashboard (Nifty, Sensex, Crude, FII flows, SMA/RSI/MACD) | https://market.quickutils.top | Dashboard + Playwright/Vitest | 38 / 800.1 KB | `fetch_data.py`, `market-digest-utils.js`, `.github/`, `config.js`, `data.json` |
| [`price-comparator`](file:///j:/quickutils/quickutils-master/projects/price-comparator) | Real-time price comparator across Indian e-commerce & quick-commerce stores | https://prices.quickutils.top | Dashboard + Playwright/Vitest | 33 / 707.7 KB | `.github/`, `scripts/`, `tests/`, Playwright + Vitest |

### 6.4 Space, Earth, Maps & 3D Simulations (9)

| Project | Purpose | Live URL | Archetype | Files / Size | Notes & Extras |
| :--- | :--- | :--- | :--- | :--- | :--- |
| [`blackhole-raytracer`](file:///j:/quickutils/quickutils-master/projects/blackhole-raytracer) | Interactive relativistic gravity simulator showing gravitational light bending | https://blackhole.quickutils.top | Vanilla JS SPA | 7 / 60.1 KB | Standard SPA layout |
| [`country-explorer`](file:///j:/quickutils/quickutils-master/projects/country-explorer) | Explore 250+ countries (flags, capitals, currencies, population, interactive map) | https://countries.quickutils.top | Vanilla JS SPA | 7 / 112.9 KB | Overhauled data + map view |
| [`earthexplorer`](file:///j:/quickutils/quickutils-master/projects/earthexplorer) | Real-time 3D flight paths & satellite constellation tracker with orbital math | https://earthexplorer.quickutils.top | Next.js 14 / Three.js | 59 / 2,634.2 KB | React Three Fiber, `satellite.js`, Zustand, CF `functions/api/aircraft.ts`, Jest |
| [`earthquake-explorer`](file:///j:/quickutils/quickutils-master/projects/earthquake-explorer) | Real-time 3D seismic globe with magnitude filters, tectonic plates & replay | https://earthquake.quickutils.top | Vanilla JS SPA | 9 / 81.3 KB | `premium_injection.js` |
| [`privacy-map`](file:///j:/quickutils/quickutils-master/projects/privacy-map) | Interactive 3D globe visualizing data breaches, privacy laws & trackers | https://privacymap.quickutils.top | Vanilla JS SPA | 6 / 42.2 KB | Standard SPA layout |
| [`procedural-planet`](file:///j:/quickutils/quickutils-master/projects/procedural-planet) | WebGL 3D planet generator with procedural biomes | https://planets.quickutils.top | Vanilla JS SPA | 7 / 59.5 KB | `premium_injection.js` |
| [`solar-system`](file:///j:/quickutils/quickutils-master/projects/solar-system) | Galaxy explorer: constellations, star systems & orbiting exoplanets | https://solar.quickutils.top | Vanilla JS + Utils | 11 / 151.3 KB | `solar-system-utils.js`, `rover.js`, `premium_injection.js`, `README.md` |
| [`space-mission-control`](file:///j:/quickutils/quickutils-master/projects/space-mission-control) | Cinematic 3D space mission simulator & solar system explorer | https://spacemission.quickutils.top | Vanilla JS SPA | 9 / 87.8 KB | `premium_injection.js`, `README.md` |
| [`timeline-universe`](file:///j:/quickutils/quickutils-master/projects/timeline-universe) | Deep scrolling journey from the Big Bang to the end of the universe | https://timeline.quickutils.top | Vanilla JS SPA | 6 / 42.0 KB | Standard SPA layout |

### 6.5 Science, Math, Electronics, Bio & AI Labs (13)

| Project | Purpose | Live URL | Archetype | Files / Size | Notes & Extras |
| :--- | :--- | :--- | :--- | :--- | :--- |
| [`algorithm-visualizer`](file:///j:/quickutils/quickutils-master/projects/algorithm-visualizer) | Step-by-step sorting & pathfinding animations (Bubble, Quick, Merge, A*, BFS, DFS) | https://algorithms.quickutils.top | Vanilla JS SPA | 7 / 86.2 KB | Standard SPA layout |
| [`chemistry-lab`](file:///j:/quickutils/quickutils-master/projects/chemistry-lab) | Virtual lab to mix elements, balance equations & explore pH scales | https://chemistry.quickutils.top | Vanilla JS SPA | 7 / 107.8 KB | Standard SPA layout |
| [`circuit-designer`](file:///j:/quickutils/quickutils-master/projects/circuit-designer) | Drag-and-drop PCB & electronics simulator with MNA solver & I/O simulation | https://circuits.quickutils.top | Vanilla JS SPA | 7 / 84.5 KB | Tested by `tests/circuit-solver.test.js` |
| [`city-pathfinding`](file:///j:/quickutils/quickutils-master/projects/city-pathfinding) | Build cities and observe real-time A* pathfinding & traffic congestion | https://cityflow.quickutils.top | Vanilla JS SPA | 8 / 71.7 KB | `premium_injection.js` |
| [`genetic-code-studio`](file:///j:/quickutils/quickutils-master/projects/genetic-code-studio) | DNA/RNA codon table, mutation simulator & transcription/translation analyzer | https://genetics.quickutils.top | Vanilla JS SPA | 7 / 75.5 KB | Standard SPA layout |
| [`life-simulator`](file:///j:/quickutils/quickutils-master/projects/life-simulator) | Conway's Game of Life cellular automata simulator | https://life.quickutils.top | Vanilla JS SPA | 7 / 59.1 KB | Standard SPA layout |
| [`logic-simulator`](file:///j:/quickutils/quickutils-master/projects/logic-simulator) | Digital logic gate & virtual computer circuit simulator | https://logicsim.quickutils.top | Vanilla JS SPA | 9 / 81.3 KB | `premium_injection.js`; stray `null` file |
| [`math-grapher`](file:///j:/quickutils/quickutils-master/projects/math-grapher) | Plot functions, parametric equations, derivatives & interactive sliders | https://grapher.quickutils.top | Vanilla JS SPA | 7 / 65.9 KB | Tested by `tests/math-parser.test.js` |
| [`ml-node-editor`](file:///j:/quickutils/quickutils-master/projects/ml-node-editor) | Drag-and-drop neural network builder with visual forward propagation | https://mlnodes.quickutils.top | Vanilla JS SPA | 6 / 42.9 KB | Standard SPA layout |
| [`periodic-table`](file:///j:/quickutils/quickutils-master/projects/periodic-table) | Interactive periodic table with chemical properties & electron configurations | https://elements.quickutils.top | Vanilla JS + Py Scripts | 25 / 331.9 KB | `scripts/`, `data.js`, `requirements.txt`; stray `null` file |
| [`physics-sandbox`](file:///j:/quickutils/quickutils-master/projects/physics-sandbox) | 2D physics simulator with gravity, collisions, springs, pendulums & projectiles | https://physics.quickutils.top | Vanilla JS SPA | 7 / 61.3 KB | Standard SPA layout |
| [`protein-visualizer`](file:///j:/quickutils/quickutils-master/projects/protein-visualizer) | 3D biomolecular explorer to view and fold protein chains in real time | https://proteins.quickutils.top | Vanilla JS SPA | 6 / 49.1 KB | Standard SPA layout |
| [`quantum-sandbox`](file:///j:/quickutils/quickutils-master/projects/quantum-sandbox) | Visual quantum circuit builder simulating superposition & entanglement | https://quantumsandbox.quickutils.top | Vanilla JS SPA | 7 / 66.2 KB | `premium_injection.js` |

### 6.6 Developer, Security, Network & Data Utilities (13)

| Project | Purpose | Live URL | Archetype | Files / Size | Notes & Extras |
| :--- | :--- | :--- | :--- | :--- | :--- |
| [`code-arena`](file:///j:/quickutils/quickutils-master/projects/code-arena) | Timed JavaScript coding challenges with live editor & streak tracking | https://code.quickutils.top | Vanilla JS SPA | 7 / 65.1 KB | Standard SPA layout |
| [`code-diff`](file:///j:/quickutils/quickutils-master/projects/code-diff) | Side-by-side text/code comparator with line-by-line diff highlighting | https://diff.quickutils.top | Vanilla JS SPA | 7 / 50.0 KB | Standard SPA layout |
| [`cron-builder`](file:///j:/quickutils/quickutils-master/projects/cron-builder) | Visual cron expression builder with human descriptions & next-run previews | https://cron.quickutils.top | Vanilla JS SPA | 7 / 63.1 KB | Standard SPA layout |
| [`css-battle`](file:///j:/quickutils/quickutils-master/projects/css-battle) | Recreate target shapes with HTML/CSS scored by accuracy & code length | https://cssbattle.quickutils.top | Vanilla JS SPA | 7 / 59.8 KB | Standard SPA layout |
| [`cyber-defense`](file:///j:/quickutils/quickutils-master/projects/cyber-defense) | Hack-and-defend corporate network security simulator | https://cyberdefense.quickutils.top | Vanilla JS SPA | 7 / 44.1 KB | `premium_injection.js` |
| [`data-converter`](file:///j:/quickutils/quickutils-master/projects/data-converter) | Local JSON, YAML, and CSV converter, formatter & validator | https://convert.quickutils.top | Vanilla JS + Py Scripts | 23 / 158.7 KB | `scripts/`, `requirements.txt` |
| [`ip-lookup`](file:///j:/quickutils/quickutils-master/projects/ip-lookup) | IP address information & lookup utility | https://ip.quickutils.top | Vanilla JS + Utils | 8 / 63.6 KB | `ip-lookup-utils.js` (Vitest 90% cov) |
| [`json-explorer`](file:///j:/quickutils/quickutils-master/projects/json-explorer) | Tree viewer, JSONPath query, diff, schema validator & TypeScript generator | https://json.quickutils.top | Vanilla JS SPA | 7 / 67.1 KB | Standard SPA layout |
| [`network-tools`](file:///j:/quickutils/quickutils-master/projects/network-tools) | IP lookup, subnet/CIDR calculator, DNS simulator, port reference & HTTP header analyzer | https://nettools.quickutils.top | Vanilla JS + Utils | 8 / 96.7 KB | `network-tools-utils.js` (Vitest 90% cov) |
| [`qr-studio`](file:///j:/quickutils/quickutils-master/projects/qr-studio) | QR code generator & scanner (URL, WiFi, vCard, email, phone) with PNG/SVG export | https://qr.quickutils.top | Vanilla JS SPA | 7 / 63.8 KB | Standard SPA layout |
| [`regex-playground`](file:///j:/quickutils/quickutils-master/projects/regex-playground) | Live regex tester with explanation engine, cheatsheet & pattern library | https://regex.quickutils.top | Vanilla JS + Py Scripts | 23 / 171.1 KB | `scripts/`, `requirements.txt` |
| [`speed-test`](file:///j:/quickutils/quickutils-master/projects/speed-test) | Multi-threaded internet speed test with real-time waveform analytics | https://speed.quickutils.top | Vanilla JS + Utils | 9 / 102.5 KB | TF key: `speed_test`; `speed-test-utils.js` (Vitest 90% cov) |
| [`text-toolkit`](file:///j:/quickutils/quickutils-master/projects/text-toolkit) | Word/char counter, case converter, diff, Lorem Ipsum, MD5/SHA hash & Base64 | https://text.quickutils.top | Vanilla JS SPA | 7 / 76.1 KB | Standard SPA layout |

### 6.7 Creative, Design, Image & Drawing Studios (12)

| Project | Purpose | Live URL | Archetype | Files / Size | Notes & Extras |
| :--- | :--- | :--- | :--- | :--- | :--- |
| [`ascii-art-studio`](file:///j:/quickutils/quickutils-master/projects/ascii-art-studio) | Image-to-ASCII converter, figlet banner generator & freehand ASCII canvas | https://ascii.quickutils.top | Vanilla JS SPA | 7 / 63.2 KB | Standard SPA layout |
| [`chart-maker`](file:///j:/quickutils/quickutils-master/projects/chart-maker) | Customizable bar, line, pie, doughnut & radar chart builder | https://charts.quickutils.top | Vanilla JS SPA | 7 / 62.7 KB | Standard SPA layout |
| [`coloring-books`](file:///j:/quickutils/quickutils-master/projects/coloring-books) | 160 printable/online coloring pages across themes with PDF & PNG export | https://coloring.quickutils.top | Vanilla JS SPA | 8 / 96.2 KB | `drawings.js` |
| [`drawing-board`](file:///j:/quickutils/quickutils-master/projects/drawing-board) | Freehand canvas painter with brushes, layers, opacity & PNG export | https://draw.quickutils.top | Vanilla JS SPA | 7 / 54.6 KB | Standard SPA layout |
| [`font-playground`](file:///j:/quickutils/quickutils-master/projects/font-playground) | Typography & web font preview/testing playground | https://fonts.quickutils.top | Vanilla JS SPA | 7 / 55.0 KB | Standard SPA layout |
| [`gradient-studio`](file:///j:/quickutils/quickutils-master/projects/gradient-studio) | Linear/radial CSS gradient builder with color stops & CSS/Tailwind export | https://gradients.quickutils.top | Vanilla JS + Py Scripts | 23 / 164.5 KB | `scripts/`, `requirements.txt` |
| [`image-converter`](file:///j:/quickutils/quickutils-master/projects/image-converter) | PNG/JPG/WebP converter, resize, crop, rotate, passport photos & A4 tiles | https://image.quickutils.top | Vanilla JS SPA | 7 / 76.6 KB | Standard SPA layout |
| [`meme-generator`](file:///j:/quickutils/quickutils-master/projects/meme-generator) | Template-based meme maker with custom text & instant download | https://memes.quickutils.top | Vanilla JS SPA | 7 / 51.2 KB | TF key: `meme_generator` |
| [`pixel-art`](file:///j:/quickutils/quickutils-master/projects/pixel-art) | Online pixel art & sprite editor with PNG export | https://pixelart.quickutils.top | Vanilla JS + Py Scripts | 23 / 164.9 KB | `scripts/`, `requirements.txt` |
| [`svg-editor`](file:///j:/quickutils/quickutils-master/projects/svg-editor) | Vector graphics editor (shapes, paths, text) exporting optimized SVG/PNG | https://svg.quickutils.top | Vanilla JS SPA | 7 / 67.5 KB | Standard SPA layout |
| [`text-behind-image`](file:///j:/quickutils/quickutils-master/projects/text-behind-image) | Photo compositor creating text-behind-subject effects | https://textbehind.quickutils.top | Vanilla JS SPA | 7 / 68.3 KB | TF key: `text_behind_image` |
| [`whiteboard`](file:///j:/quickutils/quickutils-master/projects/whiteboard) | Infinite drawing canvas with shapes, text & export | https://whiteboard.quickutils.top | Vanilla JS SPA | 7 / 62.6 KB | Standard SPA layout |

### 6.8 Audio, Music & Video Production (7)

| Project | Purpose | Live URL | Archetype | Files / Size | Notes & Extras |
| :--- | :--- | :--- | :--- | :--- | :--- |
| [`ambient-mixer`](file:///j:/quickutils/quickutils-master/projects/ambient-mixer) | Blend rain, thunder, cafe chatter & nature sounds for focus/relaxation | https://ambient.quickutils.top | Vanilla JS + Py Scripts | 23 / 165.7 KB | `scripts/`, `requirements.txt` |
| [`music-maker`](file:///j:/quickutils/quickutils-master/projects/music-maker) | Drum machine, virtual piano, synth designer, effects & track export | https://music.quickutils.top | Vanilla JS + Py Scripts | 24 / 219.3 KB | `music-maker-utils.js` (Vitest 90% cov), `scripts/` |
| [`rhythm-trainer`](file:///j:/quickutils/quickutils-master/projects/rhythm-trainer) | Interactive beat patterns, tempo practice & visual rhythm game | https://rhythm.quickutils.top | Vanilla JS SPA | 7 / 54.4 KB | Standard SPA layout |
| [`screen-recorder`](file:///j:/quickutils/quickutils-master/projects/screen-recorder) | Browser-based screen, camera & tab recorder | https://screenrecord.quickutils.top | Vanilla JS SPA | 7 / 50.7 KB | TF key: `screen_recorder` |
| [`sound-board`](file:///j:/quickutils/quickutils-master/projects/sound-board) | Glassmorphism synthesizer sound board powered by Web Audio API | https://sounds.quickutils.top | Vanilla JS SPA | 7 / 72.8 KB | Standard SPA layout |
| [`subtitle-generator`](file:///j:/quickutils/quickutils-master/projects/subtitle-generator) | Real-time browser speech-to-text subtitle creator | https://subtitlegenerator.quickutils.top | Vanilla JS SPA | 7 / 53.1 KB | Stray `null` file |
| [`video-studio`](file:///j:/quickutils/quickutils-master/projects/video-studio) | Local browser video editor (cut, trim, convert, resize, audio manage) | https://video.quickutils.top | Vanilla JS SPA | 9 / 70.5 KB | `README.md`; stray `null` file |

### 6.9 Productivity, Documents & Career Tools (11)

| Project | Purpose | Live URL | Archetype | Files / Size | Notes & Extras |
| :--- | :--- | :--- | :--- | :--- | :--- |
| [`decision-maker`](file:///j:/quickutils/quickutils-master/projects/decision-maker) | Weighted pros/cons analysis, random wheel spinner & coin flip simulator | https://decide.quickutils.top | Vanilla JS SPA | 7 / 52.2 KB | TF key: `decision_maker` |
| [`flashcard-maker`](file:///j:/quickutils/quickutils-master/projects/flashcard-maker) | Online flashcard study & creation utility | https://flashcards.quickutils.top | Vanilla JS SPA | 7 / 56.5 KB | Standard SPA layout |
| [`habit-tracker`](file:///j:/quickutils/quickutils-master/projects/habit-tracker) | Private local habit tracker with heatmaps & streak counters | https://habits.quickutils.top | Vanilla JS + Py Scripts | 23 / 163.1 KB | `scripts/`, `requirements.txt` |
| [`invoice-generator`](file:///j:/quickutils/quickutils-master/projects/invoice-generator) | Multi-template invoice creator with auto-calculations & PDF export | https://invoices.quickutils.top | Vanilla JS SPA | 7 / 62.8 KB | Standard SPA layout |
| [`markdown-editor`](file:///j:/quickutils/quickutils-master/projects/markdown-editor) | Live-preview GFM Markdown editor with templates, word count & HTML/PDF export | https://markdown.quickutils.top | Vanilla JS SPA | 7 / 65.8 KB | Standard SPA layout |
| [`mind-map`](file:///j:/quickutils/quickutils-master/projects/mind-map) | Visual mind mapping tool with PNG, SVG & JSON export | https://mindmap.quickutils.top | Vanilla JS SPA | 7 / 70.2 KB | Standard SPA layout |
| [`pdf-studio`](file:///j:/quickutils/quickutils-master/projects/pdf-studio) | Local browser-based PDF manipulation toolkit | https://pdfstudio.quickutils.top | Vanilla JS SPA | 6 / 49.6 KB | Standard SPA layout |
| [`pomodoro-timer`](file:///j:/quickutils/quickutils-master/projects/pomodoro-timer) | Focus timer with task tracking, ambient sounds & productivity stats | https://focus.quickutils.top | Vanilla JS + Py Scripts | 23 / 177.5 KB | `scripts/`, `requirements.txt` |
| [`resume-builder`](file:///j:/quickutils/quickutils-master/projects/resume-builder) | Multi-template resume builder with drag sections, live preview & PDF export | https://resume.quickutils.top | Vanilla JS SPA | 7 / 62.5 KB | Standard SPA layout |
| [`unit-converter`](file:///j:/quickutils/quickutils-master/projects/unit-converter) | Convert 100+ units across length, weight, temperature, time, data, speed & currency | https://units.quickutils.top | Vanilla JS SPA | 6 / 55.2 KB | Standard SPA layout |
| [`world-clock`](file:///j:/quickutils/quickutils-master/projects/world-clock) | Multi-timezone analog/digital clocks & cross-zone meeting planner | https://clock.quickutils.top | Vanilla JS SPA | 7 / 56.7 KB | Standard SPA layout |

### 6.10 Games, Chess & Interactive Learning (7)

| Project | Purpose | Live URL | Archetype | Files / Size | Notes & Extras |
| :--- | :--- | :--- | :--- | :--- | :--- |
| [`chessmaster-ai`](file:///j:/quickutils/quickutils-master/projects/chessmaster-ai) | "ChessOS" adaptive AI chess coach, knowledge graph & GM roadmap | https://chessmaster.quickutils.top | Vanilla JS + Utils | 14 / 493.6 KB | `chessmaster-ai-utils.js` (Vitest 90% cov), committed `dist/` |
| [`escape-room`](file:///j:/quickutils/quickutils-master/projects/escape-room) | Virtual escape room puzzle & code-cracking adventure game | https://escaperoom.quickutils.top | Vanilla JS SPA | 7 / 51.6 KB | TF key: `escape_room` |
| [`language-playground`](file:///j:/quickutils/quickutils-master/projects/language-playground) | Phrase trainer for 20+ languages with flashcards & speech synthesis | https://languageplayground.quickutils.top | Vanilla JS SPA | 7 / 53.3 KB | Standard SPA layout |
| [`quiz-master`](file:///j:/quickutils/quickutils-master/projects/quiz-master) | 200+ dynamic trivia questions across science, tech, history & pop culture | https://quiz.quickutils.top | Vanilla JS SPA | 7 / 62.6 KB | Standard SPA layout |
| [`retro-games`](file:///j:/quickutils/quickutils-master/projects/retro-games) | Snake, Tetris & 2048 arcade bundle with high scores | https://games.quickutils.top | Vanilla JS SPA | 7 / 162.5 KB | Standard SPA layout |
| [`typing-test`](file:///j:/quickutils/quickutils-master/projects/typing-test) | WPM & accuracy typing test with daily challenges & leaderboards | https://typing.quickutils.top | Vanilla JS + Py Scripts | 23 / 171.4 KB | `scripts/`, `requirements.txt` |
| [`web-chess`](file:///j:/quickutils/quickutils-master/projects/web-chess) | Play vs. Stockfish AI or analyze PGNs with eval bar & move viewer | https://chess.quickutils.top | Vanilla JS + Utils | 11 / 365.1 KB | TF key: `web_chess`; `web-chess-utils.js`; stray `null` file |

### 6.11 Lifestyle, Planning, Weather & Worldbuilding (5)

| Project | Purpose | Live URL | Archetype | Files / Size | Notes & Extras |
| :--- | :--- | :--- | :--- | :--- | :--- |
| [`room-planner`](file:///j:/quickutils/quickutils-master/projects/room-planner) | Drag-and-drop grid canvas furniture & room layout designer | https://roomplanner.quickutils.top | Vanilla JS SPA | 6 / 33.5 KB | Standard SPA layout |
| [`travel-builder`](file:///j:/quickutils/quickutils-master/projects/travel-builder) | Day-by-day trip itinerary, budget tracking & packing checklists | https://travelbuilder.quickutils.top | Vanilla JS SPA | 6 / 34.0 KB | Standard SPA layout |
| [`weather-dashboard`](file:///j:/quickutils/quickutils-master/projects/weather-dashboard) | 5-day forecasts, UV index, air quality & sun times via Open-Meteo API | https://weather.quickutils.top | Vanilla JS SPA | 6 / 63.7 KB | Standard SPA layout |
| [`workout-architect`](file:///j:/quickutils/quickutils-master/projects/workout-architect) | Custom workout routine builder with timers, rep counters & muscle targeting | https://workoutarchitect.quickutils.top | Vanilla JS SPA | 6 / 47.8 KB | Standard SPA layout |
| [`world-builder`](file:///j:/quickutils/quickutils-master/projects/world-builder) | Procedural fantasy world generator with terrain, cities & lore | https://worldbuilder.quickutils.top | Vanilla JS SPA | 6 / 50.0 KB | Standard SPA layout |

### 6.12 Internal / Test Fixtures (1)

| Project | Purpose | Live URL | Archetype | Files / Size | Notes & Extras |
| :--- | :--- | :--- | :--- | :--- | :--- |
| [`test-runner`](file:///j:/quickutils/quickutils-master/projects/test-runner) | Minimal internal fixture (`data/database.json` + core JS/CSS) | *(none)* | Test Fixture | 3 / 42.4 KB | Not in `project_config.json` or `terraform/projects.json` |

> **Non-project items inside `projects/`**: `projects/tests/` (shared `quickutils-core.js` and `data/database.json` fixture) and `projects/run_tests.ps1`.

---

## 7. Configuration Drift & Housekeeping Observations

All items below were verified directly against the current repository state:

1. **6 entries in `project_config.json` with no directory on disk** (likely renamed, deprecated, or planned):
   - `dna-lab` (`dna.quickutils.top`) — cf. `genetic-code-studio`
   - `habit-streak` (`streak.quickutils.top`) — cf. `habit-tracker`
   - `beat-maker` (`beatmaker.quickutils.top`) — cf. `music-maker` / `rhythm-trainer`
   - `stock-simulator` (`stocks.quickutils.top`)
   - `music-visualizer` (`musicviz.quickutils.top`)
   - `sound-lab` (`soundlab.quickutils.top`) — cf. `sound-board`
2. **1 directory on disk absent from both `project_config.json` and `terraform/projects.json`**:
   - `test-runner` (note: Cloudflare Pages has a 100-project account cap, so keep test fixtures out of deploy maps).
3. **15 Terraform key vs. directory name mismatches** in [`terraform/projects.json`](file:///j:/quickutils/quickutils-master/terraform/projects.json):
   - Directories shortened by dropping `-directory`: `apistatus`, `boilerplates`, `cheatsheets`, `datasets`, `jobs`, `opensource`, `prompts`, `tools`.
   - Hyphen-to-underscore keys: `decision_maker`, `escape_room`, `meme_generator`, `screen_recorder`, `speed_test`, `text_behind_image`, `web_chess`.
   - Their `repo_name` and `directory` fields still resolve cleanly to the actual `projects/<name>` folders.
4. **Stray `null` files** (likely from Windows shell redirection `> null` instead of `> NUL`) in 5 projects:
   - `logic-simulator/null`, `periodic-table/null`, `subtitle-generator/null`, `video-studio/null`, `web-chess/null`.
5. **Stray `-p` directory** inside `projects/quickutils-directory/-p` (likely from a Windows `mkdir -p` command).
6. **Outdated doc count**: [`docs/PROJECT_STATUS.md`](file:///j:/quickutils/quickutils-master/docs/PROJECT_STATUS.md) reports 83 active projects, whereas 93 deployable project directories (plus `test-runner` = 94) now exist on disk.
7. **Root scratch/patch files**: `patch.js`, `patch_drag.js`, `scratch_delete_cnames.py`, `temp_historical_projects.json`, `check_domains.py`, `test.js`, `test_ffmpeg.js`, `test_repo.py`, `test_speedtest.js`, `verify.py`.

---

## 8. Quick Start & Common Developer Commands

### Run Root Tests
```powershell
# Python test suite + >=90% coverage check
pytest tests/ -q --tb=short

# Root JS test suite (Vitest + JSDOM across 8 suites, >=90% coverage on 7 utils)
npm test
npm run test:coverage

# Dockerized test runner
npm run test:docker
```

### Run Sub-Project Dev Servers
```powershell
# Earth Explorer (Next.js 14 + Three.js)
cd projects/earthexplorer; npm install; npm run dev

# Boring Website (Node SSG, apex domain)
cd projects/boringwebsite; npm install; npm run build; npm run dev

# Daily Facts (Node SSG)
cd projects/dailyfacts; npm install; npm run build; npm run dev

# Any Vanilla JS SPA (e.g., chessmaster-ai)
npx serve projects/chessmaster-ai -l 3000
```

### Trigger Manual Full Redeploy
Use GitHub Actions → **QuickUtils Network Orchestrator** (`provision_network.yaml`) → **Run workflow** with `trigger_all = yes`, or push changes to `main` touching `projects/<name>/`, `shared/`, or `terraform/projects.json`.
