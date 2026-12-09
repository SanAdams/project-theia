# Web frontend rewrite: replace the Expo app with Vite + React

## Context

The frontend (`mobile/`) is an Expo / React Native app that ships to the browser through React Native Web. Native mobile is on hold, and the web app is now the product. The native-only code, React Native Web's layout quirks (a whole CLAUDE.md section), and roughly 15 dependencies take up attention without paying for it.

**Goal:** a frontend small enough to hold in your head, where everything left earns its place. Mobile may come back later, as its own app.

**Success:** same features as today on web, far fewer dependencies, ordinary browser CSS, and no React Native left in the repo.

## Goals, non-goals, anti-goals

- **Goals:** feature parity on web (described below). Deploy keeps working on Amplify. HEIC photos copied from iPhones keep working. Browser back/forward behave as expected.
- **Non-goals:** native mobile, a redesign, new features, URL routing or shareable results links.
- **Anti-goals:** adding libraries "just in case" (router, state manager, UI kit, CSS framework); leaving dead native code or Expo config behind.

## Approaches (decided)

| | Approach | Verdict |
|---|---|---|
| **A** | **Vite + React + TypeScript, plain CSS, no router** | **Picked.** Smallest setup where the code still reads plainly. |
| B | Strip native code out of the Expo app | Rejected. Expo, React Native Web and React Navigation, plus the layout quirks, would all stay. That's the clutter being removed. |
| C | Vanilla TypeScript, no framework | Rejected. Syncing the pagination, modal, queue and loading state by hand costs more attention than React does. |

Navigation uses the browser history API (decided): one `pushState` when results arrive, results stored in `history.state`, and a `popstate` listener that switches screens.

## Design

### Layout: `web/` replaces `mobile/`

```
web/
  index.html
  package.json          # deps: react, react-dom. dev: vite, @vitejs/plugin-react, typescript, @types/react, @types/react-dom, @types/node
  tsconfig.json
  vite.config.ts        # react plugin only
  src/
    main.tsx            # mounts <App/>
    App.tsx             # screen switch + history wiring
    types.ts            # InventoryItem, ScanResult
    styles.css          # one stylesheet, same colours as today (#007AFF, #34C759, #F2F2F7, …)
    screens/CameraScreen.tsx
    screens/ResultsScreen.tsx
    components/CropGallery.tsx
    lib/api.ts          # scanImage(file), resolveAssetUrl(url)
    lib/apiConfig.ts    # moved unchanged except env var names in messages
    lib/apiConfig.test.ts
    lib/mergeResults.ts # extracted from CameraScreen.tsx so it can be tested
    lib/mergeResults.test.ts
    lib/uploadFile.ts   # withImageType: labels untyped .heic/.heif files
    lib/uploadFile.test.ts
    lib/history.ts      # pushResults / readResults / onPop: pure helpers
    lib/history.test.ts
```

The folder is named `web/` because it's web-only. A future native app would get its own `mobile/` folder.

### Behaviour to reproduce

**Header (decided: keep):** `App.tsx` renders a single shared header bar showing the screen title ("Snap and Scan" on Camera, "Inventory Results" on Results). On Results, the header also has a "‹ Back" link on the left that calls `history.back()`, the same as Scan Another and browser back. The Results page height is `100dvh` minus the header (flex column, with the header at its natural height).

Source: [CameraScreen.tsx](mobile/src/screens/CameraScreen.tsx), [ResultsScreen.tsx](mobile/src/screens/ResultsScreen.tsx), [CropGalleryModal.tsx](mobile/src/components/CropGalleryModal.tsx).

**Camera screen**
- Title "Scan Freezer Inventory" and the same subtitle.
- **Take Photo** is a hidden `<input type="file" accept="image/*" capture="environment">`, which opens the camera in a phone browser.
- **Choose from Library** is a hidden `<input type="file" multiple accept="image/*,.heic,.heif">`. The explicit `.heic,.heif` fixes Windows pickers hiding iPhone photos.
- Queue of thumbnails (80px), each with a red × remove button. Thumbnails use `URL.createObjectURL`. HEIC files can't be previewed in most browsers, so they get a grey tile with "HEIC" and the filename instead of a broken image. Object URLs are revoked when a photo is removed and after scanning.
- **Scan N Photo(s)** button (green) sends all files with `Promise.all`, merges the results with `mergeResults` (exact port: group by `cic_code`, keep `"--"` unknowns separate, concatenate crops), clears the queue and shows Results. On error, show an inline error message (replaces `Alert.alert`). While loading, show a spinner instead of the buttons.

**Results screen**
- Blue summary card: "Total Boxes Detected" and the count.
- A table with columns #, Product (name + CIC), Barcode (image or "—"), Count. 10 rows per page; Prev / "Page X of Y" / Next below the table, shown only when there's more than one page. The table body scrolls inside a page-height layout, using normal CSS (`display:flex; flex-direction:column; height:100dvh` plus `overflow:auto` on the table wrapper).
- Clicking a product with crops opens the crop gallery. Rows without crops aren't clickable.
- **Scan Another** calls `history.back()`.
- All image `src` values go through `resolveAssetUrl`, so presigned S3 URLs stay untouched and `/static/...` paths get the backend base.

