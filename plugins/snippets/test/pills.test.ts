import type { PluginButton, PluginComposerPillContribution, PluginText } from "@getpaseo/plugin/client";
import { PluginTranslationRuntime } from "@getpaseo/plugin/client/host";
import { describe, expect, it } from "vitest";
import { messages, type Translate } from "../client/messages";
import { createPromptPills, type PillAgent } from "../client/pills";
import type { SnippetMenuModel } from "../client/snippet-menu";
import type { PromptDisplay, Snippet } from "../shared/prompts";

const runtime = (locale: string) => new PluginTranslationRuntime({ getLocale: () => locale, subscribe: () => () => {} });
const english = runtime("en");
const t: Translate = (key, ...args) => english.t(messages, key, ...args);
const text = (value: PluginText | undefined) => (value === undefined ? undefined : english.resolve(value));

interface FakePill {
  agentId: string;
  id: string;
  button: PluginButton<PluginText>;
  removed: boolean;
}

function setup(settle: () => Promise<void> = async () => {}) {
  const pills: FakePill[] = [];
  const sent: Array<[string, string]> = [];
  const inserted: Array<[string, string]> = [];
  const menus = new Map<unknown, SnippetMenuModel>();
  let settingsOpened = 0;
  const controller = createPromptPills({
    addComposerPill({ id, agentId, button }: PluginComposerPillContribution<PluginText>) {
      if (pills.some((pill) => !pill.removed && pill.agentId === agentId && pill.id === id)) {
        throw new Error(`Duplicate pill ${id}`);
      }
      const pill: FakePill = { agentId, id, button, removed: false };
      pills.push(pill);
      return {
        update: (patch) => {
          if (!pill.removed) pill.button = { ...pill.button, ...patch };
        },
        remove: () => {
          pill.removed = true;
        },
      };
    },
    run: async (target, snippet, sendRightAway) => {
      if (sendRightAway) {
        sent.push([target.id, snippet.text]);
        return settle();
      }

      inserted.push([target.id, snippet.text]);
    },
    openSettings: () => {
      settingsOpened += 1;
    },
    menuContent: (model) => {
      const Content = () => null;
      menus.set(Content, model);
      return Content;
    },
  });
  /** Live pill labels per agent, in registration (display) order. */
  const shown = () => {
    const result: Record<string, Array<string | undefined>> = {};
    for (const pill of pills.filter(({ removed }) => !removed)) {
      (result[pill.agentId] ??= []).push(text(pill.button.label));
    }
    return result;
  };
  const press = async (agentId: string, label: string) => {
    const pill = pills.find((item) => !item.removed && item.agentId === agentId && text(item.button.label) === label);
    if (pill?.button.behavior.kind !== "action") throw new Error(`No action pill ${label} on ${agentId}`);
    await pill.button.behavior.onPress();
  };
  /** What an agent's live "Snippets" pill offers. */
  const menuModel = (agentId: string) => {
    const pill = pills.find((item) => !item.removed && item.agentId === agentId);
    const model = pill?.button.behavior.kind === "popover" ? menus.get(pill.button.behavior.Content) : undefined;
    if (!model) throw new Error(`No menu pill on ${agentId}`);
    return model;
  };
  const menu = (agentId: string) => menuModel(agentId).snippets.map(({ label }) => label);
  const choose = async (agentId: string, label: string) => {
    const model = menuModel(agentId);
    const snippet = model.snippets.find((item) => item.label === label);
    if (!snippet) throw new Error(`No snippet ${label}`);
    await model.choose(snippet);
  };
  const manage = (agentId: string) => menuModel(agentId).manage();
  return { controller, pills, sent, inserted, shown, press, menu, choose, manage, settingsOpened: () => settingsOpened };
}

const everywhere = { kind: "global" as const };
const review: Snippet = { id: "r1", label: "Review", text: "Review the changes.", scope: everywhere, startInWorktree: false };
const tests: Snippet = { id: "t1", label: "Tests", text: "Run the tests.", scope: everywhere, startInWorktree: false };
const library = (prompts: Snippet[], display: PromptDisplay = "pills", sendRightAway = true) => ({
  prompts,
  display,
  sendRightAway,
});
const agent = (id: string, workspaceId: string | null = "w1", archivedAt: string | null = null) => ({
  id,
  workspaceId,
  archivedAt,
});

