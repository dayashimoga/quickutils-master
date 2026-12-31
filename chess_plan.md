# Implementation Plan - ChessMaster AI adaptive "Chess OS"

This plan covers transitioning ChessMaster AI from a feature demo into a highly customized, visual **Chess Operating System** inspired by Duolingo. It restructures the workspace, dashboard pages, styling sheets, scripts, and unit tests.

## User Review Required

> [!IMPORTANT]
> The sidebar will be expanded to 13 detailed screens. The dashboard is overhauled to focus on **Today's Training Mission** (streaks, ELO goals, projected timeline, time estimates). The core view becomes **My Journey**, a visual vertical pathway (like Duolingo's skill tree) representing milestones from Beginner (800) to Grandmaster Knowledge (2500+).

## Proposed Changes

We will modify the core codebase files inside `projects/chessmaster-ai/` and update tests inside `tests/`.

---

### ChessMaster AI Core Codebase

#### [MODIFY] [index.html](file:///J:/quickutils/quickutils-master/projects/chessmaster-ai/index.html)
- **New Sidebar Menu**: Replace the generic menu with:
  1. Home (Today's Training Mission)
  2. My Journey (Visual Milestone Tree)
  3. Daily Training (Interactive drills)
  4. Play (Chessboard vs Stockfish)
  5. Game Analysis (Post-game PGN analytics)
  6. Opening Lab (White & Black Repertoire builders)
  7. Tactics Academy (Progression map of tactical motifs)
  8. Endgame Academy (Opposition, Lucena, Philidor paths)
  9. Chess University (Core curriculum level guides)
  10. AI Coach (Targeted focus area & mistake stats tracker)
  11. Tournament Center (Live events and pairings simulator)
  12. Progress Analytics (Radar weakness chart and timeline)
  13. Community (Study groups and clubs)
  14. Code Test Suite (Existing unit assertions panel)
- **Home Screen Overhaul**: Today's Plan checklist (Fuzzles, Opposition, games targets, time estimates, streak count, peak ELO, dynamic weekly timelines).
- **My Journey View**: Implement a gorgeous vertical timeline flow representing chess milestones. Each milestone node exhibits required openings, endgames, and analysis targets.
- **Opening Lab View**: White & Black repertoire builders with visual selection trees (e.g. 1.e4 vs Open Sicilian / Caro-Kann / Ruy Lopez) and interactive board frames containing "Learn", "Practice", and "Test" modes.
- **Tactics Academy View**: Grid cards representing topics (Forks, Pins, Skewers, Discovered Attacks, Greek Gift, Smothered Mates). Shows interactive puzzle boards, check tests, and mastery badges.
- **Endgame & Midgame Academy Views**: Step-by-step progress maps.
- **Progress Analytics View**: Responsive inline SVG radar chart representing: Openings, Tactics, Calculation, Strategy, Endgames, Time Management. Charts ELO projections over time.

#### [MODIFY] [style.css](file:///J:/quickutils/quickutils-master/projects/chessmaster-ai/style.css)
- Implement Duolingo-style visuals:
  - Curved node lines, glowing target checkpoints, active milestone banners.
  - Streak badges, streak flame animations (`@keyframes pulseFlame`), XP radial progress indicators, and skill mastery badges.
  - Eliminate generic grids and excessive whitespaces, keeping visual focus card-centric.
  - Custom styles for opening repertoire trees, radar charts, and interactive tabs.

#### [MODIFY] [script.js](file:///J:/quickutils/quickutils-master/projects/chessmaster-ai/script.js)
- Build nav logic supporting all 13 sidebar destinations.
- Integrate the **Grandmaster Roadmap Engine**: calculate exact hours/week pace, ELO gap, and study timelines, refreshing ELO projections dynamically.
- **Radar Chart Generator**: Write code that generates SVG polygon nodes representing the user's weaknesses and strengths.
- **Repertoire Trainer Engine**: Handle move detection and recall test feedback, displaying a mastery badge if recall exceeds 90%.
- **Tactics Practice Engine**: Interactive board positions verifying moves for forks, pins, smothered mates, and Lucena positions.

#### [MODIFY] [chessmaster-ai-utils.js](file:///J:/quickutils/quickutils-master/projects/chessmaster-ai/chessmaster-ai-utils.js)
- Extend the databases:
  - White & Black opening repertoires (moves lists, plans, strategic goals, common traps).
  - Tactical puzzles database (Forks, Pins, Smothered Mates, Greek Gift).
  - Roadmap ELO calculations: map timeline projections based on study pace (hours/week).

---

### Verification and Testing

#### [MODIFY] [tests/chessmaster-ai.test.js](file:///J:/quickutils/quickutils-master/tests/chessmaster-ai.test.js)
- Expand unit tests to verify:
  - Opening repertoire recall accuracy calculations.
  - Grandmaster roadmap hours-to-years ELO projection calculations.
  - Tactics academy state updates.
- Verify everything runs cleanly using `npx vitest run tests/chessmaster-ai.test.js`.
