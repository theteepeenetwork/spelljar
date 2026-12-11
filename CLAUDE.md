# CLAUDE.md: Spelljar

You are building Spelljar, a spelling app for UK primary teachers. Read `docs/SPEC.md` in full before writing code. Visuals come from the design canvas linked there and from `reference/`.

## Rules that are easy to break
- **Teachers only in v1.** No pupil practice mode, no board mode. Children see printed pages only.
- **Three fonts, three jobs.** Figtree for the interface, Nunito for headings/numbers/buttons, Andika ONLY for spelling words (on screen and in print). One exception, and it is the default: joined handwriting (Storyjar Joined, StoryJar's own font, with Storyjar Joined Dotted for a word to trace) for spelling words on the printed sheets children use, unless the class chooses print letters in Settings; never on screen. Never Inter, Roboto, Arial or Space Grotesk.
- **Use tokens from `design/tokens.css`.** No raw hex in components.
- **Word states never rely on colour alone.** Each has an icon and a fill style (solid green + star, pale green + tick, pale red + cross, red hatched + down arrow, dashed + dash).
- **Marking is instant.** No animation, no spinner, no confirm dialog. Save every tap locally first.
- **Read-only screens stay read-only.** Progress, Child panel and Print never change marks.
- **Privacy:** first names only, initials avatars, never photos.
- **Tap targets ≥48px.** WCAG AA contrast. Respect `prefers-reduced-motion` and the in-app setting.
- **UK English** everywhere ("practise" as a verb, "colour", Year 3, pupils).
- **Set counts come from `data/word-lists.json`.** Don't hard-code 40 sets.

## Suggested build order
1. Tokens + base components (Button, Word chip, Marking tile, Set stone, Pill, Initials, Nav).
2. Data layer: word lists, class, children, marks; the word-state and child-level rules in SPEC §3, with unit tests.
3. Mark a test (phone first), then Home, Plan, Progress, Child panel.
4. 1:1 check, Print outputs (answer sheets first), Settings, first run, empty states.
5. Recreate `reference/P-Prototype.dc.html` as an end-to-end test: plan → mark three children → Progress updates.

## Definition of done for a screen
Matches the artboard at 390, 1024 and 1280 widths; works by keyboard; passes contrast; reads correctly in greyscale; no layout shift when marking.
