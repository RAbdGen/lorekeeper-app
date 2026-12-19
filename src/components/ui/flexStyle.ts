import { StyleSheet, type StyleProp, type ViewStyle } from 'react-native';

const OUTER_KEYS = ['flex', 'flexGrow', 'flexShrink', 'flexBasis', 'alignSelf', 'maxWidth'] as const;

/**
 * Separates the properties that belong to the parent layout (flex sizing, `alignSelf` and `maxWidth`)
 * from the rest. `PressableScale` renders a pressable (the real child of the parent
 * layout) around an animated view: a `flex: 1`
 * left on the inner view gets a zero basis inside an auto-sized column, so the row
 * collapses to no width and its text wraps one letter per line.
 */
export function splitFlexStyle(style: StyleProp<ViewStyle>): { outer: ViewStyle; inner: ViewStyle } {
  const flat: ViewStyle = StyleSheet.flatten(style) ?? {};
  const outer: Record<string, unknown> = {};
  const inner: Record<string, unknown> = { ...flat };
  for (const key of OUTER_KEYS) {
    if (flat[key] !== undefined) {
      outer[key] = flat[key];
      delete inner[key];
    }
  }
  return { outer: outer as ViewStyle, inner: inner as ViewStyle };
}
