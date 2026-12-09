# Spelljar build pack

Everything Claude Code needs to build Spelljar from the Storybook designs.

| File | What it is |
|---|---|
| `CLAUDE.md` | Rules and build order for Claude Code. Put it at the root of the new repo. |
| `docs/SPEC.md` | The full spec: domain model, word-state rules, every screen's behaviour, responsive rules, components, motion, accessibility, edge cases, open decisions. |
| `design/tokens.css` | Colour (light and dark), type, spacing, radius, elevation and motion tokens. |
| `design/tokens.json` | The same tokens as JSON. |
| `data/word-lists.json` | First 100, Next 200 and Year 3/4 words in sets of ten (draft: verify before release). |
| `data/sample-class.json` | Year 3 Rowan: 30 children with the spread used in the designs. |
| `reference/*.dc.html` | Every screen from the design canvas, including sign-in and the public landing page (board mode left out), plus clickable prototypes of the core loop and sign-up. |

Live design canvas: https://claude.ai/artifact/PGw4iWzCBWnAgboX7wPqMu

## Getting started in Claude Code

1. Make a new repo and copy this whole folder into it.
2. Open Claude Code in the repo and paste:

> Read CLAUDE.md and docs/SPEC.md. Before writing code, list the open decisions in SPEC §10 and ask me about the stack. Then build in the order CLAUDE.md gives, starting with tokens, base components and the word-state rules with unit tests.

## Before release
- Check the three word lists and their order against the official sources.
- Decide the moving-up threshold (SPEC §3).
