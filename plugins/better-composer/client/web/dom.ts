// The plugin typechecks without the DOM library, so the DOM APIs that the web-only modules in this
// folder use are declared here. Nothing in this folder may run on iOS or Android: every installer
// checks `Platform.OS === "web"` first.

export type Rect = {
  left: number;
  top: number;
  right: number;
  bottom: number;
  width: number;
  height: number;
};

export type DomNode = {
  parentElement: DomElement | null;
  nodeType: number;
  textContent: string | null;
};

export type DomElement = DomNode & {
  tagName: string;
  style: Record<string, string> & { cssText: string };
  value: string;
  disabled: boolean;
  placeholder: string;
  rows: number;
  type: string;
  innerHTML: string;
  previousElementSibling: DomElement | null;
  children: ArrayLike<DomElement>;
  nextSibling: DomNode | null;
  isConnected: boolean;
  scrollTop: number;
  clientWidth: number;
  clientHeight: number;
  offsetHeight: number;
  offsetLeft: number;
  offsetTop: number;
  shadowRoot: DomElement | null;
  selectionStart: number | null;
  selectionEnd: number | null;
  closest(selector: string): DomElement | null;
  matches?(selector: string): boolean;
  contains(node: DomNode | null): boolean;
  querySelector(selector: string): DomElement | null;
  querySelectorAll(selector: string): ArrayLike<DomElement>;
  appendChild(node: DomElement): void;
  insertBefore(node: DomElement, before: DomNode | null): void;
  cloneNode(deep: boolean): DomElement;
  remove(): void;
  focus(options?: { preventScroll?: boolean }): void;
  setAttribute(name: string, value: string): void;
  getAttribute(name: string): string | null;
  removeAttribute(name: string): void;
  setSelectionRange(start: number, end: number): void;
  getBoundingClientRect(): Rect;
  getClientRects(): ArrayLike<Rect>;
  dispatchEvent(event: unknown): boolean;
  addEventListener(type: string, listener: (event: DomEvent) => void, capture?: boolean): void;
  removeEventListener(type: string, listener: (event: DomEvent) => void, capture?: boolean): void;
};

export type DomEvent = {
  target: DomNode | null;
  key?: string;
  shiftKey?: boolean;
  altKey?: boolean;
  ctrlKey?: boolean;
  metaKey?: boolean;
  isComposing?: boolean;
  clientX?: number;
  clientY?: number;
  inputType?: string;
  button?: number;
  defaultPrevented?: boolean;
  composedPath?(): unknown[];
  preventDefault(): void;
  stopPropagation(): void;
};

export type DomRange = {
  selectNodeContents(node: DomNode): void;
  setStart(node: DomNode, offset: number): void;
  setEnd(node: DomNode, offset: number): void;
  cloneRange(): DomRange;
  getBoundingClientRect(): Rect;
  getClientRects(): ArrayLike<Rect>;
  toString(): string;
};

export type DomSelection = {
  rangeCount: number;
  isCollapsed: boolean;
  anchorNode: DomNode | null;
  focusNode: DomNode | null;
  getRangeAt(index: number): DomRange;
  removeAllRanges(): void;
  toString(): string;
};

type Listener = (event: DomEvent) => void;

export type Dom = {
  document: {
    body: DomElement;
    activeElement: DomElement | null;
    head: DomElement;
    createElement(tag: string): DomElement;
    createTreeWalker(root: DomElement, whatToShow: number): { nextNode(): DomNode | null };
    createRange(): DomRange;
    querySelector(selector: string): DomElement | null;
    dispatchEvent(event: unknown): boolean;
    execCommand(command: string, showUi?: boolean, value?: string): boolean;
    querySelectorAll(selector: string): ArrayLike<DomElement>;
    addEventListener(type: string, listener: Listener, capture?: boolean): void;
    removeEventListener(type: string, listener: Listener, capture?: boolean): void;
  };
  window: {
    innerWidth: number;
    innerHeight: number;
    getSelection(): DomSelection | null;
    getComputedStyle(element: DomElement): Record<string, string>;
    setTimeout(callback: () => void, ms: number): number;
    clearTimeout(id: number): void;
    requestAnimationFrame(callback: () => void): number;
    cancelAnimationFrame(id: number): void;
  };
  KeyboardEvent: new (type: string, init: { key: string; bubbles?: boolean }) => unknown;
  CSS?: { highlights?: { set(name: string, highlight: unknown): void; delete(name: string): void } };
  Highlight?: new (...ranges: DomRange[]) => unknown;
};

export const dom = globalThis as unknown as Dom;

export const SHOW_TEXT = 4;

/** The element a node belongs to: itself, or the parent of a text node. */
export function elementOf(node: DomNode | null): DomElement | null {
  if (!node) {
    return null;
  }
  return node.nodeType === 1 ? (node as DomElement) : node.parentElement;
}

export function fontFamilyOf(element: DomElement | null): string {
  return element ? dom.window.getComputedStyle(element).fontFamily : "";
}

/**
 * The nodes an event passed through, inside shadow roots too. A document listener sees an event
 * from a shadow root as coming from its host, so `target` alone is not enough. The path also holds
 * the window, which is not a node.
 */
export function eventNodes(event: { target: DomNode | null; composedPath?(): unknown[] }): DomNode[] {
  const path = event.composedPath?.() ?? [event.target];
  return path.filter((node): node is DomNode => typeof (node as DomNode | null)?.nodeType === "number");
}

export function rectContains(rect: Rect, x: number, y: number): boolean {
  return x >= rect.left && x <= rect.right && y >= rect.top && y <= rect.bottom;
}
