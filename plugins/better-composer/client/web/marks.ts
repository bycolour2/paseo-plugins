import type { PluginTheme } from "@getpaseo/plugin";
import { fencedLines, highlightMarkdown, type Highlight, type HighlightKind } from "../markdown/highlight";
import { findMarks, MARK_OPEN, type Mark } from "../quote";
import { reportError } from "../report";
import { dom, fontFamilyOf, rectContains, SHOW_TEXT, type DomElement, type DomEvent, type Rect } from "./dom";
import { chipAround, hideQuoteChip, quoteLabels, reopenWrappers, showAllQuoteChips } from "./quote-chips";

// Draws quote marks in the composer as chips and makes each one act as a single character, and
// draws the Markdown of the prompt in colour. The composer input is a plain <textarea>, so a
// mirror layer sits behind it: the same text, with a chip under each mark. Without Markdown the
// layer's text is transparent and the textarea's shows; with it, the other way round. The textarea
// keeps the caret, the selection and Paseo's own shortcuts either way.

// Paseo's own markers, not a public API.
const INPUT_SELECTOR = "textarea[data-composer-input]";
const ATTACHMENT_PILL_SELECTOR = '[data-testid="composer-plugin-resource-attachment-pill"]';
const ATTACHMENT_TRAY_SELECTOR = '[data-testid="composer-attachment-tray"]';

// Text metrics the mirror copies from the textarea so both lay out the same lines.
const MIRRORED_PROPERTIES = [
  "font",
  "fontVariantLigatures",
  "fontFeatureSettings",
  "lineHeight",
  "letterSpacing",
  "wordSpacing",
  "textTransform",
  "textIndent",
  "tabSize",
  "whiteSpace",
  "overflowWrap",
  "wordBreak",
  "paddingTop",
  "paddingRight",
  "paddingBottom",
  "paddingLeft",
  "borderTopWidth",
  "borderRightWidth",
  "borderBottomWidth",
  "borderLeftWidth",
  "boxSizing",
  "direction",
];

export type MarkActivation = { id: string; anchor: Rect; fontFamily: string };

/** How the composer draws Markdown, from the plugin's settings. */
export type MarkdownMode = { mode: "preview" | "highlight" | "off"; faintSyntax: boolean };

export type InlineMarksOptions = {
  getTheme(): PluginTheme | null;
  getMarkdown(): MarkdownMode;
  /** The text of a composer changed. */
  onTextChange(): void;
  /** Replace `[start, end)` of the focused composer's prompt and put the caret at `caret`. */
  replaceText(start: number, end: number, replacement: string, caret: number): void;
  /** The user clicked a mark. */
  onActivate(activation: MarkActivation): void;
};

type Mirror = {
  layer: DomElement;
  content: DomElement;
  /** A hidden copy of the text that measures how tall each line is in the textarea. */
  measure: DomElement;
  key: string;
  text: string;
  /** Whether the Markdown is drawn, with the textarea's own text made transparent. */
  highlighting: boolean;
};

const HIGHLIGHT_ATTRIBUTE = "data-better-composer-highlight";

