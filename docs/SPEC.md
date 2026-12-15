# Spelljar: product and build spec

Version 1 · December 2026 · Storybook design direction

Design canvas (source of truth for visuals): https://claude.ai/artifact/PGw4iWzCBWnAgboX7wPqMu
Pages on the canvas: **Design system**, **Screens**, **Prototype**, **Parked for later**, **Explorations** (ignore Explorations: rejected directions).

---

## 1. What Spelljar is

A spelling app for UK primary classrooms, spun out of the spellings tab in Classroom Hub. A class works through three word lists, grouped into **sets of ten**. Each child works at their own set. The teacher plans a weekly test, dictates it, marks it, and sees progress.

**Who uses it (v1):** teachers and teaching assistants only. Children never see the interface in v1. The only things children see are printed: answer sheets, practice sheets, flash cards and the word-of-the-day poster.

**Feel:** a professional teacher tool that is warm and easy to read. Information-heavy but digestible: summaries in plain English first, detail on demand. Duolingo's clarity (rounded shapes, pressable buttons) plus picture-book warmth where it means something (the class journey). No mascot.

**Out of scope for v1:** pupil practice mode (designed later; keep word states and tokens ready for it) and board mode (parked: designs on the "Parked for later" page).

**Language:** UK English and UK primary vocabulary throughout: pupils, Year 3, sets, high-frequency words, Thursday's test, "practise" (verb), "colour", "favourite".

---

## 2. Domain model

```
Class      { id, name ("Year 3 Rowan"), yearGroup, wordsPerTest (10|20|30|40), secureAfter (1|2|3|4, default 2), theme }
Child      { id, firstName, classId, createdAt }          // first names only. No photos, ever.
WordList   { id: first100|next200|y34, name, band, sets: [{ set: number, words: string[10] }] }
Test       { id, classId, date, groups: TestGroup[], status: planned|dictated|marking|marked }
TestGroup  { id, title, childIds[], words: { childId: string[] } }   // words can differ per child
Mark       { childId, word, testId, date, result: right|wrong }      // one row per word per child per test
WordOfDay  { classId, date, word, sentence, chosenFrom: "mostMissed" | "teacher" }
```

Set numbers run continuously across lists: First 100 = sets 1–10, Next 200 = sets 11–30, Year 3/4 = sets 31 onwards. **Derive set counts from `data/word-lists.json`; never hard-code 40.** (The draft Year 3/4 list has 109 words → sets 31–41.)

Storage: local-first. Every mark is written locally the moment it is tapped, then synced. Offline must never lose a mark.

---

## 3. Word states (core rule set)

Every child × word has exactly one state, derived from that child's mark history for that word (oldest → newest):

| State | Rule | Look (never colour alone) |
|---|---|---|
| **Not checked** | no marks | dashed outline, dash icon |
| **Correct** | latest mark right, fewer than `secureAfter` rights in a row | pale green, tick icon |
| **Secure** | latest `secureAfter` marks (default 2) all right, across different tests | solid green, star icon |
| **Not yet** | latest mark wrong, never right before | pale red, solid, cross icon (red everywhere since 10 December 2026) |
| **Slipped** | latest mark wrong, but right at some earlier point | hatched pink outline, down-arrow icon |

Teacher-facing words on the 1:1 check screen (sat next to the child) use gentler labels: Secure, Right last time, Still learning (not yet), Needs another look (slipped), Not tried yet.

### Child-level rules

- **Current set:** the lowest-numbered set containing any word that is not Correct or Secure.
- **Moved up a set:** the current set changes upward after a test is marked. This is the main earned moment (see Motion).
- **Ready to re-check:** 9 or 10 of the current set's words are Correct or Secure.
- **Review due:** a set below the current set contains a Slipped word.
- **No gain:** the current set has not changed across the last 3 marked tests.

> Open decision for Mark: the prototype moves a child up at 18+/20 right. The rule above (all ten Correct/Secure) is stricter. Keep both thresholds configurable until decided.

---

## 4. Key behaviours

