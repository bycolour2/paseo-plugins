import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import { homedir } from "node:os";
import path from "node:path";
import type { QuoteRecord } from "../shared/quote";

// The quotes of sent messages, in one JSON file in the daemon's plugin data folder. The oldest
// entries are dropped past the limit; a message whose quotes are gone shows its plain marks.

const MAX_QUOTES = 5000;

type Stored = QuoteRecord & { savedAt: number };

function storePath(): string {
  const home = process.env.PASEO_HOME || path.join(homedir(), ".paseo");
  return path.join(home, "plugin-data", "better-composer", "quotes.json");
}

let cache: Map<string, Stored> | null = null;
let writing: Promise<void> = Promise.resolve();

async function load(): Promise<Map<string, Stored>> {
  if (cache) {
    return cache;
  }
  try {
    const entries = JSON.parse(await readFile(storePath(), "utf8")) as Stored[];
    cache = new Map(entries.map((entry) => [entry.id, entry]));
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== "ENOENT") {
      console.error("[better-composer] could not read the quote store, starting empty:", error);
    }
    cache = new Map();
  }
  return cache;
}

/** Writes the store through a temporary file, one write at a time. */
function persist(quotes: Map<string, Stored>): Promise<void> {
  writing = writing.then(async () => {
    const file = storePath();
    await mkdir(path.dirname(file), { recursive: true, mode: 0o700 });
    const temporary = `${file}.tmp`;
    await writeFile(temporary, JSON.stringify([...quotes.values()]), { mode: 0o600 });
    await rename(temporary, file);
  });
  return writing;
}

export async function saveQuote(record: QuoteRecord): Promise<{ ok: true }> {
  const quotes = await load();
  quotes.delete(record.id);
  quotes.set(record.id, { ...record, savedAt: Date.now() });
  // A Map keeps insertion order, so the first entries are the oldest.
  for (const id of quotes.keys()) {
    if (quotes.size <= MAX_QUOTES) {
      break;
    }
    quotes.delete(id);
  }
  await persist(quotes);
  return { ok: true };
}

export async function getQuotes({ ids }: { ids: string[] }): Promise<{ quotes: QuoteRecord[] }> {
  const quotes = await load();
  return {
    quotes: ids.flatMap((id) => {
      const stored = quotes.get(id);
      return stored ? [{ id, quote: stored.quote, comment: stored.comment, before: stored.before, after: stored.after }] : [];
    }),
  };
}
