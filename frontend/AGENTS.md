# Frontend Agent Notes

## Current ownership

- Two pages are built by Vite (see `vite.config.ts`): `index.html` is the landing page at `/` (code in `src/landing/`,
  plain JS, styles in `src/landing/landing.css`); `app.html` is the React app for every other address. In production
  nginx serves `/` from `index.html` and everything else from `app.html` (`nginx.conf`). In dev the
  `deltalab-app-fallback` plugin in `vite.config.ts` does the same.
- The React app: `src/app/` (routes, auth; the account links are in the quick panel `QuickPanel.tsx`, there is no "Мой аккаунт" drop-down since #54), `src/pages/` (Login,
  Register, Projects, Lab, Settings, the admin panel: Admin + Reports with `AdminTabs.tsx`, NotFound), `src/shared/`
  (api, types, icons, roles, LaTeX), `src/app.css` (the app styles, no Tailwind).
- Styles shared by the landing page and the app: `src/shared/tokens.css` (colours, fonts, radii, shadows: the only place for
  a new colour) and `src/shared/ui.css` (base type, buttons `.btn`/`.pill`, trays `.shell` + `.inner`, `.tag`, `.field`, `.input`,
  `.alert`). `app.css` and `landing.css` import `ui.css` first. The whole site follows the look of the landing page.
- The quick panel on the left (`src/shared/quickPanel.ts`, `quickPanel.css`, React mount `src/app/QuickPanel.tsx`) is
  shared by the landing page and the app. When you add, rename, or remove a page, update `quickSections()` too.
- Formulas and physics symbols are LaTeX drawn by KaTeX: `src/shared/tex.ts` (helpers, `renderTexIn` for the
  landing page `data-tex` attributes), `src/shared/Tex.tsx` (`<Tex tex=…>`, `<TexText text="… $…$ …">`). Numbers from
  `fmt`/`withError` go into LaTeX through `numTex`. The downloaded report uses MathML only (no KaTeX CSS there).
