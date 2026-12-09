# Web Frontend Rewrite Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace the Expo/React Native app in `mobile/` with a web-only Vite + React + TypeScript app in `web/`, with the same features, far fewer dependencies, and no React Native left in the repo.

**Architecture:** Two screens (Camera, Results) switched by React state in `App.tsx`. The browser history API drives navigation: results are stored in `history.state`, and `popstate` switches screens. Pure logic (`apiConfig`, `mergeResults`, `uploadFile`, `history`) lives in `web/src/lib/` and is tested with `node --test`. UI is plain React DOM with one CSS file.

**Tech Stack:** Vite, React 19, TypeScript, Node's built-in test runner (Node ≥22.18 type stripping), plain CSS.

**Spec:** `docs/superpowers/specs/2026-12-09-web-frontend-rewrite-design.md`

**Worktree:** `e:\snapscan-web-rewrite`, branch `chore/web-frontend-rewrite` (already created from `origin/master` at 6732c74). Do all work there.

## Global Constraints

- Runtime deps: `react`, `react-dom` only. Dev deps: `vite`, `@vitejs/plugin-react`, `typescript`, `@types/react`, `@types/react-dom`, `@types/node`. Add nothing else: no router, state library, UI kit, CSS framework, axios, Vitest or Jest.
- `package.json` `"engines": { "node": ">=22.18" }`. `"test": "node --test \"src/**/*.test.ts\""`.
- tsconfig must set `"erasableSyntaxOnly": true` and `"allowImportingTsExtensions": true` with `"noEmit": true`. Node runs `.ts` by stripping types, so no enums, namespaces or parameter properties. Imports between `.ts` files use the `.ts` extension.
- Env vars: `VITE_API_URL` (backend base URL) and `VITE_API_KEY` (sent as `X-API-Key`). Read them literally as `import.meta.env.VITE_API_URL` / `import.meta.env.VITE_API_KEY`. When unset, the base URL falls back to `http://<page hostname>:8000`.
- All image `src` values for backend images go through `resolveAssetUrl`.
- Colours from today's app: blue `#007AFF`, green `#34C759`, background `#F2F2F7`, text `#1C1C1E`, secondary text `#6C6C70`, divider `#E5E5EA`, disabled `#C7C7CC`, remove red `#FF3B30`.
- Icons are plain characters (`‹ › ×`), not an icon library.
- Copy that stays the same: "Scan Freezer Inventory", "Add photos of the boxes in the freezer, then tap Scan", "Take Photo", "Choose from Library", "Scan N Photo"/"Scan N Photos", "Total Boxes Detected", "Page X of Y", "Scan Another", header titles "Snap and Scan" / "Inventory Results", error text `Server error ${status}: ${text}`.
- Backend code is not modified.

## Review Focus

1. **`history.state` that isn't ours** (null, a different shape, or an entry from before a deploy). Expected: Camera screen, no crash. → `readResults` tests in Task 2.
2. **HEIC files with an empty or upper-case extension type** (`IMG_1234.HEIC`, `type: ""`). Expected: uploaded as `image/heic`. Files that already have a type, or that aren't HEIC, pass through unchanged. → `withImageType` tests in Task 2.
3. **A scan where one of several photos fails.** Expected: an inline error, the queue kept so you can retry, and the buttons back. → Task 3, Step 4 requirement plus a manual check in Task 6.
4. **A scan that finds nothing** (0 items, 0 boxes). Expected: Results shows 0, an empty table body with no pagination, and Scan Another works. → `mergeResults([])` test in Task 2 plus a manual check in Task 6.
5. **Double-clicking Scan.** Expected: one request batch. The buttons are replaced by the spinner while loading. → Task 3, Step 4 requirement plus a manual check in Task 6.

---

### Task 1: Scaffold `web/` and move `apiConfig`

