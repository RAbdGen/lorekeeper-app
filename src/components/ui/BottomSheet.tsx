import type { ReactNode } from 'react';
import { KeyboardAvoidingView, Modal, Pressable, StyleSheet, View } from 'react-native';
import Animated, { FadeIn, ReduceMotion, SlideInDown } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useKeyboardVisible } from '@/hooks/useKeyboardVisible';
import { colors, radii, screenGutter, spacing } from '@/theme';
import { Text } from './Text';

interface BottomSheetProps {
  visible: boolean;
  title: string;
  /** Label of the backdrop, read by screen readers ("Close"). */
  closeLabel: string;
  onClose: () => void;
  children: ReactNode;
}

/**
 * In-app bottom sheet: dimmed backdrop (tap to close), handle, title, content.
 * Used instead of system dialogs (pickers, confirmations, small forms). The
 * content moves above the keyboard (Android is edge-to-edge and does not resize
 * the window, hence the KeyboardAvoidingView).
 */
export function BottomSheet({ visible, title, closeLabel, onClose, children }: BottomSheetProps) {
  const insets = useSafeAreaInsets();
  // The keyboard already covers the navigation bar area: no inset padding while it is up.
  const keyboardVisible = useKeyboardVisible();
  return (
    <Modal visible={visible} transparent animationType="none" statusBarTranslucent navigationBarTranslucent onRequestClose={onClose}>
      <KeyboardAvoidingView behavior="padding" style={styles.root}>
        <Animated.View entering={FadeIn.duration(180).reduceMotion(ReduceMotion.System)} style={StyleSheet.absoluteFill}>
          <Pressable style={styles.backdrop} onPress={onClose} accessibilityRole="button" accessibilityLabel={closeLabel} />
        </Animated.View>
        <Animated.View
          entering={SlideInDown.duration(240).reduceMotion(ReduceMotion.System)}
          style={[styles.sheet, { paddingBottom: (keyboardVisible ? 0 : insets.bottom) + spacing.lg }]}
          accessibilityViewIsModal
        >
          <View style={styles.handle} />
          <Text variant="headline" style={styles.title} accessibilityRole="header">
            {title}
          </Text>
          {children}
        </Animated.View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, justifyContent: 'flex-end' },
  backdrop: { flex: 1, backgroundColor: colors.overlay },
  sheet: {
    maxHeight: '85%',
    paddingTop: spacing.sm,
    paddingHorizontal: screenGutter,
    borderTopLeftRadius: radii.lg,
    borderTopRightRadius: radii.lg,
    borderWidth: 1,
    borderBottomWidth: 0,
    borderColor: colors.borderStrong,
    backgroundColor: colors.surfaceRaised,
  },
  handle: {
    alignSelf: 'center',
    width: 40,
    height: 4,
    borderRadius: radii.pill,
    backgroundColor: colors.borderStrong,
  },
  title: { marginTop: spacing.md, marginBottom: spacing.sm },
});