**Crop gallery**
- A native `<dialog>` opened with `showModal()`. Escape closes it for free. Clicking the backdrop and the × button also close it.
- A horizontal strip with CSS `scroll-snap-type: x mandatory`, one image per slide with `object-fit: contain`. A "n / total" counter is updated from the scroll position.

### Navigation (history API)

- On scan success, `history.pushState({ screen: "results", items, total }, "")`, then render Results. The URL doesn't change.
- `popstate` re-renders from `event.state`: results if present, otherwise Camera.
- On load, `history.state` is read, so a refresh on Results restores the results. The browser keeps it per tab.
- Known limit: crop images restored long after a scan may have expired presigned URLs (TTL in [storage.py](backend/app/services/storage.py)). An `onerror` placeholder ("image expired") is enough. No refetch.

### API layer

- **HEIC type fix (decided: frontend).** On Windows, Chrome and Edge often give `.heic` files an empty `File.type`. The backend rejects any upload whose content type doesn't start with `image/` ([inventory.py:37](backend/app/routers/inventory.py#L37)), so those uploads fail with a 400. `lib/uploadFile.ts` exports `withImageType(file)`: if `file.type` is empty and the name ends in `.heic` or `.heif` (any case), it returns `new File([file], file.name, { type: "image/heic" | "image/heif" })`. Otherwise it returns the file unchanged. It's tested in `uploadFile.test.ts`. The backend stays untouched.
- `scanImage(file: File)`: `FormData` with `withImageType(file)` and its own filename, `fetch` to `${baseUrl}/api/v1/scan`, plus the `X-API-Key` header from `buildAuthHeaders`. Error text is the same as today: `Server error ${status}: ${text}`. HEIC files are sent unchanged; the backend converts them ([image_processor.py](backend/app/services/image_processor.py)).
- Reuse [apiConfig.ts](mobile/src/services/apiConfig.ts) unchanged: `resolveWebApiBaseUrl`, `missingWebApiUrlWarning`, `buildAuthHeaders`, `joinAssetUrl`. Only the env var names in its messages change.
- **Env vars are renamed** to Vite's prefix: `EXPO_PUBLIC_WEB_API_URL` becomes `VITE_API_URL`, and `EXPO_PUBLIC_API_KEY` becomes `VITE_API_KEY`. They're read literally as `import.meta.env.VITE_API_URL`. `EXPO_PUBLIC_API_URL` (native LAN IP) goes away. Fallback when unset: `http://<page hostname>:8000`, as today.
- Dropped: axios, `expo-image-manipulator`, the native upload branch, `Platform.OS` branches, `SafeAreaProvider`, Ionicons. Icons become plain characters (‹ › ×).

### Tests

- Tests run under `node --test` as today, with Node ≥22.18 stripping types: `"test": "node --test \"src/**/*.test.ts\""`. No Vitest or Jest added.
- Port `apiConfig.test.ts`, dropping the native trailing-slash case. Add tests for `mergeResults` and the `history.ts` helpers.
- Delete `assetUrlCallSites.test.ts`, the source-text stopgap that only made sense for React Native. Its guarantee moves into code: `resolveAssetUrl` is the only exported way to build an image URL, and the two call sites are tiny.
- **TASKS.md card F3** (Jest component tests for React Native) is rewritten. It becomes either a note that it's superseded, or a smaller card for React DOM component tests if wanted later. My call: mark it superseded and give the reason.

### Things outside `web/` that change

