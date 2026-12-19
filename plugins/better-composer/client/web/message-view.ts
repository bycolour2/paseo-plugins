import type { PluginTheme } from "@getpaseo/plugin";
import { Platform } from "react-native";
import type { QuoteRecord } from "../../shared/quote";
import { highlightMarkdown } from "../markdown/highlight";
import { parseMarkdown, type Block, type Inline } from "../markdown/parse";
import { findMarks, MARK_OPEN } from "../quote";
import { reportError } from "../report";
import { dom, SHOW_TEXT, type DomElement } from "./dom";
import { chipAround, hideQuoteChip, quoteLabels, reopenWrappers, showAllQuoteChips } from "./quote-chips";
import { revealQuote } from "./reveal";

// The user's sent messages, drawn as Markdown inside Paseo's own message bubble: headings, lists,
// rules, quotes, code and links, and each quote mark as a block with the quoted text in its context
// and the comment under it, as T3 Code shows citations. The message itself stays Paseo's, so turns,
// rewind and copy keep working: only its text element is hidden and drawn again next to it.
// Messages without Markdown or quotes are left alone. Web and desktop only.

// Paseo's own markers, not a public API. `dataSet: { messageText: "true" }` on the text.
const MESSAGE_TEXT_SELECTOR = '[data-testid="user-message"] [data-message-text="true"]';
const ACTION_ROW_SELECTOR = '[data-testid="user-message-trailing-row"]';
const VIEW_MARKER = "message-view";
const HIDDEN_MARKER = "data-better-composer-hidden";

// Heading sizes relative to the text, for apps whose theme has no font sizes.
const HEADING_SCALE = [1.4, 1.25, 1.12, 1, 1, 1];
const LINK_PROTOCOLS = /^(https?:|mailto:)/i;

export type MessageViewOptions = {
  getTheme(): PluginTheme | null;
  loadQuotes(ids: string[]): Promise<QuoteRecord[]>;
  openUrl(url: string): void;
  /** Tells the user something went wrong, for example that the quoted reply is not loaded. */
  notify(message: string): void;
};

type Rendered = { text: string; view: DomElement; version: number };

/** What the drawing needs: the message's own text style and the theme's colours. */
type Style = {
  text: string;
  /** CSS font sizes of headings 1 to 6. */
  headings: string[];
  foreground: string;
  muted: string;
  accent: string;
  subtle: string;
  line: string;
  surface: string;
  surfaceStrong: string;
};

function flatten(text: string): string {
  return text.replace(/\s+/g, " ");
}

function element(tag: string, cssText: string, text?: string): DomElement {
  const node = dom.document.createElement(tag);
  node.style.cssText = cssText;
  if (text !== undefined) {
    node.textContent = text;
  }
  return node;
}

/** Whether the message is drawn by the plugin: it has quotes or any Markdown. */
function needsView(text: string): boolean {
  return text.includes(MARK_OPEN) || highlightMarkdown(text).length > 0;
}

function hide(target: DomElement) {
  if (target.style.display !== "none") {
    target.style.display = "none";
    target.setAttribute(HIDDEN_MARKER, "");
  }
}

/**
 * The pill of a quote in Paseo before 0.22: the outermost element around its label that does not
 * hold the message text, as the pills sit next to the text.
 */
function legacyPillOf(label: DomElement, textElement: DomElement): DomElement | null {
  let pill: DomElement | null = null;
  let current: DomElement | null = label;
  while (current && current.parentElement && !current.parentElement.contains(textElement)) {
    pill = current;
    current = current.parentElement;
  }
  return pill;
}

