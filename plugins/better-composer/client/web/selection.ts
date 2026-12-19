import type { PluginTheme } from "@getpaseo/plugin";
import {
  dom,
  elementOf,
  eventNodes,
  fontFamilyOf,
  SHOW_TEXT,
  type DomElement,
  type DomEvent,
  type DomNode,
  type DomRange,
  type DomSelection,
  type Rect,
} from "./dom";
import type { QuoteEditor, QuoteResult } from "./editor";

// Paseo's own test IDs, rendered as `data-testid` on web. They are not a public API.
const CHAT_SELECTOR = '[data-testid="agent-chat-scroll"]';
const USER_MESSAGE_SELECTOR = '[data-testid="user-message"]';
const ASSISTANT_MESSAGE_SELECTOR = '[data-testid="assistant-message"]';

// The better-paseo plugin, when it is installed, draws replies itself and has two menus:
// - a selection toolbar in an open shadow root, whose actions carry their label in `data-tip`;
// - a right-click menu on a reply block, drawn as plain elements.
// Cite joins both. Without them, this plugin shows its own Cite menu.
const BP_TOOLBAR_HOST_SELECTOR = "[data-bcselectionbar]";
const BP_TOOLBAR_ACTION_SELECTOR = '[data-tip="Add to chat"]';
const BP_BLOCK_SELECTOR = "[data-bcblock]";
const BP_SELECTABLE_SELECTOR = "[data-bcselection]";
const BP_MENU_ANCHOR_LABEL = "Quote";
const BP_MENU_SIBLING_LABEL = "Copy";
const HOST_MENU_WAIT_MS = 300;
const POLL_MS = 40;

const PENDING_HIGHLIGHT = "better-composer-pending-quote";
const MAX_QUOTE_LENGTH = 8000;
const GAP = 8;

// Lucide "quote".
const QUOTE_ICON_PATHS =
  '<path d="M16 3a2 2 0 0 0-2 2v6a2 2 0 0 0 2 2 1 1 0 0 1 1 1v1a2 2 0 0 1-2 2 1 1 0 0 0-1 1v2a1 1 0 0 0 1 1 6 6 0 0 0 6-6V5a2 2 0 0 0-2-2z"/>' +
  '<path d="M5 3a2 2 0 0 0-2 2v6a2 2 0 0 0 2 2 1 1 0 0 1 1 1v1a2 2 0 0 1-2 2 1 1 0 0 0-1 1v2a1 1 0 0 0 1 1 6 6 0 0 0 6-6V5a2 2 0 0 0-2-2z"/>';

export type SelectionQuotingOptions = {
  editor: QuoteEditor;
  getTheme(): PluginTheme | null;
  /** Called when the user confirms a quote. Return an error to keep the editor open. */
  onQuote(target: QuoteTarget, comment: string): Promise<QuoteResult>;
};

/** What Cite would quote, with a little of the reply around it for the message card. */
export type QuoteTarget = { quote: string; before: string; after: string };

/** A quote target and where it is on screen: a selection, or a whole reply block. */
type Target = QuoteTarget & { range: DomRange; fontFamily: string };

const CONTEXT_LENGTH = 80;

/** The text of the reply block around `element`, and where `quote` sits in it. */
function contextOf(element: DomElement | null, quote: string): { before: string; after: string } {
  const block =
    element?.closest(BP_BLOCK_SELECTOR) ?? element?.closest(ASSISTANT_MESSAGE_SELECTOR) ?? element?.parentElement ?? null;
  const text = block?.textContent ?? "";
  const index = text.indexOf(quote);
  if (index < 0) {
    return { before: "", after: "" };
  }
  return {
    before: text.slice(Math.max(0, index - CONTEXT_LENGTH), index),
    after: text.slice(index + quote.length, index + quote.length + CONTEXT_LENGTH),
  };
}

function inAgentReply(element: DomElement | null): boolean {
  return Boolean(element?.closest(CHAT_SELECTOR)) && !element?.closest(USER_MESSAGE_SELECTOR);
}

/** The selection, when all of it sits in one agent chat and none of it in the user's messages. */
function selectionTarget(selection: DomSelection | null): Target | null {
  if (!selection || selection.isCollapsed || selection.rangeCount === 0) {
    return null;
  }
  const anchor = elementOf(selection.anchorNode);
  const focus = elementOf(selection.focusNode);
  const chat = anchor?.closest(CHAT_SELECTOR) ?? null;
  if (!chat || chat !== focus?.closest(CHAT_SELECTOR) || !inAgentReply(anchor) || !inAgentReply(focus)) {
    return null;
  }
  const quote = selection.toString().trim();
  if (!quote) {
    return null;
  }
  return {
    range: selection.getRangeAt(0).cloneRange(),
    quote,
    ...contextOf(anchor, quote),
    fontFamily: fontFamilyOf(anchor),
  };
}

