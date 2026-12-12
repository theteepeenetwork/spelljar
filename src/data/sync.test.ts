import { describe, expect, it } from "vitest";
import { MemoryStore, type SyncRecord } from "./storage";
import { SpelljarStore } from "./store";
import { SpelljarSync } from "./sync";

// A stand-in for StoryJar's /api/spelljar/v1, keeping the same rules: last
// write wins per record, a newer server copy is handed back, deletions travel.
function fakeStoryJar() {
  const classes = new Map<string, { name: string; seq: number; records: Map<string, SyncRecord & { seq: number }> }>();
  const server = { signedIn: true, frozen: false, down: false, classes, calls: [] as string[] };
  const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
  const fetcher = async (url: string, init: RequestInit = {}) => {
    const method = init.method ?? "GET"; const path = url.replace("/api/spelljar/v1", "");
    server.calls.push(`${method} ${path}`);
    if (server.down) throw new TypeError("offline");
    if (path === "/sign-out" && method === "POST") { server.signedIn = false; return json(200, { ok: true }); }
    if (!server.signedIn) return json(401, { error: {} });
    if (path === "/me") return json(200, { teacher: { displayName: "Mr Pearson" }, classes: [...classes].map(([id, c]) => ({ id, name: c.name })) });
    if (path === "/classes" && method === "POST") {
      if (server.frozen) return json(403, { error: {} });
      const id = `sj${classes.size + 1}`; classes.set(id, { name: JSON.parse(String(init.body)).name, seq: 0, records: new Map() }); return json(201, { id });
    }
    const m = /^\/classes\/([^/?]+)(\/records)?(?:\?since=(\d+))?$/.exec(path);
    const klass = m && classes.get(m[1]);
    if (!m || !klass) return json(404, { error: {} });
    if (!m[2] && method === "DELETE") { classes.delete(m[1]); return json(200, { ok: true }); }
    if (method === "GET") {
      const since = Number(m[3] ?? 0);
      const records = [...klass.records.values()].filter((r) => r.seq > since).sort((a, b) => a.seq - b.seq);
      return json(200, { records: records.map(({ key, value, updatedAt }) => ({ key, value, updatedAt })), cursor: String(klass.seq) });
    }
    const accepted: string[] = []; const newer: SyncRecord[] = [];
    for (const r of JSON.parse(String(init.body)).records as SyncRecord[]) {
      const was = klass.records.get(r.key);
      if (was && was.updatedAt > r.updatedAt) { newer.push({ key: was.key, value: was.value, updatedAt: was.updatedAt }); continue; }
      klass.records.set(r.key, { ...r, seq: ++klass.seq }); accepted.push(r.key);
    }
    return json(200, { accepted, newer, cursor: String(klass.seq) });
  };
  return { server, fetcher };
}

// One clock for every device in a test, as in a classroom: last write wins compares their times.
const wall = { t: Date.parse("2026-12-10T09:00:00Z") };
function device(fetcher: (u: string, i?: RequestInit) => Promise<Response>, clock = wall) {
  const store = new SpelljarStore(new MemoryStore(), () => new Date((clock.t += 1000)));
  let link: string | null = null;
  const links = { get: () => link, set: (v: string | null) => { link = v; } };
  const sync = new SpelljarSync(store, fetcher, links);
  return { store, sync, clock, links };
}
const settle = () => new Promise((r) => setTimeout(r, 0));

function classOf3(store: SpelljarStore) {
  store.createClass({ name: "Year 3 Rowan", yearGroup: "Year 3", firstNames: ["Maya", "Noah", "Oliver"] });
  const maya = store.getState().children.find((c) => c.firstName === "Maya")!;
  const test = store.createTests("2026-12-10", [{ title: "Whole class", whole: true, childIds: store.getState().children.map((c) => c.id), words: Object.fromEntries(store.getState().children.map((c) => [c.id, ["the", "said"]])) }])!;
  return { maya, test };
}

