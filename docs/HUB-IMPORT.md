# Classroom Hub import: what was checked and what does not match

The import reads a Classroom Hub backup file (`classroom-hub-backup-….json`), takes one class's `tp_roster` and `tp_hundred_words`, and turns them into a Spelljar class. Code: `src/data/hubImport.ts`; tests: `src/data/hubImport.test.ts`.

## Word order: Spelljar now follows the Hub

**Decided 9 December 2026 (owner): "Hub's word order".** `data/word-lists.json` holds all three lists in the Hub's order, so a Hub set of ten is the same ten words as the Spelljar set with the same number, and a child who had finished Hub sets 11–14 arrives with Spelljar sets 11–14 finished. A unit test holds the two orders equal, word for word.

What that changed (the lists were previously in frequency order, compared against the Hub's `WORDS` array in `hundred-words.html` on `origin/main` of the `reports` repo):

| List | Before | Now |
|---|---|---|
| First 100 (Hub 0–99, sets 1–10) | Same words; 77 positions differed after the first 23 | Hub order |
| Next 200 (Hub 100–299, sets 11–30) | Frequency order ("water, away, good…"), with "once" | Hub order, which is alphabetical ("across, after, again…"), with "one" |
| Year 3/4 (Hub 300–408, sets 31–41) | 96 positions differed | Hub order |

**"one" and "once": settled.** The Hub's Next 200 has "one" (set 23), which is also in its First 100 (set 6). The owner's source mat ("200 High Frequency Words") has "one" too, so **"one" stays in both lists and "once" is in neither**. A word in two sets has one mark history: a child who is secure on "one" from set 6 meets it already secure in set 23, and getting it wrong in set 23 counts as a slip on set 6. "different", "thought" and "through" are in both the Next 200 and Year 3/4 in the same way.

**Checked against the owner's word mats (9 December 2026):**
- **Next 200:** matches the "200 High Frequency Words" mat word for word and in order. Verified.
- **First 100:** the same hundred words as the "100 High Frequency Words" mat, but the Hub's order differs from the mat from word 24 (an, so, saw, make, off and asked sit in different places), so sets 3–10 are not the mat's rows. Owner: "Keep Hub's order". This is deliberate.
- **Year 3/4:** not yet verified against the statutory list.

**Apostrophes.** The Hub stores it’s, don’t and I’m with curly apostrophes; Spelljar stores straight ones and treats the two as the same word everywhere, so imported marks for those words match.

The import still files each Hub mark by **word**, looked up in a frozen copy of the Hub's list (`data/hub-word-index.json`), not by position, so it stays correct even if the lists are edited later.

## How sessions are mapped

- Hub `sessions/<pupilId>_<date>.words[index] = { s }`: `c` → right, `x` → wrong, `?` → left out (counted in the import summary).
- Hub `tests/<id>` (date, words, pids, whole) → one Spelljar test day per date with one group per Hub test. A session for a child on a date with a saved Hub test becomes that test's marks; a future Hub test comes across as a planned test.
- Sessions with no saved Hub test (1:1 checks, and tests sat before the Hub stored tests) are kept as mark history (`hub-<date>`): they count towards every word's state, but are not listed under Earlier tests and do not count towards "No gain".
- Roster: first names only. The surname is dropped, or kept as one initial where two pupils share a first name ("Sam R"). Nothing else on the Hub's pupil record (SEND, medical notes and so on) is read.
- `settings.main.wholeN` → words per test when it is 10, 20, 30 or 40.
- Not imported: photos, what the child wrote (`r`), `plans`, `practice`.
- Importing **replaces** the class on the device; the screens say so and offer a download first.