/** The reply block under a right-click, quoted whole when nothing is selected. */
function blockTarget(node: DomNode | null): Target | null {
  const element = elementOf(node);
  if (!inAgentReply(element)) {
    return null;
  }
  const block = element?.closest(BP_BLOCK_SELECTOR) ?? element?.closest(ASSISTANT_MESSAGE_SELECTOR) ?? null;
  const quote = block?.textContent?.trim();
  if (!block || !quote) {
    return null;
  }
  const range = dom.document.createRange();
  range.selectNodeContents(block);
  return { range, quote, before: "", after: "", fontFamily: fontFamilyOf(element) };
}

function setPendingHighlight(range: DomRange | null) {
  const highlights = dom.CSS?.highlights;
  const Highlight = dom.Highlight;
  if (!highlights || !Highlight) {
    return;
  }
  if (range) {
    highlights.set(PENDING_HIGHLIGHT, new Highlight(range));
  } else {
    highlights.delete(PENDING_HIGHLIGHT);
  }
}

function lastRectOf(range: DomRange): Rect {
  const rects = range.getClientRects();
  return rects.length > 0 ? rects[rects.length - 1] : range.getBoundingClientRect();
}

function pointRect(x: number, y: number): Rect {
  return { left: x, top: y, right: x, bottom: y, width: 0, height: 0 };
}

function replaceIcon(element: DomElement) {
  const svg = element.querySelector("svg");
  if (svg) {
    svg.innerHTML = QUOTE_ICON_PATHS;
  }
}

function relabel(element: DomElement, from: string, to: string) {
  const walker = dom.document.createTreeWalker(element, SHOW_TEXT);
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    if (node.textContent?.trim() === from) {
      node.textContent = to;
    }
  }
}

/** better-paseo's "Add to chat" in its selection toolbar, when the toolbar is open. */
function findToolbarAction(): DomElement | null {
  const host = dom.document.querySelector(BP_TOOLBAR_HOST_SELECTOR);
  return host?.shadowRoot?.querySelector(BP_TOOLBAR_ACTION_SELECTOR) ?? null;
}

/** better-paseo's "Quote" in its right-click menu, when the menu is open. */
function findContextMenuAction(): DomElement | null {
  const walker = dom.document.createTreeWalker(dom.document.body, SHOW_TEXT);
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    if (node.textContent?.trim() !== BP_MENU_ANCHOR_LABEL) {
      continue;
    }
    const label = node.parentElement;
    if (!label || label.closest(BP_BLOCK_SELECTOR) || label.closest(BP_SELECTABLE_SELECTOR) || label.closest(USER_MESSAGE_SELECTOR)) {
      continue;
    }
    // Climb to the menu row: the child of the element that also holds the Copy row.
    let row: DomElement = label;
    while (row.parentElement && !row.parentElement.textContent?.includes(BP_MENU_SIBLING_LABEL)) {
      row = row.parentElement;
    }
    if (row.parentElement) {
      return row;
    }
  }
  return null;
}

function createOwnCiteButton(): DomElement {
  const button = dom.document.createElement("button");
  button.type = "button";
  button.setAttribute("data-better-composer", "cite-button");
  button.setAttribute("aria-label", "Cite with a comment");
  button.innerHTML =
    '<svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" ' +
    'stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">' +
    QUOTE_ICON_PATHS +
    "</svg><span>Cite</span>";
  Object.assign(button.style, {
    position: "fixed",
    zIndex: "2147483000",
    display: "none",
    alignItems: "center",
    gap: "6px",
    padding: "5px 10px",
    borderRadius: "10px",
    fontSize: "13px",
    fontWeight: "600",
    cursor: "pointer",
    boxShadow: "0 8px 24px rgba(0, 0, 0, 0.35)",
  });
  return button;
}

/**
 * Adds Cite to text in an agent chat: in the selection toolbar and in the right-click menu.
 * Cite opens the quote editor; confirming it hands the quote and the comment to `onQuote`.
 * Returns a cleanup.
 */