**Files:**
- Create: `web/package.json`, `web/index.html`, `web/vite.config.ts`, `web/tsconfig.json`, `web/src/vite-env.d.ts`, `web/src/main.tsx`, `web/src/App.tsx` (placeholder), `web/src/types.ts`
- Move: `mobile/src/services/apiConfig.ts` → `web/src/lib/apiConfig.ts`, `mobile/src/services/apiConfig.test.ts` → `web/src/lib/apiConfig.test.ts` (`git mv`)

**Interfaces:**
- Produces: `web/src/types.ts`:
  ```ts
  export interface InventoryItem { name: string; cic_code: string; count: number; barcode_image_url?: string; crop_image_urls: string[] }
  export interface ScanResult { items: InventoryItem[]; total_boxes: number }
  ```
- Produces: `lib/apiConfig.ts` keeps its four exports with unchanged signatures: `resolveWebApiBaseUrl`, `missingWebApiUrlWarning`, `buildAuthHeaders`, `joinAssetUrl`.

- [ ] **Step 1: Tag the Expo app.** `git tag expo-app-last origin/master`. Don't push it yet.
- [ ] **Step 2: Write `web/package.json`** with `"name": "snap-and-scan"`, `"private": true`, `"type": "module"`, scripts `dev: "vite"`, `build: "tsc --noEmit && vite build"`, `preview: "vite preview"`, `test` as in Global Constraints, and the engines field. Then run `npm install react react-dom` and `npm install -D vite @vitejs/plugin-react typescript @types/react @types/react-dom @types/node` from `web/`.
- [ ] **Step 3: Write `vite.config.ts`** (react plugin only), `tsconfig.json` (`target: ES2022`, `module: ESNext`, `moduleResolution: bundler`, `jsx: react-jsx`, `strict`, `lib: [ES2022, DOM, DOM.Iterable]`, `types: [vite/client, node]`, plus the Global Constraints flags, `include: ["src"]`), and `src/vite-env.d.ts` declaring `ImportMetaEnv` with optional `VITE_API_URL` and `VITE_API_KEY`. `index.html` has `<title>Snap and Scan</title>`, a viewport meta tag, `<div id="root">` and `<script type="module" src="/src/main.tsx">`. `main.tsx` mounts `<App/>` in `StrictMode` and imports `./styles.css` (create it empty for now). The placeholder `App.tsx` renders "Snap and Scan".
- [ ] **Step 4: Move apiConfig.** `git mv` both files into `web/src/lib/`. In `apiConfig.ts`, replace `EXPO_PUBLIC_WEB_API_URL` with `VITE_API_URL` in the error and warning strings, and update the header comment: Vite inlines literal `import.meta.env.VITE_*` reads. In `apiConfig.test.ts`, update the two regex assertions (old lines 104 and 115) to `VITE_API_URL`, and delete the native trailing-slash case (old line ~220, the "Native uses EXPO_PUBLIC_API_URL raw" test).
- [ ] **Step 5: Verify.** From `web/`: `npm test` shows all apiConfig tests pass. `npx tsc --noEmit` exits 0. `npm run build` produces `web/dist/index.html`.
- [ ] **Step 6: Commit.** `git add web .gitignore docs/superpowers && git commit -m "feat(web): scaffold Vite app and move apiConfig"`. This also commits the spec and this plan. Add `web/node_modules` and `web/dist` to `.gitignore` if the root file doesn't already ignore `node_modules/` and `dist/`.

### Task 2: Pure logic: `mergeResults`, `withImageType`, history helpers

**Files:**
- Create: `web/src/lib/mergeResults.ts` + `.test.ts`, `web/src/lib/uploadFile.ts` + `.test.ts`, `web/src/lib/history.ts` + `.test.ts`

**Interfaces:**
- Consumes: `InventoryItem`, `ScanResult` from `../types.ts`.
- Produces:
  - `mergeResults(results: ScanResult[]): ScanResult`
  - `withImageType(file: File): File`
  - `type ResultsState = { screen: "results"; items: InventoryItem[]; total: number }`
  - `resultsState(items: InventoryItem[], total: number): ResultsState`
  - `readResults(state: unknown): { items: InventoryItem[]; total: number } | null`

