// Markdown list editing on plain text. Every function takes the text and the selection and returns
// the new text and selection, or null when it has nothing to do, so the caller lets the key through.

export type Edit = { text: string; start: number; end: number };

type Item = {
  indent: number;
  ordered: boolean;
  number: number;
  /** `.` or `)` for ordered items, `-`, `*` or `+` for bullets. */
  delimiter: string;
  /** The spaces between the marker and the content. */
  gap: string;
  checkbox: boolean;
  /** Where the number starts and ends in the line; equal for bullets. */
  numberStart: number;
  numberEnd: number;
  /** Where the content starts in the line, after the marker, the gap and a checkbox. */
  contentStart: number;
};

const ITEM_PATTERN = /^( *)(?:(\d{1,9})([.)])|([-*+]))( +)(\[[ xX]\] +)?/;

function parseItem(line: string): Item | null {
  const match = ITEM_PATTERN.exec(line);
  if (!match) {
    return null;
  }
  const indent = match[1].length;
  const ordered = match[2] !== undefined;
  return {
    indent,
    ordered,
    number: ordered ? Number(match[2]) : 0,
    delimiter: ordered ? match[3] : match[4],
    gap: match[5],
    checkbox: match[6] !== undefined,
    numberStart: indent,
    numberEnd: ordered ? indent + match[2].length : indent,
    contentStart: match[0].length,
  };
}

function lineStart(text: string, position: number): number {
  return text.lastIndexOf("\n", position - 1) + 1;
}

function lineEnd(text: string, position: number): number {
  const end = text.indexOf("\n", position);
  return end === -1 ? text.length : end;
}

/**
 * Where a position lands after `[from, to)` is replaced by `length` characters. A position inside
 * the replaced range moves to the end of the replacement.
 */
function mapPosition(position: number, from: number, to: number, length: number): number {
  if (position <= from) {
    return position;
  }
  if (position >= to) {
    return position + length - (to - from);
  }
  return from + length;
}

/**
 * Renumbers ordered lists: within a run of items at one indent, each number follows the one before.
 * The first item of a run keeps its number, so a list may start at any number. A blank line, or a
 * line that is not an item and not indented under one, ends the run.
 */
export function renumber(text: string, start: number, end: number): Edit {
  const lines = text.split("\n");
  const runs: { indent: number; ordered: boolean; next: number }[] = [];
  let offset = 0;
  let selectionStart = start;
  let selectionEnd = end;

  for (let index = 0; index < lines.length; index += 1) {
    const line = lines[index];
    const item = parseItem(line);
    if (!item) {
      const indent = line.length - line.trimStart().length;
      if (line.trim() === "") {
        runs.length = 0;
      } else {
        while (runs.length > 0 && runs[runs.length - 1].indent >= indent) {
          runs.pop();
        }
      }
      offset += line.length + 1;
      continue;
    }

    while (runs.length > 0 && runs[runs.length - 1].indent > item.indent) {
      runs.pop();
    }
    const run = runs[runs.length - 1];
    if (run && run.indent === item.indent && run.ordered === item.ordered) {
      if (item.ordered && item.number !== run.next) {
        const replacement = String(run.next);
        const from = offset + item.numberStart;
        const to = offset + item.numberEnd;
        lines[index] = line.slice(0, item.numberStart) + replacement + line.slice(item.numberEnd);
        selectionStart = mapPosition(selectionStart, from, to, replacement.length);
        selectionEnd = mapPosition(selectionEnd, from, to, replacement.length);
      }
      run.next += 1;
    } else {
      if (run && run.indent === item.indent) {
        runs.pop();
      }
      runs.push({ indent: item.indent, ordered: item.ordered, next: item.number + 1 });
    }
    offset += lines[index].length + 1;
  }

  return { text: lines.join("\n"), start: selectionStart, end: selectionEnd };
}

/**
 * A new line in a list item. With content after the marker, it starts the next item; on an empty
 * item, it ends the list by clearing the marker. Null when the caret is not past a list marker.
 */
export function continueList(text: string, caret: number): Edit | null {
  const start = lineStart(text, caret);
  const end = lineEnd(text, caret);
  const line = text.slice(start, end);
  const item = parseItem(line);
  if (!item || caret - start < item.contentStart) {
    return null;
  }

  if (line.slice(item.contentStart).trim() === "") {
    const next = text.slice(0, start) + text.slice(end);
    return renumber(next, start, start);
  }

  const marker =
    " ".repeat(item.indent) +
    (item.ordered ? `${item.number + 1}${item.delimiter}` : item.delimiter) +
    item.gap +
    (item.checkbox ? "[ ] " : "");
  const rest = text.slice(caret, end).replace(/^ +/, "");
  const next = `${text.slice(0, caret).replace(/ +$/, "")}\n${marker}${rest}${text.slice(end)}`;
  const trimmed = caret - text.slice(0, caret).replace(/ +$/, "").length;
  const position = caret - trimmed + 1 + marker.length;
  return renumber(next, position, position);
}

/** The nearest item above `lineIndex` with an indent of at most `indent`. */
function itemAbove(lines: string[], lineIndex: number, indent: number): Item | null {
  for (let index = lineIndex - 1; index >= 0; index -= 1) {
    if (lines[index].trim() === "") {
      return null;
    }
    const item = parseItem(lines[index]);
    if (item && item.indent <= indent) {
      return item;
    }
  }
  return null;
}

/**
 * Tab and Shift+Tab on list items: every item the selection touches moves one level in or out.
 * One level in puts an item under the content of the item above it, as Markdown nests lists.
 * Null when no item can move.
 */
export function indentList(text: string, start: number, end: number, outdent: boolean): Edit | null {
  const lines = text.split("\n");
  const firstLine = text.slice(0, start).split("\n").length - 1;
  const lastLine = text.slice(0, end).split("\n").length - 1;
  let offset = lines.slice(0, firstLine).reduce((sum, line) => sum + line.length + 1, 0);
  let selectionStart = start;
  let selectionEnd = end;
  let changed = false;

  for (let index = firstLine; index <= lastLine; index += 1) {
    const line = lines[index];
    const item = parseItem(line);
    let indent: number | null = null;
    if (item && outdent && item.indent > 0) {
      indent = itemAbove(lines, index, item.indent - 1)?.indent ?? 0;
    } else if (item && !outdent) {
      const sibling = itemAbove(lines, index, item.indent);
      indent = sibling && sibling.indent === item.indent ? sibling.contentStart : null;
    }
    if (item && indent !== null && indent !== item.indent) {
      // The indent is replaced; so is the number, since a nested ordered list starts from one.
      const replacedEnd = !outdent && item.ordered ? item.numberEnd : item.indent;
      const prefix = " ".repeat(indent) + (!outdent && item.ordered ? "1" : "");
      selectionStart = mapPosition(selectionStart, offset, offset + replacedEnd, prefix.length);
      selectionEnd = mapPosition(selectionEnd, offset, offset + replacedEnd, prefix.length);
      lines[index] = prefix + line.slice(replacedEnd);
      changed = true;
    }
    offset += lines[index].length + 1;
  }

  return changed ? renumber(lines.join("\n"), selectionStart, selectionEnd) : null;
}