### 4.1 Plan a test: suggested groups
- **Once tests are planned for the day (decided 10 December 2026):** Plan shows them ("These N tests are planned", with Go to Check) instead of the suggestions. "Change the plan…" brings the suggestions back with Replace, and "Keep the plan as it is" returns.
1. Bucket children by current set.
2. **Whole class test:** the window of up to 7 consecutive sets holding the most children. Words = that window's middle two sets (20 words) or one set (10).
3. Remaining children form **group tests** by list band and proximity: First 100 together, Year 3/4 together, and the children just below/above the whole-class window. A group test may use **each child's own set** (answer sheets differ per child).
4. Each child's words also include their **Slipped** words (up to 2), replacing the last words of their set.
5. Teacher can untick any suggested test and change words per child (10/20/30/40). One **Create** action makes every test.

### 4.2 Mark a test (the make-or-break screen)
- One child at a time. Words as big tiles, numbered to match the answer sheet.
- Tap cycles: **unmarked → right → not yet → unmarked**. Zero precision needed; whole tile is the target (≥48px tall; phone tiles 50px, tablet 64px, laptop 72–80px).
- **No animation on marking.** State change is instant. Save is instant and silent (optimistic, local-first).
- "Rest all right" sets every unmarked tile to right (the fastest path: most children get most words right).
- "Next: {name}" moves on; marking 20 words must take under 15 seconds.
- Children list (tablet/laptop) shows marked ✓ and allows jumping. Phone uses Back/Next only.
- Live indicator: green "Marking" pill. Marking screens are the only screens with this pill.

### 4.3 1:1 check
- **Wrong is red everywhere (decided 10 December 2026):** a "not yet" word is a red tile or chip with a cross on every screen (marking a test, the child panel, the 1:1 check). Slipped stays red, hatched, with a down arrow. Amber is no longer a word state.
- **Marking as on Classroom Hub (decided 10 December 2026):** the tile itself shows the mark as it is tapped: green with a tick for right, red with a cross for not yet, solid green with a star once secure, and a firm outline on anything marked today. This replaces the small "today" badge in the artboards. Icons and fill styles stay, so nothing depends on colour alone.
- One child, one whole list (e.g. First 100 = 100 words), grouped by set, every word coloured by its current state.
- Tap a word to set **today's** mark: right → still learning → clear. The tile itself shows the mark at once, with a firm outline on anything marked today (see below). Each set has an **All right** button for placing a child quickly, and the screen opens at the child's current set.
- Tone is encouraging: lead with "{n} words secure already".

### 4.4 Progress (view only)
- Summary strip: moved up a set · ready to re-check · have a slipped word · no gain.
- **The class journey:** a winding path through three landscapes (First 100 / Next 200 / Year 3/4). Each stone is a set; each child's initials sit on their current stone, stacked when several share a set. It's the view a teacher would show a parent.
- Most often wrong: top 5 words from the last marked test, with "n of N".
- Every child: one row each, 1 stone per set (filled = secure, partial fill = right count on current set, pink ring = secure set with a slipped word), and a **Next step** in plain English: "Review set 8: a word slipped", "Same set 3 tests: try a 1:1", "Re-check set 14", "Set 15 · 6 of 10 right".
- Filters: Everyone, Review due, No gain, Ready to re-check.
- Selecting a stone shows that set's ten words with states. Selecting a name opens the Child panel.

### 4.5 Child panel (view only)
Opens from any name. Shows: initials avatar, current set and list, journey strip, counts (secure, right last time, slipped), focus words (Not yet on current set), slipped words with dates, next steps, and shortcuts: Start a 1:1 check, Practice sheet, Flash cards. Laptop: right-hand panel over dimmed Progress. Phone: bottom sheet.

