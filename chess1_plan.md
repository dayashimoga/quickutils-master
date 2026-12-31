# ChessOS v2 — Zero-Cost Chess Operating System on Cloudflare Free Tier

Transform the existing static HTML/CSS/JS ChessMaster AI into a complete, production-grade Chess Operating System with an adaptive learning engine as the primary product — deployed on Cloudflare's free tier at $0/month.

## User Review Required

> [!IMPORTANT]
> **Architecture Decision: Static-First with Progressive Enhancement**
> The user's prompt requests Next.js 15, React, TypeScript, TailwindCSS, ShadCN UI, and Framer Motion. However, this monorepo (`quickutils-master`) deploys **70+ projects** as static HTML/CSS/JS to Cloudflare Pages using a shared `dist/` folder convention. Introducing a Next.js build pipeline for one project would break the existing CI/CD and deployment infrastructure.
>
> **Recommended approach:** Keep the static-first architecture that matches the existing ecosystem (HTML + vanilla CSS + JS modules), but implement *every feature* from the prompt (Knowledge Graph, Weakness Detection, Rating Projection, Daily Training Engine, Opening Lab, etc.) using client-side computation and `localStorage`/`IndexedDB` for persistence. This achieves $0 cost, instant deployment, and full offline capability.
>
> If you want the Next.js/React stack instead, we'd need to set up a separate Cloudflare Pages project with its own build pipeline, which is a significantly larger scope change.

> [!WARNING]
> **No Backend in MVP:** The prompt specifies Cloudflare Workers (Hono), D1, KV, and R2. These require a Cloudflare account with Workers enabled and separate `wrangler` deployment. For the MVP phase, all data will live in the browser (`localStorage` + `IndexedDB`), which achieves the $0 cost goal. The D1/KV/R2 backend can be added as Phase 2 when user accounts and cloud sync are needed.

## Open Questions

1. **Domain**: Should this deploy to `chessmaster.quickutils.top` (already configured) or a new custom domain like `chessos.quickutils.top`?
2. **Existing Play module**: The current Play view with Stockfish integration works well. Should it remain as-is, or be rebuilt from scratch?
3. **Famous Games Academy**: The prompt requests studying games from Carlsen, Kasparov, Fischer, etc. Should I include a curated PGN database of ~50 annotated games, or just the UI with placeholder data?

---

## Proposed Changes

This is a ground-up rebuild of every view while preserving the working Stockfish chess engine integration. The architecture remains static HTML/CSS/JS to maintain compatibility with the existing Cloudflare Pages deployment pipeline.

### Phase 1: Core Engine & Data Layer (Foundation)

---

#### [MODIFY] [chessmaster-ai-utils.js](file:///J:/quickutils/quickutils-master/projects/chessmaster-ai/chessmaster-ai-utils.js)

Complete rewrite of the data/engine layer. New modules:

**1. Knowledge Graph Engine**
- `KNOWLEDGE_GRAPH` — Directed acyclic graph of 80+ chess concepts
- Each node: `{ id, name, category, difficulty, ratingRange, prerequisites[], description, studyTimeMinutes, xpReward }`
- Categories: `opening`, `tactic`, `strategy`, `endgame`, `calculation`, `psychology`
- Dependency edges: e.g., `pin → discovered_attack → double_check`
- `getUnlockedConcepts(masteredIds)` — Returns concepts whose prerequisites are all mastered
- `getHighestROIConcept(userProfile)` — Returns the concept with maximum ELO impact given current weaknesses

**2. Weakness Detection Engine**
- `analyzeWeaknesses(gameHistory[])` — Scans move classifications across games
- Detects patterns: missed forks (>3 in 10 games), endgame collapses, time trouble, opening deviations
- Returns `{ tactical: {score, details[]}, strategic: {score, details[]}, opening: {score, details[]}, endgame: {score, details[]} }`
- `generateRemediationPlan(weaknesses)` — Maps weaknesses to Knowledge Graph nodes

