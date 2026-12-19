// Errors in the plugin's client code. Each one goes to the console and, once per place and
// message, to the daemon's plugin log.

type Reporter = (where: string, message: string, stack: string, level: "error" | "info") => void;

let reporter: Reporter | null = null;
const reported = new Set<string>();

export function setErrorReporter(next: Reporter | null) {
  reporter = next;
}

export function reportError(where: string, error: unknown) {
  const message = error instanceof Error ? error.message : String(error);
  console.error(`[better-composer] ${where}:`, error);
  const key = `${where}\n${message}`;
  if (reported.has(key)) {
    return;
  }
  reported.add(key);
  const stack = error instanceof Error ? (error.stack ?? "") : "";
  reporter?.(where.slice(0, 100), message.slice(0, 2000), stack.slice(0, 8000), "error");
}