describe("sync with a StoryJar account", () => {
  it("stays on the device when StoryJar is not there, or nobody is signed in", async () => {
    const a = fakeStoryJar(); a.server.down = true;
    const one = device(a.fetcher); classOf3(one.store);
    await one.sync.start();
    expect(one.sync.getState().kind).toBe("unavailable");
    expect(one.store.getState().sync.status).toBe("local");

    const b = fakeStoryJar(); b.server.signedIn = false;
    const two = device(b.fetcher);
    await two.sync.start();
    expect(two.sync.getState().kind).toBe("signedOut");
  });

  it("signed in means synced: a class on the device goes to the account without a question", async () => {
    const { server, fetcher } = fakeStoryJar();
    const phone = device(fetcher); classOf3(phone.store);
    await phone.sync.start(); await settle();
    expect(phone.sync.getState()).toMatchObject({ kind: "linked", teacher: "Mr Pearson" });
    const kept = [...server.classes.values()][0];
    expect(kept.name).toBe("Year 3 Rowan");
    expect([...kept.records.keys()].filter((k) => k.startsWith("child:"))).toHaveLength(3);
    expect(kept.records.has("class")).toBe(true);
    expect(phone.store.getState().sync).toEqual({ status: "synced", pending: 0 });

    // Coming back to the tab while the class is on its way does not make a second one.
    const b = fakeStoryJar();
    const laptop = device(b.fetcher); classOf3(laptop.store);
    await Promise.all([laptop.sync.start(), laptop.sync.start(), laptop.sync.refresh()]); await settle();
    expect(b.server.classes.size).toBe(1);
  });

  it("marks made on the phone reach the laptop, and a removed pupil goes from both", async () => {
    const { server, fetcher } = fakeStoryJar();
    const phone = device(fetcher); const { maya, test } = classOf3(phone.store);
    await phone.sync.start(); await settle();

    // The laptop has nothing: it is offered the class, and opening it brings everything across.
    const laptop = device(fetcher);
    await laptop.sync.start();
    const offer = laptop.sync.getState();
    expect(offer).toMatchObject({ kind: "choose", classes: [{ name: "Year 3 Rowan" }] });
    await laptop.sync.openAccountClass((offer as { classes: { id: string }[] }).classes[0].id); await settle();
    expect(laptop.store.getState().klass?.name).toBe("Year 3 Rowan");
    expect(laptop.store.getState().children.map((c) => c.firstName).sort()).toEqual(["Maya", "Noah", "Oliver"]);
    expect(laptop.store.getState().sync.pending).toBe(0);

    // A tap on the phone is on the phone at once, then in the account, then on the laptop.
    phone.store.setMark(test.id, maya.id, "said", "wrong"); await settle();
    await laptop.sync.refresh();
    expect(laptop.store.getState().sheets.get(`${test.id}|${maya.id}`)?.words).toEqual({ said: "wrong" });

    // Removing a pupil on the laptop blanks their records in the account and on the phone.
    laptop.store.removeChild(maya.id); await settle();
    const kept = [...server.classes.values()][0];
    expect(kept.records.get(`child:${maya.id}`)?.value).toBeNull();
    expect(kept.records.get(`sheet:${test.id}:${maya.id}`)?.value).toBeNull();
    await phone.sync.refresh();
    expect(phone.store.getState().children.map((c) => c.firstName).sort()).toEqual(["Noah", "Oliver"]);
    expect(phone.store.getState().sheets.size).toBe(0);
  });

  it("keeps marking while offline and sends the marks later", async () => {
    const { server, fetcher } = fakeStoryJar();
    const phone = device(fetcher); const { maya, test } = classOf3(phone.store);
    await phone.sync.start(); await settle();

    server.down = true;
    phone.store.setMark(test.id, maya.id, "the", "right"); await settle();
    expect(phone.store.getState().sheets.get(`${test.id}|${maya.id}`)?.words).toEqual({ the: "right" });
    expect(phone.store.getState().sync.status).toBe("offline");
    expect(phone.store.getState().sync.pending).toBe(1);

    server.down = false;
    await phone.sync.refresh(); await settle();
    expect(phone.store.getState().sync).toEqual({ status: "synced", pending: 0 });
    expect([...server.classes.values()][0].records.get(`sheet:${test.id}:${maya.id}`)?.value).toMatchObject({ words: { the: "right" } });
  });

  it("does not push a different class over one already in the account: it is kept beside it", async () => {
    const { server, fetcher } = fakeStoryJar();
    const phone = device(fetcher); classOf3(phone.store);
    await phone.sync.start(); await settle();
    const before = JSON.stringify([...server.classes.get("sj1")!.records.keys()].sort());

    // A second device with its own, different class signs in.
    const ipad = device(fetcher);
    ipad.store.createClass({ name: "Sample", yearGroup: "Year 4", firstNames: ["Zed"] });
    await ipad.sync.start(); await settle();
    expect(ipad.sync.getState()).toMatchObject({ kind: "linked", classId: "sj2" });
    expect(server.classes.get("sj2")!.name).toBe("Sample");
    expect(JSON.stringify([...server.classes.get("sj1")!.records.keys()].sort())).toBe(before);
  });

  it("removing the class removes it from the account and the device, and from the teacher's other devices", async () => {
    const { server, fetcher } = fakeStoryJar();
    const phone = device(fetcher); classOf3(phone.store);
    await phone.sync.start(); await settle();
    const laptop = device(fetcher);
    await laptop.sync.start(); await laptop.sync.openAccountClass("sj1");
    expect(laptop.store.getState().children).toHaveLength(3);

    expect(await phone.sync.removeClass()).toBe(true);
    expect(server.classes.size).toBe(0);
    expect(phone.store.getState().klass).toBeNull();
    expect(phone.sync.getState()).toMatchObject({ kind: "choose", classes: [] });

    // The laptop does not put it back: the class is gone from the account, so it goes from there too.
    await laptop.sync.refresh(); await settle();
    expect(server.classes.size).toBe(0);
    expect(laptop.store.getState().klass).toBeNull();
    expect(laptop.sync.getState()).toMatchObject({ kind: "choose", classes: [] });
  });

  it("offline, a class is not removed from the device while it is still in the account", async () => {
    const { server, fetcher } = fakeStoryJar();
    const phone = device(fetcher); classOf3(phone.store);
    await phone.sync.start(); await settle();
    server.down = true;
    expect(await phone.sync.removeClass()).toBe(false);
    expect(phone.store.getState().children).toHaveLength(3);
    expect(server.classes.size).toBe(1);
  });

  it("a frozen StoryJar account leaves the class on the device and says why", async () => {
    const { server, fetcher } = fakeStoryJar(); server.frozen = true;
    const phone = device(fetcher); classOf3(phone.store);
    await phone.sync.start();
    expect(phone.sync.getState()).toMatchObject({ kind: "choose" });
    expect((phone.sync.getState() as { problem?: string }).problem).toMatch(/stay on this device/);
    expect(phone.store.getState().sync.status).toBe("local");
  });

  it("restoring a download on a linked device keeps the class in the account, so another device can open it", async () => {
    const { server, fetcher } = fakeStoryJar();
    const laptop = device(fetcher); classOf3(laptop.store);
    await laptop.sync.start(); await settle();

    // A second class, as a download: different pupils, same account class.
    const other = device(fakeStoryJar().fetcher);
    other.store.createClass({ name: "Class 6", yearGroup: "Year 6", firstNames: ["Ava", "Ben"] });
    laptop.store.restore(other.store.exportAll());
    await settle(); await settle();

    const held = server.classes.get("sj1")!.records;
    expect(held.get("class")?.value).toMatchObject({ name: "Class 6" });
    expect([...held.values()].filter((r) => r.key.startsWith("child:") && r.value).length).toBe(2);
    expect(laptop.store.getState().sync.pending).toBe(0);

    const phone = device(fetcher);
    await phone.sync.start(); await phone.sync.openAccountClass("sj1");
    expect(phone.sync.getState()).toMatchObject({ kind: "linked" });
    expect(phone.store.getState().children.map((c) => c.firstName).sort()).toEqual(["Ava", "Ben"]);
  });

  it("a linked device puts the class back when the account has lost its class record", async () => {
    const { server, fetcher } = fakeStoryJar();
    const laptop = device(fetcher); classOf3(laptop.store);
    await laptop.sync.start(); await settle();
    // A link as the older version wrote it, which has not yet looked at the account's whole copy.
    const { checked: _checked, ...oldLink } = JSON.parse(laptop.links.get()!); laptop.links.set(JSON.stringify(oldLink));
    // What the old restore left behind: the class record deleted in the account, the device none the wiser.
    const klass = server.classes.get("sj1")!;
    klass.records.set("class", { key: "class", value: null, updatedAt: new Date(wall.t).toISOString(), seq: ++klass.seq });

    const phone = device(fetcher);
    await phone.sync.start(); await phone.sync.openAccountClass("sj1");
    expect(phone.sync.getState()).toMatchObject({ kind: "choose" }); // nothing to open yet

    await laptop.sync.refresh(); await settle(); await settle();
    expect(klass.records.get("class")?.value).toMatchObject({ name: "Year 3 Rowan" });
    expect(laptop.store.getState().klass?.name).toBe("Year 3 Rowan");
    expect(laptop.store.getState().children.length).toBe(3);

    await phone.sync.start(); await phone.sync.openAccountClass("sj1");
    expect(phone.sync.getState()).toMatchObject({ kind: "linked" });
  });

  it("says what a class in the account holds, and removes one from the account without touching the device", async () => {
    const { server, fetcher } = fakeStoryJar();
    const laptop = device(fetcher); classOf3(laptop.store);
    await laptop.sync.start(); await settle();
    server.classes.set("dead", { name: "Year 3 Rowan", seq: 1, records: new Map([["child:x", { key: "child:x", value: { id: "x", firstName: "Ava" }, updatedAt: "2026-12-09T09:00:00.000Z", seq: 1 }]]) });

    const phone = device(fetcher); await phone.sync.start();
    expect(await phone.sync.describeAccountClass("sj1")).toEqual({ pupils: 3, tests: 1, canOpen: true });
    expect(await phone.sync.describeAccountClass("dead")).toEqual({ pupils: 1, tests: 0, canOpen: false });
    expect(await phone.sync.describeAccountClass("nope")).toBeNull();

    expect(await phone.sync.deleteAccountClass("dead")).toBe(true);
    expect(server.classes.has("dead")).toBe(false);
    expect(server.classes.has("sj1")).toBe(true);
    expect(phone.sync.getState()).toMatchObject({ kind: "choose", classes: [{ id: "sj1" }] });
    expect(phone.store.getState().klass).toBeNull();

    // A linked device cannot do this by accident: its own class goes only through “Remove class”.
    expect(await laptop.sync.deleteAccountClass("sj1")).toBe(false);
    expect(server.classes.has("sj1")).toBe(true);
  });

  it("signing out takes the class off the device; the account keeps it and it opens again on sign-in", async () => {
    const { server, fetcher } = fakeStoryJar();
    const shared = device(fetcher); classOf3(shared.store);
    await shared.sync.start(); await settle();

    expect(await shared.sync.signOut()).toBe(true);
    expect(shared.sync.getState()).toEqual({ kind: "signedOut" });
    expect(shared.store.getState().klass).toBeNull();
    expect(shared.store.getState().children.length).toBe(0);
    expect(shared.store.getState().sync.pending).toBe(0);
    const held = server.classes.get("sj1")!.records;
    expect(held.get("class")?.value).toMatchObject({ name: "Year 3 Rowan" });
    expect([...held.values()].filter((r) => r.key.startsWith("child:") && r.value).length).toBe(3);

    // Signing in again finds the class in the account, whole, and does not make another.
    server.signedIn = true; await shared.sync.start(); await shared.sync.openAccountClass("sj1");
    expect(shared.store.getState().children.length).toBe(3);
    expect(server.classes.size).toBe(1);
  });

  it("a mark made offline is sent as the teacher signs out, before the class leaves the device", async () => {
    const { server, fetcher } = fakeStoryJar();
    const phone = device(fetcher); const { maya, test } = classOf3(phone.store);
    await phone.sync.start(); await settle();
    server.down = true;
    phone.store.setMark(test.id, maya.id, "the", "right"); await settle();
    expect(phone.store.getState().sync.pending).toBe(1);

    server.down = false;
    expect(await phone.sync.signOut()).toBe(true);
    expect(phone.store.getState().klass).toBeNull();
    expect(server.classes.get("sj1")!.records.get(`sheet:${test.id}:${maya.id}`)?.value).toMatchObject({ words: { the: "right" } });
  });

  it("a session that lapses keeps the class and its marks on the device, and sends them at the next sign-in", async () => {
    const { server, fetcher } = fakeStoryJar();
    const laptop = device(fetcher); const { maya, test } = classOf3(laptop.store);
    await laptop.sync.start(); await settle();

    server.signedIn = false; await laptop.sync.refresh();
    expect(laptop.sync.getState()).toEqual({ kind: "signedOut" }); // the app shows the sign-in screen
    expect(laptop.store.getState().klass?.name).toBe("Year 3 Rowan");
    laptop.store.setMark(test.id, maya.id, "the", "right"); await settle();
    expect(laptop.store.getState().sync.pending).toBeGreaterThan(0);

    server.signedIn = true; await laptop.sync.start(); await settle(); await settle();
    expect(laptop.sync.getState()).toMatchObject({ kind: "linked", classId: "sj1" });
    expect(laptop.store.getState().sync.pending).toBe(0);
    expect(server.classes.size).toBe(1);
  });

  it("when StoryJar cannot be reached, nobody is signed out and nothing is removed", async () => {
    const { server, fetcher } = fakeStoryJar();
    const laptop = device(fetcher); classOf3(laptop.store);
    await laptop.sync.start(); await settle();
    server.down = true;
    expect(await laptop.sync.signOut()).toBe(false);
    expect(laptop.sync.getState()).toMatchObject({ kind: "linked" });
    expect(laptop.store.getState().children.length).toBe(3);
  });
});
