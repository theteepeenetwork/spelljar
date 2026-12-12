# Spelljar

A spelling app for UK primary teachers. v1 is for teachers only: children see printed pages.

## Run it

```bash
npm install
npm run dev        # http://localhost:5183/spelljar/
npm test           # unit tests (word states, child rules, planner, store, Hub import)
npm run test:e2e   # end-to-end: plan a test, mark three children, Progress updates
npm run preview    # production build served by server.mjs at http://localhost:4173/spelljar/
```

- **Stack:** Vite + React + TypeScript, a single-page app. `server.mjs` is a small dependency-free Node server for Railway that serves the build under `/spelljar` (the app's public address is `storyjar.co.uk/spelljar`). The base path is set once, in `vite.config.ts`.
- **Data:** local-first. Every mark is written to the device as it is tapped (`src/data/store.ts`). Sync plugs in behind `SyncAdapter` (`src/data/storage.ts`); none is installed yet, so the app runs local-only. See `docs/STORYJAR-SYNC-PROPOSAL.md`.
- **Rules:** word states and child-level rules are in `src/data/rules.ts`, with tests beside them.
- **Classroom Hub import:** `src/data/hubImport.ts`; what was checked is in `docs/HUB-IMPORT.md`.
- **Sample class:** first run offers "Try it with a sample class" (Year 3 Rowan, the class in the designs).
- **Fonts** are self-hosted (`@fontsource`): Figtree, Nunito, Andika. Tokens are in `design/tokens.css`.

---

# The design build pack

Everything Claude Code needs to build Spelljar from the Storybook designs.

| File | What it is |
|---|---|
| `CLAUDE.md` | Rules and build order for Claude Code. Put it at the root of the new repo. |
| `docs/SPEC.md` | The full spec: domain model, word-state rules, every screen's behaviour, responsive rules, components, motion, accessibility, edge cases, open decisions. |
| `design/tokens.css` | Colour (light and dark), type, spacing, radius, elevation and motion tokens. |
| `design/tokens.json` | The same tokens as JSON. |
| `data/word-lists.json` | First 100, Next 200 and Year 3/4 words in sets of ten (draft: verify before release). |
| `data/sample-class.json` | Year 3 Rowan: 30 children with the spread used in the designs. |
| `reference/*.dc.html` | Every screen from the design canvas (Storybook only; board mode left out). |

Live design canvas: https://claude.ai/artifact/PGw4iWzCBWnAgboX7wPqMu

## Getting started in Claude Code

1. Make a new repo and copy this whole folder into it.
2. Open Claude Code in the repo and paste:

> Read CLAUDE.md and docs/SPEC.md. Before writing code, list the open decisions in SPEC §10 and ask me about the stack. Then build in the order CLAUDE.md gives, starting with tokens, base components and the word-state rules with unit tests.

## Before release
- Check the three word lists and their order against the official sources.
- Decide the moving-up threshold (SPEC §3).

## StoryJar sign-in and sync

On `storyjar.co.uk/spelljar` Spelljar signs in with the teacher's StoryJar session and keeps the class in their account (`src/data/sync.ts`, Settings → "Your StoryJar account"). A teacher is signed in and synced, or signed out at the sign-in screen: signing in sends a class found on the device, signing out takes it off the device. Run locally there is no StoryJar, so the app is device-only. The StoryJar half (routes, storage, rewrite) is in the `onlineportfolio` repository, `docs/spelljar.md`. `server.mjs` sets its own security headers because StoryJar's do not reach proxied pages.
