import type { PluginServerContext } from "@getpaseo/plugin/server";
import { getQuotes, saveQuote } from "./server/quotes";
import { reportErrorRpc } from "./shared/diagnostics";
import { getQuotesRpc, saveQuoteRpc, searchQuotesRpc } from "./shared/quote";
import { preferences } from "./shared/settings";

export default function contribute(server: PluginServerContext) {
  server.registerSettings(preferences);
  server.handle(searchQuotesRpc, async () => ({ items: [] }));
  server.handle(saveQuoteRpc, saveQuote);
  server.handle(getQuotesRpc, getQuotes);
  server.handle(reportErrorRpc, async ({ level, where, message, stack }) => {
    if (level === "info") {
      console.log(`[client] ${where}: ${message}`);
    } else {
      console.error(`[client] ${where}: ${message}\n${stack}`);
    }
    return { ok: true as const };
  });
  return () => {};
}
