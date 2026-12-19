/** Values a snippet's `{{name}}` placeholders are replaced with. */
export type SnippetVariables = {
  /** The text in the composer when the snippet is used. */
  prompt: string;
  branch: string;
  project: string;
  workspace: string;
  directory: string;
  date: string;
};

export type RenderedSnippet = {
  text: string;
  /** Offset in `text` where `{{cursor}}` stood, or `null` when the snippet has none. */
  cursor: number | null;
  /** The snippet contains `{{prompt}}`, so it replaces the composer text instead of adding to it. */
  usesPrompt: boolean;
};

/** Every placeholder a snippet understands, in the order the settings screen lists them. */
export const SNIPPET_VARIABLES = ["prompt", "cursor", "branch", "project", "workspace", "directory", "date"] as const;

const TOKEN = /\{\{\s*([a-z]+)\s*\}\}/g;

function isVariable(name: string): name is Exclude<keyof SnippetVariables, "prompt"> {
  return name === "branch" || name === "project" || name === "workspace" || name === "directory" || name === "date";
}

/**
 * Replaces the placeholders in `template`. `{{cursor}}` is removed and its first position kept;
 * unknown placeholders stay as written, so a typo is visible in the result.
 */
export function renderSnippet(template: string, variables: SnippetVariables): RenderedSnippet {
  let text = "";
  let cursor: number | null = null;
  let usesPrompt = false;
  let last = 0;

  for (const match of template.matchAll(TOKEN)) {
    const [token, name = ""] = match;
    text += template.slice(last, match.index);
    last = match.index + token.length;

    if (name === "cursor") {
      if (cursor === null) {
        cursor = text.length;
      }
    } else if (name === "prompt") {
      usesPrompt = true;
      text += variables.prompt;
    } else if (isVariable(name)) {
      text += variables[name];
    } else {
      text += token;
    }
  }

  text += template.slice(last);
  return { text, cursor, usesPrompt };
}

/** Today's date on this device as `YYYY-MM-DD`. */
export function localDate(now: Date): string {
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");
  return `${now.getFullYear()}-${month}-${day}`;
}
