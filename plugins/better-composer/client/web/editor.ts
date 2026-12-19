import type { PluginTheme } from "@getpaseo/plugin";
import { dom, eventNodes, type DomElement, type DomEvent, type DomNode, type Rect } from "./dom";

const WIDTH = 340;
const GAP = 8;

export type QuoteResult = { ok: true } | { ok: false; error: string };

export type QuoteEditorOptions = {
  /** Where to place the popover: under this rectangle, or above it when there is no room. */
  anchor: Rect;
  /** The font family of the surrounding app text. */
  fontFamily: string;
  quote: string;
  comment: string;
  submitLabel: string;
  onSubmit(comment: string): Promise<QuoteResult>;
  onClose?(): void;
};

export type QuoteEditor = {
  open(options: QuoteEditorOptions): void;
  close(): void;
  reposition(anchor: Rect): void;
  contains(node: DomNode | null): boolean;
  destroy(): void;
};

function style(element: DomElement, declarations: Record<string, string>) {
  Object.assign(element.style, declarations);
}

/**
 * The popover that edits the comment of a quote: a preview of the quote, the comment field and a
 * submit button. It is drawn in the DOM because Paseo gives plugins no anchored popover over the
 * chat or the composer text.
 */
export function createQuoteEditor(getTheme: () => PluginTheme | null): QuoteEditor {
  const { document, window } = dom;

  const root = document.createElement("div");
  root.setAttribute("data-better-composer", "quote-editor");
  style(root, {
    position: "fixed",
    zIndex: "2147483000",
    width: `${WIDTH}px`,
    boxSizing: "border-box",
    padding: "10px",
    borderRadius: "12px",
    display: "none",
    flexDirection: "column",
    gap: "8px",
    boxShadow: "0 12px 32px rgba(0, 0, 0, 0.45)",
    fontSize: "13px",
    lineHeight: "1.4",
  });

  const preview = document.createElement("div");
  style(preview, {
    paddingLeft: "8px",
    borderLeftWidth: "2px",
    borderLeftStyle: "solid",
    whiteSpace: "pre-wrap",
    overflow: "hidden",
    display: "-webkit-box",
    webkitBoxOrient: "vertical",
    webkitLineClamp: "3",
  });

  const input = document.createElement("textarea");
  input.rows = 3;
  input.placeholder = "Add a comment (optional)";
  style(input, {
    width: "100%",
    boxSizing: "border-box",
    resize: "none",
    borderRadius: "8px",
    borderWidth: "1px",
    borderStyle: "solid",
    padding: "8px 10px",
    font: "inherit",
    outline: "none",
  });

  const error = document.createElement("div");
  style(error, { display: "none", fontSize: "12px" });

  const footer = document.createElement("div");
  style(footer, { display: "flex", alignItems: "center", justifyContent: "space-between", gap: "8px" });

  const hint = document.createElement("span");
  hint.textContent = "Enter to save · Esc to cancel";
  style(hint, { fontSize: "12px" });

  const button = document.createElement("button");
  button.type = "button";
  style(button, {
    border: "none",
    borderRadius: "8px",
    padding: "5px 14px",
    font: "inherit",
    fontWeight: "600",
    cursor: "pointer",
  });

  footer.appendChild(hint);
  footer.appendChild(button);
  root.appendChild(preview);
  root.appendChild(input);
  root.appendChild(error);
  root.appendChild(footer);
  document.body.appendChild(root);

  let current: QuoteEditorOptions | null = null;
  let busy = false;

  function applyTheme() {
    const colors = getTheme()?.colors;
    const surface = colors?.surface1 ?? "#1f1f1f";
    const field = colors?.surface0 ?? "#141414";
    const foreground = colors?.foreground ?? "#f5f5f5";
    // The theme's border colour is close to the surface in dark themes; a share of the text
    // colour shows on any theme.
    const border = `color-mix(in srgb, ${foreground} 22%, transparent)`;
    const muted = colors?.foregroundMuted ?? "#a3a3a3";
    style(root, { background: surface, color: foreground, border: `1px solid ${border}` });
    style(preview, { color: muted, borderLeftColor: border });
    style(input, { background: field, color: foreground, caretColor: foreground, borderColor: border });
    style(hint, { color: muted });
    style(error, { color: colors?.statusDanger ?? "#ef4444" });
    style(button, { background: colors?.accent ?? foreground, color: colors?.accentForeground ?? field });
  }

  function showError(message: string | null) {
    error.textContent = message ?? "";
    error.style.display = message ? "block" : "none";
  }

  function reposition(anchor: Rect) {
    const box = root.getBoundingClientRect();
    const left = Math.max(GAP, Math.min(anchor.left, window.innerWidth - WIDTH - GAP));
    const below = anchor.bottom + GAP;
    const top = below + box.height > window.innerHeight - GAP ? anchor.top - box.height - GAP : below;
    root.style.left = `${left}px`;
    root.style.top = `${Math.max(GAP, top)}px`;
  }

  function close() {
    if (!current) {
      return;
    }
    const closed = current;
    current = null;
    root.style.display = "none";
    input.value = "";
    showError(null);
    closed.onClose?.();
  }

  function open(options: QuoteEditorOptions) {
    close();
    current = options;
    applyTheme();
    root.style.fontFamily = options.fontFamily || "inherit";
    preview.textContent = options.quote;
    input.value = options.comment;
    button.textContent = options.submitLabel;
    showError(null);
    root.style.display = "flex";
    reposition(options.anchor);
    input.focus({ preventScroll: true });
    const end = input.value.length;
    input.setSelectionRange(end, end);
  }

  async function submit() {
    if (!current || busy) {
      return;
    }
    busy = true;
    try {
      const result = await current.onSubmit(input.value);
      if (result.ok) {
        close();
      } else {
        showError(result.error);
      }
    } catch (failure) {
      showError(failure instanceof Error ? failure.message : String(failure));
    } finally {
      busy = false;
    }
  }

  input.addEventListener("keydown", (event) => {
    // Keep Paseo's global shortcuts out of the comment field.
    event.stopPropagation();
    if (event.isComposing) {
      return;
    }
    if (event.key === "Enter" && !event.shiftKey) {
      event.preventDefault();
      void submit();
    } else if (event.key === "Escape") {
      event.preventDefault();
      close();
    }
  });
  button.addEventListener("click", () => void submit());

  function onPointerDown(event: DomEvent) {
    if (current && !eventNodes(event).some((node) => root.contains(node))) {
      close();
    }
  }
  document.addEventListener("pointerdown", onPointerDown, true);

  return {
    open,
    close,
    reposition(anchor) {
      if (current) {
        reposition(anchor);
      }
    },
    contains: (node) => root.contains(node),
    destroy() {
      close();
      document.removeEventListener("pointerdown", onPointerDown, true);
      root.remove();
    },
  };
}
