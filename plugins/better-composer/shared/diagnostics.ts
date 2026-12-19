import { defineRpc } from "@getpaseo/plugin";
import { z } from "zod";

/**
 * An error in the plugin's client code, sent to the daemon so it shows in
 * `paseo plugin logs better-composer`: Paseo does not log the client's console.
 */
export const reportErrorRpc = defineRpc({
  name: "diagnostics.error",
  input: z.object({
    level: z.enum(["error", "info"]).default("error"),
    where: z.string().max(100),
    message: z.string().max(2000),
    stack: z.string().max(8000),
  }),
  output: z.object({ ok: z.literal(true) }),
});
