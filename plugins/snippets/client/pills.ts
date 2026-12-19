import type {
  PluginButton,
  PluginButtonContentProps,
  PluginButtonRegistration,
  PluginComposerPillContribution,
  PluginText,
} from "@getpaseo/plugin/client";
import type { ComponentType } from "react";
import type { Snippet, SnippetsSettings } from "../shared/prompts";
import { messages } from "./messages";
import { scopeMatches, type PillAgent } from "./place";
import type { SnippetMenuModel } from "./snippet-menu";

export type { PillAgent } from "./place";

const ADD_PILL_ID = "add-snippet";
const MENU_PILL_ID = "snippets";

export type PromptPillHost = {
  addComposerPill(contribution: PluginComposerPillContribution<PluginText>): PluginButtonRegistration<PluginText>;
  /** Sends the snippet to the agent, or puts it in the agent's composer. */
  run(agent: PillAgent, snippet: Snippet, sendRightAway: boolean): Promise<void>;
  openSettings(): void;
  /** The component the "Snippets" pill opens. */
  menuContent(model: SnippetMenuModel): ComponentType<PluginButtonContentProps>;
};

export type PromptPills = {
  setSettings(settings: SnippetsSettings): void;
  /** Replaces the agent list with a full snapshot. */
  setAgents(agents: readonly PillAgent[]): void;
  upsertAgent(agent: PillAgent): void;
  removeAgent(agentId: string): void;
  removeAll(): void;
};

/** A pill an agent should show; `content` changes whenever its button does. */
type PillSpec = {
  id: string;
  content: string;
  button(agentId: string): PluginButton<PluginText>;
};

type Pill = {
  id: string;
  content: string;
  registration: PluginButtonRegistration<PluginText>;
};

type AgentPills = {
  workspaceId: string;
  pills: Pill[];
};

/**
 * Keeps the composer pills of every agent on the snippets that apply to it: one pill per snippet,
 * a single "Snippets" pill whose menu lists them, or a single "Add snippet" pill when none are
 * saved at all. Pills whose order is unchanged update in place; a reorder, addition, removal, or
 * display switch re-registers that agent's pills, because registration order is display order.
 *
 * A factory rather than a class: plugin client bundles reach Hermes (iOS, Android) without Metro's
 * transforms, and Hermes rejects class syntax (getpaseo/paseo#5783).
 */