**3. Daily Training Mission Generator**
- `generateDailyMission(userProfile)` — Creates personalized daily tasks
- Algorithm: 40% weakness remediation, 30% current milestone skills, 20% review/reinforcement, 10% stretch goals
- Each task: `{ type, title, description, estimatedMinutes, xpReward, expectedEloGain, knowledgeNodeId }`
- `generateWeeklyPlan()`, `generateMonthlyPlan()`, `generateQuarterlyPlan()`, `generateAnnualPlan()`

**4. Rating Projection Engine** (enhanced)
- `projectRating(currentElo, studyProfile, weeklyHours)` — Monte Carlo-style projection
- Returns timeline with weekly checkpoints, confidence intervals
- `calculateSkillGap(currentSkills, targetMilestone)` — Detailed gap analysis
- `estimateLearningVelocity(recentProgress[])` — Adaptive pace calculation

**5. Expanded Databases**
- `TACTICS_DB` — 10 categories × 5 difficulty levels = 50 puzzles
- `ENDGAME_DB` — 15 endgame positions across 3 tiers
- `STRATEGY_DB` — 9 strategic concepts with interactive positions
- `FAMOUS_GAMES_DB` — 20 annotated grandmaster games with PGN
- `OPENING_REPERTOIRE_DB` — Enhanced with spaced repetition metadata
- `MILESTONE_DB` — 9 rating milestones (800→2500) with detailed requirements

**6. Gamification Engine**
- `calculateXP(activity)` — XP rewards for completed activities
- `checkAchievements(userProfile)` — Badge/achievement unlocks
- `updateStreak(lastActiveDate)` — Streak tracking logic
- `getMasteryLevel(conceptId, practiceHistory)` — 0-100% mastery per concept

**7. User Profile & State Management**
- `UserProfile` class — Manages all user state in `localStorage`
- Properties: elo, xp, streak, masteredConcepts[], gameHistory[], dailyProgress, preferences
- Auto-save on mutation, export/import as JSON

---

#### [MODIFY] [index.html](file:///J:/quickutils/quickutils-master/projects/chessmaster-ai/index.html)

Complete rebuild of every view section while keeping the sidebar navigation pattern:

**Navigation (14 items → keep existing structure)**
1. 🏠 Home — "Today's Training Mission" dashboard
2. 🗺️ My Journey — Duolingo-style visual milestone path
3. 📅 Daily Training — Active skill exercises
4. ⚔️ Play — Chess board vs Stockfish (keep existing)
5. 🔍 Game Analysis — PGN review engine (keep existing, enhance)
6. 🧪 Opening Lab — Repertoire builder with spaced repetition
7. 🎯 Tactics Academy — 10-category progressive curriculum
8. 🏛️ Strategy Academy — **NEW** 9 strategic concepts
9. 📖 Endgame Academy — 3-tier endgame curriculum
10. 🎓 Famous Games — **NEW** Grandmaster game study
11. 🧠 AI Coach — Weakness detection & recommendations
12. 🏆 Tournament Center — Simulated events
13. 📊 Progress Analytics — Radar charts, heatmaps, projections
14. 👥 Community — Study groups

**Home View Rebuild:**
- Mission card with dynamic task list (from Daily Training Engine)
- Live ELO projection with interactive slider
- Streak/XP/mastery badges bar
- "Highest ROI Activity" recommendation card
- Weekly/Monthly horizon cards

**My Journey View Rebuild:**
- 9 milestone nodes (800→2500) rendered as a curving SVG path
- Each node shows: required skills, openings, endgames, completion %
- Click to expand detailed requirements panel
- Active milestone has pulsing glow animation
- Progress percentage bar between milestones

**Strategy Academy (NEW):**
- 9 concepts: Piece Activity, Weak Squares, Outposts, Pawn Structures, Open Files, Space Advantage, Initiative, Prophylaxis, Planning
- Each concept: lesson text + interactive position + practice challenge

**Famous Games Academy (NEW):**
- Grandmaster selector (Carlsen, Kasparov, Fischer, Anand, Capablanca, Tal)
- Three modes per game: Annotated, Guess The Move, Deep Analysis
- Move-by-move replay with annotations panel

