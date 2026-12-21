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

2. Copy the root environment template once. In PowerShell:

   ```powershell
   Copy-Item .env.example .env.local
   ```

   In `.env.local`, set `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` for your local or staging Supabase project. Keep the key server-side. The template allows both browser origins through `ALLOWED_ORIGINS=http://localhost:4200,http://localhost:4201`. Git ignores `.env.local`. Use a Node version supported by the installed Angular CLI (validated with Node 24).

3. From the repository root, run these commands in three terminals:

   | Command | Local service |
   | --- | --- |
   | `npm run start:backend` | Notes API at `http://127.0.0.1:4300/api/notes` |
   | `npm run start:remote` | Standalone Remote Notes at `http://localhost:4201` |
   | `npm run start:shell` | Federated Remote Notes at `http://localhost:4200/notes` |

   Alternatively, keep the backend terminal running and start both frontends with `npm run start:all`. The Node development server loads the same `api/notes.js` handler used by Vercel and restarts on source changes. Restart it manually after changing the environment file. The Angular development build targets the loopback API. Production builds use the deployed Vercel endpoint.

4. Open the shell Notes route and check the browser Network panel. A successful `GET /api/notes` with an empty array means that workspace has no notes. A failed request shows an error banner and needs separate investigation. The remote runs in the embedding page's origin: the shell on 4200, the standalone page on 4201, and production each have their own `notes_workspace_id` in local storage. Reloading the same origin normally reuses its workspace.

## Builds and telemetry

Only the shell sends `mfe_load`, once after each successful Notes mount. The Angular build selects the telemetry endpoint independently of the hostname used to choose the federation manifest.

| Environment | Shell command | Telemetry endpoint |
| --- | --- | --- |
| Development | `npm run start:shell` | `https://vinothn14.vercel.app/api/telemetry` |
| Vercel | `npm run build:shell:vercel` | `https://vinothn14.vercel.app/api/telemetry` |
| Production (Netlify) | `npm run build:shell` | `https://vinothn14.netlify.app/api/telemetry` |

The Vercel shell build replaces `environment.ts` with `environment.vercel.ts` and keeps production optimizations, budgets and output hashing. The Vercel Notes build reuses the production esbuild target. Both hosted builds use the existing deployed Notes API.

### Netlify

Use the repository root, run `npm run build:shell` and publish `dist/shell/browser`. Configure a fallback rewrite from `/*` to `/index.html` with status 200 for client-side routes. Keep the deployed Vercel remote in the production manifest and include the Netlify shell origin in the Notes API's `ALLOWED_ORIGINS`.

To build both applications locally with their default production settings, run

```bash
npm run build:all
```

Outputs are generated in:
- `dist/remote-notes/browser` (includes `remoteEntry.json`)
- `dist/shell/browser`

## Vercel Deployment (Two Projects from One Repository)

Use two Vercel projects on `main`. Set the build command and output directory in each project's settings. With the repository root selected, explicitly select the corresponding nested configuration file or pass its path to the Vercel CLI with `--local-config`. The two files are project-specific.

### 1. Remote Project (`ang-mfe-remote-notes`)
- **Framework Preset**: Other
- **Root Directory**: *(leave blank at repository root)*
- **Build Command**: `npm run build:remote:vercel`
- **Output Directory**: `dist/remote-notes/browser`
- **Config Reference**: [`projects/remote-notes/vercel.json`](projects/remote-notes/vercel.json) (CORS headers for `remoteEntry.json` & ESM chunks, `no-cache` on `/remoteEntry.json`, and SPA rewrite to `/index.html`)

### 2. Shell Project (`ang-mfe-shell-app`)
- **Framework Preset**: Other
- **Root Directory**: *(leave blank at repository root)*
- **Build Command**: `npm run build:shell:vercel`
- **Output Directory**: `dist/shell/browser`
- **Config Reference**: [`projects/shell/vercel.json`](projects/shell/vercel.json) (SPA rewrite `/(.*)` -> `/index.html` so refreshing `/notes` never returns 404)

> **Note on Environment Manifests**: `projects/shell/src/main.ts` automatically loads `/federation.manifest.json` on `localhost` / `127.0.0.1` and `/federation.manifest.prod.json` (`https://ang-mfe-shell-app-remote-notes.vercel.app/remoteEntry.json`) in production.

## Notes API

The Vercel function in [api/notes.js](api/notes.js) calls Supabase using server-side environment variables `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY`. Set `ALLOWED_ORIGINS` to the comma-separated list of permitted shell and standalone remote browser origins. See [.env.example](.env.example).

The Angular service stores a workspace UUID in local storage. Every CRUD request includes it in the `x-workspace-id` header. Use JSON for request bodies. The API returns notes with `id`, `content`, `created_at` and nullable `updated_at`.

| Method and path | Behaviour |
| --- | --- |
| `GET /api/notes` | Lists up to 50 notes in the workspace, newest creation first. |
| `POST /api/notes` | Accepts `{"content":"..."}` and returns the created note with status 201. A full workspace returns 409. |
| `PATCH /api/notes?id=<uuid>` | Accepts `{"content":"..."}` and returns the updated note with status 200. A missing note in this workspace returns 404. The handler also accepts the ID in the JSON body. |
| `DELETE /api/notes?id=<uuid>` | Removes the matching note in the supplied workspace and returns 204, including when there is no match. |

Content must contain 1 to 500 characters after trimming. The function validates workspace and note UUIDs and applies a best-effort per-instance rate limit of 30 requests per IP per minute.

### Supabase schema and migration

The API expects an existing `public.notes` table with a database-generated UUID primary key `id`, UUID `workspace_id`, text `content`, and `timestamptz created_at` with a creation-time default. The migration adds nullable `timestamptz updated_at` with no default or backfill. A row trigger sets it when stored content changes. New notes and existing notes without a recorded edit show their creation time. Saving identical content preserves the previous timestamps.

1. In the target Supabase project's SQL Editor, verify the existing API role can update the content column. The repository contains the PATCH implementation but no database grants establishing the live privilege.

   ```sql
   SELECT has_column_privilege('service_role', 'public.notes', 'content', 'UPDATE')
     AS can_update_note_content;
   ```

2. Review and run the complete [timestamp migration](supabase/migrations/202612190001_notes_updated_at.sql) in staging first. It runs in one transaction and can be reapplied. It preserves existing rows, creation timestamps, grants, and RLS policies.
3. Deploy the notes API and remote after applying the migration in each target database. GET, POST and PATCH now select the new column. The existing shell can consume the updated remote.

### Local validation

Run `npm test -- --watch=false` for both Angular applications and `node --test tests/*.test.cjs` for workspace isolation and build environment checks. The tests run without Supabase credentials.

To verify telemetry offline, build the shell for development with `npm run build:shell -- --configuration development`, then run each hosted shell command above. After each build, search the JavaScript files in `dist/shell/browser` for `/api/telemetry` before the next build overwrites them. Only the matching URL should appear. The remote browser bundles should contain neither `/api/telemetry` nor `mfe_load`.

For a browser check, start both applications with `npm run start:all` and open `http://localhost:4200/notes`. Keep the local backend running against a development database. Create a note, edit it, and expand **Created** to see its original timestamp. Check search with each sort option, decline a dirty edit switch, and dismiss a delete with Escape before confirming a deletion. Use a separate browser profile to verify workspace separation.
