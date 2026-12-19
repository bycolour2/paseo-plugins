import type { PluginTheme } from "@getpaseo/plugin";
import { openExternalUrl, type PluginClientContext, type PluginComposerItemProps } from "@getpaseo/plugin/client";
import { useToast, type ToastApi } from "@getpaseo/plugin/client/ui";
import { installMarkdownEditing, installQuoting } from "./client/web";
import { installMessageView } from "./client/web/message-view";
import { setPreferencesListener, usePreferences } from "./client/preferences";
import { reportError, setErrorReporter } from "./client/report";
import { SettingsScreen } from "./client/settings-screen";
import type { MarkdownMode } from "./client/web/marks";
import { reportErrorRpc } from "./shared/diagnostics";
import { getQuotesRpc, quoteSource } from "./shared/quote";
import { DEFAULT_PREFERENCES, type Preferences } from "./shared/settings";

let currentTheme: PluginTheme | null = null;
let currentToast: ToastApi | null = null;
let currentPreferences: Preferences | null = null;

// The plugin waits for its settings before it draws anything, so a part the user turned off does
// not flash on. If they never come, it runs with the defaults.
const SETTINGS_TIMEOUT_MS = 3000;

/**
 * Renders nothing, so it takes no room in the composer toolbar. Paseo mounts it in every visible
 * composer, which hands the plugin the current theme, toasts and settings for the UI drawn outside
 * React.
 */
const ThemeProbe = ({ theme }: PluginComposerItemProps) => {
  currentTheme = theme;
  currentToast = useToast();
  usePreferences();
  return null;
};

function markdownMode(): MarkdownMode {
  const values = currentPreferences ?? DEFAULT_PREFERENCES;
  return { mode: values.composerMarkdown, faintSyntax: values.faintSyntax };
}

/** Installs one part of the plugin; a part that fails to install is reported and left out. */
function safely(where: string, install: () => () => void): () => void {
  try {
    return install();
  } catch (error) {
    reportError(where, error);
    return () => {};
  }
}

/** A part of the plugin that a setting turns on and off. */
function createPart(where: string, install: () => () => void) {
  let remove: (() => void) | null = null;
  return {
    set(on: boolean) {
      if (on && !remove) {
        remove = safely(where, install);
      } else if (!on && remove) {
        remove();
        remove = null;
      }
    },
    /** Installs it again, for a setting read only when it is installed. */
    restart() {
      remove?.();
      remove = safely(where, install);
    },
  };
}

export default function contribute(client: PluginClientContext) {
  setErrorReporter((where, message, stack, level) => {
    void client.rpc(reportErrorRpc, { level, where, message, stack }).catch(() => {});
  });
  const removeSource = client.addAttachmentSource(quoteSource);
  const removeThemeProbe = client.addComposerItem({ id: "theme-probe", Component: ThemeProbe });
  const quoting = createPart("quoting", () =>
    installQuoting(client, {
      getTheme: () => currentTheme,
      getMarkdown: markdownMode,
      cite: (currentPreferences ?? DEFAULT_PREFERENCES).cite,
    }),
  );
  const listEditing = createPart("markdown editing", () => installMarkdownEditing(client));
  const messageView = createPart("message view", () =>
    installMessageView({
      getTheme: () => currentTheme,
      async loadQuotes(ids) {
        return (await client.rpc(getQuotesRpc, { ids })).quotes;
      },
      openUrl(url) {
        void openExternalUrl(url);
      },
      notify(message) {
        currentToast?.show(message);
      },
    }),
  );

  // The composer layer reads the Markdown mode on every frame; Cite is set when quoting installs.
  function apply(next: Preferences) {
    const previous = currentPreferences;
    currentPreferences = next;
    if (!previous || previous.cite !== next.cite) {
      quoting.restart();
    }
    listEditing.set(next.listEditing);
    messageView.set(next.messageView);
  }

  setPreferencesListener(apply);
  const fallback = setTimeout(() => {
    if (!currentPreferences) {
      apply(DEFAULT_PREFERENCES);
    }
  }, SETTINGS_TIMEOUT_MS);
  const removeSettingsScreen = client.addSettingsScreen({
    id: "features",
    title: "Features",
    icon: "SlidersHorizontal",
    Component: SettingsScreen,
  });

  return () => {
    clearTimeout(fallback);
    setPreferencesListener(null);
    removeSettingsScreen();
    messageView.set(false);
    listEditing.set(false);
    quoting.set(false);
    currentPreferences = null;
    removeThemeProbe();
    removeSource();
    setErrorReporter(null);
  };
}
