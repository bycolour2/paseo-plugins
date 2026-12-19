import { continueList, indentList, renumber, type Edit } from "../markdown/lists";
import { dom, type DomElement, type DomEvent } from "./dom";

// Markdown list editing in the composer: a new line continues a list, Tab and Shift+Tab nest items,
// and ordered lists renumber after a deletion or a paste.
//
// Paseo sends the prompt on Enter or on Cmd+Enter, as the user chose. The plugin never takes the
// send key: it acts on Shift+Enter, which is a new line in both modes, and on the browser's own
// line break, which only happens when Enter is not the send key.

// Paseo's own markers, not a public API.
const AUTOCOMPLETE_SELECTOR = '[data-testid="composer-autocomplete-popover"]';

export type ListEditingOptions = {
  /** Used when the browser refuses `execCommand`: replace the whole prompt through Paseo. */
  setPrompt(text: string, start: number, end: number): void;
};

function isComposerInput(target: unknown): target is DomElement {
  const element = target as DomElement | null;
  return Boolean(element && element.tagName === "TEXTAREA" && element.getAttribute("data-composer-input") !== null);
}

/**
 * Applies an edit as one typed change: only the changed span is replaced, through `execCommand`,
 * so Paseo receives a normal input event and Cmd+Z undoes it.
 */
function applyEdit(input: DomElement, edit: Edit, options: ListEditingOptions) {
  const previous = input.value;
  const next = edit.text;
  let prefix = 0;
  while (prefix < previous.length && prefix < next.length && previous[prefix] === next[prefix]) {
    prefix += 1;
  }
  let suffix = 0;
  while (
    suffix < previous.length - prefix &&
    suffix < next.length - prefix &&
    previous[previous.length - 1 - suffix] === next[next.length - 1 - suffix]
  ) {
    suffix += 1;
  }

  input.focus({ preventScroll: true });
  input.setSelectionRange(prefix, previous.length - suffix);
  const inserted = next.slice(prefix, next.length - suffix);
  const applied = inserted
    ? dom.document.execCommand("insertText", false, inserted)
    : dom.document.execCommand("delete", false);
  if (!applied || input.value !== next) {
    options.setPrompt(next, edit.start, edit.end);
    return;
  }
  input.setSelectionRange(edit.start, edit.end);
  // Paseo may re-render the input after the change; put the caret back if it moved.
  dom.window.requestAnimationFrame(() => {
    if (input.value === next && (input.selectionStart !== edit.start || input.selectionEnd !== edit.end)) {
      input.setSelectionRange(edit.start, edit.end);
    }
  });
}

export function installListEditing(options: ListEditingOptions): () => void {
  const { document, window } = dom;
  let applying = false;

  function apply(input: DomElement, edit: Edit) {
    applying = true;
    try {
      applyEdit(input, edit, options);
    } finally {
      applying = false;
    }
  }

  function onKeyDown(event: DomEvent) {
    const input = event.target;
    if (!isComposerInput(input) || event.isComposing || event.altKey || event.ctrlKey || event.metaKey) {
      return;
    }
    const start = input.selectionStart ?? 0;
    const end = input.selectionEnd ?? 0;

    if (event.key === "Enter" && event.shiftKey && start === end) {
      const edit = continueList(input.value, start);
      if (edit) {
        event.preventDefault();
        event.stopPropagation();
        apply(input, edit);
      }
      return;
    }

    if (event.key === "Tab" && !document.querySelector(AUTOCOMPLETE_SELECTOR)) {
      const edit = indentList(input.value, start, end, Boolean(event.shiftKey));
      if (edit) {
        event.preventDefault();
        event.stopPropagation();
        apply(input, edit);
      }
    }
  }

  /** Enter as a new line, when Cmd+Enter is the send key. */
  function onBeforeInput(event: DomEvent) {
    const input = event.target;
    if (!isComposerInput(input) || (event.inputType !== "insertLineBreak" && event.inputType !== "insertParagraph")) {
      return;
    }
    const start = input.selectionStart ?? 0;
    if (start !== input.selectionEnd) {
      return;
    }
    const edit = continueList(input.value, start);
    if (edit) {
      event.preventDefault();
      // Editing from inside `beforeinput` is not reliable; apply right after it.
      window.setTimeout(() => apply(input, edit), 0);
    }
  }

  /** Renumbers ordered lists after a deletion, a cut or a paste. */
  function onInput(event: DomEvent) {
    const input = event.target;
    if (applying || !isComposerInput(input)) {
      return;
    }
    const type = event.inputType ?? "";
    if (!type.startsWith("delete") && type !== "insertFromPaste") {
      return;
    }
    window.setTimeout(() => {
      const edit = renumber(input.value, input.selectionStart ?? 0, input.selectionEnd ?? 0);
      if (edit.text !== input.value) {
        apply(input, edit);
      }
    }, 0);
  }

  document.addEventListener("keydown", onKeyDown, true);
  document.addEventListener("beforeinput", onBeforeInput, true);
  document.addEventListener("input", onInput, true);

  return () => {
    document.removeEventListener("keydown", onKeyDown, true);
    document.removeEventListener("beforeinput", onBeforeInput, true);
    document.removeEventListener("input", onInput, true);
  };
}
