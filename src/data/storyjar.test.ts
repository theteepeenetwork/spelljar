import { describe, expect, it } from "vitest";
import { fetchStoryJarClasses, newPupils } from "./storyjar";

const json = (status: number, body: unknown) => async () => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });

describe("StoryJar class import", () => {
  it("reads the teacher's classes and keeps first names only", async () => {
    const r = await fetchStoryJarClasses(json(200, { classes: [
      { id: "c1", name: " 3 Rowan ", yearGroup: "Year 3", students: [{ id: "s1", name: "Maya Patel", avatarColor: "#fff" }, { id: "s2", name: "Sam Reed" }, { id: "s3", name: "Sam Tully" }, { id: "s4", name: "  " }] },
      { id: "c2", name: "Empty" }, { nope: true },
    ] }));
    expect(r).toEqual({ ok: true, value: [
      { id: "c1", name: "3 Rowan", yearGroup: "Year 3", pupils: ["Maya", "Sam R", "Sam T"] },
      { id: "c2", name: "Empty", yearGroup: "", pupils: [] },
    ] });
  });
  it("asks the route same-origin with the session cookie", async () => {
    let seen: [string, RequestInit | undefined] | null = null;
    await fetchStoryJarClasses(async (url, init) => { seen = [url, init]; return new Response("{}", { status: 401 }); });
    expect(seen![0]).toBe("/api/spelljar/v1/storyjar-classes");
    expect(seen![1]?.credentials).toBe("same-origin");
  });
  it("says why when it cannot", async () => {
    expect(await fetchStoryJarClasses(json(401, {}))).toMatchObject({ ok: false, reason: "signedOut" });
    expect(await fetchStoryJarClasses(json(404, {}))).toMatchObject({ ok: false, reason: "unavailable" });
    expect(await fetchStoryJarClasses(json(200, { nothing: 1 }))).toMatchObject({ ok: false, reason: "unavailable" });
    // the dev server answers unknown paths with an HTML page
    expect(await fetchStoryJarClasses(async () => new Response("<html>", { status: 200, headers: { "content-type": "text/html" } }))).toMatchObject({ ok: false, reason: "unavailable" });
    expect(await fetchStoryJarClasses(async () => { throw new TypeError("network"); })).toMatchObject({ ok: false, reason: "offline" });
  });
  it("adds only pupils the class does not already have", () => {
    expect(newPupils(["Maya", "Sam R", "noah"], ["maya", "Noah"])).toEqual(["Sam R"]);
  });
});
