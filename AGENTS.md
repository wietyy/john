# wietyy's amazing AGENTS.md template
> Revision: Dec 21, 2026

## Quoth Cave Johnson, "what the hell am i supposed to do with this"?
- This is the AGENTS.md file.
- Every time you do something in the project, look through here under "Agent Notes" and check the bullets.
- Update the bullets to help a future agent out.
- That's literally it.

## Development Workflow
- I will tell you when to check a file called `agent-spec.md`.
- Read through it and understand the assignment.
- Good luck and have fun. If you have any additional questions or specifications that need to be written please ask me within the chat and I will answer them.
- Be sure to think about things such as edge cases and ask me how to handle that as well.

## Project-Specific Constraints

## Agent Notes (place bullets here)

### What this is
- "JOHN" — a personal finance tracker (transactions, funds, notes, cloud backup). Portfolio project, MIT licensed.
- Two halves, both TypeScript: `frontend/` (React 19 + Vite + Tailwind v4, routed with `react-router`) and `backend/` (Express 5 on Bun, `pg` pool).
- No test files exist anywhere. Do not claim test coverage; verification is `tsc -b` / `vite build` / `oxlint` plus manual checking.

### Running it
- Frontend dev: `cd frontend && bun install && bun run dev`. Build: `bun run build` (runs `tsc -b && vite build` into `frontend/dist`). Lint: `bun run lint` (oxlint).
- Backend has no scripts. Run it directly: `bun run backend/src/index.ts` (Bun-native; uses `Bun.env`, not `process.env`, for the DB URL). Typecheck with `cd backend && bunx tsc --noEmit`.
- Dependency bumps: `bun update` in each package, then backend `bunx tsc --noEmit` and frontend `bun run build` + `bun run lint`.
- The backend serves `frontend/dist` statically, so the built frontend must exist before `/app` works locally. Dockerfile does the build for you.
- Required env var: `POSTGRES` (Postgres connection string). `backend/src/db.ts` throws at startup if it is missing. README shows the Docker run command.
- Schema is `schema.psql`: one table `main (id, password_hash, userdata)`.