/** Hides the message's attachment chips for quotes: the blocks stand in for them. */
function hideQuotePills(textElement: DomElement) {
  // The whole message, as the chips do not sit next to the text; its action row is skipped.
  const message = textElement.closest('[data-testid="user-message"]');
  if (!message) {
    return;
  }
  const isStop = (element: DomElement) => element === message || element.contains(textElement);
  reopenWrappers(message);
  for (const label of quoteLabels(message)) {
    if (
      textElement.contains(label) ||
      label.closest(ACTION_ROW_SELECTOR) ||
      label.closest(`[data-better-composer="${VIEW_MARKER}"]`)
    ) {
      continue;
    }
    // A sent chip has one button, its body; it has no remove button.
    const chip = chipAround(label, 1) ?? legacyPillOf(label, textElement);
    if (chip && !isStop(chip)) {
      hideQuoteChip(chip, isStop);
    }
  }
}

export function installMessageView(options: MessageViewOptions): () => void {
  if (Platform.OS !== "web") {
    return () => {};
  }
  const records = new Map<string, QuoteRecord>();
  const requested = new Set<string>();
  const rendered = new Map<DomElement, Rendered>();
  // Bumped when quotes arrive, so the messages that wait for them are drawn again.
  let version = 0;
  let frame: number | null = null;
  // Whether a text needs the view, so a plain message is not parsed again on every frame.
  const decisions = new Map<string, boolean>();

  function shouldDraw(text: string): boolean {
    let decision = decisions.get(text);
    if (decision === undefined) {
      if (decisions.size > 1000) {
        decisions.clear();
      }
      decision = needsView(text);
      decisions.set(text, decision);
    }
    return decision;
  }

  function request(ids: string[]) {
    // The daemon takes at most 100 ids at a time; the rest wait for the next frame.
    const missing = ids.filter((id) => !records.has(id) && !requested.has(id)).slice(0, 100);
    if (missing.length === 0) {
      return;
    }
    for (const id of missing) {
      requested.add(id);
    }
    options
      .loadQuotes(missing)
      .then((quotes) => {
        for (const record of quotes) {
          records.set(record.id, record);
        }
        version += 1;
      })
      .catch((error: unknown) => {
        console.warn("[better-composer] Could not load quotes", error);
      });
  }

  function styleOf(textElement: DomElement): Style {
    const computed = dom.window.getComputedStyle(textElement);
    const theme = options.getTheme();
    const colors = theme?.colors;
    // Paseo's own type scale, which follows the size set in Settings > Appearance.
    const sizes = theme?.fontSize;
    const headings = sizes
      ? [sizes["2xl"], sizes.xl, sizes.lg, sizes.content, sizes.content, sizes.content].map((size) => `${size}px`)
      : HEADING_SCALE.map((scale) => `${scale}em`);
    const foreground = colors?.foreground ?? computed.color;
    return {
      headings,
      text:
        `font-family:${computed.fontFamily};font-size:${computed.fontSize};line-height:${computed.lineHeight};` +
        `color:${computed.color};overflow-wrap:anywhere`,
      foreground,
      muted: colors?.foregroundMuted ?? computed.color,
      accent: colors?.accent ?? "#3b82f6",
      subtle: `color-mix(in srgb, ${foreground} 12%, transparent)`,
      line: `color-mix(in srgb, ${colors?.foregroundMuted ?? foreground} 70%, transparent)`,
      surface: colors?.surface1 ?? "rgba(127, 127, 127, 0.15)",
      surfaceStrong: colors?.surface0 ?? "rgba(127, 127, 127, 0.2)",
    };
  }

  function quoteBlock(id: string, label: string, style: Style): DomElement {
    const record = records.get(id);
    const block = element("div", "display:flex;flex-direction:column;gap:6px;");

    const source = element(
      "div",
      `${style.text};font-size:13px;line-height:18px;cursor:pointer;border-radius:10px;padding:8px 10px;` +
        "display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden;" +
        `background:${style.surface};color:${style.muted};`,
    );
    source.setAttribute("role", "button");
    source.setAttribute("title", "Go to the quoted reply");
    source.appendChild(element("span", "", record?.before ? `…${flatten(record.before)}` : ""));
    source.appendChild(
      element(
        "span",
        `color:${style.foreground};border-radius:4px;background:${style.surfaceStrong};`,
        record ? flatten(record.quote) : label,
      ),
    );
    source.appendChild(element("span", "", record?.after ? `${flatten(record.after)}…` : ""));
    source.addEventListener("click", (event) => {
      event.preventDefault();
      event.stopPropagation();
      const current = records.get(id);
      if (current && !revealQuote(current.quote, style.accent)) {
        options.notify("The quoted reply is not on screen. Scroll up to load it.");
      }
    });
    block.appendChild(source);

    if (record?.comment) {
      block.appendChild(element("div", `${style.text};white-space:pre-wrap;`, record.comment));
    }
    return block;
  }

  function appendInlines(parent: DomElement, inlines: Inline[], style: Style) {
    for (const inline of inlines) {
      switch (inline.type) {
        case "text":
          parent.appendChild(element("span", "", inline.text));
          break;
        case "break":
          parent.appendChild(dom.document.createElement("br"));
          break;
        case "code":
          parent.appendChild(
            element(
              "code",
              `font-family:inherit;font-size:0.92em;background:${style.subtle};border-radius:4px;padding:0 0.3em;`,
              inline.text,
            ),
          );
          break;
        case "strong":
        case "em":
        case "strike": {
          const css = { strong: "font-weight:700;", em: "font-style:italic;", strike: "text-decoration:line-through;" };
          const span = element("span", css[inline.type]);
          appendInlines(span, inline.children, style);
          parent.appendChild(span);
          break;
        }
        case "link": {
          const safe = LINK_PROTOCOLS.test(inline.href);
          const link = element(
            "span",
            safe ? `color:${style.accent};text-decoration:underline;cursor:pointer;` : "",
          );
          appendInlines(link, inline.children, style);
          if (safe) {
            link.setAttribute("role", "link");
            link.setAttribute("title", inline.href);
            link.addEventListener("click", (event) => {
              event.preventDefault();
              event.stopPropagation();
              options.openUrl(inline.href);
            });
          }
          parent.appendChild(link);
          break;
        }
        case "citation":
          parent.appendChild(quoteBlock(inline.id, inline.label, style));
          break;
      }
    }
  }

  /**
   * Text with quote marks in it: each quote is a block of its own, and the text between quotes a
   * line of its own. Blank space between quotes is dropped.
   */
  function appendFlow(parent: DomElement, inlines: Inline[], style: Style, css: string) {
    let run: Inline[] = [];
    const flush = () => {
      const visible = run.some((inline) => inline.type !== "break" && !(inline.type === "text" && !inline.text.trim()));
      if (visible) {
        const line = element("div", `${style.text};${css}`);
        appendInlines(line, run, style);
        parent.appendChild(line);
      }
      run = [];
    };
    for (const inline of inlines) {
      if (inline.type === "citation") {
        flush();
        parent.appendChild(quoteBlock(inline.id, inline.label, style));
      } else {
        run.push(inline);
      }
    }
    flush();
  }

  function appendBlocks(parent: DomElement, blocks: Block[], style: Style) {
    for (const block of blocks) {
      switch (block.type) {
        case "paragraph":
          appendFlow(parent, block.inlines, style, "");
          break;
        case "heading": {
          const size = style.headings[block.level - 1] ?? "1em";
          appendFlow(parent, block.inlines, style, `font-size:${size};line-height:1.3;font-weight:700;`);
          break;
        }
        case "rule":
          parent.appendChild(element("div", `height:1px;background:${style.line};margin:4px 0;`));
          break;
        case "code":
          parent.appendChild(
            element(
              "pre",
              `${style.text};margin:0;white-space:pre;overflow-x:auto;max-width:100%;font-size:0.92em;` +
                `background:${style.subtle};border-radius:8px;padding:8px 10px;`,
              block.text,
            ),
          );
          break;
        case "quote": {
          const quote = element(
            "div",
            `display:flex;flex-direction:column;gap:6px;border-left:3px solid ${style.line};padding-left:10px;` +
              `color:${style.muted};`,
          );
          appendBlocks(quote, block.blocks, { ...style, text: `${style.text};color:${style.muted}` });
          parent.appendChild(quote);
          break;
        }
        case "list": {
          const list = element(block.ordered ? "ol" : "ul", `${style.text};margin:0;padding-left:1.6em;`);
          if (block.ordered && block.start !== 1) {
            list.setAttribute("start", String(block.start));
          }
          for (const item of block.items) {
            const entry = element("li", item.checked === null ? "" : "list-style:none;");
            const body = element("div", "display:flex;gap:0.5em;align-items:flex-start;");
            if (item.checked !== null) {
              const box = element(
                "span",
                `flex:none;width:0.9em;height:0.9em;margin-top:0.25em;margin-left:-1.4em;border-radius:3px;` +
                  `border:1.5px solid ${style.accent};box-sizing:border-box;` +
                  `background:${item.checked ? style.accent : "transparent"};`,
              );
              body.appendChild(box);
            }
            const content = element("div", "display:flex;flex-direction:column;gap:4px;min-width:0;flex:1;");
            const itemStyle = item.checked
              ? { ...style, text: `${style.text};color:${style.muted};text-decoration:line-through` }
              : style;
            appendBlocks(content, item.blocks, itemStyle);
            body.appendChild(content);
            entry.appendChild(body);
            list.appendChild(entry);
          }
          parent.appendChild(list);
          break;
        }
      }
    }
  }

  function render(textElement: DomElement, text: string, view: DomElement) {
    view.innerHTML = "";
    view.style.cssText = "display:flex;flex-direction:column;gap:8px;min-width:0;";
    appendBlocks(view, parseMarkdown(text), styleOf(textElement));
  }

  function restore(textElement: DomElement, entry: Rendered) {
    entry.view.remove();
    textElement.style.display = "";
    rendered.delete(textElement);
  }

  function draw() {
    const seen = new Set<DomElement>();
    const elements = dom.document.querySelectorAll(MESSAGE_TEXT_SELECTOR);
    for (let index = 0; index < elements.length; index += 1) {
      const textElement = elements[index];
      // Paseo's text, read from its own element, which stays in the page while hidden.
      const text = textElement.textContent ?? "";
      const entry = rendered.get(textElement);
      if (entry && entry.text === text && entry.version === version && entry.view.isConnected) {
        seen.add(textElement);
        hide(textElement);
        if (text.includes(MARK_OPEN)) {
          hideQuotePills(textElement);
        }
        continue;
      }
      if (!shouldDraw(text)) {
        if (entry) {
          restore(textElement, entry);
        }
        continue;
      }
      seen.add(textElement);
      const ids = findMarks(text).map((mark) => mark.id);
      if (ids.length > 0) {
        request(ids);
        hideQuotePills(textElement);
      }
      const view = entry?.view.isConnected ? entry.view : dom.document.createElement("div");
      view.setAttribute("data-better-composer", VIEW_MARKER);
      render(textElement, text, view);
      if (!view.isConnected) {
        textElement.parentElement?.insertBefore(view, textElement.nextSibling);
      }
      hide(textElement);
      rendered.set(textElement, { text, view, version });
    }
    // Messages that left the screen.
    for (const [textElement, entry] of rendered) {
      if (!seen.has(textElement)) {
        restore(textElement, entry);
      }
    }
  }

  /** Draws every frame; an error is reported and the next frame tries again. */
  function tick() {
    try {
      draw();
    } catch (error) {
      reportError("message view", error);
    }
    frame = dom.window.requestAnimationFrame(tick);
  }

  frame = dom.window.requestAnimationFrame(tick);

  return () => {
    if (frame !== null) {
      dom.window.cancelAnimationFrame(frame);
    }
    for (const [textElement, entry] of rendered) {
      restore(textElement, entry);
    }
    showAllQuoteChips();
    const hidden = dom.document.querySelectorAll(`[${HIDDEN_MARKER}]`);
    for (let index = 0; index < hidden.length; index += 1) {
      hidden[index].style.display = "";
    }
  };
}
