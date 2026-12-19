import type { PluginSurfaceProps } from "@getpaseo/plugin/client";
import {
  SettingsAction,
  SettingsCard,
  SettingsSection,
  SettingsSelect,
  SettingsSwitch,
} from "@getpaseo/plugin/client/ui";
import { Text, View } from "react-native";
import type { Preferences } from "../shared/settings";
import { usePreferences, type PreferencesState } from "./preferences";

const MARKDOWN_OPTIONS = [
  { label: "Preview", value: "preview" },
  { label: "Colours only", value: "highlight" },
  { label: "Off", value: "off" },
] as const;

const MARKDOWN_HINTS: Record<Preferences["composerMarkdown"], string> = {
  preview: "Lines away from the caret hide their syntax, like a rendered note",
  highlight: "Every line shows its syntax, in colour",
  off: "Plain text",
};

type ReadyState = Extract<PreferencesState, { status: "ready" }>;

const Controls = ({ settings }: { settings: ReadyState }) => {
  const { values } = settings;

  function update(patch: Partial<Preferences>) {
    void settings.save({ ...values, ...patch }, settings.revision);
  }

  return (
    <View>
      <SettingsSection title="Quotes">
        <SettingsCard>
          <SettingsSwitch
            label="Cite"
            hint="Quote a selection in the chat with a comment. Quotes already in a prompt keep working."
            value={values.cite}
            disabled={settings.saving}
            onValueChange={(cite) => update({ cite })}
          />
        </SettingsCard>
      </SettingsSection>

      <SettingsSection title="Composer">
        <SettingsCard>
          <SettingsSelect
            label="Markdown"
            hint={MARKDOWN_HINTS[values.composerMarkdown]}
            value={values.composerMarkdown}
            options={MARKDOWN_OPTIONS}
            disabled={settings.saving}
            onValueChange={(composerMarkdown) => update({ composerMarkdown })}
          />

          <SettingsSwitch
            label="Faint syntax on the caret's line"
            hint="Only the syntax of the construct the caret is in stays at full colour"
            value={values.faintSyntax}
            disabled={settings.saving || values.composerMarkdown === "off"}
            onValueChange={(faintSyntax) => update({ faintSyntax })}
          />

          <SettingsSwitch
            label="List editing"
            hint="A new line continues a list, Tab and Shift+Tab nest an item, numbers follow edits"
            value={values.listEditing}
            disabled={settings.saving}
            onValueChange={(listEditing) => update({ listEditing })}
          />
        </SettingsCard>
      </SettingsSection>

      <SettingsSection title="Sent messages">
        <SettingsCard>
          <SettingsSwitch
            label="Markdown and quote blocks"
            hint="Your messages are drawn as Markdown, and each quote as a block that leads to its source"
            value={values.messageView}
            disabled={settings.saving}
            onValueChange={(messageView) => update({ messageView })}
          />
        </SettingsCard>
      </SettingsSection>
    </View>
  );
};

export const SettingsScreen = ({ theme }: PluginSurfaceProps) => {
  const settings = usePreferences();
  const textStyle = { color: theme.colors.foreground };

  if (settings.status === "loading") {
    return <Text style={textStyle}>Loading settings…</Text>;
  }

  if (settings.status !== "ready") {
    return (
      <SettingsSection title="Settings">
        <Text style={textStyle}>{settings.error}</Text>

        <SettingsAction label="Try again" actionLabel="Reload" onPress={() => void settings.reload()} />

        {settings.status === "invalid" ? (
          <SettingsAction label="Restore the defaults" actionLabel="Reset" onPress={() => void settings.reset()} />
        ) : null}
      </SettingsSection>
    );
  }

  return (
    <View>
      <Controls settings={settings} />

      {settings.saveError ? <Text style={textStyle}>{settings.saveError}</Text> : null}
    </View>
  );
};
