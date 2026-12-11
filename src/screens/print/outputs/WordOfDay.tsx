// 6. Word of the day (S-PrintWotd, SPEC §4.7): a week of A4 landscape posters,
// Monday to Friday, printed in one go. Each has one word for the whole class,
// the day only, one example sentence, the logo. The teacher can swap any word
// before printing; that is not a mark.
import { useId, useMemo, useState } from "react";
import { store } from "../../../data/app";
import { wordsOfTheWeek } from "../../../data/selectors";
import { normaliseWord, sentenceFor } from "../../../data/wordLists";
import { addDays, dayName, schoolWeekMonday, shortDate } from "../../../lib/dates";
import { OutputFrame } from "../OutputFrame";
import { PaperLogo, SentenceWithWord, Sheet } from "../paper";
import { OUTPUT_INFO, plural } from "../printData";
import type { OutputProps } from "./shared";

/** The artboard's 210px word, made smaller only when a long word would not fit the frame. */
function wordSize(word: string): string {
  const n = Math.max(1, [...word].length);
  return `${Math.min(55.5, 249 / (n * 0.62)).toFixed(1)}mm`;
}

interface Draft { word: string; sentence: string; sentenceTouched: boolean; }

export function WordOfDay({ ctx }: OutputProps) {
  const { state, today } = ctx;
  const thisMonday = schoolWeekMonday(today);
  const [monday, setMonday] = useState(thisMonday);
  const week = useMemo(() => wordsOfTheWeek(state, monday), [state, monday]);
  // What Spelljar would suggest if nothing had been chosen for this week.
  const auto = useMemo(() => wordsOfTheWeek({ ...state, wordOfDay: state.wordOfDay.filter((w) => w.date < monday || w.date > addDays(monday, 4)) }, monday).days, [state, monday]);
  const { candidates } = week;

  // What the teacher has typed, by date. Kept only while the page is open; printing saves it.
  const [drafts, setDrafts] = useState<Record<string, Draft>>({});
  const days = week.days.map((d, i) => {
    const date = addDays(monday, i);
    const draft = drafts[date];
    const word = draft ? draft.word : d?.word ?? "";
    const sentence = draft ? draft.sentence : d?.sentence ?? "";
    return { date, day: dayName(date), word, sentence, shown: normaliseWord(word), saved: d?.saved ? d : null, auto: auto[i], draft };
  });
  const posters = days.filter((d) => d.shown);

  const typeWord = (date: string, value: string, had: Draft | undefined) => {
    const known = sentenceFor(normaliseWord(value));
    setDrafts((all) => ({ ...all, [date]: { word: value, sentence: known || (had?.sentenceTouched ? had.sentence : ""), sentenceTouched: known ? false : had?.sentenceTouched ?? false } }));
  };
  const typeSentence = (date: string, word: string, value: string) => setDrafts((all) => ({ ...all, [date]: { word, sentence: value, sentenceTouched: true } }));

  /** Saving the choices is not a mark. Suggested words are saved too, so they are skipped for the next four weeks. */
  const save = () => {
    if (!state.klass) return;
    for (const d of posters) {
      const chosenFrom = d.saved && d.saved.word === d.shown ? d.saved.chosenFrom : d.auto && d.auto.word === d.shown ? "mostMissed" : candidates.some((c) => c.word === d.shown) ? "mostMissed" : "teacher";
      if (d.saved && d.saved.word === d.shown && d.saved.sentence === d.sentence.trim() && d.saved.chosenFrom === chosenFrom) continue;
      store.setWordOfDay({ classId: state.klass.id, date: d.date, word: d.shown, sentence: d.sentence.trim(), chosenFrom });
    }
  };

  const weekId = useId(), listId = useId();
  const weeks = [thisMonday, addDays(thisMonday, 7)];
  const note = !candidates.length ? "No test has been marked yet, so there are no most-missed words. Type the words you want on the posters."
    : posters.length < 5 ? "There are not enough most-missed words for every day: the others have been used in the last four weeks. Type a word for the empty days, or print the week as it is."
    : "The class’s most commonly misspelled words, a different one each day. Swap any of them before you print. Printing saves the week, so the words are not suggested again for four weeks.";

  return (
    <OutputFrame title={OUTPUT_INFO.wotd.title} land canPrint={posters.length > 0} onBeforePrint={save} note={note}
      description={posters.length ? <>Week of {shortDate(monday)} · {plural(posters.length, "poster")}, A4 landscape</> : "Type a word to make a poster"}
      choices={
        <div className="pr-wotd-pick">
          <div className="pr-field pr-wotd-week">
            <label className="pr-field-l h" htmlFor={weekId}>Which week</label>
            <select id={weekId} className="field" value={monday} onChange={(e) => setMonday(e.target.value)}>
              {weeks.map((m, i) => <option key={m} value={m}>{i === 0 ? "This week" : "Next week"} · from Monday {shortDate(m)}</option>)}
            </select>
          </div>
          {candidates.length ? <datalist id={listId}>{candidates.map((c) => <option key={c.word} value={c.word}>{c.wrong} of {c.of} got it wrong</option>)}</datalist> : null}
          <div className="pr-wotd-days" role="group" aria-label="The week’s words">
            {days.map((d) => (
              <div className="pr-wotd-day" key={d.date}>
                <span className="h pr-wotd-dayname">{d.day}</span>
                <input className="field w pr-wotd-in" type="text" aria-label={`${d.day}’s word`} list={candidates.length ? listId : undefined} value={d.word}
                  onChange={(e) => typeWord(d.date, e.target.value, d.draft)} autoCapitalize="none" autoCorrect="off" spellCheck={false} placeholder="Type a word" />
                <input className="field pr-wotd-in pr-wotd-in--sentence" type="text" aria-label={`${d.day}’s example sentence`} value={d.sentence}
                  onChange={(e) => typeSentence(d.date, d.word, e.target.value)} placeholder="A sentence that uses the word" />
              </div>
            ))}
          </div>
        </div>
      }>
      {posters.map((d) => (
        <Sheet land className="pr-wotd" key={d.date} label={`Word of the day poster for ${d.day}: ${d.shown}`}>
          <div className="pr-wotd-frame">
            <div className="pr-wotd-top"><span className="h">Word of the day</span><span className="h">{d.day}</span></div>
            <div className="pr-wotd-mid">
              <h1 className="pr-wotd-word w" style={{ fontSize: wordSize(d.shown) }}>{d.shown}</h1>
              {d.sentence.trim() ? <p className="pr-wotd-sentence"><SentenceWithWord sentence={d.sentence.trim()} word={d.shown} /></p> : null}
            </div>
            <div className="pr-wotd-foot"><PaperLogo /></div>
          </div>
        </Sheet>
      ))}
    </OutputFrame>
  );
}
