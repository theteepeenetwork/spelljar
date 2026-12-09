import { loadSampleClass } from "../../data/app";

/** Placeholder: replaced by the real first-run screen. */
export function FirstRun() {
  return <main className="page"><h1 className="h">Add your class to begin</h1><button className="btn b-plain" onClick={() => loadSampleClass()}>Try it with a sample class</button></main>;
}