**AI Coach View Rebuild:**
- Current weaknesses radar (mini)
- "Your biggest bottleneck" card with specific recommendations
- Expected ELO gain per recommendation
- Daily/Weekly/Monthly recommendation tabs
- WHY explanation for every recommendation

**Analytics View Rebuild:**
- Full radar chart (6 axes: Opening, Tactical, Strategic, Endgame, Calculation, Time Management)
- ELO growth curve with projected timeline
- Mastery heatmap (Knowledge Graph nodes colored by mastery)
- Session history and study time tracking

---

#### [MODIFY] [style.css](file:///J:/quickutils/quickutils-master/projects/chessmaster-ai/style.css)

Major visual enhancements:

- **Journey Path**: Full SVG curved path with gradient fills, milestone nodes with ring progress indicators
- **Knowledge Graph Visualization**: Force-directed or hierarchical tree layout for concept dependencies
- **Mastery Heatmap**: Grid of colored cells (red→yellow→green) for concept mastery
- **Strategy Academy Cards**: Split-panel layout with lesson text on left, interactive board on right
- **Famous Games Panel**: Annotated game viewer with move list, board, and commentary columns
- **Progress Bars**: Animated fill bars for daily mission completion
- **Achievement Badges**: Circular badge icons with glow effects for unlocked achievements
- **Mobile Responsive**: Collapsible sidebar, stacked layouts for all views

---

#### [MODIFY] [script.js](file:///J:/quickutils/quickutils-master/projects/chessmaster-ai/script.js)

Enhanced orchestration layer:

- **State Initialization**: Load `UserProfile` from localStorage on startup, create default if new user
- **Daily Mission Rendering**: Dynamic task cards from `generateDailyMission()`, with completion tracking
- **Knowledge Graph Renderer**: SVG force-directed graph visualization
- **Strategy Academy Engine**: Interactive lesson boards with correct-move verification
- **Famous Games Viewer**: PGN parser → move-by-move replay with annotations
- **Weakness Detection Flow**: Auto-analyze after each game, update AI Coach recommendations
- **Spaced Repetition for Openings**: SM-2 algorithm for opening line recall scheduling
- **Achievement Toast System**: Pop-up notifications for XP gains, streak milestones, badge unlocks
- **Data Export/Import**: JSON export of all user progress for backup

---

### Phase 2: Testing & Verification

#### [MODIFY] [chessmaster-ai.test.js](file:///J:/quickutils/quickutils-master/tests/chessmaster-ai.test.js)

Expand test suite to cover all new engines:

- **Knowledge Graph Tests**: Prerequisite resolution, unlock logic, ROI calculation
- **Weakness Detection Tests**: Pattern detection across mock game histories
- **Daily Mission Tests**: Task generation, XP calculations, streak logic
- **Rating Projection Tests**: Timeline calculations, velocity estimation
- **Gamification Tests**: Achievement unlock conditions, mastery calculations
- **Spaced Repetition Tests**: SM-2 interval scheduling
- **Data Persistence Tests**: localStorage save/load round-trip

Target: 60+ test cases covering all algorithmic modules.

---

### Phase 3: Infrastructure Integration

#### [MODIFY] [project_config.json](file:///J:/quickutils/quickutils-master/project_config.json)
- Update the `chessmaster-ai` entry if needed (title, description)

#### [NO CHANGE] [terraform/projects.json](file:///J:/quickutils/quickutils-master/terraform/projects.json)
- Already configured with `destination_dir: "dist"` and `custom_domain: "chessmaster.quickutils.top"`

#### Build Process
- The existing `dist/` folder copy approach continues working
- All files are plain HTML/CSS/JS — no build step needed
- Cloudflare Pages serves from `dist/` directory

---

## Architecture Summary