- [ ] **Step 1: Write failing tests**, using `node:test` and `node:assert/strict` like `apiConfig.test.ts`.
  - `mergeResults.test.ts`:
    - "sums counts and concatenates crops for the same cic_code": two results each containing `{cic_code:"00000001", count:2, crop_image_urls:["a"]}` / `{…count:1, crop_image_urls:["b"]}` → one item with `count 3` and crops `["a","b"]`.
    - "sums total_boxes": totals 3 and 4 → 7.
    - "keeps unknowns (cic_code '--') separate and after known items": two `"--"` items plus one known item → known first, then both unknowns, not merged.
    - "does not mutate its input": deep-equal the input before and after.
    - "empty input gives no items and zero boxes": `mergeResults([])` deep-equals `{items:[], total_boxes:0}`.
  - `uploadFile.test.ts`:
    - "untyped .heic gets image/heic": `new File(["x"], "IMG_1.heic", {type:""})` → `.type === "image/heic"`, and `.name` unchanged.
    - "untyped .HEIF (upper case) gets image/heif".
    - "already-typed file is returned as the same object": `withImageType(f) === f` for `type:"image/jpeg"`.
    - "untyped non-HEIC file is returned unchanged" (`notes.txt`, `type:""`) → same object.
  - `history.test.ts`:
    - "round-trips results": `readResults(resultsState(items, 5))` deep-equals `{items, total:5}`.
    - "null state → null"; "state from another screen → null" (`{screen:"camera"}`); "malformed results → null" (`{screen:"results", items:"nope", total:1}` and a missing `total`).
- [ ] **Step 2: Run** `npm test` and confirm the new tests fail because the modules don't exist.
- [ ] **Step 3: Implement.** `mergeResults` is a straight port of `mergeResults` in `mobile/src/screens/CameraScreen.tsx:21-47`: a Map keyed by `cic_code`, `"--"` items pushed to a separate list, and crop arrays copied. `withImageType` matches `/\.(heic|heif)$/i` only when `file.type === ""` and returns `new File([file], file.name, { type: "image/heic" | "image/heif", lastModified: file.lastModified })`. `readResults` checks `screen === "results"`, `Array.isArray(items)` and `typeof total === "number"`.
- [ ] **Step 4: Run** `npm test` and confirm everything passes, then run `npx tsc --noEmit`.
- [ ] **Step 5: Commit.** `feat(web): add mergeResults, HEIC type fix, history helpers`

### Task 3: API client, App shell with history navigation, Camera screen

**Files:**
- Create: `web/src/lib/api.ts`, `web/src/screens/CameraScreen.tsx`
- Modify: `web/src/App.tsx`, `web/src/styles.css`

**Interfaces:**
- Consumes: everything from Tasks 1–2.
- Produces:
  - `api.ts`: `scanImage(file: File): Promise<ScanResult>`, `resolveAssetUrl(url: string): string`
  - `CameraScreen` props: `{ onResults(items: InventoryItem[], total: number): void }`
  - `App` passes `ResultsScreen` the props `{ items: InventoryItem[]; total: number }` (Task 4).

- [ ] **Step 1: `api.ts`.**
  - At module level: `BASE_URL = resolveWebApiBaseUrl(import.meta.env.VITE_API_URL, window.location.hostname, "http://localhost:8000")`. Log `missingWebApiUrlWarning(import.meta.env.VITE_API_URL, window.location.protocol)` with `console.warn` when it isn't null. `AUTH_HEADERS = buildAuthHeaders(import.meta.env.VITE_API_KEY)`.
  - `scanImage` puts `withImageType(file)` in a `FormData` under `"file"` with `file.name`, then `POST`s `${BASE_URL}/api/v1/scan` with `AUTH_HEADERS`. Don't set a Content-Type header. On `!res.ok` it throws `Error(\`Server error ${res.status}: ${await res.text()}\`)`, otherwise it returns `res.json()`.
  - `resolveAssetUrl(url) = joinAssetUrl(url, BASE_URL)`.
  - `api.ts` isn't unit-tested because it reads `import.meta.env` and `window`. Its logic lives in the tested helpers.