- [.gitignore](.gitignore): delete the `.expo/` and `.expo-shared/` lines.
- Your main checkout: the untracked `mobile/.env` survives `git rm`. Delete the leftover `mobile/` folder there after the merge (noted in the PR).
- [amplify.yml](amplify.yml): `appRoot: web`. `npm ci`, `npm run build` and `dist` stay as they are (Vite outputs to `dist/` by default).
- **Amplify console env vars** must be renamed by you in the AWS console (`VITE_API_URL`, `VITE_API_KEY`) before the next deploy, if they're already set. [RUNBOOK.md](docs/deploy/RUNBOOK.md) lines ~211–212 get updated to match.
- [backend/scripts/stop.ps1](backend/scripts/stop.ps1): match `*vite*` instead of `*expo*`/`*metro*`.
- **VS Code tasks (decided: committed).** The old Start/Stop Theia tasks no longer exist on disk; they were never committed. The PR adds `.vscode/*` plus `!.vscode/tasks.json` to [.gitignore](.gitignore), so only the tasks file is tracked and personal VS Code files stay out. The PR commits `.vscode/tasks.json` with:
  - **Start Snap and Scan** (default build task, Ctrl+Shift+B): runs `backend/scripts/stop.ps1`, then two dedicated terminals, `uvicorn main:app --reload --host 0.0.0.0` (in `backend/`, using the venv's python) and `npm run dev -- --host` (in `web/`).
  - **Stop Snap and Scan**: runs `stop.ps1`.
  - The README commands stay the editor-free way to start things.
  - Manual check: Ctrl+Shift+B starts both services, and Stop kills both, including vite.
- Docs:
  - [CLAUDE.md](CLAUDE.md): replace the "Mobile (run from mobile/)" commands in Setup Commands with `cd web && npm install && npm run dev`. Replace the Mobile section with a short Web section (Vite, env vars, `npm run dev`). Delete "React Native Web layout gotchas". Keep the layout debugging protocol but drop its React Native-specific wording. Add one line: "Native mobile is paused; the Expo app is at tag `expo-app-last`."
  - [README.md](README.md), [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md): mobile → web.
  - [docs/deploy/TASKS.md](docs/deploy/TASKS.md):
    - Current instructions are updated to `web/` and `VITE_*`: the intro (~line 4), Shared context (~line 46), the front-end env var table (~lines 70–76, where the native `EXPO_PUBLIC_API_URL` row is removed), card L4 (~lines 886–902, which tell you what to set in Amplify), and D1.
    - Finished cards F1 and F2 stay as history, with one added line each: "Superseded by the web rewrite: now `web/src/lib/api.ts`, `VITE_API_URL` / `VITE_API_KEY`." F3 is marked superseded.
  - [docs/deploy/RUNBOOK.md](docs/deploy/RUNBOOK.md): ~lines 211–214 get the variable names, and "Expo bakes these in" becomes "Vite bakes these in".
- The design doc itself goes to `docs/superpowers/specs/2026-12-09-web-frontend-rewrite-design.md`.

### Calls I made (check these)

1. Folder named `web/`, not `client/`.
2. Env vars renamed to `VITE_*` rather than keeping the Expo names through Vite's `envPrefix`. Clearer, but it needs a console change on Amplify.
3. A native `<dialog>` for the gallery, and plain characters for icons.
4. No component-test framework. Pure logic is extracted and tested with `node --test`. F3 is marked superseded.
5. A git tag `expo-app-last` on the last commit with the Expo app, pushed with the PR.
6. HEIC thumbnails are a labelled placeholder, not decoded in the browser.
7. Finished deploy cards F1/F2 are kept as history with a "superseded" line rather than rewritten.

Decided by you after the review: the HEIC type fix goes in the frontend, the shared header bar stays, and `.vscode/tasks.json` is committed, with the rest of `.vscode/` ignored.

## Implementation steps

1. Check `git branch -a` / `gh pr list` for conflicts. Then run `git fetch && git worktree add -b chore/web-frontend-rewrite ../snapscan-web-rewrite origin/master` and work only there.
2. Tag `expo-app-last` at `origin/master`.
3. Scaffold `web/` by hand (no template cruft): `package.json`, `index.html`, `vite.config.ts`, `tsconfig.json`, `npm install`.
4. Move `apiConfig.ts` and its test, then write `api.ts`, `mergeResults.ts` and `history.ts` with tests first (TDD).
5. Build CameraScreen, ResultsScreen, CropGallery, App and `styles.css`.
6. `git rm -r mobile/`.
7. Update amplify.yml, stop.ps1, the docs and TASKS.md. Write the spec doc.
8. Verify (below), commit, push branch and tag, open the PR.
9. After the merge, in the main checkout: delete the leftover `mobile/` folder (untracked `.env`) and remove the worktree.

## Verification

- In `web/`: `npx tsc --noEmit`, `npm test`, and `npm run build` all pass. `dist/` has `index.html` plus assets.
- In `backend/`: `pytest` still passes (it should be untouched).
- Manual run with `uvicorn` plus `npm run dev`:
  - Scan one JPEG and several photos together, and check the merged counts.
  - Scan a real iPhone `.heic` chosen through the Windows file picker. Check that it's visible in the picker, shows the placeholder thumbnail, and scans correctly.
  - Remove a queued photo.
  - On Results, paginate, open the gallery, swipe/scroll, close with Esc, backdrop and ×, and check barcode images.
  - Browser back goes from Results to Camera, forward returns to Results, and a refresh on Results keeps the results.
  - Scan Another works.
  - On a phone browser over LAN (`http://<pc-ip>:5173`), check that Take Photo opens the camera. This needs `vite --host`.
- Grep the repo for `mobile/`, `EXPO_PUBLIC`, `expo` and `react-native`. The only remaining hits allowed are the CLAUDE.md tag note, the spec, and the finished cards F1/F2/F3 with their "superseded" lines. Nothing that gives current instructions may mention them.
- HEIC check specifically: in Chrome or Edge on Windows, choose a real iPhone `.heic`. In DevTools → Network, the scan request's file part shows `Content-Type: image/heic`, and the response is 200.
