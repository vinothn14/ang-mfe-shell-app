# Angular 22 Micro-Frontend Workspace (`ang-mfe-shell-app`)

Minimal Angular 22 multi-project Micro-Frontend workspace using `@angular-architects/native-federation` (esbuild Application Builder), standalone components, Angular Signals, and plain SCSS.

## Applications

- **`shell`** (`http://localhost:4200`): Host application with top navigation (`/` Home and `/notes` Notes), environment-aware manifest resolution, and a fallback UI with retry handling if the remote is unavailable.
- **`remote-notes`** (`http://localhost:4201`): Remote Quick Notes micro-frontend powered by Angular Signals (`NotesComponent`), exposing `./Component` via Native Federation and also runnable standalone on port 4201.

## Local Development

1. Install dependencies:
   ```bash
   npm install
   ```
   *(If npm reports a peer dependency conflict between `@angular/build` and `@angular-architects/native-federation`, run `npm install --legacy-peer-deps`.)*

2. Start both `remote-notes` (port `4201`) and `shell` (port `4200`) concurrently:
   ```bash
   npm run start:all
   ```

   Or run them individually:
   - `npm run start:remote` — serves `remote-notes` on `http://localhost:4201`
   - `npm run start:shell` — serves `shell` on `http://localhost:4200`

## Production Build

```bash
npm run build:all
```

Outputs are generated in:
- `dist/remote-notes/browser` (includes `remoteEntry.json`)
- `dist/shell/browser`

## Vercel Deployment (Two Projects from One Repository)

Create two separate Vercel projects pointing to this same Git repository, using the exact settings below so there are zero relative-path 404 issues:

### 1. Remote Project (`ang-mfe-remote-notes`)
- **Framework Preset**: Other
- **Root Directory**: *(leave blank at repository root)*
- **Build Command**: `npm run build:remote`
- **Output Directory**: `dist/remote-notes/browser`
- **Config Reference**: [`projects/remote-notes/vercel.json`](projects/remote-notes/vercel.json) (CORS headers for `remoteEntry.json` & ESM chunks, `no-cache` on `/remoteEntry.json`, and SPA rewrite to `/index.html`)

### 2. Shell Project (`ang-mfe-shell-app`)
- **Framework Preset**: Other
- **Root Directory**: *(leave blank at repository root)*
- **Build Command**: `npm run build:shell`
- **Output Directory**: `dist/shell/browser`
- **Config Reference**: [`projects/shell/vercel.json`](projects/shell/vercel.json) (SPA rewrite `/(.*)` -> `/index.html` so refreshing `/notes` never returns 404)

> **Note on Environment Manifests**: `projects/shell/src/main.ts` automatically loads `/federation.manifest.json` on `localhost` / `127.0.0.1` and `/federation.manifest.prod.json` (`https://ang-mfe-shell-app-remote-notes.vercel.app/remoteEntry.json`) in production.

## Notes API (`/api/notes`)

Serverless endpoint at [`api/notes.js`](api/notes.js) (placed at the repository root because the `ang-mfe-remote-notes` Vercel project leaves **Root Directory** blank) that proxies `remote-notes` persistence to Supabase using the server-side `SUPABASE_SERVICE_ROLE_KEY`.

Every request must include an `x-workspace-id` header containing a valid UUID (v1–v5).

- **`GET /api/notes`**: Returns up to 50 notes for the workspace, ordered newest first (`[{ id, content, created_at }]`).
- **`POST /api/notes`**: Creates a note from JSON body `{ "content": "..." }` (1–500 characters; max 50 notes per workspace, returns `201` with `{ id, content, created_at }`).
- **`DELETE /api/notes?id=<note-uuid>`**: Deletes the matching note belonging to the workspace (`204 No Content`).

Required Vercel environment variables for `ang-mfe-remote-notes` (see [`.env.example`](.env.example)): `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, and `ALLOWED_ORIGINS`.
