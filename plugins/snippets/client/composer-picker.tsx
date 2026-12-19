import {
  useComposer,
  useNewWorkspace,
  usePaseo,
  useSettings,
  useTranslation,
  type PluginNewWorkspace,
} from "@getpaseo/plugin/client";
import { Combobox } from "@getpaseo/plugin/client/ui";
import { useEffect, useState, useSyncExternalStore } from "react";
import { snippetsSettings, type Snippet } from "../shared/prompts";
import { applySnippet } from "./apply";
import { messages } from "./messages";
import { draftAgent, scopeMatches } from "./place";
import { loadPlaces, type Places } from "./scopes";

/**
 * The New workspace setup, as published by this plugin's New workspace item. A composer item may
 * not sit inside the New workspace context, so the item hands the setup over through this store.
 */
export type NewWorkspaceBridge = {
  get(): PluginNewWorkspace | null;
  set(newWorkspace: PluginNewWorkspace | null): void;
  subscribe(listener: () => void): () => void;
};

export function createNewWorkspaceBridge(): NewWorkspaceBridge {
  let current: PluginNewWorkspace | null = null;
  const listeners = new Set<() => void>();
  return {
    get: () => current,
    set(next) {
      current = next;

      for (const listener of listeners) {
        listener();
      }
    },
    subscribe(listener) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
  };
}

/** The New workspace setup when this component sits inside it, otherwise `null`. */
function useOptionalNewWorkspace(): PluginNewWorkspace | null {
  try {
    return useNewWorkspace();
  } catch {
    return null;
  }
}

const ADD_SNIPPET_ID = "snippets:add";

/** A short single-line preview of a snippet for the picker list. */
function preview(text: string): string {
  const line = text.replace(/\s+/g, " ").trim();
  return line.length > 80 ? `${line.slice(0, 79)}…` : line;
}

/** Publishes the New workspace setup to the snippet picker; draws nothing. */
export function createNewWorkspaceBridgeItem(bridge: NewWorkspaceBridge) {
  const SnippetsNewWorkspaceBridge = () => {
    const newWorkspace = useNewWorkspace();

    useEffect(() => {
      bridge.set(newWorkspace);
      return () => {
        if (bridge.get() === newWorkspace) {
          bridge.set(null);
        }
      };
    }, [newWorkspace]);

    return null;
  };
  return SnippetsNewWorkspaceBridge;
}

/**
 * A "Snippets" picker for composers without an agent yet: a new agent's draft and the New
 * workspace screen, where composer pills do not show. Choosing a snippet inserts it; a snippet
 * marked to start in a worktree also switches the new workspace to a worktree.
 */
export function createSnippetPicker(bridge: NewWorkspaceBridge, openSettings: () => void) {
  const SnippetPicker = () => {
    const composer = useComposer();
    const own = useOptionalNewWorkspace();
    const published = useSyncExternalStore(bridge.subscribe, bridge.get);
    const settings = useSettings(snippetsSettings);
    const paseo = usePaseo();
    const { t } = useTranslation(messages);
    const [places, setPlaces] = useState<Places | null>(null);
    const withoutAgent = composer.context !== "agent";

    // Project snippets need the project's root path, which only the workspace list has.
    useEffect(() => {
      if (!withoutAgent) {
        return;
      }

      let active = true;
      loadPlaces(paseo)
        .then((loaded) => {
          if (active) {
            setPlaces(loaded);
          }
        })
        .catch((error: unknown) => console.error("[snippets] failed to load projects", error));
      return () => {
        active = false;
      };
    }, [paseo, withoutAgent]);

    // A running agent has its composer pills.
    if (!withoutAgent || settings.status !== "ready") {
      return null;
    }

    const newWorkspace = composer.context === "new-workspace" ? (own ?? published) : null;
    const projectId = newWorkspace?.project?.id;
    const project = projectId ? (places?.projects.find(({ id }) => id === projectId) ?? null) : null;
    const agent = draftAgent(project);
    const shown = settings.values.prompts.filter((snippet) => scopeMatches(snippet.scope, agent));

    const use = async (snippet: Snippet): Promise<void> => {
      // A draft has no agent to send to, so the snippet always goes into the composer.
      const host = {
        composer: () => composer,
        send: () => Promise.reject(new Error(t("composerUnavailable"))),
      };
      await applySnippet(host, agent, snippet, false, t);

      if (snippet.startInWorktree && newWorkspace && newWorkspace.isolation !== "worktree") {
        await newWorkspace.setIsolation("worktree");
      }
    };

    return (
      <Combobox
        title={t("menuPill")}
        icon="TextQuote"
        value={null}
        search={async ({ query }) => {
          const needle = query.trim().toLowerCase();
          const matches = shown
            .filter(({ label, text }) => !needle || `${label} ${text}`.toLowerCase().includes(needle))
            .map((snippet) => ({ id: snippet.id, label: snippet.label, description: preview(snippet.text) }));
          // With nothing to offer here, the picker leads to settings instead of vanishing.
          return shown.length === 0 ? [{ id: ADD_SNIPPET_ID, label: t("addPill"), description: t("addPillTitle") }] : matches;
        }}
        onSelect={async ({ item }) => {
          if (item.id === ADD_SNIPPET_ID) {
            openSettings();
            return;
          }

          const snippet = shown.find(({ id }) => id === item.id);

          if (snippet) {
            await use(snippet);
          }
        }}
      />
    );
  };
  return SnippetPicker;
}