describe("createPromptPills", () => {
  it("adds nothing until prompts load, then one pill per prompt on agents with a workspace", () => {
    const { controller, shown } = setup();
    controller.setAgents([agent("a"), agent("b"), agent("no-workspace", null), agent("old", "w1", "2026-01-01")]);
    expect(shown()).toEqual({});
    controller.setSettings(library([review, tests]));
    expect(shown()).toEqual({ a: ["Review", "Tests"], b: ["Review", "Tests"] });
  });

  it("sends the prompt text to the pill's agent and opens settings from the empty pill", async () => {
    const { controller, shown, sent, press, settingsOpened } = setup();
    controller.setSettings(library([]));
    controller.setAgents([agent("a")]);
    expect(shown()).toEqual({ a: ["Add snippet"] });
    await press("a", "Add snippet");
    expect(settingsOpened()).toBe(1);

    controller.setSettings(library([review]));
    expect(shown()).toEqual({ a: ["Review"] });
    await press("a", "Review");
    expect(sent).toEqual([["a", "Review the changes."]]);
  });

  it("follows prompt renames, edits, reorders, and removals", async () => {
    const { controller, pills, shown, sent, press } = setup();
    controller.setSettings(library([review, tests]));
    controller.setAgents([agent("a")]);
    const registered = pills.length;

    controller.setSettings(library([{ ...review, label: "Check", text: "Check again." }, tests]));
    expect(pills.length).toBe(registered);
    expect(shown()).toEqual({ a: ["Check", "Tests"] });
    await press("a", "Check");
    expect(sent).toEqual([["a", "Check again."]]);

    controller.setSettings(library([tests, review]));
    expect(shown()).toEqual({ a: ["Tests", "Review"] });

    controller.setSettings(library([tests]));
    expect(shown()).toEqual({ a: ["Tests"] });

    controller.setSettings(library([]));
    expect(shown()).toEqual({ a: ["Add snippet"] });
  });

  it("follows agents appearing, being archived, moving, and being removed", () => {
    const { controller, shown } = setup();
    controller.setSettings(library([review]));
    controller.setAgents([agent("a")]);

    controller.upsertAgent(agent("b"));
    controller.upsertAgent(agent("a"));
    expect(shown()).toEqual({ a: ["Review"], b: ["Review"] });

    controller.upsertAgent(agent("b", "w2"));
    expect(shown()).toEqual({ a: ["Review"], b: ["Review"] });

    controller.upsertAgent(agent("a", "w1", "2026-01-01"));
    expect(shown()).toEqual({ b: ["Review"] });

    controller.removeAgent("b");
    expect(shown()).toEqual({});
  });

  it("replaces agents on a new snapshot and removes everything on cleanup", () => {
    const { controller, shown } = setup();
    controller.setSettings(library([review]));
    controller.setAgents([agent("a"), agent("b")]);
    controller.setAgents([agent("b"), agent("c")]);
    expect(shown()).toEqual({ b: ["Review"], c: ["Review"] });

    controller.removeAll();
    expect(shown()).toEqual({});
    controller.setSettings(library([review, tests]));
    expect(shown()).toEqual({});
  });

  it("shows one Snippets pill whose menu sends each prompt, and keeps the empty pill", async () => {
    const { controller, shown, menu, choose, manage, sent, settingsOpened } = setup();
    controller.setAgents([agent("a")]);
    controller.setSettings(library([], "menu"));
    expect(shown()).toEqual({ a: ["Add snippet"] });

    controller.setSettings(library([review, tests], "menu"));
    expect(shown()).toEqual({ a: ["Snippets"] });
    expect(menu("a")).toEqual(["Review", "Tests"]);
    await choose("a", "Tests");
    expect(sent).toEqual([["a", "Run the tests."]]);
    manage("a");
    expect(settingsOpened()).toBe(1);
  });

  it("sends a menu item's prompt to that pill's agent and opens settings from Manage snippets", async () => {
    const { controller, choose, manage, sent, settingsOpened } = setup();
    controller.setSettings(library([review, tests], "menu"));
    controller.setAgents([agent("a"), agent("b")]);

    await choose("b", "Review");
    await choose("a", "Tests");
    expect(sent).toEqual([
      ["b", "Review the changes."],
      ["a", "Run the tests."],
    ]);
    expect(settingsOpened()).toBe(0);
    manage("b");
    expect(settingsOpened()).toBe(1);
    expect(sent).toHaveLength(2);
  });

  it("updates the menu in place as prompts change", async () => {
    const { controller, pills, shown, menu, choose, sent } = setup();
    controller.setSettings(library([review, tests], "menu"));
    controller.setAgents([agent("a")]);
    const registered = pills.length;

    const docs: Snippet = { id: "d1", label: "Docs", text: "Update the docs.", scope: everywhere, startInWorktree: false };
    controller.setSettings(library([tests, { ...review, label: "Check", text: "Check again." }, docs], "menu"));
    expect(pills.length).toBe(registered);
    expect(menu("a")).toEqual(["Tests", "Check", "Docs"]);
    await choose("a", "Check");
    expect(sent).toEqual([["a", "Check again."]]);

    controller.setSettings(library([], "menu"));
    expect(shown()).toEqual({ a: ["Add snippet"] });
  });

  it("does not send a prompt again while its first send is pending, even after re-registering", async () => {
    let finish = () => {};
    const { controller, sent, press, choose } = setup(() => new Promise<void>((resolve) => (finish = resolve)));
    controller.setSettings(library([review, tests]));
    controller.setAgents([agent("a")]);

    const first = press("a", "Review");
    controller.setSettings(library([tests, review]));
    const again = press("a", "Review");
    controller.setSettings(library([review, tests], "menu"));
    const fromMenu = choose("a", "Review");
    expect(sent).toEqual([["a", "Review the changes."]]);

    finish();
    await Promise.all([first, again, fromMenu]);
    void choose("a", "Review");
    expect(sent).toHaveLength(2);
    finish();
  });

  it("switches between separate pills and the menu without duplicates", () => {
    const { controller, shown } = setup();
    controller.setAgents([agent("a"), agent("b")]);
    controller.setSettings(library([review, tests]));
    expect(shown()).toEqual({ a: ["Review", "Tests"], b: ["Review", "Tests"] });

    controller.setSettings(library([review, tests], "menu"));
    expect(shown()).toEqual({ a: ["Snippets"], b: ["Snippets"] });

    controller.setSettings(library([review], "pills"));
    expect(shown()).toEqual({ a: ["Review"], b: ["Review"] });
  });

  it("inserts instead of sending when Send right away is off, from pills and from the menu", async () => {
    const { controller, pills, sent, inserted, press, choose } = setup();
    controller.setAgents([agent("a"), agent("b")]);
    controller.setSettings(library([review, tests], "pills", false));
    const registered = pills.length;
    await press("a", "Review");
    expect(text(pills.find((pill) => pill.agentId === "a" && pill.button.label === "Review")?.button.title)).toBe(
      "Insert snippet: Review",
    );

    controller.setSettings(library([review, tests], "menu", false));
    await choose("b", "Tests");
    expect(inserted).toEqual([
      ["a", "Review the changes."],
      ["b", "Run the tests."],
    ]);
    expect(sent).toEqual([]);

    // Turning it back on updates the pills in place and sends again.
    controller.setSettings(library([review, tests], "pills", false));
    const separate = pills.length;
    controller.setSettings(library([review, tests], "pills", true));
    expect(pills.length).toBe(separate);
    expect(separate).toBeGreaterThan(registered);
    await press("a", "Tests");
    expect(sent).toEqual([["a", "Run the tests."]]);
    expect(inserted).toHaveLength(2);
  });
});

