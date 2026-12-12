import { describe, expect, it } from "vitest";
import { checkRegistration, fetchStoryJarClasses, newPupils, registerTeacher } from "./storyjar";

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

describe("registering from Spelljar", () => {
  const form = { name: " Ada Reed ", email: " Ada@School.example ", password: "long enough" };
  it("checks the form before anything is sent", () => {
    expect(checkRegistration(form)).toEqual({});
    expect(Object.keys(checkRegistration({ name: " ", email: "ada@school", password: "short" }))).toEqual(["name", "email", "password"]);
  });
  it("posts to StoryJar on this origin as JSON and says where the link went", async () => {
    let seen: [string, RequestInit | undefined] | null = null;
    const r = await registerTeacher(form, async (url, init) => { seen = [url, init]; return new Response(JSON.stringify({ email: "ada@school.example" }), { status: 201, headers: { "content-type": "application/json" } }); });
    expect(r).toEqual({ ok: true, email: "ada@school.example" });
    expect(seen![0]).toBe("/api/spelljar/v1/register");
    expect(seen![1]?.method).toBe("POST");
    expect(seen![1]?.credentials).toBe("same-origin");
    expect(JSON.parse(String(seen![1]?.body))).toEqual({ name: "Ada Reed", email: "ada@school.example", password: "long enough", from: "spelljar" });
  });
  it("shows StoryJar's own sentence when it refuses, against the field it names", async () => {
    expect(await registerTeacher(form, json(409, { error: { type: "exists", message: "An account with that email already exists. Try signing in.", field: "email" } })))
      .toEqual({ ok: false, reason: "refused", message: "An account with that email already exists. Try signing in.", field: "email" });
    expect(await registerTeacher(form, json(429, { error: { type: "throttled", message: "Too many tries. Wait a while.", field: "nonsense" } })))
      .toEqual({ ok: false, reason: "refused", message: "Too many tries. Wait a while.", field: undefined });
  });
  it("says so when the account could not be made", async () => {
    expect(await registerTeacher(form, json(404, { error: { message: "Not found." } }))).toMatchObject({ ok: false, reason: "unavailable" });
    expect(await registerTeacher(form, json(500, { error: { message: "Boom" } }))).toMatchObject({ ok: false, reason: "unavailable" });
    expect(await registerTeacher(form, json(400, {}))).toMatchObject({ ok: false, reason: "unavailable" });
    expect(await registerTeacher(form, async () => new Response("<html>", { status: 200, headers: { "content-type": "text/html" } }))).toMatchObject({ ok: false, reason: "unavailable" });
    expect(await registerTeacher(form, async () => { throw new TypeError("network"); })).toMatchObject({ ok: false, reason: "offline" });
  });
});
