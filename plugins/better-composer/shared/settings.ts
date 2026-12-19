import { defineSettings } from "@getpaseo/plugin";
import { z } from "zod";

/** Markdown in the composer: a preview without syntax off the caret's line, colours only, or none. */
export const COMPOSER_MARKDOWN = ["preview", "highlight", "off"] as const;

export const preferences = defineSettings({
  id: "features",
  scope: "host",
  version: 1,
  schema: z.object({
    /** Cite in the chat's selection menu and its own button. Quotes already in a prompt still work. */
    cite: z.boolean().default(true),
    composerMarkdown: z.enum(COMPOSER_MARKDOWN).default("preview"),
    /** On the caret's line, the syntax of the constructs the caret is not in is drawn faint. */
    faintSyntax: z.boolean().default(true),
    /** List continuation, nesting with Tab and renumbering. */
    listEditing: z.boolean().default(true),
    /** Sent messages drawn as Markdown, with quotes as blocks. */
    messageView: z.boolean().default(true),
  }),
});

export type Preferences = z.output<typeof preferences.schema>;

export const DEFAULT_PREFERENCES: Preferences = preferences.schema.parse({});
