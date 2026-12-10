// /print/:output — a printed output: a toolbar above a preview of the real A4
// pages. Drawn without the app shell. Print never changes marks.
import { useCallback, useMemo, useState } from "react";
import { useParams, useSearchParams } from "react-router-dom";
import { useAppState, useClassProgress } from "../../data/app";
import { todayISO } from "../../lib/dates";
import { OutputFrame } from "./OutputFrame";
import { AnswerSheets } from "./outputs/AnswerSheets";
import { CheckSheets } from "./outputs/CheckSheets";
import { ClassRecord } from "./outputs/ClassRecord";
import { DictationScript } from "./outputs/DictationScript";
import { FlashCards } from "./outputs/FlashCards";
import { BookletBuilder } from "./outputs/Booklet";
import { PracticeSheets } from "./outputs/PracticeSheets";
import { WordOfDay } from "./outputs/WordOfDay";
import { isOutput, type PrintCtx } from "./printData";

export function PrintOutput() {
  const { output } = useParams();
  const [urlParams, setParams] = useSearchParams();
  // A choice shows at once; the address catches up a moment later.
  const search = urlParams.toString();
  const [pending, setPending] = useState<{ from: string; params: URLSearchParams } | null>(null);
  const params = pending && pending.from === search ? pending.params : urlParams;
  const state = useAppState();
  const progress = useClassProgress();
  const today = todayISO();
  const ctx = useMemo<PrintCtx>(() => ({ state, progress, today, params }), [state, progress, today, params]);
  const onChange = useCallback((next: URLSearchParams) => { setPending({ from: search, params: next }); setParams(next, { replace: true }); }, [search, setParams]);

  if (!isOutput(output)) {
    return <OutputFrame title="Print" description="Nothing to print here" problem={{ title: "That page is not here", body: "Choose what you need from the Print page.", to: "/print", linkLabel: "Back to Print" }} />;
  }
  switch (output) {
    case "answer": return <AnswerSheets ctx={ctx} onChange={onChange} />;
    case "script": return <DictationScript ctx={ctx} onChange={onChange} />;
    case "check": return <CheckSheets ctx={ctx} onChange={onChange} />;
    case "practice": case "trace": case "missing": case "wordsearch": case "sentences": case "bingo": return <PracticeSheets ctx={ctx} onChange={onChange} output={output} />;
    case "booklet": return <BookletBuilder ctx={ctx} onChange={onChange} />;
    case "cards": return <FlashCards ctx={ctx} onChange={onChange} />;
    case "wotd": return <WordOfDay ctx={ctx} onChange={onChange} />;
    case "record": return <ClassRecord ctx={ctx} onChange={onChange} />;
  }
}