- [ ] **Step 2: `App.tsx`.**
  - State: `results: {items, total} | null`, initialised from `readResults(history.state)`.
  - A `useEffect` adds a `popstate` listener that sets `results` to `readResults(event.state)`.
  - `showResults(items, total)` calls `history.pushState(resultsState(items, total), "")` and then sets state.
  - Layout: a `<header>` bar with the title ("Snap and Scan" or "Inventory Results"). On Results it also has a left-aligned `‹ Back` button calling `history.back()`. Below it is `<main>` with the current screen. The root is a flex column with `height: 100dvh`; the header keeps its natural height and `main` takes `flex: 1; min-height: 0`.
- [ ] **Step 3: Write `CameraScreen.tsx`.**
  - The queue state is `{ file: File; previewUrl: string | null }[]`. `previewUrl` is `URL.createObjectURL(file)`, except for HEIC by name or type, where it's `null` and a grey 80px tile shows "HEIC" plus a truncated filename.
  - There are two hidden inputs, triggered by the buttons:
    - Take Photo: `accept="image/*" capture="environment"`
    - Choose from Library: `multiple accept="image/*,.heic,.heif"`
  - Reset `input.value = ""` after each pick so the same file can be picked again.
  - The × button revokes that photo's object URL and removes it from the queue.
  - The Scan button reads "Scan N Photo(s)" and appears only when the queue isn't empty and nothing is loading.
- [ ] **Step 4: Scan behaviour.**
  - `handleScan` sets loading and clears the error, then runs `Promise.all(queue.map(q => scanImage(q.file)))` and `mergeResults`.
  - On success it revokes all object URLs, clears the queue and calls `onResults`.
  - On failure it keeps the queue and sets an inline error: `Failed to process images: ${message}`, shown in red text above the buttons.
  - `finally` clears loading.
  - While loading, a CSS spinner replaces the Take/Choose/Scan buttons, so a double click can't start a second batch.
