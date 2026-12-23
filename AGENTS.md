# DeltaLab Agent Notes

DeltaLab is a virtual physics lab for grades 7–11 (a school startup project). It started from the school `templatePWA`
template; the template parts that remain are listed below.

## Project decisions: CONTEXT.md

- `CONTEXT.md` in the repository root lists the owner's decisions: what the site must look like and do. Read it before
  any work. It is in Russian on purpose.
- Every change to the site and every new decision of the owner goes into `CONTEXT.md` in the same commit: fix the
  section, keep the date, and add a line to its change log. The rules are in its section 0.
- If code and `CONTEXT.md` disagree, do not silently pick one: say so, and ask the owner which one is right.

## Current ownership

- User application:
  - Landing page at `/`: `frontend/index.html` + `frontend/src/landing/` (plain JS + three.js). It is a separate Vite
    page, not part of the React app. Design of 23.12: hero (animated logo, title, buttons, video), tool strip, three
    features, six steps, the "Шаги как на экспериментальном туре" scene where the setup assembles while the page scrolls,
    the draggable 3D demo ("Попробуй сам"), "what comes next" (electricity, thermodynamics, optics, springs last, in the
    order of `nextTopics.ts`), "who it is for", rules, "now / soon" access cards, FAQ, final call to action. The running
    lines, reveals, videos, switch and line drawings are in `decor.js`; videos and pictures are in `media/`. The page
    before this design is kept in `old-landing/` (see its README to roll back). Landing texts speak about experiments in
    general, not about the pendulum only.
  - React app for every other address (`frontend/app.html`, `frontend/src/main.tsx`): sign-up `/register`, login
    `/login`, "Мои проекты" `/projects`, one lab project `/projects/:id`, settings `/settings` (password change), and the
    admin panel: users `/admin` and reports `/admin/reports` (tabs in `frontend/src/pages/AdminTabs.tsx`). A logged-in
    user reaches them from the quick panel on the left (below); there is no "Мой аккаунт" button on the right (removed in #54).
  - Quick panel on the left: a button left of the logo (landing page, app top bar, lab bar) opens a side panel with the
    account (main page, my projects, settings), the names of the user's projects (a click opens the project) and, for
    admins, the admin panel (users, reports). One vanilla module serves every page: `frontend/src/shared/quickPanel.ts`
    (+ `quickPanel.css`), mounted by `frontend/src/landing/main.js` and `frontend/src/app/QuickPanel.tsx`.
    **Whenever a page or section is added, renamed, or removed, update `quickSections()` in quickPanel.ts and its
    tests in the same change.**
  - Formulas: every physics or maths symbol on the site is LaTeX drawn by KaTeX (`frontend/src/shared/tex.ts`):
    `data-tex` attributes on the landing page, `<Tex>` / `<TexText>` (`$…$` inside text) in the app
    (`frontend/src/shared/Tex.tsx`), MathML in the downloaded report. Do not write formulas as plain text.
  - Full screen: every 3D window (both olympiad topics and the pendulum lab) has the button in its top left corner,
    `frontend/src/shared/Fullscreen.tsx` (`useFullscreen` + `FullscreenButton`): the browser full screen, or the window
    laid over the page where the browser cannot; the page under it does not scroll.
  - The pendulum lab page `frontend/src/pages/LabPage.tsx` opens a new project with the foreword
    (`frontend/src/lab/ui/IntroDialog.tsx`: task, equipment, order of work; `LabState.intro` says it was read); the
    side panel and the journal fold away with an animation (`Foldable` in LabPage.tsx).
  - The pendulum lab: `frontend/src/lab/` — `physics.ts` (physical truth: a ball on a string with air drag on
    the ball and the thread and the loss in the suspension, so the swing fades as in a school stand: 10° → 5° in about
    two minutes for the steel ball; `SlackFlight` is the ball falling on a slack thread until it snaps tight;
    `ThreadSpring` is the short spring-back of the thread after the snap, a fraction of a second, the swing unchanged),
    `analysis.ts` (statistics and least squares), `state.ts` (saved project shape), `series.ts` (journal → g),
    `engine.ts` (time loop + stopwatch; the hand can lift the ball closer to the clamp so the thread goes slack),
    `scene.ts` (three.js scene: camera, table, swinging ball), `thread.ts` (the thread as a chain of pieces: straight
    when tight, sagging and swinging when slack, trembling for a moment after it snaps tight), `equipment.ts` (3D models
    of the equipment, where each piece lies on the table and where it is mounted), `bench.ts` (dragging equipment from the
    table into the setup in stage 1; the star knobs of the boss turn while it slides along the rod), `TapeZoom.tsx`, `ui/*` (the four stages).
  - Olympiad preparation ("Подготовка к экспериментальной части олимпиад по физике"): the tabs "Проекты | Обучение"
    on top of "Мои проекты" and of the olympiad page (`frontend/src/pages/SectionTabs.tsx`) and a link in the quick panel
    open `/olympiad` (`frontend/src/pages/OlympiadPage.tsx`); one topic per
    paragraph of A. I. Slobodyanyuk's book "Физическая олимпиада: экспериментальный тур" at `/olympiad/<paragraph>`
    (`OlympiadTopicPage.tsx`, topics listed in `frontend/src/olympiad/topics.ts`). Each topic has its own block in
    `frontend/src/olympiad/`: § 2.1 is `TablesTopic.tsx` (theory; the 3D window `MatchboxStage.tsx` + `MatchboxScene.ts`
    with the crumpled matchbox from `matchbox.ts` / `matchboxShape.ts` and a wooden ruler with the scale on its far edge,
    lying on the box like a tangent (`restOn`); two magnifiers looking straight down at the box edges are hidden and
    offered only as a hint when the readings do not fit the box; the student's table `MeasureTable.tsx` checked by
    `tableCheck.ts`: ✓/✗ for the table rules, a warning "!" for a reading that does not fit the box, and after the
    volume check the review of the result by the table, `reviewResult`). § 2.2 is `GraphsTopic.tsx` (theory; the 3D
    window `VaseStage.tsx` + `VaseScene.ts`: a glass vase, a jug the student holds a button to pour from into a
    measuring cylinder, the cylinder poured into the vase, a 20 cm ruler standing next to the vase, the water level
    from `vase.ts` and the water really poured kept to check the table; Table 2 laid out horizontally `VaseTable.tsx`,
    both rows written by the student; the
    graph on millimetre paper `GraphPaper.tsx`: axis labels, start and cell value chosen by the student, the points
    with error bars, a line drawn by hand; `graphCheck.ts` checks the table, the axes and the line; `VaseShape.tsx`
    rebuilds the shape of the vase from the line by ΔV = πr²Δh next to the real vase). Equipment is always 3D,
    like the pendulum lab; the topic page is loaded lazily because it brings three.js. Theory is written in our own
    words, never copied from the book. The student's work there is kept only in the browser (localStorage).
  - Problem reports: logged-in users send them with the "Сообщить о проблеме" button, which is on every page: the
    landing page (`frontend/src/landing/report.js`), and the corner of every React page, the lab
    included (`frontend/src/shared/ProblemReport.tsx`, rendered once in `frontend/src/app/App.tsx`). Both forms share the file limits in
    `frontend/src/shared/reportFiles.ts`. The admin reads, marks, edits (text and contact), and copies them at `/admin/reports`
    (`frontend/src/pages/ReportsPage.tsx`). Backend: `backend/reports/routes.py`, `backend/db/reports.py`,
    `backend/migrations/004_create_reports.py`. Guests cannot send reports (401). A report can carry up to 5 files
    (pictures, PDF, video, text; type checked by the first bytes in `backend/reports/files.py`), stored as BLOBs in
    `report_files` (migration `005_create_report_files.py`) and served to the admin by `GET /api/admin/reports/files/<id>`.
    "Скопировать для Claude" copies the shown reports as Markdown and downloads a zip from `POST /api/admin/reports/archive`
    (`backend/reports/archive.py`): `reports.md` with the same Markdown plus a folder `report-<id>` with each report's files.
    The copied Markdown starts with fixed instructions for Claude (`frontend/src/pages/reportPrompt.ts`, edit them there).
  - Roles: ученик (normal user), админ (`users.is_admin = 1`), and главный админ — the admin accounts named in
    `OWNER_USERNAMES` in `backend/db/users.py`: `admin` (password from `ADMIN_PASSWORD`) and `dnxsqw` (`is_owner` in API
    answers). The name alone is not enough: the account must also be an admin, and nobody can change a main admin's role. Admins see users and
    reports and mark reports as fixed. Only the main admin gives or takes admin rights (`/api/admin/users/set-admin`,
    buttons on `/admin`, `require_owner` in `backend/auth/access.py`). Any admin deletes a student's account
    (`/api/admin/users/delete`, "Удалить" on `/admin`); another admin's account only the main admin; main admins and
    your own account never. Every login check (`require_user`) reads the account from the database, so taking rights
    away and deleting an account work at once; the access cookie also carries the sign-up time, so a new account that
    gets a deleted account's id is not opened by the old cookie. New admin-only actions use `require_admin`;
    giving rights uses `require_owner`.
  - Login with Google: `backend/auth/google.py` (`/api/auth/google/start` → Google → `/api/auth/google/callback`,
    `/api/auth/providers` tells the pages whether to show the button), the button `frontend/src/shared/GoogleSignIn.tsx`
    under the login and sign-up forms. Keys: `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET` (tlfpaas Secrets; empty =
    the button is hidden). The account keeps only the Google id (`users.google_sub`, migration 006), not the email;
    the login is made from the email name with a number when taken (`create_google_user` in `backend/db/users.py`).
    A Google account has an empty password until its owner sets one in the settings. The privacy page `/privacy`
    (`frontend/src/pages/PrivacyPage.tsx`) is linked from the Google Cloud Console: update it whenever the site keeps
    new data.
  - Backend: sign-up and the login rate limit (`backend/auth/routes.py`, `backend/auth/rate_limit.py`), projects
    (`backend/projects/routes.py`, `backend/db/projects.py`, `backend/migrations/003_create_projects.py`).
- Remaining template (kept on purpose, reworked where needed): cookie login with refresh sessions, the `admin` account
  from `ADMIN_PASSWORD`, migrations, logging, dev helpers, Docker files, and the hidden agent runtime.
- Physics-first rule: the simulation in `frontend/src/lab/physics.ts` is the only source of "true" values. The UI never
  shows true lengths or periods; the student measures them with the instruments (tape, protractor, stopwatch). Do not
  add invented or random measurement data. Every change to the model needs `physics.test.ts` checks against formulas.
- User-facing text is in three languages: Russian (the source), English and Kazakh (see "Working defaults"). Code,
  comments, and file headers stay in simple English.

## Working defaults

- The main users of this repository are school students who do not understand the technology deeply yet.
- Keep the code small and easy to read.
- Prefer the simplest working design over clever abstractions.
- Prefer explicit functions, explicit SQL, and explicit routes.
- Do not add heavy frameworks or hidden magic.
- Keep the current simplified web model unless the user asks for an architecture change:
  - production is same-origin behind nginx or Traefik;
  - dev-only CORS is for localhost splits;
  - browser API calls stay POST-based for this template.
- Keep production routing path-based for this template:
  - JSON endpoints live under `/api/...`;
  - websocket stays at `/ws`;
  - reverse proxy should send `/api` and `/ws` to backend and everything else to frontend.
- The site has three languages: Russian (the source), English and Kazakh. Keep every text clear and simple in each
  of them.
  - Frontend texts live in `frontend/src/shared/locales/<lang>.ts` and are read with `t("key")` / `tn("key", n)` from
    `frontend/src/shared/i18n.ts`. Never write a user-facing string straight into a component: add the key to `ru.ts`
    first, then to `en.ts` and `kk.ts` (TypeScript and `i18n.test.ts` fail if one is missing).
  - Backend error messages stay Russian in the code and get their translations in `backend/i18n.py`
    (`test_i18n.py` fails if a Russian text has none). Put numbers into `{name}` params, not into f-strings.
  - Kazakh is written in Cyrillic with the Kazakh letters (ә ғ қ ң ө ұ ү һ і), with Kazakh school terms.
  - Formulas stay LaTeX inside `$…$` in every language. English writes `9.81`, the other languages `9,81`.
  - The text copied for Claude on the reports page stays Russian on purpose.
- When adding backend DB code, place SQL only under `backend/db`.
- When adding frontend pages, keep routing and auth flow direct and beginner-friendly.
- Cover new behavior densely with tests: backend unit tests, frontend unit tests, and Playwright e2e tests where the
  feature crosses the browser boundary.
- Before calling any task done, run the full test suite (`make test`) and make sure every test passes.
  If a test breaks, fix it — do not skip or delete it.
- For auth, routing, cookies, WebSockets, startup, and other browser-sensitive flows, do not stop at tests. Also verify
  the real running app in a live browser session.
- After frontend, auth, routing, cookie, or WebSocket changes, verify the result in a live browser session, not only
  with tests.
- During that live check, look for browser console errors, failed network requests, cookie problems, and broken
  redirects before calling the task done.
- When local dev servers are already running, prefer checking the real dev app first and use tests as a second line of
  verification.
- For live checks, use the Playwright MCP server from the root `.mcp.json` (Claude Code and other MCP clients load it).
  Point it at the hidden agent runtime (`make aback` + `make afront`, URL from `.agent.env`). Use `make abrowser` for
  repeatable scripted checks. If the MCP browser cannot start, the student may need Google Chrome installed.
- The app icon is `frontend/public/icon.svg` (the DeltaLab triangle). The landing page has the same icon inline.
- Every source file should start with a short plain-English header comment or docstring that explains what the file
  does.
- That file header should also say when the file should be edited, and whether it can be copied as a starting point for
  adding a new table, endpoint, page, test, or similar feature.
- Use module docstrings for Python files.
- Use short top-of-file comments for TS, TSX, JS, CJS, CSS, HTML, env examples, TOML, and the Makefile when the file
  format allows comments.
- If the file format does not support comments cleanly, skip the header instead of breaking the file.
- Keep every file header short. Answer only: what this file does, when to edit it, and when to copy it.
- When a student adds a new feature, prefer the pattern: route -> db/helper file -> page/component -> unit tests ->
  e2e test if the browser flow changed.
- Extend an existing file only when the new code belongs to the same small feature block. Start a sibling file when the
  new code would make the old file feel crowded or mixed.
- Add Python packages with `uv add` for runtime deps and `uv add --dev` for dev-only deps.
- Add frontend packages with `npm install` for runtime deps and `npm install -D` for dev-only deps.
- Do not edit dependency lists by hand unless there is a strong reason and it is explained.
- Student-facing configuration belongs only in the root `.env` and `.docker.env` files.
- Do not add new user-tuned ports, URLs, secrets, modes, or project names to `Makefile`, compose files, Playwright configs, or Dockerfiles.
- Hidden agent-only configuration belongs in the root `.agent.env` file.
- Treat `.claude/launch.json` as a local generated preview file. If needed, generate it from `.agent.env` and use the hidden runtime commands; do not commit a second set of ports or URLs.
- When normal human local ports are busy, prefer the hidden agent runtime instead of changing the student-facing commands.
- Hidden agent runtime commands:
  - `make aback`, `make aback-once`, `make afront`, `make aopen`, `make astop`, `make aclean`
  - `make abrowser SCRIPT=path/to/scenario.mjs`
  - `make alogin USER=user PASS=user`
  - `make apost API_PATH=/api/... BODY='{}'`
  - `make ahealth`, `make asql SQL='select ...'`, `make adb-path`
- `aback` and `aback-once` must always recreate the hidden agent DB from the normal local DB before startup.
- Hidden agent runtime files live under `.agent/`.
- Keep `.docker.env` as the Docker config filename for this repo. Do not rename it to `.env.docker` unless the user explicitly asks.
- Keep the base `docker-compose.yml` platform-safe for `tlfpaas`:
  - no `ports:`
  - no local-only `build.args`
  - no Compose `user:`
  - no external networks or volumes
  - route-target services use `tlfpaas.route`
- Keep local Docker-only browser behavior in `docker-compose.local.yml`, not in the base compose file.
- Keep `frontend` on exposed port `8080`, `backend` on exposed port `8081`, backend APIs under `/api/...`, and WebSocket
  under `/ws` unless the routing model is intentionally changed everywhere.
- Keep runtime Docker images non-root by using `USER` in the final Dockerfile stage, not by adding Compose `user:`.
- Treat `COOKIE_SECRET` in `.docker.env.example` as a local placeholder only; real production secrets belong in the
  tlfpaas Secrets UI and require `Redeploy now`.
- Before changing Docker artefacts, read `docs/tlfpaas-autodeploy.md`.
- Keep LAN dev mode intentionally simple: prefer the explicit macOS Wi-Fi `en0` helper over generic network auto-detection.
- Keep LAN ports separate from the default localhost ports unless the user asks otherwise.
- Do not expand LAN mode into a multi-interface discovery system unless the user asks for broader network support.

## Deploy (tlfpaas)

- Students deploy with tlfpaas. Every push to GitHub starts a deploy through a GitHub webhook. There is no separate CI,
  so a push with broken code goes straight to the public app. Always run `make test` before `git push`.
- tlfpaas sets these runtime values itself: `APP_MODE=prod`, `DB_PATH=/data/app.sqlite3`,
  `FRONTEND_ORIGIN=https://<project host>`, `VITE_BACKEND_URL=/api`. Do not commit `.docker.env` to change them.
- Production needs two secrets in the tlfpaas Secrets page (https://deploy.tlfedu.tech/my/projects), followed by
  `Redeploy now` (plus `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET` for "Войти через Google"; without them the
  button is hidden):
  - `COOKIE_SECRET` — a long random string (32+ characters);
  - `ADMIN_PASSWORD` — the password of user `admin` (12+ characters). The backend creates `admin` on startup and resets
    its password when this secret changes.
  The backend refuses to start in prod without good values. Never print, log, or commit secret values.
- Where to look when a deploy fails: the deploy log on the dashboard, runtime logs at https://logs.tlfedu.tech, and
  read-only files (including the SQLite file) at https://files.tlfedu.tech.
- Platform rules for Docker files: https://deploy.tlfedu.tech/guides/docker/agents and `docs/tlfpaas-autodeploy.md`.

