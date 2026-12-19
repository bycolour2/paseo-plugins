import { findMarks } from "../quote";
import { closingFenceAt } from "./highlight";

// A small Markdown parser for the user's own messages: the blocks and inline styles people type in
// a chat. It returns a tree, never HTML, so the text can only ever reach the page as text. Quote
// marks are inline nodes of their own. A single line break is kept, as chat messages expect.

export type Inline =
  | { type: "text"; text: string }
  | { type: "break" }
  | { type: "code"; text: string }
  | { type: "strong" | "em" | "strike"; children: Inline[] }
  | { type: "link"; href: string; children: Inline[] }
  | { type: "citation"; id: string; label: string };

export type ListItem = { checked: boolean | null; blocks: Block[] };

export type Block =
  | { type: "paragraph"; inlines: Inline[] }
  | { type: "heading"; level: number; inlines: Inline[] }
  | { type: "rule" }
  | { type: "code"; language: string; text: string }
  | { type: "quote"; blocks: Block[] }
  | { type: "list"; ordered: boolean; start: number; items: ListItem[] };

const FENCE_PATTERN = /^ {0,3}(```+|~~~+)\s*([^\s`]*)/;
const RULE_PATTERN = /^ {0,3}([-*_])(?: *\1){2,} *$/;
const HEADING_PATTERN = /^ {0,3}(#{1,6})(?: +(.*?))?(?: +#+)? *$/;
const QUOTE_PATTERN = /^ {0,3}> ?/;
const ITEM_PATTERN = /^( *)([-*+]|(\d{1,9})[.)])( +|$)(?:\[([ xX])\](?: +|$))?/;

function isBlank(line: string): boolean {
  return line.trim().length === 0;
}

/** Whether a line starts a block other than a paragraph, which ends a paragraph before it. */
function startsBlock(line: string): boolean {
  return (
    FENCE_PATTERN.test(line) ||
    RULE_PATTERN.test(line) ||
    HEADING_PATTERN.test(line) ||
    QUOTE_PATTERN.test(line) ||
    ITEM_PATTERN.test(line)
  );
}

function indentOf(line: string): number {
  return line.length - line.trimStart().length;
}

export function parseMarkdown(text: string): Block[] {
  return parseBlocks(text.replace(/\r\n?/g, "\n").split("\n"));
}

function parseBlocks(lines: string[]): Block[] {
  const blocks: Block[] = [];
  let index = 0;
  while (index < lines.length) {
    const line = lines[index];
    if (isBlank(line)) {
      index += 1;
      continue;
    }

    const fence = FENCE_PATTERN.exec(line);
    if (fence) {
      const body: string[] = [];
      index += 1;
      while (index < lines.length && !lines[index].trimStart().startsWith(fence[1])) {
        const closing = closingFenceAt(lines[index], fence[1]);
        if (closing >= 0) {
          body.push(lines[index].slice(0, closing));
          break;
        }
        body.push(lines[index]);
        index += 1;
      }
      index += 1;
      blocks.push({ type: "code", language: fence[2], text: body.join("\n") });
      continue;
    }

    if (RULE_PATTERN.test(line)) {
      blocks.push({ type: "rule" });
      index += 1;
      continue;
    }

    const heading = HEADING_PATTERN.exec(line);
    if (heading) {
      blocks.push({ type: "heading", level: heading[1].length, inlines: parseInline(heading[2] ?? "") });
      index += 1;
      continue;
    }

    if (QUOTE_PATTERN.test(line)) {
      const body: string[] = [];
      while (index < lines.length && QUOTE_PATTERN.test(lines[index])) {
        body.push(lines[index].replace(QUOTE_PATTERN, ""));
        index += 1;
      }
      blocks.push({ type: "quote", blocks: parseBlocks(body) });
      continue;
    }

    const item = ITEM_PATTERN.exec(line);
    if (item) {
      index = parseList(lines, index, blocks);
      continue;
    }

    const body: string[] = [];
    while (index < lines.length && !isBlank(lines[index]) && (body.length === 0 || !startsBlock(lines[index]))) {
      body.push(lines[index].trim());
      index += 1;
    }
    blocks.push({ type: "paragraph", inlines: parseInline(body.join("\n")) });
  }
  return blocks;
}

