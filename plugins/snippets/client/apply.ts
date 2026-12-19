import type { PluginComposer } from "@getpaseo/plugin/client";
import type { Snippet } from "../shared/prompts";
import type { Translate } from "./messages";
import type { PillAgent } from "./place";
import { localDate, renderSnippet, type SnippetVariables } from "./template";

type Composer = Pick<PluginComposer, "prompt" | "setPrompt" | "insertText" | "focus">;

/** What using a snippet needs from Paseo. */
export type SnippetHost = {
  /** The agent's composer now, or `undefined` when Paseo has none for it. */
  composer(agentId: string): Composer | undefined;
  send(agentId: string, text: string): Promise<void>;
};

export function variablesFor(agent: PillAgent, prompt: string, now: Date): SnippetVariables {
  const place = agent.place;
  return {
    prompt,
    branch: place?.branch ?? "",
    project: place?.project ?? "",
    workspace: place?.workspace ?? "",
    directory: place?.cwd ?? "",
    date: localDate(now),
  };
}

/**
 * Sends the snippet to the agent, or puts it in the agent's composer. A snippet with `{{prompt}}`
 * wraps the composer text: it replaces the composer text, or is sent and clears the composer.
 * Otherwise an inserted snippet goes in at the cursor. Rejects with a message Paseo shows in a toast.
 */
export async function applySnippet(
  host: SnippetHost,
  agent: PillAgent,
  snippet: Snippet,
  sendRightAway: boolean,
  t: Translate,
  now: Date = new Date(),
): Promise<void> {
  const composer = host.composer(agent.id);
  const rendered = renderSnippet(snippet.text, variablesFor(agent, composer?.prompt ?? "", now));

  if (rendered.text.trim() === "") {
    throw new Error(t("emptySnippet"));
  }

  if (sendRightAway) {
    if (rendered.usesPrompt && !composer) {
      throw new Error(t("composerUnavailable"));
    }

    await host.send(agent.id, rendered.text);

    if (rendered.usesPrompt) {
      composer?.setPrompt("");
    }

    return;
  }

  if (!composer) {
    throw new Error(t("composerUnavailable"));
  }

  if (rendered.usesPrompt) {
    composer.setPrompt(rendered.text);
    const at = rendered.cursor ?? rendered.text.length;
    await composer.focus({ selection: { start: at, end: at } });
    return;
  }

  composer.insertText(rendered.text);

  if (rendered.cursor === null) {
    await composer.focus();
    return;
  }

  // `insertText` does not report where the text went, so find it in the updated prompt. When it
  // cannot be found, the cursor stays after the inserted text.
  const updated = host.composer(agent.id) ?? composer;
  const start = updated.prompt.lastIndexOf(rendered.text);

  if (start < 0) {
    await updated.focus();
    return;
  }

  const at = start + rendered.cursor;
  await updated.focus({ selection: { start: at, end: at } });
}