describe("pill text", () => {
  it("resolves in the app language", () => {
    const { controller, pills } = setup();
    controller.setAgents([agent("a")]);
    controller.setSettings(library([review], "menu", false));
    const [pill] = pills;
    if (!pill?.button.label) throw new Error("No menu pill");
    const russian = runtime("ru");
    expect(russian.resolve(pill.button.label)).toBe("Сниппеты");
    expect(russian.resolve(pill.button.title)).toBe("Вставить сниппет");
  });
});

describe("snippet scopes", () => {
  const inProject = (id: string, root: string, workspaceId = "w1"): PillAgent => ({
    id,
    workspaceId,
    place: { cwd: root, roots: [root], branch: "main", project: "app", workspace: null },
  });
  const projectOnly: Snippet = {
    id: "p1",
    label: "Deploy",
    text: "Deploy it.",
    scope: { kind: "project", path: "/code/app", name: "app" },
    startInWorktree: false,
  };

  it("shows a project snippet only on agents inside the project", () => {
    const { controller, shown } = setup();
    controller.setAgents([
      inProject("root", "/code/app"),
      inProject("nested", "/code/app/packages/ui"),
      inProject("other", "/code/application"),
    ]);
    controller.setSettings(library([review, projectOnly]));
    expect(shown()).toEqual({
      root: ["Review", "Deploy"],
      nested: ["Review", "Deploy"],
      other: ["Review"],
    });
  });

  it("shows no pill on an agent no snippet applies to, but keeps the empty pill when none are saved", () => {
    const { controller, shown } = setup();
    controller.setAgents([inProject("other", "/code/other")]);
    controller.setSettings(library([projectOnly], "menu"));
    expect(shown()).toEqual({});

    controller.upsertAgent(inProject("other", "/code/app"));
    expect(shown()).toEqual({ other: ["Snippets"] });
  });

  it("passes the agent's latest place to the snippet", async () => {
    const places: Array<string | null | undefined> = [];
    const pills: Array<{ agentId: string; onPress?: () => unknown }> = [];
    const controller = createPromptPills({
      addComposerPill: ({ agentId, button }) => {
        pills.push({ agentId, onPress: button.behavior.kind === "action" ? button.behavior.onPress : undefined });
        return { update: () => {}, remove: () => {} };
      },
      run: async (target) => {
        places.push(target.place?.branch);
      },
      openSettings: () => {},
      menuContent: () => () => null,
    });
    controller.setSettings(library([review]));
    controller.setAgents([inProject("a", "/code/app")]);
    controller.upsertAgent({ ...inProject("a", "/code/app"), place: { cwd: "/code/app", roots: ["/code/app"], branch: "fix", project: "app", workspace: null } });
    await pills[0]?.onPress?.();
    expect(places).toEqual(["fix"]);
  });
});
