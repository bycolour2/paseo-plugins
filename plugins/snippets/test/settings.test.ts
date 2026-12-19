import { describe, expect, it } from "vitest";
import { MAX_PROMPTS, snippetsSettings, settingsFromRead } from "../shared/prompts";

const parse = (prompts: unknown) => snippetsSettings.schema.safeParse({ prompts });
const prompt = (id: string, label = "Review", text = "Review the changes.") => ({ id, label, text, scope: { kind: "global" as const }, startInWorktree: false });

describe("snippetsSettings", () => {
  it("starts empty and trims saved labels and prompts", () => {
    expect(snippetsSettings.schema.parse({})).toEqual({ prompts: [], display: "menu", sendRightAway: false });
    expect(parse([prompt("a1", "  Review ", " Look again.\n")]).data?.prompts).toEqual([
      prompt("a1", "Review", "Look again."),
    ]);
  });

  it("rejects blank or long labels, blank prompts, and ids a pill id cannot carry", () => {
    expect(parse([prompt("a1", "   ")]).success).toBe(false);
    expect(parse([prompt("a1", "x".repeat(41))]).success).toBe(false);
    expect(parse([prompt("a1", "x".repeat(40))]).success).toBe(true);
    expect(parse([prompt("a1", "Review", " \n ")]).success).toBe(false);
    expect(parse([prompt("A-1")]).success).toBe(false);
  });

  it("shows snippets without a known scope everywhere", () => {
    const { scope: _scope, ...unscoped } = prompt("a1");
    expect(parse([unscoped]).data?.prompts).toEqual([prompt("a1")]);
    expect(parse([{ ...unscoped, scope: { kind: "team" } }]).data?.prompts).toEqual([prompt("a1")]);
    const project = { ...unscoped, scope: { kind: "project", path: "/code/app", name: "app" } };
    expect(parse([project]).data?.prompts).toEqual([project]);
  });

  it("rejects duplicate ids and more than the maximum count", () => {
    expect(parse([prompt("a1"), prompt("a1")]).success).toBe(false);
    const many = Array.from({ length: MAX_PROMPTS + 1 }, (_, index) => prompt(`p${index}`));
    expect(parse(many.slice(0, MAX_PROMPTS)).success).toBe(true);
    expect(parse(many).success).toBe(false);
  });

  it("defaults to one menu pill that inserts, and keeps the snippets, when settings predate those fields", () => {
    expect(settingsFromRead({ status: "ready", values: { prompts: [prompt("a1")] } })).toEqual({
      prompts: [prompt("a1")],
      display: "menu",
      sendRightAway: false,
    });
    expect(
      settingsFromRead({ status: "ready", values: { prompts: [prompt("a1")], display: "menu", sendRightAway: false } }),
    ).toEqual({ prompts: [prompt("a1")], display: "menu", sendRightAway: false });
    expect(snippetsSettings.schema.safeParse({ display: "menu" }).data?.display).toBe("menu");
    expect(
      settingsFromRead({ status: "ready", values: { prompts: [prompt("a1")], display: "grid", sendRightAway: "yes" } }),
    ).toEqual({ prompts: [prompt("a1")], display: "menu", sendRightAway: false });
  });

  it("treats invalid stored data as the defaults", () => {
    const defaults = { prompts: [], display: "menu", sendRightAway: false };
    expect(settingsFromRead({ status: "ready", values: { prompts: [prompt("a1", "")] } })).toEqual(defaults);
    expect(settingsFromRead({ status: "invalid" })).toEqual(defaults);
  });
});
