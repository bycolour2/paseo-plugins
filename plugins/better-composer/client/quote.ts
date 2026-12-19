import type { PluginAttachmentItem } from "@getpaseo/plugin";

/**
 * A quote lives in the prompt as a mark, `❝label❞`, and in an attachment that carries the full
 * quote and the comment for the agent. The label is the comment, or the start of the quote when
 * there is no comment. Each mark also holds the quote's id, written in zero-width characters so the
 * user never sees it: it ties the mark to its attachment and to the record the daemon keeps.
 */
export const MARK_OPEN = "❝";
export const MARK_CLOSE = "❞";

const ZERO = "​";
const ONE = "‌";
const END = "‍";

/** `❝`, the id in zero-width binary, the end marker, the label, `❞`. */
const MARK_PATTERN = /❝([​‌]+)‍([^❞\n]*)❞/g;

const ID_BITS = 32;
const LABEL_LENGTH = 32;
const TITLE_LENGTH = 48;
const ITEM_PREFIX = "quote-";

export type Mark = { id: string; label: string; start: number; end: number };

function flatten(text: string): string {
  return text.replace(/\s+/g, " ").trim();
}

function truncate(text: string, length: number): string {
  return text.length > length ? `${text.slice(0, length - 1)}…` : text;
}

/** A new quote id: eight hex digits. */
export function newQuoteId(): string {
  return Math.floor(Math.random() * 2 ** ID_BITS)
    .toString(16)
    .padStart(8, "0");
}

function encodeId(id: string): string {
  return parseInt(id, 16)
    .toString(2)
    .padStart(ID_BITS, "0")
    .split("")
    .map((bit) => (bit === "1" ? ONE : ZERO))
    .join("");
}

function decodeId(code: string): string | null {
  if (code.length !== ID_BITS) {
    return null;
  }
  const bits = code
    .split("")
    .map((char) => (char === ONE ? "1" : "0"))
    .join("");
  return parseInt(bits, 2).toString(16).padStart(8, "0");
}

export function findMarks(text: string): Mark[] {
  return Array.from(text.matchAll(MARK_PATTERN)).flatMap((match) => {
    const id = decodeId(match[1]);
    const start = match.index ?? 0;
    return id ? [{ id, label: match[2], start, end: start + match[0].length }] : [];
  });
}

export function hasMarks(text: string): boolean {
  return text.includes(MARK_OPEN) && findMarks(text).length > 0;
}

export function markIds(text: string): Set<string> {
  return new Set(findMarks(text).map((mark) => mark.id));
}

export function itemId(quoteId: string): string {
  return `${ITEM_PREFIX}${quoteId}`;
}

/** The quote id of an attachment item, or null for an item of another shape. */
export function quoteIdOfItem(id: string): string | null {
  return /^quote-([0-9a-f]{8})$/.exec(id)?.[1] ?? null;
}

export function markLabel(quote: string, comment: string): string {
  const text = flatten(comment) || flatten(quote);
  return truncate(text.replace(/[❝❞​‌‍]/g, ""), LABEL_LENGTH);
}

export function createMark(id: string, quote: string, comment: string): string {
  return `${MARK_OPEN}${encodeId(id)}${END}${markLabel(quote, comment)}${MARK_CLOSE}`;
}

const COMMENT_PREFIX = "Comment: ";

export function blockquote(text: string): string {
  return text
    .trim()
    .split("\n")
    .map((line) => (line.trim() ? `> ${line}` : ">"))
    .join("\n");
}

/**
 * The text the agent receives for one quote. Paseo appends it right after the prompt, so it starts
 * with a blank line and says which mark in the prompt it belongs to.
 */
export function formatQuote(quote: string, comment: string): string {
  const mark = `${MARK_OPEN}${markLabel(quote, comment)}${MARK_CLOSE}`;
  const body = `\n\nQuoted from your earlier reply, marked ${mark} in the prompt:\n${blockquote(quote)}`;
  return comment.trim() ? `${body}\n\n${COMMENT_PREFIX}${comment.trim()}` : body;
}

/** Reads the quote and the comment back from an attachment text written by `formatQuote`. */
export function parseQuote(text: string): { quote: string; comment: string } {
  const lines = text.trim().split("\n").slice(1);
  const quoteLines: string[] = [];
  let index = 0;
  for (; index < lines.length && lines[index].startsWith(">"); index += 1) {
    quoteLines.push(lines[index].replace(/^> ?/, ""));
  }
  const rest = lines.slice(index).join("\n").trim();
  const comment = rest.startsWith(COMMENT_PREFIX) ? rest.slice(COMMENT_PREFIX.length) : "";
  return { quote: quoteLines.join("\n"), comment };
}

export function createQuoteItem(id: string, quote: string, comment: string): PluginAttachmentItem {
  return {
    id: itemId(id),
    // Paseo's pill shows the source title and this identifier; the mark sign lets the plugin
    // recognize and hide the pill in the composer.
    identifier: MARK_OPEN,
    title: truncate(flatten(quote), TITLE_LENGTH),
    url: `paseo-quote://quote/${id}`,
    text: formatQuote(quote, comment),
    resourceType: "quote",
  };
}
