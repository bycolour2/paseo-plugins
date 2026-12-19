import { useSettings, type SettingsState } from "@getpaseo/plugin/client";
import { useEffect } from "react";
import { DEFAULT_PREFERENCES, preferences, type Preferences } from "../shared/settings";
import { reportError } from "./report";

// The parts of the plugin drawn outside React learn the saved settings through this bridge: every
// component that reads them hands each new version to the listener.

let listener: ((next: Preferences) => void) | null = null;

export function setPreferencesListener(next: ((preferences: Preferences) => void) | null) {
  listener = next;
}

export type PreferencesState = SettingsState<typeof preferences.schema>;

/** The values to run with: the saved ones, the defaults when they cannot be read, or null while loading. */
function valuesOf(state: PreferencesState): Preferences | null {
  if (state.status === "ready") {
    return state.values;
  }
  if (state.status === "loading") {
    return null;
  }
  reportError("settings", new Error(state.error));
  return DEFAULT_PREFERENCES;
}

/** The plugin's settings, passed on to the parts drawn outside React whenever they change. */
export function usePreferences(): PreferencesState {
  const state = useSettings(preferences);
  const values = valuesOf(state);
  const key = values ? JSON.stringify(values) : null;
  useEffect(() => {
    if (values) {
      listener?.(values);
    }
    // The key stands for the values: a new object with the same values is no change.
  }, [key]);
  return state;
}
