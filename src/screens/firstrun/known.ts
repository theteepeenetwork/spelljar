// A browser somebody has signed in on opens at Sign in, not Register. A flag and nothing else:
// no name, no address. App records it whenever a teacher is signed in, on any screen, so a
// teacher whose class was already on this device is remembered too.
const KNOWN_KEY = "spelljar:signed-in-here";
export function knownHere() { try { return localStorage.getItem(KNOWN_KEY) !== null; } catch { return false; } }
export function rememberSignIn() { try { localStorage.setItem(KNOWN_KEY, "1"); } catch { /* it only chooses a tab */ } }