- The olympiad preparation lives in `src/olympiad/` (topic blocks, their equipment models and checks) with the pages
  `src/pages/OlympiadPage.tsx` and `src/pages/OlympiadTopicPage.tsx`. A new topic: add it to `topics.ts`, copy
  `TablesTopic.tsx` for its block, register the block in `TOPIC_PAGES` of `OlympiadTopicPage.tsx`, texts in all three
  locales. Equipment models follow the physics-first rule: the page never prints the true values. Equipment is 3D
  (three.js, like the lab): `MatchboxScene.ts` is the example of a 3D table with optional magnifiers; its dev server exposes
  `canvas.olympDebug` for the Playwright drag test. `src/lab3d/` (shared, not only olympiad) is the engine of the 3D lab tables, the base of the future free lab: real rigid-body physics on Rapier
  (WebAssembly, its own lazy chunk; `physics.ts` loads it — `loadPhysics()` before a scene is built — and holds g, water
  and air constants, the fixed step 1/240 s). `LabBody.ts` (a rigid body made of `box`/`cylinder`/`ball` parts and a
  solid convex `hull` for thick bodies only, with mass, `SURFACES` friction and bounce, volume samples; `fixed` bodies never
  move and the hand does not take them; no body is damped by the engine (`NO_DAMPING`; `air()` gives the air drag, from the
  shape when not given); `SURFACES` also hold the rolling length k (rolling and spinning resistance k·N in contacts); round feet stand on small balls, walls of vessels are `latheWall` slabs — never thin hulls: things
  sink through them; the hand drives a held body by velocities, `release` puts an upright body down, R straightens),
  `LabWorld.ts` (the world without a picture: table with walls, fixed steps, hand, sloshing, Archimedes, air drag
  ½ρC·A·v², rolling resistance, pouring; `paused`, `snapshot()`/`restore()` — the engine's own snapshot plus water and hand, a restored
  world repeats bit for bit; the tests drive it directly), `catalog.ts` (free-lab objects from real materials: `ball`,
  `block`, `cylinder`, `weight`, `incline`; mass = density × volume), `joints.ts` (`hinge`, `ballJoint`, `thread` — the
  engine's joints, a thread never pushes; `spring` — own Hooke force with the lead (1 − 1/N)/2 of a step, N the solver
  iterations, which keeps its energy; `pulley` — ideal block, the tension solved each step; `precise` — the exact
  Runge–Kutta model of a body hanging alone on a joint to the stand, handing over to the engine on contact, hand, water,
  another link or a slack thread; all are `Link`s of `LabWorld.link`, `null` = the stand `LabWorld.ground()`), `fluid.ts` (`Basin` volume under a tilted plane and its centroid,
  weir flow `crest`, `sloshFrequency`, stream radius and break-up), `Vessel.ts` (a body with water: surface normal follows
  g − a, pours by the weir law, water mass at its centre of mass, meniscus and ripples), `Water.ts` (parcels in flight,
  drops, splashes, puddles; water is never made or lost), `materials.ts` (refracting water, Fresnel glass), `Bench.ts`
  (renderer, pointer, keys, `onCalm`; only body meshes take the mouse, never water or lines; camera: left on empty / right
  = orbit, middle / Shift = pan, mouse wheel and pinch = zoom, touchpad two fingers = pan, Safari gesture events; F/L/T
  views, Home reset; `onHint` for the cursor hint), `input.ts` (pure: `wheelIntent` mouse vs touchpad, view keys,
  `viewPose`, `typing`), `BenchHelp.tsx` (the "?" panel of the controls and the cursor hint, three languages); a new scene extends `Bench`. `VaseScene.ts` (§ 2.2) is the example of glass and water, `CalculatorScene.ts`
  (§ 2.3) of pressable parts (`userData.press` on a mesh + `body.press(id, down)`; the logic is in `calc.ts`). Dev
  servers expose `canvas.vaseDebug` / `canvas.calcDebug` for the Playwright tests (screen points, body states, display).
  Tests: `src/lab3d/*.test.ts` (pure math and bodies; `accuracy.test.ts` checks the engine against the formulas of the
  pendulum, the incline and the spring and prints the error in per cent; `catalog.test.ts` the catalogue, air drag,
  pause and the exact repeat after `restore`; `joints.test.ts` springs, threads, exact pendulums, Atwood's machine), `VaseScene.test.ts` (sizes), the page tests replace the scene with a
  stand-in (`vi.mock`). `VaseStage.tsx` is the window around the scene. A graph on
  millimetre paper with a line drawn by hand: `GraphPaper.tsx` + `graphCheck.ts`. § 2.3 (`RecordTopic.tsx`) is the example
  of an answer form with exact rules: `recordCheck.ts` holds the exercises and the checks (no randomness, so the tests
  check every answer), `CalculatorScene.ts` is the 3D calculator, the slip and the pencil.
- The free lab (project template `freelab`) lives in `src/freelab/` and `src/pages/FreeLabPage.tsx` (LabPage hands a
  `freelab` project to it and never reads its state as a pendulum). `layout.ts` is pure (the saved arrangement and its
  normalising, snapping to the grid and neighbours, undo history, the keymap `commandFor`), `place.ts` says where an object may
  stand (objects never overlap; what is screwed to the table stays on it; tested in `place.test.ts`) by the exact shapes in
  `overlap.ts` (do not use the engine's `castShape`/`contactShape` for that: they are sometimes wrong by millimetres), `FreeScene.ts`
  is the 3D table (a `Bench` that edits through `editDown`/`editMove`/`editUp`, `run`/`pause`/`reset` with a world
  snapshot, `canvas.freeDebug` on the dev server for `tests/e2e/freelab.spec.ts`; draws threads, springs, pulley
  strands and hinge pins, `linkTool` makes a click name an end; the blue ring round the selected object turns it,
  `bodyFor` builds the body of an object with its own friction and bounce), `links.ts` (where links are tied,
  `addLinks`/`removeLinks` put threads, springs, pulley threads and hinges into the world only for an experiment; tested
  in `links.test.ts`). The shapes (`roller`, `tube`, `cone`, `prism`) and the beaker of water are in `lab3d/catalog.ts`
  (tested in `catalog.test.ts`); a new kind needs `DEFAULTS`/`KINDS` in `layout.ts`, `bodyFor`, and the names of the
  kind and its sizes in `FreeLabPage.tsx` and the three locales. Saving is `shared/useAutosave.ts`.
- The pendulum lab lives in `src/lab/`. Keep the layers apart: `physics.ts` knows nothing about the screen (numbers of
  the model and the reference `PendulumSim`/`SlackFlight` for the tests), `worldPendulum.ts` swings the ball on the common
  engine (`src/lab3d`: a thread and the exact model `precise` with the losses of `physics.ts`), `engine.ts` runs time and
  the stopwatch, `scene.ts` only draws, `ui/*` are React panels.
- Stage 1 is assembled by dragging equipment in 3D: `equipment.ts` builds the parts and says where they lie and mount,
  `bench.ts` drags and snaps them. The assembly rules (order, what hangs on what) live only in `state.ts`
  (`placeItem`, `removeItem`, `hangingOn`) and are shared by dragging and by the buttons in `ui/SetupPanel.tsx`.
  The dev server exposes `canvas.labDebug` (screen points of parts) for the Playwright drag test; production does not. The lab page is loaded
  lazily, so three.js is downloaded only when a project is opened.
- The landing page checks the non-secret `deltalab_session` cookie before asking `/api/auth/me`, so anonymous visitors
  cause no 401 requests. `AuthProvider` does the same.

## Working defaults

- This frontend is for students, so keep flows obvious and easy to inspect in a browser.
- Keep components small and readable — one file, one job.
- Use plain React state and small hooks. Do not add state managers (no Redux, Zustand, Jotai, etc.).
- Do not add a UI component library (no MUI, Ant Design, etc.). Styles are plain CSS in `src/app.css` and `src/shared/*.css`.
- Every user-facing text goes through `t()` / `tn()` from `src/shared/i18n.ts`; the texts are in `src/shared/locales/`
  for all three languages (see the root `AGENTS.md`). The landing page HTML uses `data-i18n` / `data-i18n-attr`.
  Numbers use `DECIMAL` from `i18n.ts` (`fmt` in `src/lab/analysis.ts`): a point in English, a comma otherwise.
- Check long Kazakh texts in the top bar, buttons and lab panels on a phone width too.
- The language menu and the language buttons show round flags from `src/shared/flags.ts` (the UK flag for English);
  the UK and Kazakh art is from flag-icons (MIT, `src/shared/flags/README.md`), the Russian stripes are drawn in code.
- Keep browser API calls POST-based in this template — that is a deliberate teaching choice.
- Student-facing frontend config belongs in the root `.env` and `.docker.env` files, not in frontend-only env files.
- Keep frontend JSON calls on `/api/...` so same-origin production routing stays simple.
- Keep the production Docker build same-origin for tlfpaas: `VITE_BACKEND_URL` is the only current frontend build-time
  env var and should remain `/api` for production.
- If you add another public frontend build-time env var, use a `VITE_*` key and document it in `.docker.env.example`.
- Keep `frontend/Dockerfile` serving nginx on `8080` and keep the final runtime stage non-root with `USER nginx`.
- Hidden frontend agent commands:
  - `make afront`, `make aopen`, `make astop`
  - `make abrowser SCRIPT=path/to/scenario.mjs`
- Hidden frontend browser checks should prefer the agent frontend on `.agent.env` ports instead of the student-facing local ports when both may be active.

## File layout

- Pages live in `src/pages/`. Each page file should have a matching `.test.tsx` next to it.
- Reusable UI pieces used by more than one page go in `src/shared/`. Lab panels go in `src/lab/ui/`.
- TypeScript types shared across files belong in `src/shared/types.ts` — add new types there.
- Register a new page route in `src/app/App.tsx` whenever you add a new page file. Keep the catch-all
  `<Route path="*">` with `NotFoundPage` as the last route.
- The app icon is `public/icon.svg`.
- The "Сообщить о проблеме" button is `src/shared/ProblemReport.tsx`. `App` in `src/app/App.tsx` renders it once, so it is in
  the bottom-right corner of every page, the lab included. New pages get it without extra code.

## Forms

- Use the React 19 form pattern from `src/pages/LoginPage.tsx` and `src/pages/RegisterPage.tsx`:
  `useActionState` + `<form action={...}>`. The action returns the error text to show, and the hook gives a `pending`
  flag for disabling the submit button.
- Keep inputs controlled with `useState` (`value` + `onChange`), so a failed submit keeps what the user typed.

## How to call the backend

- Import `postJson` from `src/shared/api.ts` and call it with the route path and a plain object (or a `FormData` when
  files are sent; see `src/shared/ProblemReport.tsx`).
- When the server answers with a file (the reports zip), use `postForFile` from the same file; it returns the blob and the
  file name. `saveFile` in `src/pages/ReportsPage.tsx` makes the browser save it.
- Never write a raw `fetch` for backend routes — `postJson` handles cookie auth, error wrapping, and one automatic
  `/api/auth/refresh` retry when the short-lived login cookie has expired.
- If the server is not running or returns an error, `postJson` throws an `ApiError`.
  Catch it and show `error.message` to the user so they know what went wrong.

## How to use authentication

- Call `useAuth()` from `src/app/auth.tsx` to read the current logged-in user and the logout function.
- A protected page should redirect to `/login` when `useAuth().user` is `null`.
- Do not call `/api/auth/me` yourself — `AuthProvider` from `src/app/auth.tsx` (wrapped around the app in `src/main.tsx`)
  loads the session on startup automatically.

## The lab

- Saved project state is described in `src/lab/state.ts`. Old saved projects must keep loading: extend
  `normalizeState` instead of changing field meanings.
- To add a new lab template: add physics + tests, a state shape, panels in `src/lab/ui/`, the template id to
  `TEMPLATES` in `src/pages/ProjectsPage.tsx` and in `backend/projects/routes.py`.
- Charts are plain SVG (`src/lab/ui/Chart.tsx`). Series colours follow the ball, never the order on screen
  (`SERIES` in `src/lab/series.ts`), and every series also has its own marker shape.

## Tests — always keep them green

- Lint with Oxlint (`npm run lint`). Its built-in React rules check Hooks and Fast Refresh; TypeScript checks app and unit-test types during `npm run build`.
- Keep `.oxlintrc.json` small and keep both Hooks rules enabled when updating tools.
- Unit tests use Vitest + React Testing Library.
  Run: `cd frontend && npm test`
- End-to-end tests use Playwright and live in `frontend/tests/e2e/`.
  Run: `cd frontend && npm run test:e2e`
- Every new page needs at least one unit test.
- Every new user flow (sign-up, a lab stage, etc.) needs an e2e test.
- **Always run `npm test` before calling a task done. Fix broken tests before moving on.**
- Do not delete a test just to make the suite pass — update it to match the new correct behavior.

## Normal growth pattern for a new feature

1. Add or update the TypeScript type in `src/shared/types.ts` if the data shape changed.
2. Add the API call inside the page or feature component.
3. Add or update the React component or page.
4. Add or copy a unit test (`.test.tsx` right next to the component file).
5. Open the feature in a live browser and check that it looks and works correctly.
6. Check the browser console for errors and the network tab for failed requests.
7. Add or update a Playwright e2e test if the change involves a full user flow.

## Other rules

- Copy an existing page file when you add another page with a similar shape.
- Copy an existing feature panel or test when you add another small feature block.
- Extend an existing file only when the new code still belongs to the same page, feature, or helper.
- Do not use deep relative imports like `../../../shared/...`. Keep files close to where they are used.
- Add runtime packages with `npm install <name>` and dev-only packages with `npm install -D <name>`.
- Start each file with a short comment block (2–4 lines): what this file does, when to edit it, and whether it can be copied as a starting point for a similar file.
