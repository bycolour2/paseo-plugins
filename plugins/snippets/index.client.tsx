import type { PluginClientContext } from "@getpaseo/plugin/client";
import { applySnippet } from "./client/apply";
import { createNewWorkspaceBridge, createNewWorkspaceBridgeItem, createSnippetPicker } from "./client/composer-picker";
import { followAgents, followPrompts } from "./client/follow";
import { messages, type Translate } from "./client/messages";
import { createPromptPills } from "./client/pills";
import { createSnippetMenu } from "./client/snippet-menu";
import { SnippetsSettingsScreen } from "./client/settings-screen";

const SETTINGS_SCREEN_ID = "snippets";

export default function contribute(client: PluginClientContext) {
  const t: Translate = (key, ...args) => client.i18n.t(messages, key, ...args);
  const removeSettings = client.addSettingsScreen({
    id: SETTINGS_SCREEN_ID,
    title: messages.message("title"),
    icon: "TextQuote",
    Component: SnippetsSettingsScreen,
  });

  const snippetHost = {
    composer: (agentId: string) => client.composers({ agentId })[0],
    send: (agentId: string, text: string) => client.paseo.agents.ref(agentId).send(text),
  };
  const openSettings = () => client.openSettings(SETTINGS_SCREEN_ID);
  const pills = createPromptPills({
    addComposerPill: (contribution) => client.addComposerPill(contribution),
    run: (agent, snippet, sendRightAway) => applySnippet(snippetHost, agent, snippet, sendRightAway, t),
    openSettings,
    menuContent: createSnippetMenu,
  });
  // Drafts and the New workspace screen have no pills: a picker in their composer offers snippets.
  const bridge = createNewWorkspaceBridge();
  const removeBridge = client.addNewWorkspaceItem({ id: "snippets-setup", Component: createNewWorkspaceBridgeItem(bridge) });
  const removePicker = client.addComposerItem({ id: "snippets", Component: createSnippetPicker(bridge, openSettings) });

  const lifetime = new AbortController();
  followAgents(client, pills, lifetime.signal);
  followPrompts(client, pills, lifetime.signal);

  return () => {
    lifetime.abort();
    pills.removeAll();
    removePicker();
    removeBridge();
    removeSettings();
  };
}
