import { useEffect } from "react";
import { Navigate, Route, Routes, useLocation } from "react-router-dom";
import { Shell } from "./components/Shell";
import { useAppState } from "./data/app";
import { useChildPanel } from "./lib/childPanel";
import { rememberScreen } from "./lib/printReturn";
import { useTheme } from "./lib/theme";
import { Check11 } from "./screens/check/Check11";
import { ChildPanel } from "./screens/child/ChildPanel";
import { FirstRun, Welcome } from "./screens/firstrun/FirstRun";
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

export function App() {
  const state = useAppState();
  const panel = useChildPanel();
  const added = useWelcome();
  const location = useLocation();
  rememberScreen(location.pathname + location.search); // so Back on a printed page returns here
  useTheme(state.klass?.theme ?? "light", state.klass?.reduceMotion ?? false);

  const child = panel.childId ? state.children.find((c) => c.id === panel.childId) : null;
  const unknownChild = !!state.klass && !!panel.childId && !child;
  useEffect(() => { if (unknownChild) panel.close(); }, [unknownChild, panel]);

  // First run: "Add your class to begin".
  if (!state.klass) {
    return (
      <Routes>
        <Route path="/system" element={<System />} />
        <Route path="*" element={<FirstRun />} />
      </Routes>
    );
  }
  // Straight after adding a class: "{Class} is in".
  if (added) return <Welcome added={added} />;
  return (
    <>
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