### Architecture facts that bite
- **Multi-JOHN**: several independent trackers share one database/browser. Per-JOHN data lives in localStorage under `getScopedStorageKey(key, johnId)` → `"<key>-<johnId>"` (`transactions`, `funds`, `keyNum`, `textNotes`). Unscoped keys (`johns`, `currentJohnId`, `documentTitle`, `theme`, `loginKey`) are global.
- `textNotes` has a one-time migration: JOHN 1 reads the legacy unscoped `textNotes` key.
- **Cloud sync**: the client encrypts a JSON blob of all localStorage (minus `loginKey`) with `@wietyy/easycrypt`, using the login key as the password, and POSTs it. The server never sees plaintext data, but it *does* see the password on every call.
- `backend/src/db.ts` identifies a user by bcrypt-comparing the password against **every row** of `main` (cost 12); `getData` is O(rows) by design. Adding an index/column changes that flow.
- API surface is only two endpoints: `POST /api/getCloudData` `{password} → {data}`, `POST /api/setCloudData` `{password, data} → {result: "success"|"error"}`. Rate limit: 100 req / 15 min, scoped to `/api` only (page/static loads don't count).
- Backend input contract: both endpoints require non-empty string `password` (≤1024 chars); set also requires string `data`. Bad input returns JSON 400, DB failure returns 500 `{data: ""}` / `{result: "error"}`, malformed JSON returns 400, bodies over 10 MB return 413, unknown `/api` routes return JSON 404. Keep these JSON shapes — the client only reads `data`/`result` and ignores status codes.
- `express.json` limit is 10 MB because the encrypted payload is *all* of localStorage and can include custom background URLs and the custom icon's base64 data URI.
- `db.ts` initializes the table lazily/retryably via `initializeDatabase()` (called by `getData`/`setData` and at startup) rather than a fire-and-forget query; a startup DB outage logs a warning instead of crashing, and the next request retries. bcrypt compares/hashes are async to avoid blocking the event loop, and a corrupt stored hash is skipped instead of failing every lookup.
- Auto-sync every 15s while logged in, plus a `beforeunload` prompt when localStorage differs from the last saved payload. Touching save/load logic means re-checking `lastSavedPayloadRef`.
- `App.tsx` resets notes/stats/funds/creating-state when `currentJohnId` changes via a render-time `lastJohnId` comparison — keep that pattern if you add per-JOHN state.

### Conventions to match
- Styling: only semantic theme tokens (`bg-app-panel`, `text-app-muted`, `border-app-border-strong`, …) from `frontend/src/tailwind.css`. Never raw Tailwind palette colors. A new theme needs both a `[data-theme="…"]` block there and an entry in `THEMES` in `App.tsx`.
- Three tokens exist only so themes can differ per surface: `bg-app-surface` (content sections, previously `bg-app-panel/40`), `bg-app-hover` (table row hover), and `bg-app-dialog` (modal panels — **always** use this for dialogs, never `bg-app-panel`, or the glass theme turns forms see-through).
- The `custom` theme is neutral black glass (no blue tint, like a car window): `App.tsx` sets `data-theme="custom"` plus inline CSS vars on `<html>`, and a blurred `body::before` layer shows the user's image. Header/footer/wash stay at fixed ~90% opacity, content sections follow the picker's opacity slider, and dialogs deliberately stay solid.
- Code style in this repo is deliberately verbose: named intermediate `const`s instead of chained one-liners, `function` declarations over arrow consts for handlers, early returns over nested conditionals, `isX`/`hasX` boolean names. Write in that voice.
- Indentation differs by package: backend 4 spaces, frontend 2 spaces. Backend tsconfig is strict with `noUncheckedIndexedAccess`; frontend allows `noImplicitAny: false` but errors on unused locals/params (`erasableSyntaxOnly` is on — no enums/parameter properties).
- Confirmations use `window.prompt`/`window.confirm`/`window.alert` and `<dialog>` with `showModal()`. Match that rather than adding a modal library.

### Gotchas
- Custom theme settings are three global keys (not per-JOHN, so cloud sync picks them up for free): `customBackgroundImage` (URL), `customBlockOpacity` (0–100, default 90) and `customBackgroundBlur` (0–10 px, default 10). `App.tsx` pushes them to `<html>` as `--custom-image-url`, `--custom-block-alpha` / `--custom-block-hover-alpha`, and `--custom-image-blur`; the `[data-theme="custom"]` block references those vars.
- The image is painted on `body::before` (fixed, `filter: blur()`, negative `inset` scaled to the blur radius). Never put it on `<body>` itself — the filter would blur the app content too, and a static inset would leave a see-through halo at high blur.
- URL validation happens in an effect in `App.tsx`: a failed `<img>` alert clears the URL, removes `--custom-image-url` and forces the `dark` theme; commit is on Enter/blur in the picker, not per keystroke. Slider changes save immediately so the 15s cloud sync sees the current value.
- Deleting a JOHN removes its scoped keys but the cloud copy only shrinks after the next successful sync.
- **Layout mode**: `App.tsx` has a `layoutMode` state (`"grid"` | `"stacked"`) switched from a segmented `Grid`/`Stacked` control in the footer next to the theme button. It **auto-stacks below 768 px** (`STACKED_LAYOUT_QUERY`, `(max-width: 767px)`) and tracks viewport changes via a `matchMedia` effect, but only while the global unscoped `layoutMode` key is **unset** — an explicit tap in the control writes that key, and once it exists the viewport is ignored (so a deliberate Grid choice survives on a phone). Not per-JOHN, so cloud sync carries it for free. `readStoredLayoutMode()` returns `null` for a missing/invalid value; `readLayoutMode()` falls back to the viewport width. Grid keeps the `grid-cols-2 grid-rows-[2fr_3fr]` four-panel layout (desktop default); stacked switches the wrapper to `flex flex-col`, makes each section `shrink-0 overflow-x-auto` (page scrolls instead of panels scrolling internally) and gives the notes textarea `min-h-40` instead of `h-full`. The `ActionBar` is responsive on its own with Tailwind `md:` classes (768 px, matching the layout query): below that breakpoint it collapses to two lines — icon + `<name> JOHN`, then a full-width **Actions** button — and every action (cloud, files, new transaction/fund, Switch JOHN) moves into an `Actions` `<dialog>` that closes itself before running the chosen handler (Switch JOHN closes it, then opens the existing switch dialog). Desktop keeps the inline button groups and the Actions dialog has no trigger there (`md:hidden`), so don't put anything inside it that is the only way to reach a feature.
- **Frontend storage/network hardening**: large client writes (`notes`, `transactions`, `funds`, `keyNum`, custom icon, file import) go through `writeStorageValue()` in `app/storage.ts`, which catches quota errors and alerts once instead of crashing a handler. Stored transactions/funds are shape-validated when read (`isTransaction`/`isFund`), so corrupt or hand-edited JSON is skipped rather than crashing on `amount.toFixed()`.
- `cloud.ts` throws on network failure, a 20 s timeout, or a non-OK/non-JSON server response, using the server's `error` message when present; `App.saveCloud`/`loadCloud` surface those messages on manual actions. Automatic saves are skipped while another auto-save is in flight.
- The `cloudAutoLoaded` session flag is only set after a successful auto-load attempt (including "no data"), so a network failure retries on the next page load instead of disabling auto-load for the session. `applyCloudData` ignores non-string values and never restores `loginKey`, and `login()` rejects empty/whitespace secret keys.
- The `mike.svg` avatar in `ActionBar` and `Home` is loaded from a raw.githubusercontent URL, not from `public/`.
- **Custom icon**: clicking the top-left icon (`CustomIcon.tsx`, rendered by `ActionBar`) opens a `<dialog>` to set an SVG by link or file upload. Stored globally under `customIcon` as a URL or `data:image/svg+xml;base64,…` URI (so cloud sync picks it up), capped at 100 KB per upload. One string drives both the header `<img>` and the `<link rel="icon">`; the module captures the original favicon href at import time so reset restores `/src/mike.svg` rather than a previously applied icon. Reset is an explicit button — emptying the link field does not clear the icon.
- **Fund notes**: in `FundsTable.tsx`, the note row under each fund starts **expanded** by default. The component tracks `hiddenNotes` (fund IDs the user collapsed with the note button), so a fund with a note shows it on first render and new funds show their notes too. The toggle state is local React state, not stored.
- Bump the `Revision:` date at the top of this file whenever you edit it.
