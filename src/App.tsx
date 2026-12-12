import { useEffect, useState } from "react";
import { STORAGE_FAILED } from "./data/storage";
import { Navigate, Route, Routes, useLocation } from "react-router-dom";
import { Shell } from "./components/Shell";
import { saveFailing, sync, useAppState } from "./data/app";
import { useSyncState } from "./data/sync";
import { useChildPanel } from "./lib/childPanel";
import { rememberScreen } from "./lib/printReturn";
import { useTheme } from "./lib/theme";
import { Check11 } from "./screens/check/Check11";
import { ChildPanel } from "./screens/child/ChildPanel";
import { FirstRun, Welcome } from "./screens/firstrun/FirstRun";
import { rememberSignIn } from "./screens/firstrun/known";
import { useWelcome } from "./screens/firstrun/welcome";
import { Home } from "./screens/home/Home";
import { Mark } from "./screens/mark/Mark";
import { Plan } from "./screens/plan/Plan";
import { Print } from "./screens/print/Print";
import { PrintOutput } from "./screens/print/PrintOutput";
import { Progress } from "./screens/progress/Progress";
import { More } from "./screens/settings/More";
import { Settings } from "./screens/settings/Settings";
import { System } from "./screens/system/System";

/** Says so, plainly, while a save to the device is failing. Fixed over the page, so nothing moves under a tap. */
function SaveFailed() {
  const [failed, setFailed] = useState(saveFailing);
  useEffect(() => {
    const on = () => setFailed(saveFailing());
    on();
    window.addEventListener(STORAGE_FAILED, on);
    return () => window.removeEventListener(STORAGE_FAILED, on);
  }, []);
  return failed ? <p className="savefail no-print" role="alert"><b>This device’s storage is full.</b> New marks are not saved yet. Keep this page open and free some space; Spelljar keeps trying.</p> : null;
}

export function App() {
  const state = useAppState();
  const panel = useChildPanel();
  const added = useWelcome();
  const location = useLocation();
  rememberScreen(location.pathname + location.search); // so Back on a printed page returns here
  const path = location.pathname, klassName = state.klass?.name;
  const syncKind = useSyncState(sync).kind, signedOut = syncKind === "signedOut";
  useEffect(() => { if (syncKind === "choose" || syncKind === "linked") rememberSignIn(); }, [syncKind]);
  const screen = signedOut ? "Sign in" : !state.klass ? "Get started" : path.startsWith("/plan") ? "Plan a test" : path.startsWith("/progress") ? "Progress" : path === "/print" ? "Print"
    : path.startsWith("/settings") ? "Settings" : path.startsWith("/more") ? "More" : path.startsWith("/mark") ? "Marking" : path.startsWith("/check") ? "1:1 check"
    : path === "/" ? (location.search.includes("mode=check") ? "1:1 checks" : "Tests") : null;
  useEffect(() => { if (screen) document.title = `${screen}${klassName ? ` · ${klassName}` : ""} · Spelljar`; }, [screen, klassName]); // printed pages set their own
  useTheme(state.klass?.theme ?? "light", state.klass?.reduceMotion ?? false);

  const child = panel.childId ? state.children.find((c) => c.id === panel.childId) : null;
  const unknownChild = !!state.klass && !!panel.childId && !child;
  useEffect(() => { if (unknownChild) panel.close(); }, [unknownChild, panel]);

  // First run: "Add your class to begin". Signed out is the sign-in screen too, even with a class
  // still on the device (a session that lapsed): signed in and synced, or signed out, never between.
  if (!state.klass || signedOut) {
    return (
      <>
        <SaveFailed />
        <Routes>
          <Route path="/system" element={<System />} />
          <Route path="*" element={<FirstRun />} />
        </Routes>
      </>
    );
  }
  // Straight after adding a class: "{Class} is in".
  if (added) return <><SaveFailed /><Welcome added={added} /></>;
  return (
    <>
      <SaveFailed />
      <Routes>
        {/* Marking and 1:1 checks are full-screen: they draw their own header. */}
        <Route path="/mark/:testId/:groupId" element={<Mark />} />
        <Route path="/check/:childId" element={<Check11 />} />
        {/* Printed pages draw their own toolbar and paper. */}
        <Route path="/print/:output" element={<PrintOutput />} />
        <Route path="/system" element={<System />} />
        <Route path="/" element={<Shell><Home /></Shell>} />
        <Route path="/plan" element={<Shell><Plan /></Shell>} />
        <Route path="/progress" element={<Shell><Progress /></Shell>} />
        <Route path="/print" element={<Shell><Print /></Shell>} />
        <Route path="/settings" element={<Shell><Settings /></Shell>} />
        <Route path="/more" element={<Shell><More /></Shell>} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
      {child ? <ChildPanel childId={child.id} onClose={panel.close} /> : null}
    </>
  );
}
