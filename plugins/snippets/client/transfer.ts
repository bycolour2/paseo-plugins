import { GLOBAL_SCOPE, MAX_PROMPTS, newPromptId, SnippetSchema, type Snippet, type SnippetScope, type SnippetsSettings } from "../shared/prompts";
import type { Edit } from "./edits";
import { promptIssueMessage, type Translate } from "./messages";

/** Names the exported text so it is recognizable when pasted elsewhere. */
const EXPORT_FORMAT = "paseo-snippets";

const ImportedPromptSchema = SnippetSchema.omit({ id: true });

/** A snippet from exported text. Text exported before scopes existed has none: it shows everywhere. */
type ImportedPrompt = Omit<Snippet, "id" | "scope" | "startInWorktree"> & {
  scope?: SnippetScope;
  startInWorktree?: boolean;
};

/** The snippets as JSON text, without ids, for importing on another host. */
export function exportPrompts(values: SnippetsSettings): string {
  const prompts = values.prompts.map(({ label, text, scope, startInWorktree }) => ({ label, text, scope, startInWorktree }));
  return JSON.stringify({ format: EXPORT_FORMAT, version: 1, prompts }, null, 2);
}

/** The prompts in exported text, or the first problem with it. */
export function parseImport(text: string, t: Translate): { prompts: ImportedPrompt[] } | { error: string } {
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    return { error: t("pasteExport") };
  }
  const list = typeof data === "object" && data !== null && "prompts" in data ? data.prompts : undefined;
  if (!Array.isArray(list)) return { error: t("pasteExport") };
  if (list.length === 0) return { error: t("nothingToImport") };
  if (list.length > MAX_PROMPTS) return { error: t("importTooMany", { max: MAX_PROMPTS }) };
  const prompts: ImportedPrompt[] = [];
  for (const [index, item] of list.entries()) {
    const parsed = ImportedPromptSchema.safeParse(item);
    if (!parsed.success) {
      const issue = parsed.error.issues[0];
      return { error: t("importPromptError", { number: index + 1, error: promptIssueMessage(issue?.path[0], issue?.code, t) }) };
    }
    prompts.push(parsed.data);
  }
  return { prompts };
}

/**
 * Replaces the saved prompts with `imported`, or adds the ones not saved yet (same label and
 * prompt) after them. Adding does not apply when the result would be over the maximum.
 */
export function importPrompts(imported: ImportedPrompt[], replace: boolean): Edit {
  // Ids are made once so a retried save sends the same prompts. The index keeps them unique.
  const withIds = imported.map((prompt, index) => ({
    ...prompt,
    id: newPromptId() + index.toString(36),
    scope: prompt.scope ?? GLOBAL_SCOPE,
    startInWorktree: prompt.startInWorktree ?? false,
  }));
  return (values) => {
    if (replace) return { ...values, prompts: withIds };
    const saved = new Set(values.prompts.map(({ label, text }) => JSON.stringify([label, text])));
    const added = withIds.filter(({ label, text }) => !saved.has(JSON.stringify([label, text])));
    return values.prompts.length + added.length <= MAX_PROMPTS ? { ...values, prompts: [...values.prompts, ...added] } : null;
  };
}
