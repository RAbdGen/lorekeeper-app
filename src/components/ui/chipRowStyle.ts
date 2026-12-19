import type { ViewStyle } from 'react-native';

import { screenGutter, spacing } from '@/theme';

/**
 * Style of the scroll view of a chip row. A horizontal `ScrollView` defaults to
 * `flexGrow: 1, flexShrink: 1`: in a screen column shared with a `flex: 1` list, each row
 * takes a share of the leftover height (hundreds of pixels of empty space between the
 * rows of filters). A row is exactly as tall as its chips, whatever its siblings do.
 */
export const CHIP_ROW_SCROLL_STYLE: ViewStyle = { flexGrow: 0, flexShrink: 0 };

/** Content container of a chip row; `gutter` aligns the first chip with the screen margin. */
export function chipRowContentStyle(gutter: boolean): ViewStyle {
  return {
    paddingHorizontal: gutter ? screenGutter : 0,
    paddingVertical: spacing.xs,
    gap: spacing.sm,
    alignItems: 'center',
  };
}