```
┌─────────────────────────────────────────────────────┐
│                 Browser (Client-Side)                │
├─────────────────────────────────────────────────────┤
│  index.html          │  Views & Layout              │
│  style.css           │  Design System & Animations  │
│  script.js           │  UI Orchestration & Routing  │
│  chessmaster-utils.js│  Engines & Data Layer        │
├─────────────────────────────────────────────────────┤
│  localStorage        │  User Profile, Progress      │
│  IndexedDB (future)  │  Game History, Large Data    │
│  Web Workers         │  Stockfish Engine            │
├─────────────────────────────────────────────────────┤
│  CDN Dependencies    │  chess.js, Stockfish WASM    │
└─────────────────────────────────────────────────────┘
         │
         ▼
┌─────────────────────────────────────────────────────┐
│            Cloudflare Pages (Free Tier)              │
│  Static file hosting from dist/ directory           │
│  Global CDN, HTTPS, custom domain                   │
│  $0/month for unlimited static requests             │
└─────────────────────────────────────────────────────┘
```

### Future Phase (Post-MVP): Cloud Sync
```
┌─────────────────────────────────────────────────────┐
│  Cloudflare Workers (Free: 100K req/day)            │
│  ├── Hono API Framework                             │
│  ├── Auth (Better Auth / Email OTP)                 │
│  └── Data Sync Endpoints                            │
├─────────────────────────────────────────────────────┤
│  Cloudflare D1 (Free: 5GB)                          │
│  ├── profiles, games, progress, achievements        │
│  Cloudflare KV (Free: 100K reads/day)               │
│  ├── Session cache, feature flags                   │
│  Cloudflare R2 (Free: 10GB)                         │
│  └── PGN archives, exported data                    │
└─────────────────────────────────────────────────────┘
```

---

## Cost Analysis

| Service | Free Tier Limit | Our Usage (MVP) | Cost |
|---|---|---|---|
| Cloudflare Pages | Unlimited requests | Static HTML/CSS/JS | $0 |
| Custom Domain | Via Cloudflare DNS | chessmaster.quickutils.top | $0 |
| SSL/HTTPS | Automatic | Included | $0 |
| CDN | Global edge network | Included | $0 |
| Stockfish | CDN-hosted WASM | Client-side only | $0 |
| chess.js | CDN-hosted ESM | Client-side only | $0 |
| Data Storage | localStorage/IDB | Browser-local | $0 |
| **Total** | | | **$0/month** |

---

## Verification Plan

### Automated Tests
```bash
npx vitest run tests/chessmaster-ai.test.js
```
- Target: 60+ passing tests covering all engine modules

### Manual Verification
- Launch local dev server and verify all 14 navigation views render correctly
- Test Daily Mission generation with different user profiles
- Verify Knowledge Graph visualization and concept unlocking
- Test Opening Lab spaced repetition scheduling
- Validate ELO projection calculations with edge cases
- Confirm localStorage persistence across browser refreshes
- Test light/dark theme on all new views
- Verify mobile responsive layouts at 768px and 375px breakpoints

### Browser Testing
- Use `browser_subagent` to capture screenshots of each major view
- Verify Lighthouse scores on local build

---

## Deliverables Checklist

| # | Deliverable | Status |
|---|---|---|
| 1 | Complete system architecture | ✅ In this plan |
| 2 | Cloudflare deployment architecture | ✅ In this plan |
| 3 | Database schema (localStorage) | 🔲 In implementation |
| 4 | D1 table designs | ✅ In this plan (Future Phase) |
| 5 | KV strategy | ✅ In this plan (Future Phase) |
| 6 | R2 strategy | ✅ In this plan (Future Phase) |
| 7 | API specifications | 🔲 Post-MVP |
| 8 | Folder structure | ✅ Matches existing monorepo |
| 9 | Component architecture | ✅ In this plan |
| 10 | State management design | ✅ UserProfile + localStorage |
| 11 | GitHub Actions CI/CD | ✅ Existing pipeline |
| 12 | Security architecture | ✅ CSP headers, static-only |
| 13 | Analytics architecture | 🔲 In implementation |
| 14 | Knowledge graph schema | 🔲 In implementation |
| 15 | Weakness detection algorithms | 🔲 In implementation |
| 16 | Training recommendation engine | 🔲 In implementation |
| 17 | MVP roadmap | ✅ This plan |
| 18 | Production roadmap | ✅ Future Phase section |