function escapeHtml(text: string): string {
  return text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

/** Colours of the layer, from the theme. */
export type Palette = {
  foreground: string;
  muted: string;
  accent: string;
  chip: string;
  codeBackground: string;
  rule: string;
};

function kindStyles(palette: Palette): Record<HighlightKind, string> {
  const { foreground, muted, codeBackground, rule } = palette;
  // A thin shadow in the text's own colour stands in for bold, which would widen the text.
  const strong = "text-shadow:0 0 0.6px currentColor";
  return {
    marker: `color:${muted}`,
    heading: `color:${foreground};${strong}`,
    bold: `color:${foreground};${strong}`,
    italic: `color:${foreground};font-style:italic`,
    strike: `color:${muted};text-decoration:line-through`,
    code: `background:${codeBackground};box-shadow:0 0 0 1px ${codeBackground};border-radius:3px`,
    // The whole line gets the background; see renderLayer.
    codeBlock: "",
    // The line takes the whole width; its characters are hidden behind it.
    rule:
      "display:inline-block;width:100%;vertical-align:top;color:transparent;" +
      `background:linear-gradient(to bottom, transparent calc(50% - 1px), ${rule} calc(50% - 1px), ` +
      `${rule} calc(50% + 1px), transparent calc(50% + 1px))`,
    quoteBar: `color:transparent;background:linear-gradient(to right, ${rule} 3px, transparent 3px)`,
    quote: `color:${muted}`,
    // List bullets and task text keep the text colour.
    list: "",
    checkbox: "",
    done: "text-decoration:line-through",
    link: `color:${foreground};text-decoration:underline;text-decoration-color:${muted}`,
    url: `color:${muted}`,
  };
}

function chipHtml(mark: Mark, text: string, background: string): string {
  // No padding or border: the chip must not change the width of the text it sits under.
  // The box shadow widens it visually instead.
  return (
    `<span data-mark-id="${mark.id}" style="background:${background};border-radius:4px;` +
    `box-shadow:0 0 0 2px ${background}">${escapeHtml(text.slice(mark.start, mark.end))}</span>`
  );
}

/** Lines shown as typed, and the selection in the text: `start` and `end` are offsets. */
export type ActiveLines = { from: number; to: number; start: number; end: number } | null;

// In a preview line the syntax characters are left out and the styles are the real ones: the line
// no longer has to match the textarea character for character.
const HIDDEN_IN_PREVIEW: HighlightKind[] = ["marker", "url"];
const PREVIEW_STYLES: Partial<Record<HighlightKind, string>> = {
  bold: "font-weight:700",
  // The size is set per level in renderLayer.
  heading: "font-weight:700",
};
// Heading sizes on preview lines, levels 1 to 6: a little larger only, as more would not fit the
// line's height. A long heading ends in an ellipsis.
const PREVIEW_HEADING_SIZES = [1.2, 1.12, 1.06, 1, 1, 1];
const HEADING_LEVEL = /^ {0,3}(#{1,6})/;
// Syntax characters on the caret's line outside the construct the caret is in: kept for their
// width, so the caret stays in place, but faint.
const FAINT_KINDS: HighlightKind[] = ["marker", "url"];

function checkboxHtml(at: number, raw: string, palette: Palette): string {
  // The box sits over the characters it replaces, which keep their width.
  const checked = raw !== "[ ]" ? " checked" : "";
  return (
    `<span data-checkbox-at="${at}" style="position:relative;color:transparent">${escapeHtml(raw)}` +
    `<input type="checkbox" tabindex="-1"${checked} style="position:absolute;left:50%;top:50%;` +
    `transform:translate(-50%,-50%);margin:0;width:0.95em;height:0.95em;accent-color:${palette.muted}"></span>`
  );
}

/**
 * The layer's HTML, one block per line: quote marks as chips and, when `highlights` is given, the
 * Markdown. Lines outside `active` are a preview without the syntax characters; `heights` holds
 * the height each line takes in the textarea, so a shorter preview line keeps the lines below in
 * place. Characters with the same highlights share one span.
 */
function renderLayer(
  text: string,
  marks: Mark[],
  highlights: Highlight[] | null,
  palette: Palette,
  active: ActiveLines,
  heights: number[] | null,
  markdown: MarkdownMode,
): string {
  const styles = highlights ? kindStyles(palette) : null;
  const kinds: HighlightKind[][] = Array.from({ length: text.length }, () => []);
  // Whether a syntax character is far from the caret, for the faint style.
  const faint: boolean[] = Array.from({ length: text.length }, () => false);
  for (const highlight of highlights ?? []) {
    const region = highlight.region;
    const away =
      markdown.faintSyntax &&
      active !== null &&
      region !== undefined &&
      FAINT_KINDS.includes(highlight.kind) &&
      (active.end < region.start || active.start > region.end);
    for (let index = highlight.start; index < highlight.end; index += 1) {
      kinds[index].push(highlight.kind);
      faint[index] = faint[index] || away;
    }
  }
  const fenced = highlights ? fencedLines(text) : [];
  const chips = new Map(marks.map((mark) => [mark.start, mark]));

  let html = "";
  let lineStart = 0;
  text.split("\n").forEach((line, lineIndex) => {
    const lineEnd = lineStart + line.length;
    const preview =
      styles !== null &&
      markdown.mode === "preview" &&
      (active === null || lineIndex < active.from || lineIndex > active.to);
    const onCaretLine = active !== null && lineIndex >= active.from && lineIndex <= active.to;
    let body = "";
    let position = lineStart;
    while (position < lineEnd) {
      const chip = chips.get(position);
      if (chip) {
        body += chipHtml(chip, text, palette.chip);
        position = chip.end;
        continue;
      }
      const keyOf = (index: number) => `${kinds[index].join(" ")}|${faint[index]}`;
      const key = keyOf(position);
      let runEnd = position + 1;
      while (runEnd < lineEnd && !chips.has(runEnd) && keyOf(runEnd) === key) {
        runEnd += 1;
      }
      const runKinds = kinds[position];
      const raw = text.slice(position, runEnd);
      const left = preview && runKinds.some((kind) => HIDDEN_IN_PREVIEW.includes(kind));
      if (left) {
        position = runEnd;
        continue;
      }
      // On a preview line each run says where its text starts, for a click to find the character.
      const at = preview ? ` data-at="${position}"` : "";
      if (styles && runKinds.includes("checkbox")) {
        body += checkboxHtml(position, raw, palette);
      } else if (styles && runKinds.length > 0) {
        const css = runKinds.map((kind) => (preview ? (PREVIEW_STYLES[kind] ?? styles[kind]) : styles[kind]));
        if (onCaretLine && faint[position]) {
          css.push(`color:color-mix(in srgb, ${palette.muted} 25%, transparent)`);
        }
        body += `<span${at} style="${css.join(";")}">${escapeHtml(raw)}</span>`;
      } else if (preview) {
        body += `<span${at}>${escapeHtml(raw)}</span>`;
      } else {
        body += escapeHtml(raw);
      }
      position = runEnd;
    }
    const css: string[] = [];
    if (fenced[lineIndex]) {
      css.push(`background:${palette.codeBackground}`);
    }
    if (preview && heights?.[lineIndex] !== undefined) {
      css.push(`height:${heights[lineIndex]}px`, "overflow:hidden");
      if (kinds[lineStart]?.includes("heading")) {
        const level = HEADING_LEVEL.exec(line)?.[1].length ?? 1;
        css.push(`font-size:${PREVIEW_HEADING_SIZES[level - 1]}em`, "white-space:nowrap", "text-overflow:ellipsis");
      }
    }
    const lineRange = preview ? ` data-line-start="${lineStart}" data-line-end="${lineEnd}"` : "";
    // An empty line needs a character to take up its height.
    html += `<div${lineRange} style="${css.join(";")}">${body || "​"}</div>`;
    lineStart = lineEnd + 1;
  });
  return html;
}

/** The height of each line of the text as the textarea lays it out, from a hidden copy. */
function measureLines(measure: DomElement, text: string): number[] {
  measure.innerHTML = text
    .split("\n")
    .map((line) => `<div>${escapeHtml(line) || "​"}</div>`)
    .join("");
  const lines = measure.querySelectorAll(":scope > div");
  // Fractional heights: `offsetHeight` rounds, and a line of 19.6px counted as 20px moves every
  // line below it down a little more.
  return Array.from(lines).map((line) => line.getBoundingClientRect().height);
}

type Glyph = { offset: number; rect: Rect };

/** Each visible character of a preview line, with its offset in the text and its box. */
function glyphsOf(line: DomElement): Glyph[] {
  const glyphs: Glyph[] = [];
  const range = dom.document.createRange();
  const walker = dom.document.createTreeWalker(line, SHOW_TEXT);
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    const run = node.parentElement?.closest("[data-at]");
    if (!run || !line.contains(run)) {
      continue;
    }
    const at = Number(run.getAttribute("data-at"));
    const length = node.textContent?.length ?? 0;
    for (let index = 0; index < length; index += 1) {
      range.setStart(node, index);
      range.setEnd(node, index + 1);
      const rect = range.getBoundingClientRect();
      if (rect.width > 0 || rect.height > 0) {
        glyphs.push({ offset: at + index, rect });
      }
    }
  }
  return glyphs;
}

/**
 * The offset in the text of the point on a preview line, as the user sees it: the textarea under
 * the layer still holds the raw line, so its own caret lands a few characters off. Null when the
 * point is not on a preview line.
 */
function previewOffsetAt(content: DomElement, x: number, y: number): number | null {
  const lines = content.querySelectorAll(":scope > div[data-line-start]");
  for (let index = 0; index < lines.length; index += 1) {
    const line = lines[index];
    const box = line.getBoundingClientRect();
    if (y < box.top || y >= box.bottom) {
      continue;
    }
    const lineEnd = Number(line.getAttribute("data-line-end"));
    const glyphs = glyphsOf(line);
    if (glyphs.length === 0) {
      return lineEnd;
    }
    // The wrapped row under the point, or the nearest one.
    const distance = (glyph: Glyph) =>
      y < glyph.rect.top ? glyph.rect.top - y : y >= glyph.rect.bottom ? y - glyph.rect.bottom : 0;
    const nearest = Math.min(...glyphs.map(distance));
    const row = glyphs.filter((glyph) => distance(glyph) === nearest);
    const last = row[row.length - 1];
    if (x < row[0].rect.left) {
      // Before the first character: after any syntax characters the preview hides there.
      return row[0].offset;
    }
    const hit = row.find((glyph) => x < glyph.rect.right);
    if (!hit) {
      // Past the end of the line's last row: after its closing syntax characters too.
      return last === glyphs[glyphs.length - 1] ? lineEnd : last.offset + 1;
    }
    return x < (hit.rect.left + hit.rect.right) / 2 ? hit.offset : hit.offset + 1;
  }
  return null;
}

function createMirror(input: DomElement): Mirror {
  const layer = dom.document.createElement("div");
  layer.setAttribute("data-better-composer", "mark-layer");
  layer.setAttribute("aria-hidden", "true");
  Object.assign(layer.style, {
    position: "absolute",
    overflow: "hidden",
    pointerEvents: "none",
    color: "transparent",
    zIndex: "0",
  });
  const content = dom.document.createElement("div");
  layer.appendChild(content);
  const measure = dom.document.createElement("div");
  Object.assign(measure.style, { position: "absolute", left: "0", top: "0", visibility: "hidden" });
  layer.appendChild(measure);

  const parent = input.parentElement;
  if (parent) {
    if (dom.window.getComputedStyle(parent).position === "static") {
      parent.style.position = "relative";
    }
    parent.insertBefore(layer, input);
  }
  // Keep the textarea, and so its text and caret, above the layer.
  input.style.position = "relative";
  input.style.zIndex = "1";
  return { layer, content, measure, key: "", text: "", highlighting: false };
}

/**
 * Draws the Markdown from the layer instead of the textarea, or stops. The textarea keeps its caret
 * and selection; only its text turns transparent, and the layer's text shows through.
 */
function setHighlighting(input: DomElement, mirror: Mirror, on: boolean, palette: Palette) {
  mirror.highlighting = on;
  mirror.layer.style.color = on ? palette.foreground : "transparent";
  input.style.color = on ? "transparent" : "";
  input.style.caretColor = on ? palette.foreground : "";
  if (on) {
    input.setAttribute(HIGHLIGHT_ATTRIBUTE, "");
  } else {
    input.removeAttribute(HIGHLIGHT_ATTRIBUTE);
  }
}

/** The lines the caret or the selection is on, or null when the textarea is not focused. */
function activeLines(input: DomElement): ActiveLines {
  if (dom.document.activeElement !== input) {
    return null;
  }
  const lineOf = (offset: number) => input.value.slice(0, offset).split("\n").length - 1;
  const start = input.selectionStart ?? 0;
  const end = input.selectionEnd ?? start;
  return { from: lineOf(start), to: lineOf(end), start, end };
}

/** Redraws the mirror when anything it depends on changed. Returns whether the text changed. */
function syncMirror(input: DomElement, mirror: Mirror, palette: Palette, markdown: MarkdownMode): boolean {
  const active = activeLines(input);
  const computed = dom.window.getComputedStyle(input);
  const key = [
    input.value,
    input.clientWidth,
    input.clientHeight,
    input.offsetLeft,
    input.offsetTop,
    input.scrollTop,
    computed.font,
    JSON.stringify(palette),
    JSON.stringify(active),
    JSON.stringify(markdown),
  ].join("|");
  if (key === mirror.key) {
    return false;
  }
  const textChanged = mirror.text !== input.value;
  mirror.key = key;
  mirror.text = input.value;

  for (const property of MIRRORED_PROPERTIES) {
    mirror.content.style[property] = computed[property];
    mirror.measure.style[property] = computed[property];
  }
  Object.assign(mirror.layer.style, {
    left: `${input.offsetLeft}px`,
    top: `${input.offsetTop}px`,
    width: `${input.clientWidth}px`,
    height: `${input.clientHeight}px`,
  });
  Object.assign(mirror.content.style, {
    width: `${input.clientWidth}px`,
    transform: `translateY(${-input.scrollTop}px)`,
  });
  mirror.measure.style.width = `${input.clientWidth}px`;

  const text = input.value;
  const marks = text.includes(MARK_OPEN) ? findMarks(text) : [];
  const highlights = markdown.mode === "off" ? [] : highlightMarkdown(text, marks);
  const highlighting = highlights.length > 0;
  if (highlighting !== mirror.highlighting) {
    setHighlighting(input, mirror, highlighting, palette);
  } else if (highlighting) {
    // The theme may have changed.
    mirror.layer.style.color = palette.foreground;
    input.style.caretColor = palette.foreground;
  }
  if (marks.length === 0 && !highlighting) {
    mirror.content.innerHTML = "";
    return textChanged;
  }
  // Preview lines keep the height their text takes in the textarea.
  const heights = highlighting && markdown.mode === "preview" ? measureLines(mirror.measure, text) : null;
  mirror.content.innerHTML = renderLayer(
    text,
    marks,
    highlighting ? highlights : null,
    palette,
    active,
    heights,
    markdown,
  );
  return textChanged;
}

/** Hides Paseo's attachment chips for quotes: the marks in the text stand in for them. */
function hideQuotePills() {
  // The composer itself is never hidden, only what holds its attachments.
  const isStop = (element: DomElement) =>
    element === dom.document.body || element.querySelector(INPUT_SELECTOR) !== null;
  reopenWrappers(dom.document);
  const chips = new Set<DomElement>();
  const pills = dom.document.querySelectorAll(ATTACHMENT_PILL_SELECTOR);
  for (let index = 0; index < pills.length; index += 1) {
    if (pills[index].textContent?.includes(MARK_OPEN)) {
      chips.add(pills[index]);
    }
  }
  // Paseo 0.22 takes the test id off chips it keeps only for measuring, behind the "N attachments"
  // summary; they are found by their label. A draft chip has a body and a remove button.
  const trays = dom.document.querySelectorAll(ATTACHMENT_TRAY_SELECTOR);
  for (let index = 0; index < trays.length; index += 1) {
    for (const label of quoteLabels(trays[index])) {
      const chip = chipAround(label, 2);
      if (chip) {
        chips.add(chip);
      }
    }
  }
  for (const chip of chips) {
    if (!isStop(chip)) {
      hideQuoteChip(chip, isStop);
    }
  }
}

function isComposerInput(target: unknown): target is DomElement {
  const element = target as DomElement | null;
  return Boolean(element && element.tagName === "TEXTAREA" && element.getAttribute("data-composer-input") !== null);
}

/** A range the caret treats as one character: a quote mark, or a `---` rule. */
type Atom = { start: number; end: number };

function atomsOf(text: string): Atom[] {
  const marks = text.includes(MARK_OPEN) ? findMarks(text) : [];
  const rules = highlightMarkdown(text, marks).filter((highlight) => highlight.kind === "rule");
  return [...marks, ...rules].sort((a, b) => a.start - b.start);
}

export function installInlineMarks(options: InlineMarksOptions): () => void {
  const { document, window } = dom;
  const mirrors = new Map<DomElement, Mirror>();
  let frame: number | null = null;

  // The selection of a highlighted textarea: see-through, so the layer's text stays readable.
  const selectionStyle = document.createElement("style");
  document.head.appendChild(selectionStyle);

  function palette(): Palette {
    const colors = options.getTheme()?.colors;
    const accent = colors?.accent ?? "#3b82f6";
    return {
      foreground: colors?.foreground ?? "inherit",
      muted: colors?.foregroundMuted ?? "gray",
      accent,
      chip: `color-mix(in srgb, ${accent} 28%, transparent)`,
      codeBackground: `color-mix(in srgb, ${colors?.foreground ?? "gray"} 12%, transparent)`,
      rule: colors?.foregroundMuted ?? "rgba(127, 127, 127, 0.8)",
    };
  }

  function draw() {
    const colors = palette();
    const selection = `textarea[${HIGHLIGHT_ATTRIBUTE}]::selection { color: transparent; background: color-mix(in srgb, ${colors.accent} 30%, transparent); }`;
    if (selectionStyle.textContent !== selection) {
      selectionStyle.textContent = selection;
    }
    let textChanged = false;
    const markdown = options.getMarkdown();
    const inputs = document.querySelectorAll(INPUT_SELECTOR);
    const seen = new Set<DomElement>();
    for (let index = 0; index < inputs.length; index += 1) {
      const input = inputs[index];
      seen.add(input);
      let mirror = mirrors.get(input);
      if (!mirror) {
        mirror = createMirror(input);
        mirrors.set(input, mirror);
      }
      textChanged = syncMirror(input, mirror, colors, markdown) || textChanged;
    }
    for (const [input, mirror] of mirrors) {
      if (!seen.has(input) || !input.isConnected) {
        setHighlighting(input, mirror, false, colors);
        mirror.layer.remove();
        mirrors.delete(input);
      }
    }
    hideQuotePills();
    if (textChanged) {
      options.onTextChange();
    }
  }

  /** Draws every frame; an error is reported and the next frame tries again. */
  function tick() {
    try {
      draw();
    } catch (error) {
      reportError("composer layer", error);
    }
    frame = window.requestAnimationFrame(tick);
  }

  /** The atom that holds the caret strictly inside, or touches it from the given side. */
  function markAt(marks: Atom[], caret: number, side: "before" | "after" | "inside"): Atom | undefined {
    return marks.find((mark) => {
      if (side === "before") {
        return caret > mark.start && caret <= mark.end;
      }
      if (side === "after") {
        return caret >= mark.start && caret < mark.end;
      }
      return caret > mark.start && caret < mark.end;
    });
  }

  function onKeyDown(event: DomEvent) {
    const input = event.target;
    if (!isComposerInput(input) || event.isComposing || event.altKey || event.ctrlKey || event.metaKey) {
      return;
    }
    const start = input.selectionStart ?? 0;
    const end = input.selectionEnd ?? 0;
    const marks = atomsOf(input.value);
    if (marks.length === 0) {
      return;
    }

    if (event.key === "Backspace" || event.key === "Delete") {
      let from = start;
      let to = end;
      if (start === end) {
        const mark = markAt(marks, start, event.key === "Backspace" ? "before" : "after");
        if (!mark) {
          return;
        }
        from = mark.start;
        to = mark.end;
      } else {
        // A selection that cuts into a mark takes the whole mark with it.
        for (const mark of marks) {
          if (mark.start < to && mark.end > from) {
            from = Math.min(from, mark.start);
            to = Math.max(to, mark.end);
          }
        }
        if (from === start && to === end) {
          return;
        }
      }
      event.preventDefault();
      event.stopPropagation();
      options.replaceText(from, to, "", from);
      return;
    }

    if ((event.key === "ArrowLeft" || event.key === "ArrowRight") && start === end) {
      const mark = markAt(marks, start, event.key === "ArrowLeft" ? "before" : "after");
      if (!mark) {
        return;
      }
      event.preventDefault();
      event.stopPropagation();
      const caret = event.key === "ArrowLeft" ? mark.start : mark.end;
      if (event.shiftKey) {
        const anchor = event.key === "ArrowLeft" ? end : start;
        input.setSelectionRange(Math.min(anchor, caret), Math.max(anchor, caret));
      } else {
        input.setSelectionRange(caret, caret);
      }
    }
  }

  // Where a press on a preview line puts the caret, found before the line turns back to raw text.
  let pressedOffset: number | null = null;

  function onPointerDown(event: DomEvent) {
    pressedOffset = null;
    const input = event.target;
    if (!isComposerInput(input) || event.button !== 0 || event.shiftKey) {
      return;
    }
    const mirror = mirrors.get(input);
    if (mirror?.highlighting) {
      pressedOffset = previewOffsetAt(mirror.content, event.clientX ?? -1, event.clientY ?? -1);
    }
  }

  /**
   * A click on a chip opens its editor, a click on a preview line puts the caret at the character
   * the user saw there, and a caret left inside a mark moves to its end.
   */
  function onPointerUp(event: DomEvent) {
    const input = event.target;
    const pressed = pressedOffset;
    pressedOffset = null;
    if (!isComposerInput(input)) {
      return;
    }
    const mirror = mirrors.get(input);
    const x = event.clientX ?? -1;
    const y = event.clientY ?? -1;
    window.setTimeout(() => {
      const boxes = mirror?.content.querySelectorAll("[data-checkbox-at]");
      for (let index = 0; boxes && index < boxes.length; index += 1) {
        if (rectContains(boxes[index].getBoundingClientRect(), x, y)) {
          const at = Number(boxes[index].getAttribute("data-checkbox-at"));
          const next = input.value.slice(at, at + 3) === "[ ]" ? "[x]" : "[ ]";
          options.replaceText(at, at + 3, next, input.selectionStart ?? at + 3);
          return;
        }
      }
      const chips = mirror?.content.querySelectorAll("[data-mark-id]");
      for (let index = 0; chips && index < chips.length; index += 1) {
        const chip = chips[index];
        const rects = chip.getClientRects();
        for (let line = 0; line < rects.length; line += 1) {
          if (rectContains(rects[line], x, y)) {
            options.onActivate({
              id: chip.getAttribute("data-mark-id") ?? "",
              anchor: chip.getBoundingClientRect(),
              fontFamily: fontFamilyOf(input),
            });
            return;
          }
        }
      }
      // A drag or a double click selects text: the selection stays as the textarea made it.
      if (pressed !== null && input.selectionStart === input.selectionEnd) {
        input.setSelectionRange(pressed, pressed);
      }
      const start = input.selectionStart ?? 0;
      if (start === input.selectionEnd) {
        const mark = markAt(atomsOf(input.value), start, "inside");
        if (mark) {
          input.setSelectionRange(mark.end, mark.end);
        }
      }
    }, 0);
  }

  document.addEventListener("keydown", onKeyDown, true);
  document.addEventListener("pointerdown", onPointerDown, true);
  document.addEventListener("pointerup", onPointerUp, true);
  frame = window.requestAnimationFrame(tick);

  return () => {
    document.removeEventListener("keydown", onKeyDown, true);
    document.removeEventListener("pointerdown", onPointerDown, true);
    document.removeEventListener("pointerup", onPointerUp, true);
    if (frame !== null) {
      window.cancelAnimationFrame(frame);
    }
    for (const [input, mirror] of mirrors) {
      setHighlighting(input, mirror, false, palette());
      mirror.layer.remove();
    }
    mirrors.clear();
    selectionStyle.remove();
    showAllQuoteChips();
  };
}
