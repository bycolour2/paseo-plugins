import { Platform } from "react-native";
import { dom, SHOW_TEXT, type DomElement, type DomNode, type DomRange } from "./dom";

// Web helpers for quotes in sent messages: find a quote in the chat, scroll to it and flash it.
// On iOS and Android they do nothing.

// Paseo's own markers, not a public API.
const CHAT_SELECTOR = '[data-testid="agent-chat-scroll"]';
const USER_MESSAGE_SELECTOR = '[data-testid="user-message"]';

const FLASH_HIGHLIGHT = "better-composer-quote-source";
const FLASH_MS = 2000;

let flashTimer: number | null = null;
let flashStyle: DomElement | null = null;

function normalize(text: string): string {
  return text.replace(/\s+/g, " ").trim();
}

/** The text nodes of the agent's replies in the chats on screen, the user's messages left out. */
function replyTextNodes(): DomNode[] {
  const nodes: DomNode[] = [];
  const chats = dom.document.querySelectorAll(CHAT_SELECTOR);
  for (let index = 0; index < chats.length; index += 1) {
    const walker = dom.document.createTreeWalker(chats[index], SHOW_TEXT);
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      if (!node.parentElement?.closest(USER_MESSAGE_SELECTOR)) {
        nodes.push(node);
      }
    }
  }
  return nodes;
}

/**
 * A range over the first occurrence of `quote` in the replies on screen. Whitespace is compared
 * loosely, since a selection and the rendered text can differ in line breaks.
 */
function findQuoteRange(quote: string): DomRange | null {
  const target = normalize(quote);
  if (!target) {
    return null;
  }
  const nodes = replyTextNodes();
  // Join the text nodes into one string with a map back to node offsets, whitespace collapsed.
  let joined = "";
  const map: { node: DomNode; offset: number }[] = [];
  for (const node of nodes) {
    const text = node.textContent ?? "";
    for (let offset = 0; offset < text.length; offset += 1) {
      const char = /\s/.test(text[offset]) ? " " : text[offset];
      if (char === " " && joined.endsWith(" ")) {
        continue;
      }
      joined += char;
      map.push({ node, offset });
    }
    if (!joined.endsWith(" ")) {
      joined += " ";
      map.push({ node, offset: text.length });
    }
  }
  const index = joined.indexOf(target);
  if (index < 0) {
    return null;
  }
  const start = map[index];
  const end = map[index + target.length - 1];
  const range = dom.document.createRange() as DomRange & {
    setStart(node: DomNode, offset: number): void;
    setEnd(node: DomNode, offset: number): void;
  };
  range.setStart(start.node, start.offset);
  range.setEnd(end.node, end.offset + 1);
  return range;
}

/**
 * Scrolls the chat to the quoted text and flashes it. Returns false when the text is not on screen,
 * for example when the chat has not loaded that part of the conversation.
 */
export function revealQuote(quote: string, accent: string): boolean {
  if (Platform.OS !== "web") {
    return false;
  }
  const range = findQuoteRange(quote);
  const highlights = dom.CSS?.highlights;
  const Highlight = dom.Highlight;
  if (!range) {
    return false;
  }
  const element = (range as unknown as { startContainer: DomNode }).startContainer.parentElement as
    | (DomElement & { scrollIntoView(options: { block: string; behavior: string }): void })
    | null;
  element?.scrollIntoView({ block: "center", behavior: "smooth" });
  if (highlights && Highlight) {
    if (!flashStyle) {
      flashStyle = dom.document.createElement("style");
      dom.document.head.appendChild(flashStyle);
    }
    flashStyle.textContent = `::highlight(${FLASH_HIGHLIGHT}) { background-color: color-mix(in srgb, ${accent} 40%, transparent); }`;
    highlights.set(FLASH_HIGHLIGHT, new Highlight(range));
    if (flashTimer !== null) {
      dom.window.clearTimeout(flashTimer);
    }
    flashTimer = dom.window.setTimeout(() => {
      highlights.delete(FLASH_HIGHLIGHT);
      flashTimer = null;
    }, FLASH_MS);
  }
  return true;
}
