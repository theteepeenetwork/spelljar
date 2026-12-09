# Proposal: StoryJar sign-in and sync for Spelljar

Status: **agreed and built on 9 December 2026, on a local branch of each repository; nothing is pushed or deployed.** The StoryJar half is on branch `claude/spelljar-api` in `onlineportfolio` and is described in that repository's `docs/spelljar.md`, which now supersedes this proposal where they differ. Differences from what is proposed below:

- `SpelljarClass` holds no `schoolId` and no link to a StoryJar `Class` (nothing uses them yet).
- Signing in sends nothing by itself. The teacher chooses "Keep this class in my StoryJar account" in Settings, or opens a class already kept there.
- Two devices saving the same pupil's same test: the later save wins (no word-by-word merge).
- StoryJar's security headers do not reach proxied `/spelljar` pages, so `server.mjs` sets its own.
- Still open for the owner: a child's erasure and subject access (Spelljar pupils are not linked to StoryJar pupils), whether Spelljar is part of the plan, and TAs.

Written 9 December 2026 from a read of `onlineportfolio` (Next.js 16.4 App Router, custom cookie sessions, Prisma 6 on SQLite, Railway).

## What I found in StoryJar

- **Auth is custom** (`src/lib/auth.ts`): database sessions, cookie `portfolio_session` (httpOnly, SameSite=Lax, Secure, path `/`, host-only). `getCurrentUser()` returns the signed-in teacher. Teachers already have a role: `ADMIN | TEACHER | TA`.
- Because the cookie is host-only on `storyjar.co.uk` with path `/`, **the browser already sends it on `storyjar.co.uk/spelljar/*`**. Spelljar can call StoryJar's own routes same-origin with no tokens in JavaScript.
- **No middleware**, no `basePath`, nothing at `src/app/spelljar`. `rewrites()` holds six internal rewrites; `/spelljar` would be the first rewrite to another service.
- **The CSP applies to `/spelljar` too** (`headers()` covers `/:path*`): `default-src 'self'`, `font-src 'self' data:`, `connect-src 'self'`. Spelljar already complies: fonts are self-hosted, there are no third-party requests, and the API would be same-origin.
- **The database is a SQLite file on StoryJar's Railway volume.** Spelljar's own service cannot open it, so sync has to go through StoryJar HTTP routes.
- Sign-in page `/login/teacher?next=…` only honours `next` values starting `/oauth/authorize?` (`safeNext`, `src/app/actions/auth.ts`). Returning to `/spelljar` after sign-in needs one more allowed prefix.
- `AGENTS.md` Rule 1: changes touching auth, access control or children's data follow `SAFEGUARDING.md` and its checklist. `src/lib/erasure.ts` and `src/lib/exportBundle.ts` exist and would need to cover any new child-linked table.

## 1. The `/spelljar` rewrite

In `next.config.ts`, inside the existing `async rewrites()`:

```ts
const spelljar = process.env.SPELLJAR_ORIGIN; // e.g. https://spelljar-production.up.railway.app
...(spelljar ? [
  { source: "/spelljar", destination: `${spelljar}/spelljar/` },
  { source: "/spelljar/:path*", destination: `${spelljar}/spelljar/:path*` },
] : []),
```

- Spelljar is built with base `/spelljar/` and its server (`server.mjs`) serves only under `/spelljar`, with a single-page-app fallback, so no path is rewritten on the way through.
- One new environment variable, `SPELLJAR_ORIGIN`. With it unset the rewrite is absent, so the change is safe to ship before Spelljar is deployed.
- `spelljar.app` → 301 to `https://storyjar.co.uk/spelljar/` at the domain/Railway level; no code.
- To check when it is first deployed: that StoryJar's headers (CSP, HSTS) are the ones the browser receives on proxied responses; and that hashed assets under `/spelljar/assets/` keep their long cache header. Next forwards the request's `Cookie` header to the destination; Spelljar's server ignores it and logs nothing, but it is worth knowing the session cookie reaches that service.
- Spelljar's `index.html` carries `noindex`. Say if you want it indexed.