/** Parses the list that starts at `start` into `blocks`; returns the index after it. */
function parseList(lines: string[], start: number, blocks: Block[]): number {
  const first = ITEM_PATTERN.exec(lines[start]);
  if (!first) {
    return start + 1;
  }
  const indent = first[1].length;
  const ordered = first[3] !== undefined;
  const list: Block = { type: "list", ordered, start: ordered ? Number(first[3]) : 1, items: [] };
  let index = start;
  while (index < lines.length) {
    const item = ITEM_PATTERN.exec(lines[index]);
    if (!item || item[1].length !== indent || (item[3] !== undefined) !== ordered) {
      break;
    }
    // Lines indented past the marker belong to the item: its wrapped text and nested lists.
    const contentIndent = item[1].length + item[2].length + item[4].length;
    const body = [lines[index].slice(item[0].length)];
    index += 1;
    while (index < lines.length) {
      const next = lines[index];
      if (isBlank(next)) {
        // A blank line ends the item unless the text after it is indented into the item.
        const after = lines.slice(index + 1).find((candidate) => !isBlank(candidate));
        if (after === undefined || indentOf(after) <= indent) {
          break;
        }
        body.push("");
        index += 1;
        continue;
      }
      if (indentOf(next) <= indent) {
        // Text that is not a new block continues the item's paragraph.
        if (startsBlock(next)) {
          break;
        }
        body.push(next.trim());
      } else {
        body.push(next.slice(Math.min(indentOf(next), contentIndent)));
      }
      index += 1;
    }
    const checked = item[5] === undefined ? null : item[5] !== " ";
    list.items.push({ checked, blocks: parseBlocks(body) });
  }
  blocks.push(list);
  return index;
}

type InlineRule = {
  pattern: RegExp;
  build(match: RegExpExecArray): Inline;
};

const INLINE_RULES: InlineRule[] = [
  { pattern: /(`+)(?!`)([^\n]*?[^`\n]|[^`\n])\1(?!`)/g, build: (match) => ({ type: "code", text: match[2] }) },
  {
    pattern: /\[([^\]\n]+)\]\(([^()\s]+)\)/g,
    build: (match) => ({ type: "link", href: match[2], children: parseInline(match[1]) }),
  },
  {
    pattern: /https?:\/\/[^\s<>()]+[^\s<>().,;:!?'"]/g,
    build: (match) => ({ type: "link", href: match[0], children: [{ type: "text", text: match[0] }] }),
  },
  {
    pattern: /(\*\*|__)(?=\S)([\s\S]*?\S)\1/g,
    build: (match) => ({ type: "strong", children: parseInline(match[2]) }),
  },
  {
    pattern: /~~(?=\S)([\s\S]*?\S)~~/g,
    build: (match) => ({ type: "strike", children: parseInline(match[1]) }),
  },
  {
    pattern: /(?<![*_\w])([*_])(?=[^\s*_])([^*_\n]*?[^\s*_])\1(?![*_\w])/g,
    build: (match) => ({ type: "em", children: parseInline(match[2]) }),
  },
];

function pushText(inlines: Inline[], text: string) {
  const parts = text.split("\n");
  parts.forEach((part, index) => {
    if (index > 0) {
      inlines.push({ type: "break" });
    }
    if (part) {
      inlines.push({ type: "text", text: part });
    }
  });
}

export function parseInline(text: string): Inline[] {
  const inlines: Inline[] = [];
  // Quote marks first: their labels are the user's words and are never read as Markdown.
  let last = 0;
  for (const mark of findMarks(text)) {
    inlines.push(...parseStyled(text.slice(last, mark.start)));
    inlines.push({ type: "citation", id: mark.id, label: mark.label });
    last = mark.end;
  }
  inlines.push(...parseStyled(text.slice(last)));
  return inlines;
}

/** Inline styles in text without quote marks: the earliest match wins, the rule order breaks ties. */
function parseStyled(text: string): Inline[] {
  const inlines: Inline[] = [];
  let position = 0;
  while (position < text.length) {
    let best: { match: RegExpExecArray; rule: InlineRule } | null = null;
    for (const rule of INLINE_RULES) {
      rule.pattern.lastIndex = position;
      const match = rule.pattern.exec(text);
      if (match && (!best || match.index < best.match.index)) {
        best = { match, rule };
      }
    }
    if (!best) {
      break;
    }
    pushText(inlines, text.slice(position, best.match.index));
    inlines.push(best.rule.build(best.match));
    position = best.match.index + best.match[0].length;
  }
  pushText(inlines, text.slice(position));
  return inlines;
}