export function createPromptPills(host: PromptPillHost): PromptPills {
  /** Null until the first read, so agents do not flash the "Add snippet" pill. */
  let settings: SnippetsSettings | null = null;
  /** Agents that get pills, by id. */
  const targets = new Map<string, PillAgent & { workspaceId: string }>();
  const registered = new Map<string, AgentPills>();
  /**
   * Presses in flight by agent, snippet, and action. Kept outside the registrations, which a
   * reorder or display switch replaces, so a replacement pill cannot repeat a snippet before the
   * first press settles.
   */
  const pending = new Map<string, Promise<void>>();

  const run = (agentId: string, snippet: Snippet, sendRightAway: boolean): Promise<void> => {
    const key = JSON.stringify([agentId, snippet.id, sendRightAway]);
    const current = pending.get(key);

    if (current) {
      return current;
    }

    // The latest known place of the agent, so variables see a branch switched after registration.
    const agent = targets.get(agentId) ?? { id: agentId };
    const next = host.run(agent, snippet, sendRightAway).finally(() => pending.delete(key));
    pending.set(key, next);
    return next;
  };

  const addSpec: PillSpec = {
    id: ADD_PILL_ID,
    content: "",
    button: () => ({
      title: messages.message("addPillTitle"),
      icon: "Plus",
      label: messages.message("addPill"),
      behavior: { kind: "action", onPress: () => host.openSettings() },
    }),
  };

  const snippetSpec = (snippet: Snippet, sendRightAway: boolean): PillSpec => ({
    id: `prompt-${snippet.id}`,
    content: JSON.stringify([snippet.label, snippet.text, sendRightAway]),
    button: (agentId) => ({
      title: messages.message(sendRightAway ? "sendPrompt" : "insertPrompt", { label: snippet.label }),
      icon: "TextQuote",
      label: snippet.label,
      // Paseo marks the pill busy until the press settles and shows a failure in a toast.
      behavior: { kind: "action", onPress: () => run(agentId, snippet, sendRightAway) },
    }),
  });

  const menuSpec = (snippets: readonly Snippet[], sendRightAway: boolean): PillSpec => ({
    id: MENU_PILL_ID,
    content: JSON.stringify([snippets.map(({ id, label, text }) => [id, label, text]), sendRightAway]),
    button: (agentId) => ({
      title: messages.message(sendRightAway ? "sendMenu" : "insertMenu"),
      icon: "TextQuote",
      label: messages.message("menuPill"),
      behavior: {
        kind: "popover",
        Content: host.menuContent({
          snippets,
          choose: (snippet) => run(agentId, snippet, sendRightAway),
          manage: () => host.openSettings(),
        }),
      },
    }),
  });

  /** The pills `agent` should show, or `null` before the first settings read. */
  const specsFor = (agent: PillAgent): readonly PillSpec[] | null => {
    if (settings === null) {
      return null;
    }

    const { prompts, display, sendRightAway } = settings;

    if (prompts.length === 0) {
      return [addSpec];
    }

    const shown = prompts.filter((snippet) => scopeMatches(snippet.scope, agent));

    if (shown.length === 0) {
      return [];
    }

    if (display === "menu") {
      return [menuSpec(shown, sendRightAway)];
    }

    return shown.map((snippet) => snippetSpec(snippet, sendRightAway));
  };

  const clear = (agentId: string): void => {
    for (const pill of registered.get(agentId)?.pills ?? []) {
      pill.registration.remove();
    }

    registered.delete(agentId);
  };

  const sync = (agent: PillAgent & { workspaceId: string }): void => {
    const next = specsFor(agent);

    if (next === null) {
      return;
    }

    const { id: agentId, workspaceId } = agent;
    const current = registered.get(agentId);
    const sameOrder =
      current?.workspaceId === workspaceId &&
      current.pills.length === next.length &&
      current.pills.every((pill, index) => pill.id === next[index]?.id);

    if (current && sameOrder) {
      current.pills.forEach((pill, index) => {
        const spec = next[index];

        if (!spec || pill.content === spec.content) {
          return;
        }

        pill.content = spec.content;
        // The full button, so a menu gets its complete new behavior.
        pill.registration.update(spec.button(agentId));
      });
      return;
    }

    clear(agentId);
    registered.set(agentId, {
      workspaceId,
      pills: next.map(({ id, content, button }) => {
        const registration = host.addComposerPill({ id, workspaceId, agentId, button: button(agentId) });
        return { id, content, registration };
      }),
    });
  };

  const removeAgent = (agentId: string): void => {
    targets.delete(agentId);
    clear(agentId);
  };

  const upsertAgent = (agent: PillAgent): void => {
    const { workspaceId } = agent;

    if (!workspaceId || agent.archivedAt) {
      removeAgent(agent.id);
      return;
    }

    const target = { ...agent, workspaceId };
    targets.set(agent.id, target);
    sync(target);
  };

  return {
    setSettings(next) {
      settings = next;

      for (const agent of targets.values()) {
        sync(agent);
      }
    },
    setAgents(list) {
      const ids = new Set(list.map(({ id }) => id));

      for (const agentId of [...targets.keys()]) {
        if (!ids.has(agentId)) {
          removeAgent(agentId);
        }
      }

      for (const agent of list) {
        upsertAgent(agent);
      }
    },
    upsertAgent,
    removeAgent,
    removeAll() {
      for (const agentId of [...targets.keys()]) {
        removeAgent(agentId);
      }
    },
  };
}