## 2. Sign-in

Recommended: **reuse the StoryJar session cookie, same-origin.** No OAuth client, no token storage in the browser.

1. Spelljar calls `GET /api/spelljar/v1/me`. `200` → signed in. `401` → show "Sign in with StoryJar to keep your marks safe on every device", linking to `/login/teacher?next=/spelljar/`.
2. Change needed in StoryJar: let `safeNext` also accept a path that is exactly `/spelljar` or starts `/spelljar/` (a fixed prefix, so still no open redirect).
3. Signed out, Spelljar keeps working on the device exactly as now.

The alternative is StoryJar's existing OAuth server (PKCE, bearer tokens). It works without touching `safeNext`, but it puts an access token in JavaScript, adds a refresh flow, and gains nothing while Spelljar lives on the same origin. I would only choose it if Spelljar were to be served from `spelljar.app` itself.

**CSRF.** Existing route handlers rely on SameSite=Lax. For these new cookie-authenticated write routes I would add two cheap checks: `Content-Type: application/json` required, and `Origin` must equal the canonical origin.

## 3. The API Spelljar needs

Spelljar already stores everything as small records with stable keys and keeps a list of changed keys (`src/data/storage.ts`, `SyncRecord`, `SyncAdapter`):

| Key | Value |
|---|---|
| `class` | name, year group, test day, words per test, secure-after, moving-up rule, theme |
| `child:<id>` | first name only |
| `test:<id>` | one test day: groups, each child's word list, absences |
| `sheet:<testId>:<childId>` | one child's marks for one test or 1:1 check: `{ word: "right" \| "wrong" }` |
| `wotd:<date>` | the word of the day chosen for a date |

So the API can be a handful of routes under `src/app/api/spelljar/v1/`, cookie-authenticated with `getCurrentUser()`, errors shaped like `/api/v1` (`{ error: { type, message } }`):

| Route | Does |
|---|---|
| `GET /me` | `{ teacher: { id, displayName }, classes: [{ id, name, updatedAt }] }`, or 401 |
| `POST /classes` | `{ name }` → `{ id }`. A Spelljar class owned by the signed-in teacher |
| `GET /classes/:id/records?since=<cursor>` | `{ records: [{ key, value, updatedAt }], cursor }`; deleted records come back with `value: null` |
| `PUT /classes/:id/records` | `{ records: [{ key, value, updatedAt }] }` (≤ 500 per call) → `{ accepted: [key], newer: [{ key, value, updatedAt }] }` |
| `DELETE /classes/:id` | removes the class and its records |
| `GET /storyjar-classes` | The teacher's existing StoryJar classes, for "Bring a class across from StoryJar": `{ classes: [{ id, name, yearGroup, students: [{ id, name }] }] }`. Read only; `where: { teacherId, archivedAt: null }` |

