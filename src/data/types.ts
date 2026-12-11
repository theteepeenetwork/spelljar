// Domain model (SPEC §2). First names only. No photos, ever.

export type ListId = "first100" | "next200" | "y34";
export type Band = "sun" | "sky" | "plum";
export type WordsPerTest = 10 | 20 | 30 | 40;
export type SecureAfter = 1 | 2 | 3 | 4;
export type Theme = "light" | "dark" | "device";

/** The moving-up threshold is an open decision (SPEC §3, §10), so it is configurable. */
export type MoveUpRule =
  | { kind: "allTen" }                       // every word in the set Correct or Secure (the SPEC rule)
  | { kind: "nineOfTen" }                    // 9 of the set's 10 words Correct or Secure
  | { kind: "testScore"; percent: number };  // e.g. 90 = 18 of 20 right on a test covering the set (the prototype)

export interface ClassInfo {
  id: string;
  name: string;
  yearGroup: string;
  /** No longer used: tests are planned as and when. Older saved classes may still carry it. */
  testDay?: string;
  wordsPerTest: WordsPerTest;
  secureAfter: SecureAfter;
  theme: Theme;
  reduceMotion: boolean;
  /** Letters on printed sheets for children. Missing on older records: joined handwriting (see lib/hand.ts). */
  handwriting?: Handwriting;
  moveUp: MoveUpRule;
  createdAt: string;
}

export interface Child {
  id: string;
  firstName: string;
  classId: string;
  createdAt: string;
}

export type TestStatus = "planned" | "dictated" | "marking" | "marked";

export interface TestGroup {
  id: string;
  title: string;                       // "Whole class", "Group: First 100"
  whole: boolean;
  childIds: string[];
  words: Record<string, string[]>;     // childId -> that child's words, in answer-sheet order
}

/** One test day. Each group is what the teacher calls "a test". */
export interface Test {
  id: string;
  classId: string;
  date: string;                        // YYYY-MM-DD
  groups: TestGroup[];
  status: TestStatus;                  // stored hint; markedness is always derived from marks
  absent: string[];                    // childIds marked absent for this test
  printedAt?: string;
  dictatedAt?: string;
  createdAt: string;
}

export type Result = "right" | "wrong";

/** One row per word per child per test (SPEC §2). */
export interface Mark {
  childId: string;
  word: string;
  testId: string;                      // a Test id, "check-YYYY-MM-DD" for a 1:1 check, or "hub-YYYY-MM-DD" for imported marks
  date: string;
  result: Result;
}

/** How marks are stored: one small record per child per test, so a tap rewrites very little. */
export interface MarkSheet {
  childId: string;
  testId: string;
  date: string;
  words: Record<string, Result>;
  updatedAt: string;
}

export interface WordOfDay {
  classId: string;
  date: string;
  word: string;
  sentence: string;
  chosenFrom: "mostMissed" | "teacher";
}

export type WordState = "unchecked" | "correct" | "secure" | "notyet" | "slipped";

export const STATE_LABEL: Record<WordState, string> = {
  secure: "Secure", correct: "Correct", notyet: "Not yet", slipped: "Slipped", unchecked: "Not checked",
};
/** Gentler words for the 1:1 check screen, which a child may see over the teacher's shoulder. */
export const STATE_LABEL_GENTLE: Record<WordState, string> = {
  secure: "Secure", correct: "Right last time", notyet: "Still learning", slipped: "Needs another look", unchecked: "Not tried yet",
};

/** How spelling words are written on printed sheets: joined handwriting (Storyjar Joined, the usual) or print letters (Andika). */
export type Handwriting = "print" | "joined";