export function installSelectionQuoting(options: SelectionQuotingOptions): () => void {
  const { document, window } = dom;
  const { editor } = options;

  const highlightStyle = document.createElement("style");
  document.head.appendChild(highlightStyle);
  const ownButton = createOwnCiteButton();
  document.body.appendChild(ownButton);

  let offered: Target | null = null;
  let citing: Target | null = null;
  let injected: DomElement[] = [];
  let poll: number | null = null;
  let contextMenuOpen = false;

  function themeColors() {
    const colors = options.getTheme()?.colors;
    return {
      surface: colors?.surface1 ?? "#1f1f1f",
      foreground: colors?.foreground ?? "#f5f5f5",
      // The theme's border colour is close to the surface in dark themes; a share of the text
      // colour shows on any theme.
      border: `color-mix(in srgb, ${colors?.foreground ?? "#f5f5f5"} 22%, transparent)`,
      accent: colors?.accent ?? "rgb(250, 204, 21)",
    };
  }

  function applyTheme() {
    const colors = themeColors();
    highlightStyle.textContent =
      `::highlight(${PENDING_HIGHLIGHT}) { background-color: color-mix(in srgb, ${colors.accent} 35%, transparent); }`;
    Object.assign(ownButton.style, {
      background: colors.surface,
      color: colors.foreground,
      border: `1px solid ${colors.border}`,
    });
  }

  function withdraw() {
    if (poll !== null) {
      window.clearTimeout(poll);
      poll = null;
    }
    for (const element of injected) {
      element.remove();
    }
    injected = [];
    ownButton.style.display = "none";
    offered = null;
  }

  function openEditor() {
    const target = offered;
    if (!target) {
      return;
    }
    const closeHostMenu = contextMenuOpen;
    withdraw();
    if (closeHostMenu) {
      // better-paseo closes its menu on Escape.
      document.dispatchEvent(new dom.KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
      contextMenuOpen = false;
    }
    applyTheme();
    citing = target;
    // The comment field takes focus, which clears the native selection; keep the quote visible.
    setPendingHighlight(target.range);
    window.getSelection()?.removeAllRanges();
    editor.open({
      anchor: lastRectOf(target.range),
      fontFamily: target.fontFamily,
      quote: target.quote,
      comment: "",
      submitLabel: "Cite",
      async onSubmit(comment) {
        if (target.quote.length > MAX_QUOTE_LENGTH) {
          return { ok: false, error: `Too long to cite (max ${MAX_QUOTE_LENGTH} characters)` };
        }
        return options.onQuote({ quote: target.quote, before: target.before, after: target.after }, comment);
      },
      onClose() {
        citing = null;
        setPendingHighlight(null);
      },
    });
  }

  /** Keeps a press on a Cite control from clearing the selection or reaching the host menu. */
  function bindCite(element: DomElement) {
    const swallow = (event: DomEvent) => {
      event.preventDefault();
      event.stopPropagation();
    };
    element.addEventListener("pointerdown", swallow, true);
    element.addEventListener("mousedown", swallow, true);
    element.addEventListener("pointerup", swallow, true);
    element.addEventListener("mouseup", swallow, true);
    element.addEventListener(
      "click",
      (event) => {
        swallow(event);
        openEditor();
      },
      true,
    );
  }

  bindCite(ownButton);

  /** Puts a copy of `action`, relabelled Cite, right after it, with a separator copy if it had one. */
  function injectAfter(action: DomElement, label: string, withHover: boolean) {
    const parent = action.parentElement;
    if (!parent) {
      return;
    }
    const cite = action.cloneNode(true);
    cite.setAttribute("data-better-composer", "cite-action");
    cite.setAttribute("aria-label", "Cite with a comment");
    if (cite.getAttribute("data-tip") !== null) {
      cite.setAttribute("data-tip", "Cite");
    }
    relabel(cite, label, "Cite");
    replaceIcon(cite);
    if (withHover) {
      // The copy has no React handlers, so it draws its own hover.
      const hover = `color-mix(in srgb, ${themeColors().foreground} 8%, transparent)`;
      cite.addEventListener("pointerenter", () => {
        cite.style.backgroundColor = hover;
      });
      cite.addEventListener("pointerleave", () => {
        cite.style.backgroundColor = "";
      });
    }
    bindCite(cite);

    const separator = action.previousElementSibling;
    if (separator && !separator.textContent?.trim()) {
      const separatorCopy = separator.cloneNode(true);
      parent.insertBefore(separatorCopy, action.nextSibling);
      parent.insertBefore(cite, separatorCopy.nextSibling);
      injected = [separatorCopy, cite];
    } else {
      parent.insertBefore(cite, action.nextSibling);
      injected = [cite];
    }
  }

  function showOwnButton(anchor: Rect, centered: boolean) {
    applyTheme();
    ownButton.style.fontFamily = offered?.fontFamily || "inherit";
    ownButton.style.display = "flex";
    const box = ownButton.getBoundingClientRect();
    const preferred = centered ? anchor.right - box.width / 2 : anchor.left;
    const left = Math.max(GAP, Math.min(preferred, window.innerWidth - box.width - GAP));
    const below = anchor.bottom + (centered ? GAP : 0);
    const top = below + box.height > window.innerHeight - GAP ? anchor.top - box.height - GAP : below;
    ownButton.style.left = `${left}px`;
    ownButton.style.top = `${Math.max(GAP, top)}px`;
  }

  /** Waits briefly for a host menu to join; falls back to the plugin's own button. */
  function offer(target: Target, findHost: () => DomElement | null, hostLabel: string, withHover: boolean, fallback: Rect, centered: boolean) {
    withdraw();
    offered = target;
    const started = Date.now();
    const attempt = () => {
      poll = null;
      if (!offered) {
        return;
      }
      const action = findHost();
      if (action) {
        injectAfter(action, hostLabel, withHover);
        return;
      }
      if (Date.now() - started >= HOST_MENU_WAIT_MS) {
        showOwnButton(fallback, centered);
        return;
      }
      poll = window.setTimeout(attempt, POLL_MS);
    };
    attempt();
  }

  function isOurs(node: DomNode | null): boolean {
    return editor.contains(node) || ownButton.contains(node) || injected.some((element) => element.contains(node));
  }

  /** Whether an event started on a Cite control or in the editor, shadow roots included. */
  function isOursEvent(event: DomEvent): boolean {
    return eventNodes(event).some((node) => isOurs(node));
  }

  function onPointerDown(event: DomEvent) {
    if (!isOursEvent(event)) {
      withdraw();
      contextMenuOpen = false;
    }
  }

  function readSelection() {
    const target = selectionTarget(window.getSelection());
    if (!target) {
      withdraw();
      return;
    }
    offer(target, findToolbarAction, "Add to chat", false, lastRectOf(target.range), true);
  }

  function onPointerUp(event: DomEvent) {
    if (event.button === 2 || isOursEvent(event)) {
      return;
    }
    // Let the browser finish the selection (double and triple clicks) and the toolbar render.
    window.setTimeout(readSelection, 0);
  }

  function onKeyUp(event: DomEvent) {
    if (event.shiftKey && !isOursEvent(event)) {
      readSelection();
    }
  }

  // Capture phase: decide what Cite would quote before anything handles the click.
  let pendingContext: Target | null = null;
  function onContextMenuCapture(event: DomEvent) {
    pendingContext = isOursEvent(event)
      ? null
      : selectionTarget(window.getSelection()) ?? blockTarget(event.target);
  }

  // Bubble phase: better-paseo has handled it by now. Join its menu, or show Cite alone.
  function onContextMenu(event: DomEvent) {
    const target = pendingContext;
    pendingContext = null;
    if (!target) {
      return;
    }
    const point = pointRect(event.clientX ?? 0, event.clientY ?? 0);
    if (event.defaultPrevented) {
      contextMenuOpen = true;
      offer(target, findContextMenuAction, BP_MENU_ANCHOR_LABEL, true, point, false);
    } else {
      // No other menu claimed the click: replace the browser menu with Cite.
      event.preventDefault();
      withdraw();
      offered = target;
      showOwnButton(point, false);
    }
  }

  function onScroll() {
    withdraw();
    if (citing) {
      editor.reposition(lastRectOf(citing.range));
    }
  }

  document.addEventListener("pointerdown", onPointerDown, true);
  document.addEventListener("pointerup", onPointerUp, true);
  document.addEventListener("keyup", onKeyUp, true);
  document.addEventListener("scroll", onScroll, true);
  document.addEventListener("contextmenu", onContextMenuCapture, true);
  document.addEventListener("contextmenu", onContextMenu, false);

  return () => {
    document.removeEventListener("pointerdown", onPointerDown, true);
    document.removeEventListener("pointerup", onPointerUp, true);
    document.removeEventListener("keyup", onKeyUp, true);
    document.removeEventListener("scroll", onScroll, true);
    document.removeEventListener("contextmenu", onContextMenuCapture, true);
    document.removeEventListener("contextmenu", onContextMenu, false);
    withdraw();
    setPendingHighlight(null);
    ownButton.remove();
    highlightStyle.remove();
  };
}