### 4.6 Print (never changes marks)
- **Back** on a printed page returns to the screen it was opened from (Check, Print, a child's panel); a page opened directly goes back to Print.
Seven outputs in three groups:
- **For a test:** Answer sheets (one per child, name + date + numbered lines, 2 per A4), Dictation script (word + example sentence, in test order).
- **For practice:** Practice sheets/booklets (look, say, cover, write, check with handwriting lines; missing letters; write a sentence). An **Activity** choice (10 December 2026) prints the same words as Missing letters, a Wordsearch (across and down only), Sentences or Bingo boards instead, Flash cards (**10 per A4**, 2 × 5, a whole set of ten by default, dashed cut lines; a pink ring marks a slipped word). **For several children the sheets stack and cut, as on Classroom Hub (decided 10 December 2026):** the first sheet is a name card per child and each child keeps the same place on every sheet, so one cut gives a pile per child with their name on top. "A page per child" stays as a layout choice; one child or a plain set prints as a single page. **"Cards in a pack" (15 December 2026)** chooses how many different words a child gets: 5, 6, 7, 8, 9 or 10 (the default, the whole set). A smaller pack holds the words that child most needs, with no word twice: slipped words first, then Not yet, then words not tested yet, then right last time, then secure, each in set order; a plain set with no names gives the set's first words. Smaller packs stack and cut the same way, with fewer sheets under the name cards.
- **For the wall and records:** Word of the day, Class record.

### 4.7 Word of the day (printed posters)
- **A week at a time (decided 11 December 2026):** one print gives five posters, Monday to Friday, for this week or next. Each day has **one word for the whole class**, a different one each day, taken in order from the cohort's most commonly misspelled words: the latest marked test first (ranked by number of children who got it wrong), then earlier marked tests if more are needed. Skip words used in the last 4 weeks. Teacher can swap any day's word or sentence before printing; printing saves the week.
- Poster: A4 landscape, thick rounded **blue** border, "Word of the day" and the **day only** ("Thursday") at the top, the word very large in Andika, one example sentence below, Spelljar logo centred at the bottom. No syllable boxes, no highlighting, no class/list footer.

### 4.7a Letters on printed sheets (10 December 2026)
Settings → Appearance → "Letters on printed sheets": **Joined handwriting** (Storyjar Joined, StoryJar's own handwriting font, the default since 11 December 2026) or **Print letters** (Andika). A class that had not chosen, or had chosen print letters before the choice was stored either way, prints joined until it picks print letters again. It applies to spelling words on practice sheets, flash cards, bingo boards and the word of the day, and to the words with letters left out. A word to trace is set in Storyjar Joined Dotted: the same letters in dots, with a red dot where each letter starts. Wordsearch grids, the dictation script, the class record and everything on screen stay in Andika. Storyjar Joined has no accents, £ or %; those fall back to Andika. Handwriting lines are four lines (top, dashed middle, base, tail) drawn from the chosen font's own x-height, ascender and descender, so a printed word sits on them exactly as it should be written.

### 4.7b Practice activities and booklets (10 December 2026)
- **For practice** has one card per activity: Look, say, cover, write, check · Trace and write (pale words on the writing lines to go over, then a line to write on) · Missing letters · Wordsearch · Sentences · Bingo boards · Flash cards. Each opens at `/print/<activity>`; `/print/practice?sheet=…` still works.
- **Booklet builder** (`/print/booklet`): per child, the ticked activities in order on the same ten words (no cover: each page carries the child's name), as A4 pages to print single-sided and staple. Flash cards are not part of a booklet.
- **Missing letters** (11 December 2026): one set of writing lines per word, right across the page. The word with its gaps sits at the start of the line; the child fills the gaps there, then writes the whole word along the rest. A gap is a drawn rule one small letter wide, not an underscore character.
- **Print letters or joined** is a tick box on every sheet children use. Settings holds the class's usual style; the tick box prints that one printout in the other style (`?hand=swap`).

### 4.8 Home / Tests
- **Navigation (decided 10 December 2026, after a team review of the tab journey):** three tabs, **Tests · Progress · Print** (plus More on a phone). Plan is no longer a tab: it is step 1 of the test week and opens from Tests (the tracker's "Planned" step, "Plan <date>", "Change the plan"). The Tests tab stays highlighted while planning, marking and in a 1:1 check. The home tab was called "Check"; every heading on it said "test", and "check" also means the 1:1 check.
- **Next steps are always on screen:** the tracker's one "do this next" button; "Dictation script" beside "Print answer sheets"; "Finish this test" returns to Tests while other tests that day are unmarked; Progress has a "What next" row (plan the next test, practice sheets, word of the day) and says how many pupils are still to mark.
- The largest group is titled "Main group" unless it is every pupil ("Whole class").
- **Robustness (10 December 2026):** a wrong-shaped saved record is repaired in memory or ignored, never a blank page; a full device keeps working and says marks are not being saved; two open tabs pick up each other's saves; an error screen replaces a blank page.

- "Next test" with the date, and a five-step test-week tracker: Planned → Print sheets → Dictate → Mark → See progress, with the current step marked "Do this next".
- Two clear modes: Class tests (default) and 1:1 check.
- Thursday's tests as cards (colour bar = list band, who, sets, Print / Dictation script / Mark).
- Earlier tests list with marked count and "n moved up a set".

### 4.9 Sign-in, first run, Settings, empty states
- **Step 1, register or sign in** (S-SignIn): Register / Sign in toggle. **Continue with StoryJar** is the main action; email registration (name, school email, password) sits below "or register with your email".
- **Step 2, add your class** (S-FirstRun): after StoryJar sign-in, list the teacher's StoryJar classes (name + number of children) and add the chosen one. Spelljar takes the class name and first names, nothing else. Below "not on StoryJar?": Type or paste names, Import a spreadsheet. Everyone starts on set 1. **No sample class.** If the teacher registered by email, show paste/import first and offer Connect StoryJar.
- **StoryJar permission screen** (StoryJar's, not Spelljar's): asks to share name, school email, class names and children's first names; states Spelljar never sees portfolios, photos or comments. Cancel returns to step 1.
- **Returning teachers:** Sign in tab (StoryJar or email + password, "Forgotten your password?") → straight to Check. Done screen after adding a class: "{Class} is in" → Plan your first test / Start with 1:1 checks.
- **As built (decided 9 December 2026):** Spelljar has no accounts of its own (§10). The "or register / sign in with your email" section hands off to StoryJar's own register, sign-in and forgotten-password pages, so no name, email or password is typed into Spelljar. Sign-in is required to add a class; a class already on a device still opens without it. A class added on first run is kept in the teacher's StoryJar account straight away. The StoryJar permission screen is not built: Spelljar is served from StoryJar's own address and uses the teacher's StoryJar session, so there is no hand-over to grant.
- **Signed in and synced, or signed out (decided 12 December 2026).** There is no state between. This replaces two parts of the 9 December note above: a class on a device no longer opens without sign-in, and a class is no longer held back until the teacher chooses to keep it in the account. Signed out is always the sign-in screen, even when a class is still on the device because the session lapsed; that class and any marks waiting stay on the device, out of sight, and open again at sign-in. Signing in with a class on the device that is not in the account sends it there without a question, as a class of its own. Signing out takes the class off the device (marks still waiting are sent first, and the teacher is warned if any could not be); it stays in the account. Remove class removes it from the account and from every device. Settings → "Your StoryJar account" says who is signed in and whether the last marks have arrived; there is no "Stop keeping it in StoryJar".
- **Register here, sign in on StoryJar (decided 12 December 2026).** This replaces the 9 December hand-off for registering, after a teacher who registered was left on StoryJar with nothing about spellings. **Register** is a form in Spelljar: name, school email, password (8 or more characters). It posts to StoryJar's `POST /api/spelljar/v1/register` as same-origin JSON `{ name, email, password, from: "spelljar" }`; StoryJar makes the account (one login covers both), answers 201 `{ email }` or `{ error: { type, message, field? } }` with a sentence Spelljar shows as written, and emails its confirmation link. Spelljar then says "Check your email" and stays put; **the link for an account made this way must end at `/spelljar/`, signed in, on step 2**, not on StoryJar's dashboard or class-list step. Nothing typed is kept on the device, and the request never passes through Spelljar's own server. **Sign in** is one button, "Sign in with StoryJar" (to `/login/teacher?next=/spelljar/`), with "Forgotten your password?": the second "Sign in" button went to the same page and is gone. A browser somebody has signed in on opens at Sign in. Until StoryJar has the route, Register answers "Spelljar can’t create your account just now".
- The whole flow is clickable in `reference/P-Signup.dc.html` (three routes: StoryJar register, email register, sign in).
- **Settings:** class name and year group; pupils (add, import a list, remove); words per child; "secure after" (1/2/3/4 rights in a row; **2 by default**, decided 10 December 2026); theme (Light / Dark / Match my device); reduce motion; download marks; **Bring a class across from Classroom Hub** (lives only here, under Your data); remove class (confirmation required).
- Empty states: Home "No tests planned yet" → Plan your first test / Start with 1:1 checks; Progress "Nothing to show yet" until the first marked test.

### 4.10 Public landing page (L-Landing)
Marketing page at the public address. Sections: nav (How it works, What prints, Privacy, Sign in, Register) · hero with the class journey and a phone marking Maya · how a week works (Monday plan → Friday progress) · marking · progress · the five word states · what prints · the three lists · first names only + works with StoryJar · final call to action · footer. Actions everywhere are **Register** and **Continue with StoryJar**. No invented statistics, testimonials or pricing; the contact email is a placeholder.

---

## 5. Screens and artboards

Each artboard on the canvas is a standalone HTML file; copies are in `reference/` (open them in a browser for layout and copy, though dynamic parts need the canvas runtime, so check the live canvas too).

| Screen | Phone (390) | Tablet (1024×768) | Laptop (1280+) |
|---|---|---|---|
| Home / Check | S-Home-P | (use laptop layout) | S-Home-L |
| Plan a test | S-Plan-P | (laptop layout) | S-Plan-L (interactive) |
| Mark a test | S-Mark-P | S-Mark-T | S-Mark-L |
| 1:1 check | S-Check11-P | S-Check11-T | S-Check11-L |
| Progress | S-Progress-P | (laptop layout) | S-Progress-L (interactive) |
| Child panel | S-Child-P | (laptop layout) | S-Child-L |
| Print picker | S-Print-P | (laptop layout) | S-Print-L |
| Printed pages | — | — | S-PrintPractice, S-PrintFlash, S-PrintWotd (A4) |
| Settings | (stack sections) | — | S-Settings-L |
| Register / sign in | S-SignIn-P | — | S-SignIn-L |
| Add your class | S-FirstRun-P | — | S-FirstRun-L |
| Landing page | (fluid) | (fluid) | L-Landing |
| Empty states | S-Empty-P | — | S-Empty-L |
| Core loop prototype | — | — | P-Prototype |
| Design system | — | — | SJ-System, SJ-Brand |

Tablet portrait (768) uses the phone pattern for Mark (2 columns of tiles, bottom actions); tablet landscape uses the tablet artboards.

### Responsive rules
- **≥1024px:** top bar navigation (Check, Plan, Progress, Print; class switcher and Settings on the right). Content max-width 1280, 40px page padding.
- **<768px:** bottom tab bar (Check, Plan, Progress, Print, More). Settings sits under More. 16px page padding. One column.
- 768–1023: top bar, single column, cards stack.
- Wide data (child rows on Progress, set columns on Plan) scroll horizontally inside their card, never the page.

---

## 6. Components (see SJ-System)

| Component | Variants / props | Notes |
|---|---|---|
| Button | primary (action), secure (Mark), plain, quiet link, icon, disabled | min height 48; press edge `--press-btn`; Nunito 900 |
| Word chip | state: secure, correct, notyet, slipped, unchecked; size 16–20 | Andika; icon + fill style per state; `title`/aria text = state name |
| Marking tile | unmarked, right, notyet; number; word | whole tile is the button; aria-label "3, through: right. Tap to change." |
| Set stone | secure, partial(n/10), slipped-ring, not-started, selected | button on Progress with aria-label "Maya, set 14: secure" |
| Summary tile | number, plain label, optional names | green tint for good news; neutral otherwise |
| Test card | band colour bar, title, who (initials), set pills, actions | |
| Initials avatar | band tint by child's current list | 2 letters; never a photo |
| Pill | sun, sky, plum, green, berry, quiet | |
| Live pill | "Marking" | only on marking screens |
| View-only pill | eye icon + "View only" | Progress, Child panel |
| Nav | top bar (laptop/tablet), tab bar (phone) | `aria-current="page"` |

## 7. Motion
| Trigger | Animation | Duration | Notes |
|---|---|---|---|
| Child moves up a set (after marking) | stone fills and a star pops on the journey; summary tile counts up | `--dur-celebrate` | earned moments only |
| Word goes secure | chip fill sweeps in | 400ms | Progress/Child panel only |
| Finishing a test | short "All marked" confirmation | 600ms | |
| Button press | translateY(3px), edge shrinks | `--dur-quick` | |
| Marking a tile | **none** | 0 | must feel instant |
`prefers-reduced-motion` or the Settings toggle replaces every animation with an instant state change.

## 8. Accessibility (WCAG 2.2 AA)
- Text contrast ≥4.5:1 (≥3:1 for 24px+ or 19px bold). White text only on `--secure`, `--action` at 18px+ bold, or darker.
- Word states always carry an icon and a distinct fill style; check every screen in greyscale.
- All tap targets ≥48px. Focus visible on everything (3px `--action` outline, 2px offset).
- Marking: tiles are real `<button>`s; announce changes politely ("through, right"). Keyboard: Tab between tiles, Space/Enter to cycle, a shortcut for Next.
- Progress stones are buttons with full labels; the journey illustration has a text equivalent (counts per list).
- Read-only screens look read-only: View-only pill, no pressable buttons that change data.

## 9. Edge cases
- Absent child: "Mark as absent" on the marking screen; absent tests don't count for No gain.
- A child finishes the last set of a list: moves to the next list automatically; after the last Year 3/4 set, show "All lists secure".
- Very long first names: truncate with ellipsis at 14 characters in rows; full name in panels.
- Duplicate first names: add an initial ("Sam R").
- Word appears in two lists (e.g. "different", "thought", "through" in Next 200 and Year 3/4): keep one mark history per word per child, shared across lists.
- Offline: queue marks locally; show "Saved on this device" until synced.
- Class of 1–40 children; lists of 10–40 words per test.

## 10. Decisions

Decided (9 December 2026):
1. **Home:** its own repo and its own Railway deploy. The public address is `storyjar.co.uk/spelljar`, served by a rewrite in the StoryJar Next.js app (`onlineportfolio` repo, `next.config.ts`), so the app must work under the `/spelljar` base path. `spelljar.app` redirects there.
2. **Accounts:** teachers sign in with their StoryJar account and marks sync to StoryJar's backend. Marks are still written locally first (§2); offline must never lose a mark.
3. **Existing marks:** a one-off import of a class's roster and spelling marks from Classroom Hub (`tp_roster` and `tp_hundred_words` in a Hub backup file; shapes in the `reports` repo's `docs/CONTRACT.md`). Hub word indices are permanent: 0–99 First 100, 100–299 Next 200, 300+ Year 3/4.

Still open:
1. Moving-up threshold (all ten vs 9/10 vs 18/20 on a 20-word test). Keep configurable.
2. Word lists (`data/word-lists.json`). **Order decided 9 December 2026:** all three lists follow Classroom Hub's order, so set numbers match the Hub and imported children keep their finished sets. **Next 200:** verified against the owner's "200 High Frequency Words" mat, word for word and in order; it has "one" (also in the First 100), not "once". **First 100:** the mat's words, deliberately in the Hub's order and not the mat's (they differ from word 24). **Year 3/4:** still to verify against the statutory list. See `docs/HUB-IMPORT.md`.
3. Whether TAs get their own sign-in or share the class login.
