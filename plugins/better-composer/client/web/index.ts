import type { PluginTheme } from "@getpaseo/plugin";
import type { PluginClientContext, PluginComposer } from "@getpaseo/plugin/client";
import { Platform } from "react-native";
import { getQuotesRpc, QUOTE_SOURCE_ID, saveQuoteRpc, type QuoteRecord } from "../../shared/quote";
import { createMark, createQuoteItem, findMarks, markIds, newQuoteId, parseQuote, quoteIdOfItem } from "../quote";
import { createQuoteEditor, type QuoteResult } from "./editor";
import { installListEditing } from "./lists";
import { installInlineMarks, type MarkActivation, type MarkdownMode } from "./marks";
import { installSelectionQuoting, type QuoteTarget } from "./selection";

function focusedComposer(client: PluginClientContext): PluginComposer | undefined {
  return client.composers({ focused: true })[0];
}

function quoteAttachment(composer: PluginComposer, id: string) {
  return composer.attachments.find(
    (attachment) => attachment.sourceId === QUOTE_SOURCE_ID && quoteIdOfItem(attachment.item.id) === id,
  );
}

/**
 * Quoting with comments, web and desktop only: Cite on a selection in the chat, quote marks drawn
 * as chips in the composer, and a click on a chip to change its comment. Each quote is saved on the
 * daemon so the sent message can show it as a card. Returns a cleanup.
 */
export type QuotingOptions = {
  getTheme(): PluginTheme | null;
  getMarkdown(): MarkdownMode;
  /** Whether to offer Cite on a selection. Without it, quotes already in a prompt still work. */
  cite: boolean;
};

export function installQuoting(client: PluginClientContext, { getTheme, getMarkdown, cite }: QuotingOptions): () => void {
  if (Platform.OS !== "web") {
    return () => {};
  }

  const editor = createQuoteEditor(getTheme);
  const records = new Map<string, QuoteRecord>();

  async function save(record: QuoteRecord) {
    records.set(record.id, record);
    await client.rpc(saveQuoteRpc, record);
  }

  /** The record of a quote in the composer: from this session, the daemon, or the attachment. */
  async function recordOf(composer: PluginComposer, id: string): Promise<QuoteRecord | null> {
    const known = records.get(id);
    if (known) {
      return known;
    }
    const stored = (await client.rpc(getQuotesRpc, { ids: [id] })).quotes[0];
    if (stored) {
      return stored;
    }
    const attachment = quoteAttachment(composer, id);
    return attachment ? { id, ...parseQuote(attachment.item.text), before: "", after: "" } : null;
  }

  /** Replaces the attachment, the mark and the saved record of a quote with a new comment. */
  async function updateComment(record: QuoteRecord, comment: string) {
    const composer = focusedComposer(client);
    const mark = composer && findMarks(composer.prompt).find((candidate) => candidate.id === record.id);
    const attachment = composer && quoteAttachment(composer, record.id);
    if (!composer || !mark || !attachment) {
      return { ok: false as const, error: "This quote is no longer in the composer" };
    }
    await save({ ...record, comment });
    composer.removeAttachment({ sourceId: QUOTE_SOURCE_ID, itemId: attachment.item.id });
    composer.addAttachment({ sourceId: QUOTE_SOURCE_ID, item: createQuoteItem(record.id, record.quote, comment) });
    const replacement = createMark(record.id, record.quote, comment);
    const prompt = composer.prompt;
    composer.setPrompt(prompt.slice(0, mark.start) + replacement + prompt.slice(mark.end));
    const caret = mark.start + replacement.length;
    await composer.focus({ selection: { start: caret, end: caret } });
    return { ok: true as const };
  }

  async function activate({ id, anchor, fontFamily }: MarkActivation) {
    const composer = focusedComposer(client);
    const record = composer ? await recordOf(composer, id) : null;
    if (!record) {
      return;
    }
    editor.open({
      anchor,
      fontFamily,
      quote: record.quote,
      comment: record.comment,
      submitLabel: "Save",
      onSubmit: (next) => updateComment(record, next),
    });
  }

  async function quote(target: QuoteTarget, comment: string): Promise<QuoteResult> {
    // The focused agent tab is the one whose reply the user is reading.
    const composer = focusedComposer(client);
    if (!composer) {
      return { ok: false, error: "Open an agent tab to cite into its composer" };
    }
    const record: QuoteRecord = { id: newQuoteId(), ...target, comment: comment.trim() };
    await save(record);
    composer.addAttachment({ sourceId: QUOTE_SOURCE_ID, item: createQuoteItem(record.id, record.quote, record.comment) });
    composer.insertText(`${createMark(record.id, record.quote, record.comment)} `);
    await composer.focus();
    return { ok: true };
  }

  const removeSelection = cite ? installSelectionQuoting({ editor, getTheme, onQuote: quote }) : () => {};

  // A quote whose mark left the prompt is dropped from the attachments too.
  function dropOrphanQuotes() {
    const composer = focusedComposer(client);
    if (!composer) {
      return;
    }
    const marks = markIds(composer.prompt);
    for (const attachment of composer.attachments) {
      const id = quoteIdOfItem(attachment.item.id);
      if (attachment.sourceId === QUOTE_SOURCE_ID && id !== null && !marks.has(id)) {
        composer.removeAttachment({ sourceId: QUOTE_SOURCE_ID, itemId: attachment.item.id });
      }
    }
  }

  // The textarea can run ahead of the composer state for a moment; let the state settle first.
  let orphanCheck: ReturnType<typeof setTimeout> | null = null;
  const removeMarks = installInlineMarks({
    getTheme,
    getMarkdown,
    onTextChange() {
      if (orphanCheck !== null) {
        clearTimeout(orphanCheck);
      }
      orphanCheck = setTimeout(() => {
        orphanCheck = null;
        dropOrphanQuotes();
      }, 150);
    },
    replaceText(start, end, replacement, caret) {
      const composer = focusedComposer(client);
      if (!composer) {
        return;
      }
      const prompt = composer.prompt;
      composer.setPrompt(prompt.slice(0, start) + replacement + prompt.slice(end));
      void composer.focus({ selection: { start: caret, end: caret } });
    },
    onActivate(activation) {
      void activate(activation);
    },
  });

  return () => {
    if (orphanCheck !== null) {
      clearTimeout(orphanCheck);
    }
    removeMarks();
    removeSelection();
    editor.destroy();
  };
}

/** Markdown editing in the composer, web and desktop only: list continuation and nesting. */
export function installMarkdownEditing(client: PluginClientContext): () => void {
  if (Platform.OS !== "web") {
    return () => {};
  }
  return installListEditing({
    setPrompt(text, start, end) {
      const composer = focusedComposer(client);
      if (!composer) {
        return;
      }
      composer.setPrompt(text);
      void composer.focus({ selection: { start, end } });
    },
  });
}
