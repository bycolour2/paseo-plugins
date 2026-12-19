import { useTranslation, type PluginButtonContentProps } from "@getpaseo/plugin/client";
import { Icon, ScrollView, useToast } from "@getpaseo/plugin/client/ui";
import { useMemo, type ComponentType } from "react";
import { Pressable, StyleSheet, Text, useWindowDimensions, View } from "react-native";
import type { Snippet } from "../shared/prompts";
import { messages } from "./messages";

/** What the "Snippets" pill offers on one agent. */
export type SnippetMenuModel = {
  snippets: readonly Snippet[];
  choose(snippet: Snippet): Promise<void>;
  manage(): void;
};

const ROW_HEIGHT = 32;
const ROW_HEIGHT_COMPACT = 44;
const ROW_GAP = 2;
const GROUP_PADDING = 4;
/** Paseo's popover is at most 440 high; the settings row takes the rest. */
const LIST_MAX_HEIGHT = 390;
/** Paseo's sheet is at most this share of the window, title and bottom inset included. */
const SHEET_MAX_SHARE = 0.8;
/** Room in the sheet for its title, the dividers, the settings row and the bottom inset. */
const SHEET_CHROME_HEIGHT = 170;

/**
 * The list's height: its rows, up to what fits above the settings row. A fixed height rather than
 * `flex: 1`, with which Paseo lays the sheet out again on every frame of a swipe and it flickers.
 */
export function listHeight(count: number, compact: boolean, windowHeight: number): number {
  const row = compact ? ROW_HEIGHT_COMPACT : ROW_HEIGHT;
  const rows = count * row + Math.max(0, count - 1) * ROW_GAP + 2 * GROUP_PADDING;
  const available = compact ? windowHeight * SHEET_MAX_SHARE - SHEET_CHROME_HEIGHT : LIST_MAX_HEIGHT;
  return Math.min(rows, Math.max(available, 2 * row));
}

type MenuRowProps = {
  label: string;
  icon?: string;
  compact: boolean;
  theme: PluginButtonContentProps["theme"];
  onPress(): void;
};

const MenuRow = ({ label, icon, compact, theme, onPress }: MenuRowProps) => (
  <Pressable
    accessibilityRole="menuitem"
    accessibilityLabel={label}
    onPress={onPress}
    style={({ pressed, hovered }: { pressed: boolean; hovered?: boolean }) => [
      styles.row,
      compact && styles.rowCompact,
      (pressed || hovered) && { backgroundColor: theme.colors.surface2 },
    ]}
  >
    {icon ? <Icon name={icon} size={16} color={theme.colors.foregroundMuted} /> : null}

    <Text numberOfLines={1} style={[styles.label, { color: theme.colors.foreground }]}>
      {label}
    </Text>
  </Pressable>
);

/**
 * The content of the "Snippets" pill. A component instead of Paseo's own menu, which drops a
 * leading separator: on compact layouts Paseo titles the sheet, and the title needs a line under it.
 */
export function createSnippetMenu({ snippets, choose, manage }: SnippetMenuModel): ComponentType<PluginButtonContentProps> {
  const SnippetMenu = ({ theme, layout, close }: PluginButtonContentProps) => {
    const { t } = useTranslation(messages);
    const toast = useToast();
    const { height: windowHeight } = useWindowDimensions();
    const divider = useMemo(() => [styles.divider, { backgroundColor: theme.colors.border }], [theme]);

    const select = (snippet: Snippet): void => {
      // Closed first, so the sheet does not take the focus back from the composer.
      close();
      choose(snippet).catch((error: unknown) => {
        toast.error(error instanceof Error ? error.message : String(error));
      });
    };

    return (
      <View>
        {layout.compact ? <View style={divider} /> : null}

        <ScrollView
          style={{ height: listHeight(snippets.length, layout.compact, windowHeight) }}
          contentContainerStyle={styles.group}
        >
          {snippets.map((snippet) => (
            <MenuRow
              key={snippet.id}
              label={snippet.label}
              compact={layout.compact}
              theme={theme}
              onPress={() => select(snippet)}
            />
          ))}
        </ScrollView>

        <View style={divider} />

        <View style={[styles.group, layout.compact && styles.footerCompact]}>
          <MenuRow
            label={t("managePrompts")}
            icon="Settings"
            compact={layout.compact}
            theme={theme}
            onPress={() => {
              close();
              manage();
            }}
          />
        </View>
      </View>
    );
  };
  return SnippetMenu;
}

const styles = StyleSheet.create({
  group: { paddingVertical: GROUP_PADDING, gap: ROW_GAP },
  footerCompact: { paddingBottom: 16 },
  divider: { height: 1 },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    minHeight: ROW_HEIGHT,
    marginHorizontal: 4,
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 6,
  },
  rowCompact: { minHeight: ROW_HEIGHT_COMPACT },
  label: { flexShrink: 1, fontSize: 14 },
});