Rules:
- Ownership on every call: `where: { id, teacherId: user.teacher.id }`, as `src/app/actions/classes.ts` does.
- Writes go through `requireWritable(teacher)` so a frozen account gets 403 and the app simply stays local. **Question below: is Spelljar inside the StoryJar subscription?**
- **Last write wins per record**, compared on `updatedAt`; if the server's copy is newer it is returned under `newer` and the device takes it. Marks are one record per child per test, so two adults marking different children never collide. Two devices marking the *same* child's *same* test at once is the only overlap; I would merge those sheets word by word rather than pick one (the Hub's "writes never overwrite blind" lesson).
- **Never push blind.** On sign-in the device pulls before it pushes, and an empty or freshly created class is never pushed over an account that already holds one: the teacher is asked which to keep. This is the iPad-wiped-the-laptop case from the Hub's contract.
- Rate limit per teacher with the existing `allowWithinBudget`.

### Bringing a class across from StoryJar (asked for 9 December)

Since teachers sign in with StoryJar, Spelljar should offer their StoryJar classes instead of making them retype a class list. The Spelljar side is **built** (`src/data/storyjar.ts`, `src/components/StoryJarImport.tsx`; on first run it makes the class, in Settings it adds pupils not already there). It calls `GET /api/spelljar/v1/storyjar-classes` same-origin and, until that route exists, tells the teacher that StoryJar classes can't be reached yet and to paste names instead.

- The route is read only and needs no migration: it can ship before sync does.
- `Student.name` is one string and may hold a surname. Spelljar cuts it to the first name in the browser (keeping one initial where two pupils share a first name) before anything is stored. Safer still is for the route to send first names only: your call.
- It is a copy, not a link: renaming or adding a pupil in StoryJar later does not change Spelljar. "Add pupils from a StoryJar class" in Settings picks up newcomers. A live link is decision 4 below.

### Storage (one migration)

SQLite and no `Json` type, so string columns, matching the existing `*Json` convention:

```prisma
model SpelljarClass {
  id         String   @id @default(cuid())
  teacher    Teacher  @relation(fields: [teacherId], references: [id], onDelete: Cascade)
  teacherId  String
  schoolId   String?            // for sharing with other staff later
  classId    String?            // optional link to a StoryJar Class
  name       String
  createdAt  DateTime @default(now())
  updatedAt  DateTime @updatedAt
  records    SpelljarRecord[]
  @@index([teacherId])
}

model SpelljarRecord {
  id         String   @id @default(cuid())
  class      SpelljarClass @relation(fields: [classId], references: [id], onDelete: Cascade)
  classId    String
  key        String             // "child:abc", "sheet:test1:abc"
  valueJson  String?            // null = deleted
  updatedAt  DateTime           // the device's time of the change
  seq        Int                // per-class counter set by the server; the pull cursor
  @@unique([classId, key])
  @@index([classId, seq])
}
```

This is deliberately a plain record store: one migration, no domain logic duplicated in StoryJar, and the rules (word states, current set) stay in one place, in Spelljar. If StoryJar later wants to *read* spelling progress (a pupil's page, a parent view), marks can be normalised into proper tables then, from these records.

Size: 30 children × 40 weeks ≈ 1,200 mark sheets a year per class, each a few hundred bytes.

### Safeguarding, erasure, export
- Only first names are stored, as now. No surnames, photos or free text about a child.
- `erasure.ts` and `exportBundle.ts` extended to include `SpelljarClass`/`SpelljarRecord` for the teacher.
- Follow the `SAFEGUARDING.md` checklist for the PR; I have not read that file or `RETENTION.md` in full and would before writing code.

## 4. What changes in Spelljar

Small, because the seams exist:
- A `StoryJarSyncAdapter` implementing `SyncAdapter` (`push`, `pull`) against the routes above.
- `store.applyRemote(records)` for pulled records (not written yet), plus the "which copy do you want to keep?" step on first sign-in.
- Sign-in state in Settings and the "Saved on this device" / "Synced" line (the status values already exist).

## 5. Decisions I need from you

1. **Cookie session, same-origin (recommended) or OAuth?**
2. **Plain record store (recommended for v1) or normalised tables now?**
3. **Is Spelljar part of the StoryJar subscription?** If writes are gated by `requireWritable`, a lapsed school keeps working locally but stops syncing.
4. **Roster: Spelljar's own first-name list (recommended for v1), or tied to a StoryJar `Class`/`Student`?** Tying them means deciding what `Student.name` holds and who may rename.
5. **TAs.** StoryJar already has a `TA` role with its own sign-in. Sharing one Spelljar class between a teacher and a TA means classes owned by a school or shared by invitation rather than by one `teacherId`. Per-teacher classes are simpler for v1; a TA would use the teacher's device or sign-in. Which do you want?
6. **OK to allow `/spelljar` in `safeNext`, and to add the `SPELLJAR_ORIGIN` rewrite?**

Once these are answered the StoryJar side is roughly: one migration, four route handlers with tests, the `safeNext` line, the rewrite, and the erasure/export additions.
