// Markdown highlighting on plain text: which ranges of the prompt are a heading, bold text, code
// and so on. It only finds ranges; the composer layer decides how each kind looks. The highlight
// must never change the width of the text, so nothing here asks for another font size or weight.

export type HighlightKind =
  /** Syntax characters: `#`, `**`, backticks, link brackets, fences. */
  | "marker"
  | "heading"
  | "bold"
  | "italic"
  | "strike"
  | "code"
  | "codeBlock"
  | "rule"
  | "quoteBar"
  | "quote"
  | "list"
  | "checkbox"
  /** The text of a checked task. */
  | "done"
  | "link"
  | "url";

export type Highlight = {
  start: number;
  end: number;
  kind: HighlightKind;
  /**
   * For syntax characters and link URLs: the construct they belong to, such as the whole
   * `**bold**`. The composer shows them fully only while the caret is in that construct.
   */
  region?: { start: number; end: number };
};

const FENCE_PATTERN = /^ {0,3}(```|~~~)/;
const RULE_PATTERN = /^ {0,3}([-*_])(?: *\1){2,} *$/;
const HEADING_PATTERN = /^( {0,3})(#{1,6})( +|$)/;
const QUOTE_PATTERN = /^( {0,3})(>(?: ?>)*) ?/;
const LIST_PATTERN = /^( *)([-*+]|\d{1,9}[.)])( +)(?:(\[[ xX]\])( +|$))?/;

const CODE_SPAN_PATTERN = /(`+)(?!`)([^\n]*?[^`\n])\1(?!`)/g;
const LINK_PATTERN = /\[([^\]\n]+)\]\(([^()\s]+)\)/g;
const URL_PATTERN = /https?:\/\/[^\s<>()]+[^\s<>().,;:!?'"]/g;
const BOLD_PATTERN = /(\*\*|__)(?=\S)([^\n]*?\S)\1/g;
const ITALIC_PATTERN = /(?<![*_\w])([*_])(?=[^\s*_])([^*_\n]*?[^\s*_])\1(?![*_\w])/g;
const STRIKE_PATTERN = /~~(?=\S)([^\n]*?\S)~~/g;

/**
 * The highlights of a text, in paint order: a later range draws over an earlier one where they
 * overlap. `skip` holds ranges to leave alone, such as the quote marks.
 */
export function highlightMarkdown(text: string, skip: { start: number; end: number }[] = []): Highlight[] {
  const highlights: Highlight[] = [];
  const add = (start: number, end: number, kind: HighlightKind, region?: { start: number; end: number }) => {
    if (end > start) {
      highlights.push(region ? { start, end, kind, region } : { start, end, kind });
    }
  };
  // Characters no inline rule may claim: code, URLs inside links, skipped ranges.
  const taken = new Uint8Array(text.length);
  for (const range of skip) {
    taken.fill(1, range.start, range.end);
  }
  const isFree = (start: number, end: number) => {
    for (let index = start; index < end; index += 1) {
      if (taken[index]) {
        return false;
      }
    }
    return true;
  };

  /** Inline rules on `[start, end)` of the text, one line or the rest of it. */
  function inline(start: number, end: number) {
    const line = text.slice(start, end);
    const each = (pattern: RegExp, handle: (match: RegExpExecArray, at: number) => void) => {
      pattern.lastIndex = 0;
      for (let match = pattern.exec(line); match; match = pattern.exec(line)) {
        const at = start + match.index;
        if (isFree(at, at + match[0].length)) {
          handle(match, at);
        }
      }
    };

    each(CODE_SPAN_PATTERN, (match, at) => {
      const ticks = match[1].length;
      const endAt = at + match[0].length;
      add(at, at + ticks, "marker", { start: at, end: endAt });
      add(at + ticks, endAt - ticks, "code");
      add(endAt - ticks, endAt, "marker", { start: at, end: endAt });
      taken.fill(1, at, endAt);
    });
    each(LINK_PATTERN, (match, at) => {
      const textEnd = at + 1 + match[1].length;
      const endAt = at + match[0].length;
      add(at, at + 1, "marker", { start: at, end: endAt });
      add(at + 1, textEnd, "link");
      add(textEnd, textEnd + 2, "marker", { start: at, end: endAt });
      add(textEnd + 2, endAt - 1, "url", { start: at, end: endAt });
      add(endAt - 1, endAt, "marker", { start: at, end: endAt });
      taken.fill(1, textEnd, endAt);
    });
    each(URL_PATTERN, (match, at) => {
      add(at, at + match[0].length, "link");
      taken.fill(1, at, at + match[0].length);
    });
    each(BOLD_PATTERN, (match, at) => {
      const endAt = at + match[0].length;
      add(at, at + 2, "marker", { start: at, end: endAt });
      add(at + 2, endAt - 2, "bold");
      add(endAt - 2, endAt, "marker", { start: at, end: endAt });
    });
    each(ITALIC_PATTERN, (match, at) => {
      const endAt = at + match[0].length;
      // `**bold**` must not read as two italic runs around nothing.
      if (text[at - 1] === match[1] || text[endAt] === match[1]) {
        return;
      }
      add(at, at + 1, "marker", { start: at, end: endAt });
      add(at + 1, endAt - 1, "italic");
      add(endAt - 1, endAt, "marker", { start: at, end: endAt });
    });
    each(STRIKE_PATTERN, (match, at) => {
      const endAt = at + match[0].length;
      add(at, at + 2, "marker", { start: at, end: endAt });
      add(at + 2, endAt - 2, "strike");
      add(endAt - 2, endAt, "marker", { start: at, end: endAt });
    });
  }

  let fence: string | null = null;
  let lineStart = 0;
  while (lineStart <= text.length) {
    const newline = text.indexOf("\n", lineStart);
    const lineEnd = newline < 0 ? text.length : newline;
    const line = text.slice(lineStart, lineEnd);
    const opening = FENCE_PATTERN.exec(line);
    const closing = fence === null ? -1 : closingFenceAt(line, fence);

    if (opening) {
      add(lineStart, lineEnd, "codeBlock");
      add(lineStart, lineEnd, "marker", { start: lineStart, end: lineEnd });
      fence = fence === null ? opening[1] : null;
    } else if (closing >= 0) {
      add(lineStart, lineEnd, "codeBlock");
      add(lineStart + closing, lineEnd, "marker", { start: lineStart, end: lineEnd });
      fence = null;
    } else if (fence !== null) {
      add(lineStart, lineEnd, "codeBlock");
    } else if (RULE_PATTERN.test(line) && isFree(lineStart, lineEnd)) {
      add(lineStart, lineEnd, "rule");
    } else {
      let contentStart = lineStart;
      const heading = HEADING_PATTERN.exec(line);
      if (heading) {
        add(lineStart, lineEnd, "heading");
        // The spaces after the hashes too, so a preview without the marker starts at the text.
        const markerStart = lineStart + heading[1].length;
        const markerEnd = markerStart + heading[2].length + heading[3].length;
        add(markerStart, markerEnd, "marker", { start: lineStart, end: markerEnd });
        contentStart = lineStart + heading[0].length;
      } else {
        const quote = QUOTE_PATTERN.exec(line);
        if (quote) {
          add(lineStart, lineEnd, "quote");
          add(lineStart + quote[1].length, lineStart + quote[1].length + quote[2].length, "quoteBar");
          contentStart = lineStart + quote[0].length;
        }
        const item = LIST_PATTERN.exec(text.slice(contentStart, lineEnd));
        if (item) {
          const bulletStart = contentStart + item[1].length;
          add(bulletStart, bulletStart + item[2].length, "list");
          if (item[4]) {
            const boxStart = bulletStart + item[2].length + item[3].length;
            add(boxStart, boxStart + item[4].length, "checkbox");
            if (item[4] !== "[ ]") {
              add(contentStart + item[0].length, lineEnd, "done");
            }
          }
          contentStart += item[0].length;
        }
      }
      inline(contentStart, lineEnd);
    }
    if (newline < 0) {
      break;
    }
    lineStart = newline + 1;
  }
  return highlights;
}

/** For each line of the text, whether it belongs to a fenced code block, its fences included. */
export function fencedLines(text: string): boolean[] {
  let fence: string | null = null;
  return text.split("\n").map((line) => {
    const opening = FENCE_PATTERN.exec(line);
    if (opening) {
      fence = fence === null ? opening[1] : null;
      return true;
    }
    if (fence !== null && closingFenceAt(line, fence) >= 0) {
      fence = null;
      return true;
    }
    return fence !== null;
  });
}

/**
 * Where a fence written right after code on the same line (`const a = 1;```) starts, or -1.
 * Not CommonMark, but people type it that way and expect the block to end there.
 */
export function closingFenceAt(line: string, fence: string): number {
  const trimmed = line.trimEnd();
  if (!trimmed.endsWith(fence) || trimmed.trim().length <= fence.length) {
    return -1;
  }
  return trimmed.length - fence.length;
}
