import { defineAttachmentSource, defineRpc, PluginAttachmentSearchPayloadSchema } from "@getpaseo/plugin";
import { z } from "zod";

export const QUOTE_SOURCE_ID = "quote";

/**
 * Quotes are created from a text selection, never searched. Paseo requires a search RPC for every
 * attachment source, so this one always answers with no items.
 */
export const searchQuotesRpc = defineRpc({
  name: "quotes.search",
  input: z.object({ query: z.string() }),
  output: PluginAttachmentSearchPayloadSchema,
});

export const quoteSource = defineAttachmentSource({
  id: QUOTE_SOURCE_ID,
  title: "Quote",
  icon: "Quote",
  pickerTitle: "Quotes",
  searchPlaceholder: "Select text in a reply to quote it",
  search: searchQuotesRpc,
});

/**
 * A sent message keeps only the quote marks, so the daemon keeps what each mark stands for: the
 * quoted text, a little of the reply around it, and the comment.
 */
export const QuoteRecordSchema = z.object({
  id: z.string().regex(/^[0-9a-f]{8}$/),
  quote: z.string(),
  comment: z.string(),
  before: z.string(),
  after: z.string(),
});

export type QuoteRecord = z.infer<typeof QuoteRecordSchema>;

export const saveQuoteRpc = defineRpc({
  name: "quotes.save",
  input: QuoteRecordSchema,
  output: z.object({ ok: z.literal(true) }),
});

export const getQuotesRpc = defineRpc({
  name: "quotes.get",
  input: z.object({ ids: z.array(z.string()).max(100) }),
  output: z.object({ quotes: z.array(QuoteRecordSchema) }),
});