- [ ] **Step 5: `styles.css` for the header and Camera screen.** Centred column, 24px padding, `#F2F2F7` background, full-width 14px-radius buttons (primary blue, secondary text-only blue, Scan green), a horizontally scrolling thumbnail row (80px thumbs, 10px radius, red 22px round × at top right), and a spinner with a `@keyframes` rotation.
- [ ] **Step 6: Verify.** `npx tsc --noEmit` and `npm test` pass. Start the backend (`backend\venv\Scripts\python -m uvicorn main:app --reload --host 0.0.0.0` from `e:\snap-and-scan\backend`, which uses the main checkout's `.env`) and run `npm run dev` from `web/`. Pick a JPEG and scan it. The URL stays the same, the screen switches (Results is a placeholder for now), and browser back returns to Camera.
- [ ] **Step 7: Commit.** `feat(web): API client, history navigation and camera screen`

### Task 4: Results screen and crop gallery

**Files:**
- Create: `web/src/screens/ResultsScreen.tsx`, `web/src/components/CropGallery.tsx`
- Modify: `web/src/App.tsx` (render `ResultsScreen`), `web/src/styles.css`

**Interfaces:**
- Consumes: `resolveAssetUrl` and the `ResultsScreen` props from Task 3.
- Produces: `CropGallery` props `{ productName: string; cropUrls: string[]; onClose(): void }`, rendered only while an item is selected.

- [ ] **Step 1: `ResultsScreen.tsx`.**
  - Summary card: blue, 16px radius, "Total Boxes Detected", count at 48px/700.
  - Then a scrolling wrapper (`flex: 1; min-height: 0; overflow: auto`, white, 12px radius) holding a `<table>` with a sticky `<thead>` and the columns `#` | Product | Barcode | Count.
  - `PAGE_SIZE = 10`. The `#` column shows `page * 10 + i + 1`. Product shows the name, with the CIC code below in 12px `#6C6C70`.
  - A product cell is a `<button>` (looking like text) only when `crop_image_urls.length > 0`, and clicking it opens the gallery.
  - Barcode is an `<img>` (80×40, `object-fit: contain`) with `src={resolveAssetUrl(barcode_image_url)}`, or "—" in `#C7C7CC`. If it fails to load (expired presigned URL after a refresh), it falls back to "—". Count is right-aligned, 600 weight.
  - The pagination row (`‹` / "Page X of Y" / `›`, disabled ends in `#C7C7CC`) appears only when there's more than one page. Changing page scrolls the wrapper to the top.
  - "Scan Another" is a blue full-width button that calls `history.back()`.
- [ ] **Step 2: `CropGallery.tsx`.**
  - A `<dialog>` opened with `ref.current.showModal()` in `useEffect`. Its `close` event calls `onClose`, which covers Escape. A click whose target is the dialog itself (the backdrop) closes it, and so does the × button.
  - The header shows the product name and, when there's more than one crop, `n / total`.
  - Body: a horizontal strip with `scroll-snap-type: x mandatory` and 320px height. Each slide is 100% wide with `scroll-snap-align: start`, holding an `<img src={resolveAssetUrl(url)}>` with `object-fit: contain`.
  - `n` is `Math.round(scrollLeft / clientWidth) + 1`, updated on `scroll`.
  - An image `onError` swaps in an "Image expired" placeholder.
  - The dialog sits at the bottom with top corners rounded 16px, and `::backdrop` is `rgba(0,0,0,0.5)`.
- [ ] **Step 3: Verify.** `npx tsc --noEmit` passes. Run the backend and a multi-photo scan.
  - Pagination appears when there are more than 10 items.
  - The gallery opens and scrolls with the counter updating, and closes with Esc, a backdrop click and ×.
  - Barcode images load.
  - Back, forward and refresh on Results all behave as the spec describes.
- [ ] **Step 4: Commit.** `feat(web): results screen and crop gallery`

### Task 5: Remove `mobile/`, update config, scripts and docs

**Files:**
- Delete: `mobile/` (`git rm -r mobile`)
- Modify: `amplify.yml`, `.gitignore`, `backend/scripts/stop.ps1`, `CLAUDE.md`, `README.md`, `docs/ARCHITECTURE.md`, `docs/deploy/TASKS.md`, `docs/deploy/RUNBOOK.md`
- Create: `.vscode/tasks.json`

- [ ] **Step 1: Remove the app and fix configs.**
  - `git rm -r mobile`.
  - `amplify.yml`: `appRoot: web`.
  - `.gitignore`: delete the `.expo/` and `.expo-shared/` lines and add `.vscode/*` + `!.vscode/tasks.json`.
  - `stop.ps1`: the node match becomes `$_.CommandLine -like '*vite*'`.
- [ ] **Step 2: `.vscode/tasks.json`** (version 2.0.0):
  - "Stop Snap and Scan": `powershell -ExecutionPolicy Bypass -File backend/scripts/stop.ps1`.
  - "Backend": `backend\venv\Scripts\python.exe -m uvicorn main:app --reload --host 0.0.0.0`, cwd `${workspaceFolder}/backend`, `isBackground: true`, dedicated panel.
  - "Web": `npm run dev -- --host`, cwd `${workspaceFolder}/web`, background, dedicated panel.
  - "Start Snap and Scan": `dependsOn: ["Stop Snap and Scan", "Backend", "Web"]`, `dependsOrder: "sequence"`, `group: { kind: "build", isDefault: true }`.
  - Background tasks need a `problemMatcher` with `background.beginsPattern`/`endsPattern`, or sequencing will block. Use uvicorn's `Uvicorn running on` and Vite's `Local:` as the end patterns.
- [ ] **Step 3: Docs.**
  - `CLAUDE.md`:
    - Setup Commands: replace the Mobile block with `# Web (run from web/)` `npm install` / `npm run dev`.
    - Replace the "Mobile (`mobile/`)" section with a "Web (`web/`)" section listing the key files, `VITE_API_URL` / `VITE_API_KEY` in `web/.env`, and the hostname:8000 fallback.
    - Delete "React Native Web layout gotchas".
    - Keep "Debugging protocol for layout/visibility bugs", but make step 2 say "ResizeObserver / getBoundingClientRect probes" instead of `onLayout`.
    - Add: "Native mobile is paused; the last Expo app is at git tag `expo-app-last`."
    - Update the Ctrl+Shift+B sentence to name the committed `.vscode/tasks.json`.
  - `README.md`: the tree line becomes `web/ # React + Vite web app`. Replace "Mobile setup" and the Expo Go prerequisite with a Web setup section (`cd web`, `npm install`, `npm run dev`).
  - `docs/ARCHITECTURE.md` lines ~125–132: rename "Mobile Client" to "Web Client" and point it at the `web/src/...` files. It uploads via `fetch`, and the backend converts HEIC.
  - `docs/deploy/TASKS.md`:
    - Line 4: "Expo web app" becomes "web app".
    - Shared context (~46): "Expo web app" becomes "web app".
    - The front-end env var table becomes two rows: `VITE_API_URL` and `VITE_API_KEY`, captioned "Vite inlines `VITE_*` at build time".
    - Card L4: the variable names.
    - Card D1: "Web section" instead of "Mobile section".
    - F1 and F2 each get one line at the end: `> Superseded by the web rewrite: now web/src/lib/api.ts, VITE_API_URL / VITE_API_KEY.`
    - F3 gets: `> Superseded: the React Native app was replaced by web/ (React DOM). Logic is unit-tested in web/src/lib; add DOM component tests as a new card if needed.`
  - `docs/deploy/RUNBOOK.md` ~211–214: `VITE_API_URL=<SERVICE_URL>`, `VITE_API_KEY=<key from A4>`, "Vite bakes these in at build time".
- [ ] **Step 4: Verify the leftovers.** Run `git grep -n -i -E "mobile/|EXPO_PUBLIC|expo|react-native|react native"`. Hits are allowed only in `docs/superpowers/`, the F1/F2/F3 card bodies in TASKS.md, and the CLAUDE.md tag note. Also re-run `npm test`, `npm run build` (from `web/`) and `pytest` (from `backend/`, using the main checkout's venv python). All must pass.
- [ ] **Step 5: Commit.** `chore: remove Expo app; point deploy, scripts and docs at web/`

### Task 6: End-to-end check, push and PR

- [ ] **Step 1: Manual checks** with the backend plus `npm run dev -- --host`:
  - Scan one JPEG, then three photos at once, and check the merged counts.
  - Real iPhone `.heic` through the Windows picker in Chrome or Edge: it's visible in the picker, shows the HEIC tile, the Network tab shows the file part with `Content-Type: image/heic`, and the response is 200.
  - Remove a queued photo.
  - Stop the backend and scan: the inline error appears, the queue is kept, and the buttons come back. (Review Focus 3)
  - A photo with no boxes: Results shows 0 with no pagination. (Review Focus 4)
  - Double-click Scan: DevTools shows one request per photo. (Review Focus 5)
  - Results: pagination, gallery (Esc, backdrop and ×), barcode images.
  - Back, forward, refresh on Results, Scan Another, and the header ‹ Back.
  - Phone on the LAN at `http://<pc-ip>:5173`: Take Photo opens the camera.
  - Ctrl+Shift+B starts both services. Stop Snap and Scan kills both.
- [ ] **Step 2: Push and open the PR.** `git push -u origin chore/web-frontend-rewrite`, then `git push origin expo-app-last`, then `gh pr create`. The PR body includes:
  - A summary.
  - The manual check results.
  - **Action needed:** rename the Amplify console env vars to `VITE_API_URL` / `VITE_API_KEY` before merging, because master auto-deploys.
  - **After merge:** delete the leftover `e:\snap-and-scan\mobile\` (untracked `.env`), and run `git worktree remove ../snapscan-web-rewrite`.
