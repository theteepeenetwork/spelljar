# Classroom Hub import: what was checked and what does not match

The import reads a Classroom Hub backup file (`classroom-hub-backup-….json`), takes one class's `tp_roster` and `tp_hundred_words`, and turns them into a Spelljar class. Code: `src/data/hubImport.ts`; tests: `src/data/hubImport.test.ts`.

## Word order: the Hub and `data/word-lists.json` do NOT match

Compared the Hub's `WORDS` array (`hundred-words.html` on `origin/main` of the `reports` repo; the file is not on the branch currently checked out there) with `data/word-lists.json`, December 2026.

| List | Same words? | Same order? |
|---|---|---|
| First 100 (Hub 0–99) | Yes, all 100 (the Hub uses curly apostrophes: it’s, don’t, I’m) | **No.** Identical for the first 23 words, then 77 positions differ (Hub: "…all, an, so, we…"; Spelljar: "…all, we, can, are…") |
| Next 200 (Hub 100–299) | 199 of 200. The Hub has **"one"** (also in its First 100); Spelljar has **"once"** instead | **No.** The Hub's list is alphabetical ("across, after, again…"); Spelljar's is in frequency order ("water, away, good…") |
| Year 3/4 (Hub 300–408) | Yes, all 109 | **No.** 96 positions differ (the Hub files "although" under A; Spelljar keeps it beside "though") |

So a Hub word index can never be read as a position in Spelljar's lists. The import does not do that: it looks each index up in a frozen copy of the Hub's own list (`data/hub-word-index.json`) and files the mark under that **word**. Spelljar keeps marks by word, so every mark lands on the right word.

What the mismatch still means, and needs a decision:
1. **Sets of ten differ.** Hub set 11 is "across…around"; Spelljar set 11 is "water…where". A child's set number after import will not match the Hub, and a child who had finished Hub sets 11–14 will have right marks scattered across Spelljar sets 11–30 rather than four finished sets. If the classes coming across are mid-way through the Next 200 this matters. Options: (a) accept it; (b) change `data/word-lists.json` to the Hub's order for the Next 200 and Year 3/4 (SPEC §10 open item 2 asks for the lists to be verified anyway); (c) keep both orders and let a class choose.
2. **"one" / "once".** Hub marks for index for "one" in the Next 200 land on "one" (First 100). "once" has no Hub history. Which word belongs in the Next 200 is part of verifying the lists.

## How sessions are mapped

- Hub `sessions/<pupilId>_<date>.words[index] = { s }`: `c` → right, `x` → wrong, `?` → left out (counted in the import summary).
- Hub `tests/<id>` (date, words, pids, whole) → one Spelljar test day per date with one group per Hub test. A session for a child on a date with a saved Hub test becomes that test's marks; a future Hub test comes across as a planned test.
- Sessions with no saved Hub test (1:1 checks, and tests sat before the Hub stored tests) are kept as mark history (`hub-<date>`): they count towards every word's state, but are not listed under Earlier tests and do not count towards "No gain".
- Roster: first names only. The surname is dropped, or kept as one initial where two pupils share a first name ("Sam R"). Nothing else on the Hub's pupil record (SEND, medical notes and so on) is read.
- `settings.main.wholeN` → words per test when it is 10, 20, 30 or 40.
- Not imported: photos, what the child wrote (`r`), `plans`, `practice`.
- Importing **replaces** the class on the device; the screens say so and offer a download first.
