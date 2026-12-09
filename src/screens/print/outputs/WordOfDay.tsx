// 6. Word of the day (S-PrintWotd, SPEC §4.7): an A4 landscape poster. One word
// for the whole class, the day only, one example sentence, the logo. The
// teacher can swap the word before printing; that is not a mark.
import { useId, useMemo, useState } from "react";
import { store } from "../../../data/app";
import { mostMissed, wordOfTheDay } from "../../../data/selectors";
import type { TestDay } from "../../../data/types";
import { normaliseWord, sentenceFor } from "../../../data/wordLists";
import { DAYS, dayName, longDate, nextTestDate } from "../../../lib/dates";
import { OutputFrame } from "../OutputFrame";
import { PaperLogo, SentenceWithWord, Sheet } from "../paper";
import { OUTPUT_INFO } from "../printData";
import type { OutputProps } from "./shared";

/** The artboard's 210px word, made smaller only when a long word would not fit the frame. */
function wordSize(word: string): string {
  const n = Math.max(1, [...word].length);
  return `${Math.min(55.5, 249 / (n * 0.62)).toFixed(1)}mm`;
}

interface Draft { date: string; word: string; sentence: string; sentenceTouched: boolean; }

export function WordOfDay({ ctx }: OutputProps) {
  const { state, today } = ctx;
  const todayName = dayName(today) as TestDay;
  const [day, setDay] = useState<TestDay>(DAYS.includes(todayName) ? todayName : "Monday");
  const date = nextTestDate(day, today);
  const saved = state.wordOfDay.find((w) => w.date === date) ?? null;
  const current = useMemo(() => wordOfTheDay(state, date), [state, date]);
  // What Spelljar would suggest if nothing had been chosen for this date.
  const auto = useMemo(() => (saved ? wordOfTheDay({ ...state, wordOfDay: state.wordOfDay.filter((w) => w.date !== date) }, date) : current), [state, date, saved, current]);
  const latest = ctx.progress.latest;
  const candidates = useMemo(() => (latest ? mostMissed(state, latest.test, 12) : []), [state, latest]);

  const [draft, setDraft] = useState<Draft | null>(null);
  const live = draft && draft.date === date ? draft : null;
  const word = live ? live.word : current?.word ?? "";
  const sentence = live ? live.sentence : current?.sentence ?? "";
  const shown = normaliseWord(word);
  const missed = candidates.find((c) => c.word === shown) ?? null;

  const typeWord = (value: string) => {
    const known = sentenceFor(normaliseWord(value));
    setDraft({ date, word: value, sentence: known || (live?.sentenceTouched ? live.sentence : ""), sentenceTouched: known ? false : live?.sentenceTouched ?? false });
  };
  const pickWord = (value: string) => { if (value) setDraft({ date, word: value, sentence: sentenceFor(value), sentenceTouched: false }); };
  const typeSentence = (value: string) => setDraft({ date, word, sentence: value, sentenceTouched: true });

  /** Saving the choice is not a mark. The suggested word is saved too, so it is skipped for the next four weeks. */
  const save = () => {
    if (!state.klass || !shown) return;
    const chosenFrom = saved && saved.word === shown ? saved.chosenFrom : auto && auto.word === shown ? "mostMissed" : "teacher";
    if (saved && saved.word === shown && saved.sentence === sentence.trim() && saved.chosenFrom === chosenFrom) return;
    store.setWordOfDay({ classId: state.klass.id, date, word: shown, sentence: sentence.trim(), chosenFrom });
  };

  const dayId = useId(), wordId = useId(), pickId = useId(), sentenceId = useId();
  const note = !latest ? "No test has been marked yet, so there is no most-missed word. Type the word you want on the poster."
    : !shown ? "Every most-missed word has been used in the last four weeks. Choose one again or type a word."
    : missed && auto && auto.word === shown ? `The class’s most-missed word in the last marked test: ${missed.wrong} of ${missed.of} got it wrong. For ${longDate(date)}. Printing saves it, so it is not suggested again for four weeks.`
    : `Your choice for ${longDate(date)}. Printing saves it.`;

  return (
    <OutputFrame title={OUTPUT_INFO.wotd.title} land canPrint={!!shown} onBeforePrint={save} note={note}
      description={shown ? <>{day} · <span className="w">{shown}</span> · 1 page, A4 landscape</> : "Type a word to make the poster"}
      choices={
        <div className="pr-wotd-pick">
          <div className="pr-field">
            <label className="pr-field-l h" htmlFor={dayId}>Which day</label>
            <select id={dayId} className="field" value={day} onChange={(e) => setDay(e.target.value as TestDay)}>
              {DAYS.map((d) => <option key={d} value={d}>{d}</option>)}
            </select>
          </div>
          {candidates.length ? (
            <div className="pr-field">
              <label className="pr-field-l h" htmlFor={pickId}>Most-missed words</label>
              <select id={pickId} className="field" value={missed ? missed.word : ""} onChange={(e) => pickWord(e.target.value)}>
                {missed ? null : <option value="">Choose a word</option>}
                {candidates.map((c) => <option key={c.word} value={c.word}>{c.word} · {c.wrong} of {c.of} got it wrong</option>)}
              </select>
            </div>
          ) : null}
          <div className="pr-field">
            <label className="pr-field-l h" htmlFor={wordId}>{candidates.length ? "Or type a word" : "Word"}</label>
            <input id={wordId} className="field w" type="text" value={word} onChange={(e) => typeWord(e.target.value)} autoCapitalize="none" autoCorrect="off" spellCheck={false} placeholder="Type a word" />
          </div>
          <div className="pr-field pr-field--wide">
            <label className="pr-field-l h" htmlFor={sentenceId}>Example sentence</label>
            <input id={sentenceId} className="field" type="text" value={sentence} onChange={(e) => typeSentence(e.target.value)} placeholder="A sentence that uses the word" />
          </div>
        </div>
      }>
      <Sheet land className="pr-wotd" label={`Word of the day poster${shown ? `: ${shown}` : ""}`}>
        <div className="pr-wotd-frame">
          <div className="pr-wotd-top"><span className="h">Word of the day</span><span className="h">{day}</span></div>
          <div className="pr-wotd-mid">
            <h1 className="pr-wotd-word w" style={{ fontSize: wordSize(shown || "word") }}>{shown || " "}</h1>
            {sentence.trim() ? <p className="pr-wotd-sentence"><SentenceWithWord sentence={sentence.trim()} word={shown} /></p> : null}
          </div>
          <div className="pr-wotd-foot"><PaperLogo /></div>
        </div>
      </Sheet>
    </OutputFrame>
  );
}
