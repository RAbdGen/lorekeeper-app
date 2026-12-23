import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { Markup, UserText } from '@/components/origins';
import { Icon, PressableScale } from '@/components/ui';
import { FeatureDrawer } from '@/components/wiki';
import { useT } from '@/i18n';
import { colors, hitTarget, radii } from '@/theme';

interface FeatureItemProps {
  name: string;
  detail?: string;
  text: string;
  /** Text typed by the user: no tables. */
  custom: boolean;
  pinned: boolean;
  onTogglePin: () => void;
  children?: ReactNode;
}

/** A feature on the sheet or on the play screen: a drawer with its text, and the pin next to its name. */
export function FeatureItem({ name, detail, text, custom, pinned, onTogglePin, children }: FeatureItemProps) {
  const { t } = useT();
  const pin = (
    <PressableScale
      onPress={onTogglePin}
      accessibilityRole="switch"
      accessibilityState={{ checked: pinned }}
      accessibilityLabel={t('play.pin.label', { name })}
      style={styles.pin}
    >
      {/* The shape changes too: in some themes the accent is close to the grey of the text. The key mounts a new
          view: Android keeps square corners on a view that gets its background later. */}
      <View key={String(pinned)} style={[styles.pinMark, pinned && styles.pinned]}>
        <Icon name="pin" color={pinned ? colors.onAccent : colors.textFaint} size={18} filled={pinned} />
      </View>
    </PressableScale>
  );
  return (
    <FeatureDrawer title={name} detail={detail} accessory={pin}>
      {children}
      {text.trim() === '' ? null : custom ? <UserText text={text} /> : <Markup text={text} />}
    </FeatureDrawer>
  );
}

const styles = StyleSheet.create({
  pin: { width: hitTarget, height: hitTarget, alignItems: 'center', justifyContent: 'center' },
  pinMark: { width: 32, height: 32, alignItems: 'center', justifyContent: 'center', borderRadius: radii.pill, overflow: 'hidden' },
  pinned: { backgroundColor: colors.accent },
});
