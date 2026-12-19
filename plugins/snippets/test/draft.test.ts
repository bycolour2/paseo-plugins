import { describe, expect, it } from "vitest";
import { createNewWorkspaceBridge } from "../client/composer-picker";
import { draftAgent, scopeMatches } from "../client/place";
import type { SnippetScope } from "../shared/prompts";

const everywhere: SnippetScope = { kind: "global" };
const app: SnippetScope = { kind: "project", path: "/code/app", name: "app" };

describe("draftAgent", () => {
  it("matches global snippets and the chosen project's", () => {
    const inApp = draftAgent({ path: "/code/app", name: "app" });
    expect([everywhere, app].map((scope) => scopeMatches(scope, inApp))).toEqual([true, true]);

    const unknown = draftAgent(null);
    expect([everywhere, app].map((scope) => scopeMatches(scope, unknown))).toEqual([true, false]);
  });
});

describe("createNewWorkspaceBridge", () => {
  it("hands the setup over and tells subscribers", () => {
    const bridge = createNewWorkspaceBridge();
    let calls = 0;
    const stop = bridge.subscribe(() => {
      calls += 1;
    });
    const setup = { isolation: "local" } as unknown as Parameters<typeof bridge.set>[0];
    bridge.set(setup);
    expect(bridge.get()).toBe(setup);
    stop();
    bridge.set(null);
    expect(calls).toBe(1);
    expect(bridge.get()).toBeNull();
  });
});
