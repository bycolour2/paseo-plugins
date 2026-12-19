import { PluginTranslationRuntime } from "@getpaseo/plugin/client/host";
import { describe, expect, it } from "vitest";
import { applySnippet, type SnippetHost } from "../client/apply";
import { messages, type Translate } from "../client/messages";
import { isInside, toPillAgent, type PillAgent } from "../client/place";
import { localDate, renderSnippet } from "../client/template";
import type { Snippet } from "../shared/prompts";

const english = new PluginTranslationRuntime({ getLocale: () => "en", subscribe: () => () => {} });
const t: Translate = (key, ...args) => english.t(messages, key, ...args);

const variables = {
  prompt: "fix the login",
  branch: "feat/login",
  project: "app",
  workspace: "login",
  directory: "/code/app",
  date: "2026-12-10",
};

describe("renderSnippet", () => {
  it("fills known placeholders, keeps unknown ones, and records the cursor", () => {
    expect(renderSnippet("On {{branch}} in {{ project }}: {{cursor}} ({{nope}})", variables)).toEqual({
      text: "On feat/login in app:  ({{nope}})",
      cursor: 22,
      usesPrompt: false,
    });
  });

  it("marks snippets that wrap the composer text", () => {
    expect(renderSnippet("Plan first: {{prompt}}", variables)).toEqual({
      text: "Plan first: fix the login",
      cursor: null,
      usesPrompt: true,
    });
  });

  it("keeps the first cursor and drops the others", () => {
    expect(renderSnippet("a{{cursor}}b{{cursor}}c", variables)).toEqual({ text: "abc", cursor: 1, usesPrompt: false });
  });

  it("formats the local date", () => {
    expect(localDate(new Date(2026, 0, 5))).toBe("2026-01-05");
  });
});

describe("agent places", () => {
  it("matches a root and the directories inside it only", () => {
    expect(isInside("/code/app", "/code/app/")).toBe(true);
    expect(isInside("/code/app/ui", "/code/app")).toBe(true);
    expect(isInside("/code/application", "/code/app")).toBe(false);
  });

  it("reads the branch, project and the repository roots of a worktree", () => {
    const agent = toPillAgent(
      { id: "a", cwd: "/w/fix", workspaceId: "w1" },
      {
        projectName: "app",
        workspaceName: "fix",
        checkout: { cwd: "/w/fix", currentBranch: "fix", worktreeRoot: "/w/fix", mainRepoRoot: "/code/app" },
      },
    );
    expect(agent.place).toEqual({
      cwd: "/w/fix",
      roots: ["/code/app", "/w/fix"],
      branch: "fix",
      project: "app",
      workspace: "fix",
    });
  });
});

type Call = string;

function fakeHost(prompt: string, options: { composer?: boolean; track?: boolean } = {}) {
  const calls: Call[] = [];
  let current = prompt;
  const composer = {
    get prompt() {
      return current;
    },
    setPrompt: (text: string) => {
      calls.push(`set:${text}`);
      current = text;
    },
    // Appends, as if the cursor were at the end of the prompt.
    insertText: (text: string) => {
      calls.push(`insert:${text}`);
      current = options.track === false ? current : current + text;
    },
    focus: async (focus?: { selection?: { start: number; end: number } }) => {
      calls.push(focus?.selection ? `focus:${focus.selection.start}` : "focus");
    },
  };
  const host: SnippetHost = {
    composer: () => (options.composer === false ? undefined : composer),
    send: async (_agentId, text) => {
      calls.push(`send:${text}`);
    },
  };
  return { host, calls };
}

const agent: PillAgent = {
  id: "a",
  workspaceId: "w1",
  place: { cwd: "/code/app", roots: ["/code/app"], branch: "main", project: "app", workspace: null },
};
const snippet = (text: string): Snippet => ({ id: "s", label: "S", text, scope: { kind: "global" }, startInWorktree: false });

describe("applySnippet", () => {
  it("inserts at the cursor and focuses the composer", async () => {
    const { host, calls } = fakeHost("hello ");
    await applySnippet(host, agent, snippet("on {{branch}}"), false, t);
    expect(calls).toEqual(["insert:on main", "focus"]);
  });

  it("puts the cursor where {{cursor}} stood", async () => {
    const { host, calls } = fakeHost("hello ");
    await applySnippet(host, agent, snippet("Why {{cursor}}?"), false, t);
    expect(calls).toEqual(["insert:Why ?", "focus:10"]);
  });

  it("leaves the cursor after the text when the composer does not report it", async () => {
    const { host, calls } = fakeHost("hello ", { track: false });
    await applySnippet(host, agent, snippet("Why {{cursor}}?"), false, t);
    expect(calls).toEqual(["insert:Why ?", "focus"]);
  });

  it("wraps the composer text with {{prompt}}", async () => {
    const { host, calls } = fakeHost("fix login");
    await applySnippet(host, agent, snippet("Plan only: {{prompt}}"), false, t);
    expect(calls).toEqual(["set:Plan only: fix login", "focus:20"]);
  });

  it("sends, and clears the composer when the snippet used it", async () => {
    const { host, calls } = fakeHost("fix login");
    await applySnippet(host, agent, snippet("Plan only: {{prompt}}"), true, t);
    expect(calls).toEqual(["send:Plan only: fix login", "set:"]);

    const plain = fakeHost("draft");
    await applySnippet(plain.host, agent, snippet("Run the tests {{cursor}}"), true, t);
    expect(plain.calls).toEqual(["send:Run the tests "]);
  });

  it("rejects when there is no composer to insert into, or nothing to send", async () => {
    const { host } = fakeHost("", { composer: false });
    await expect(applySnippet(host, agent, snippet("x"), false, t)).rejects.toThrow("composer is not available");
    await expect(applySnippet(host, agent, snippet("{{prompt}}"), true, t)).rejects.toThrow("empty");
    await applySnippet(host, agent, snippet("x"), true, t);
  });
});
