import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { spacing } from '@/theme';

/**
 * Bottom padding of a scrolling content: the system inset plus a margin. Above the keyboard, the margin
 * alone: the keyboard already covers the inset.
 */
export function bottomPadding(inset: number, extra: number, keyboardVisible = false): number {
  return (keyboardVisible ? 0 : Math.max(0, inset)) + extra;
}

/**
 * Bottom padding for the content of a list or `ScrollView` of a stack screen.
 * Android is edge-to-edge: a screen extends under the system navigation bar, so its last row
 * must be able to scroll above it. Tab screens do not need it, the tab bar already sits
 * above the inset. `keyboardVisible`: for a screen lifted above the keyboard, see `useKeyboardVisible`.
 */
export function useBottomInset(extra: number = spacing.xl, keyboardVisible = false): number {
  const insets = useSafeAreaInsets();
  return bottomPadding(insets.bottom, extra, keyboardVisible);
}
