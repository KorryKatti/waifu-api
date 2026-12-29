# Plan: Fluxer.com Login (addition to existing Discord login)

**Branch:** `feat/fluxer-login`  
**Status:** Proposed  
**Related repo:** Waifu.im API (Go backend + React frontend + Postgres)

## Goal

Add Fluxer OAuth2 as a second login provider alongside the existing Discord login. Users who link both providers share one account row (same favourites, albums, API keys, role, uploads).

## Core design decision

**One user row, multiple provider IDs.** Add a nullable `FluxerId` column to `Users` (unique index, null-safe). A user logs in with Discord OR Fluxer; each provider upserts against its own ID column and never overwrites the other. Account linking is explicit: a logged-in user connects the other provider via a "Connected accounts" settings flow.

**Why not auto-match:** Discord and Fluxer issue unrelated opaque IDs. There is no reliable signal (email/username) shared between the two callbacks, so automatic account merging is unsafe.

## Backend changes (Go)

### 1. Config — `backend/go/internal/config/config.go`
- Add `Fluxer FluxerConfig` to `Config`
- New type:
  ```go
  type FluxerConfig struct {
      ClientID     string
      ClientSecret string
      RedirectURI  string
  }
  ```
- Load from `Fluxer__ClientId`, `Fluxer__ClientSecret`, `Fluxer__RedirectUri`
- **Optional, not startup-fatal** (same pattern as Discord): if unset, `/auth/fluxer` returns a "not configured" error instead of preventing boot.

### 2. New package — `backend/go/internal/fluxer/fluxer.go`
Mirror `internal/discord/discord.go`:
- `Config{ClientID, ClientSecret, RedirectURI}`
- `Client` with `http.Client`, base URL default `https://fluxer.app` (verify real host)
- `AuthorizeURL(state)` → Fluxer OAuth authorize URL
- `ExchangeCode(ctx, code)` → access token
- `Profile(ctx, token)` → Fluxer user profile `{ id, username, avatar }`
- `Validate()` → error if client id/secret/redirect missing
- `APIError` type for non-2xx responses

> Need to confirm Fluxer's actual OAuth endpoints (authorize/token/user). The `bot-fluxer/` uses `gofluxer`; inspect that library or Fluxer docs for exact URLs.

### 3. Auth model — `backend/go/internal/auth/auth.go`
- Add `FluxerID string` to `Claims` (JWT payload) — populated only when logging in via Fluxer; empty string for Discord logins.
- Add `FluxerID string` to `Principal`
- Update `Issue(...)` signature to accept `fluxerID string`
- Update `Verify`/`Claims` accordingly (keep backwards compatible; Discord-issued tokens simply have empty `fluxer_id`)

### 4. Repo — `backend/go/internal/repo/catalog.go`
- New function `UpsertUserByFluxerID(ctx, fluxerID, name, avatarURL) (models.User, bool, error)`
- Mirrors `UpsertUserByDiscordID` exactly, but:
  - inserts on `"FluxerId"` conflict column
  - updates `"Name"`, `"AvatarUrl"` on conflict
  - leaves `"DiscordId"` untouched
- `models.User` gains `FluxerID string`

### 5. Migration — new SQL file in `backend/go/migrations/`
- `ALTER TABLE "Users" ADD COLUMN "FluxerId" text NULL;`
- `CREATE UNIQUE INDEX "IX_Users_FluxerId" ON "Users" ("FluxerId") WHERE "FluxerId" IS NOT NULL;`
- Document as a deliberate exception to the frozen schema (like `InstanceIndex`).

### 6. Handler — `backend/go/internal/httpapi/auth_endpoints.go`
- New `fluxerCallbackRequest { Code, State }`
- New `handleFluxerCallback` mirroring `handleDiscordCallback`:
  - validate fluxer config
  - exchange code → token
  - fetch profile
  - `UpsertUserByFluxerID`
  - if new user, create default "Favorites" album
  - blacklist check
  - issue JWT with `fluxerID`
- Register route `base + "auth/fluxer"` in `registerAuthRoutes`
- New `writeFluxerError` helper (or reuse discord error mapping)

### 7. Server wiring — `backend/go/cmd/server/main.go`
- Construct `fluxer.NewClient` from `cfg.Fluxer` (non-fatal if unconfigured, like Discord)
- Pass fluxer client into `httpapi.NewServer` (add `fluxer *fluxer.Client` field to `Server`)

### 8. Authenticator / middleware
- Check `internal/auth/authenticator` — if it distinguishes DiscordID anywhere, add FluxerID in parallel (likely just passes `Principal` through, so no change needed beyond the `Principal` struct above).

## Frontend changes (React + Vite)

### 1. Env plumbing
- `frontend/src/vite-env.d.ts`: add `VITE_FLUXER_CLIENT_ID`, `VITE_FLUXER_REDIRECT_URI` to `Window.env` and `ImportMetaEnv`
- `frontend/.env.example`: add example values
- `frontend/docker-entrypoint.sh`: emit new `window.env` keys
- `docker-compose.yml`: pass Fluxer vars to frontend service

### 2. Login page — `frontend/src/pages/Login.tsx`
- Add "Continue with Fluxer" button below Discord button
- Needs `getEnv('VITE_FLUXER_CLIENT_ID')` and `getEnv('VITE_FLUXER_REDIRECT_URI')`
- Fluxer brand color / logo (verify exact branding)

### 3. Callback — `frontend/src/pages/Callback.tsx`
Options:
- **A (simplest):** Keep `Callback.tsx` Discord-only. Add `CallbackFluxer.tsx` that POSTs to `/auth/fluxer` and reuses the same `login()` + redirect logic.
- **B:** Generalize `Callback.tsx` with a `provider` query param and POST to the matching endpoint.
- **Recommended:** Start with **A** (two thin callback pages) to minimize regression risk; refactor to B later if desired.

### 4. Router — `frontend/src/pages/Router.tsx`
- Add route `/auth/callback/fluxer` → `CallbackFluxer`

### 5. Account linking (settings page)
- New page or section, e.g. `/settings/connected-accounts` or a tab inside an existing settings page
- Shows which providers are connected (Discord ID, Fluxer ID)
- "Connect Fluxer" / "Connect Discord" buttons that start the OAuth flow for the *other* provider while already logged in
- Backend endpoint needed: `POST /auth/link/{provider}` or similar that writes the provider ID onto the current user's row (guarded by auth middleware). This is a follow-up task after basic login works.

### 6. Types — `frontend/src/types/index.ts`
- `User` gains `fluxerId?: string`
- `UserMinimal` gains `fluxerId?: string`

## Out of scope for this first pass
- Automatic account merging / email matching
- Fluxer bot integration (already exists in `bot-fluxer/`)
- Forum feature (separate effort)

## Testing
- Backend: unit tests for `fluxer.Client` (stub base URL), repo upsert, handler flow
- Frontend: manual flow check (Login → Fluxer → callback → token stored)
- Config: missing Fluxer env does not prevent server start

## Risks / open questions
1. **Fluxer OAuth endpoint URLs:** not yet confirmed. Need Fluxer developer docs or inspect `gofluxer` library.
2. **Fluxer brand assets:** logo/color for login button.
3. **Fluxer redirect URI registration:** must be registered in Fluxer dev dashboard and match `Fluxer__RedirectUri`.
4. **Schema frozen:** `FluxerId` column is a deliberate exception; needs team sign-off.

## Estimated effort
- Backend: ~1–2 days
- Frontend: ~1 day
- Linking page: ~1 day (follow-up)
