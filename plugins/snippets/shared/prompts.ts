import { defineSettings } from "@getpaseo/plugin";
import { z } from "zod";

export const MAX_PROMPTS = 50;
export const LABEL_MAX_LENGTH = 40;
export const TEXT_MAX_LENGTH = 10_000;

/** Lowercase letters and digits, so a pill id built from it is valid. */
const PROMPT_ID_PATTERN = /^[a-z0-9]{1,32}$/;

/**
 * Where a snippet shows: on every agent, or on agents working inside a project's root path. `name`
 * is what the settings screen shows for the project.
 */
export const SnippetScopeSchema = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("global") }),
  z.object({ kind: z.literal("project"), path: z.string().min(1), name: z.string() }),
]);

export type SnippetScope = z.output<typeof SnippetScopeSchema>;

export const GLOBAL_SCOPE: SnippetScope = { kind: "global" };

export const SnippetSchema = z.object({
  id: z.string().regex(PROMPT_ID_PATTERN),
  label: z
    .string()
    .trim()
    .min(1, "Enter a label")
    .max(LABEL_MAX_LENGTH, `Keep the label to ${LABEL_MAX_LENGTH} characters`),
  text: z
    .string()
    .trim()
    .min(1, "Enter the prompt")
    .max(TEXT_MAX_LENGTH, `Keep the prompt to ${TEXT_MAX_LENGTH.toLocaleString("en-US")} characters`),
  // Snippets saved without a scope, or with one this version does not know, show everywhere.
  scope: SnippetScopeSchema.catch(GLOBAL_SCOPE),
  // Used on the New workspace screen: the snippet also switches the new workspace to a worktree.
  startInWorktree: z.boolean().catch(false),
});

export type Snippet = z.output<typeof SnippetSchema>;

/** How prompts appear above the composer: one pill each, or one pill that opens a menu. */
export const PROMPT_DISPLAYS = ["pills", "menu"] as const;
export type PromptDisplay = (typeof PROMPT_DISPLAYS)[number];

export const snippetsSettings = defineSettings({
  id: "prompts",
  scope: "host",
  version: 1,
  schema: z.object({
    prompts: z
      .array(SnippetSchema)
      .max(MAX_PROMPTS, `Save at most ${MAX_PROMPTS} snippets`)
      .refine((prompts) => new Set(prompts.map(({ id }) => id)).size === prompts.length, "Snippet ids must be unique")
      .default([]),
    // One menu pill is the default, so a long list does not crowd the composer. A missing display,
    // or one this version does not know, falls back to it and keeps the snippets.
    display: z.enum(PROMPT_DISPLAYS).catch("menu"),
    // Whether a snippet pill sends its text or inserts it into the composer. Inserting is the
    // default, so a snippet can be edited before it goes out.
    sendRightAway: z.boolean().catch(false),
  }),
});

export type SnippetsSettings = z.output<typeof snippetsSettings.schema>;

/** The saved settings from a settings read; stored data that fails validation counts as the defaults. */
export function settingsFromRead(
  result: { status: "ready"; values: unknown } | { status: "invalid" },
): SnippetsSettings {
  const parsed = result.status === "ready" ? snippetsSettings.schema.safeParse(result.values).data : undefined;
  return parsed ?? snippetsSettings.schema.parse({});
}

export function newPromptId(): string {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
}
