import { MARK_OPEN } from "../quote";
import { dom, SHOW_TEXT, type DomElement } from "./dom";

// Paseo shows each attachment of a prompt as a chip, in the composer and on the sent message. A
// quote's chip is noise next to its mark or block, so the plugin hides it. Not a public API: the
// chip is found by its label, the mark sign the quote item carries as its identifier.
//
// Paseo 0.22 puts every attachment on one line that is always a chip tall, so a line left with
// only hidden chips would stay as an empty strip. The wrappers that show nothing else are hidden
// too, and shown again as soon as Paseo puts anything else in them.

const HIDDEN = "data-better-composer-quote-hidden";
const CHIP = "chip";
const WRAPPER = "wrapper";

function hide(element: DomElement, kind: typeof CHIP | typeof WRAPPER) {
  if (element.getAttribute(HIDDEN) === null) {
    element.style.display = "none";
    element.setAttribute(HIDDEN, kind);
  }
}

function show(element: DomElement) {
  element.style.display = "";
  element.removeAttribute(HIDDEN);
}

/** Whether an element shows nothing: hidden by the plugin, or empty. */
function showsNothing(element: DomElement): boolean {
  return element.getAttribute(HIDDEN) !== null || (element.children.length === 0 && !element.textContent);
}

/**
 * The chip around a quote's label. Paseo 0.22 draws a chip as a box around a pressable body, plus
 * a remove button in the composer: the box is the body's parent and holds at most two buttons.
 * Null when the label is not laid out that way, as in older versions.
 */
export function chipAround(label: DomElement, maxButtons: number): DomElement | null {
  const body = label.closest('[role="button"]');
  const chip = body?.parentElement ?? null;
  if (!chip || chip.querySelectorAll('[role="button"]').length > maxButtons) {
    return null;
  }
  return chip;
}

/** The elements that hold a text node with a quote's label, inside `root`. */
export function quoteLabels(root: DomElement): DomElement[] {
  const labels: DomElement[] = [];
  const walker = dom.document.createTreeWalker(root, SHOW_TEXT);
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    if (node.textContent?.includes(MARK_OPEN) && node.parentElement) {
      labels.push(node.parentElement);
    }
  }
  return labels;
}

/**
 * Hides a quote's chip, then each wrapper around it that is left showing nothing, up to the first
 * ancestor for which `isStop` holds: the composer or the message, which are never hidden.
 */
export function hideQuoteChip(chip: DomElement, isStop: (element: DomElement) => boolean) {
  hide(chip, CHIP);
  let wrapper = chip.parentElement;
  while (wrapper && !isStop(wrapper) && Array.from(wrapper.children).every(showsNothing)) {
    hide(wrapper, WRAPPER);
    wrapper = wrapper.parentElement;
  }
}

/** Shows again the wrappers in `root` that now hold something else, such as a new attachment. */
export function reopenWrappers(root: DomElement | { querySelectorAll(selector: string): ArrayLike<DomElement> }) {
  // Innermost first, so a reopened line lets its own wrapper reopen too.
  const wrappers = Array.from(root.querySelectorAll(`[${HIDDEN}="${WRAPPER}"]`)).reverse();
  for (const wrapper of wrappers) {
    if (!Array.from(wrapper.children).every(showsNothing)) {
      show(wrapper);
    }
  }
}

/** Shows every chip and wrapper the plugin hid, when it stops. */
export function showAllQuoteChips() {
  const hidden = dom.document.querySelectorAll(`[${HIDDEN}]`);
  for (let index = 0; index < hidden.length; index += 1) {
    show(hidden[index]);
  }
}
