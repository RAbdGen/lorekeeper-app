import type { ReactNode } from 'react';
import { ScrollView, View } from 'react-native';

import { CHIP_ROW_SCROLL_STYLE, chipRowContentStyle } from './chipRowStyle';

interface ChipRowProps {
  children: ReactNode;
  /** Screen reader label of the group ("Filter by level"). */
  accessibilityLabel?: string;
  /** Side padding of the screen (default). Turn off inside an already padded container. */
  gutter?: boolean;
}

/**
 * Horizontally scrolling row of chips. The one way to lay chips out in a scrolling row:
 * its height is that of its chips, never a share of the screen (see `CHIP_ROW_SCROLL_STYLE`).
 */
export function ChipRow({ children, accessibilityLabel, gutter = true }: ChipRowProps) {
  return (
    <View accessibilityLabel={accessibilityLabel}>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        style={CHIP_ROW_SCROLL_STYLE}
        contentContainerStyle={chipRowContentStyle(gutter)}
      >
        {children}
      </ScrollView>
    </View>
  );
}
