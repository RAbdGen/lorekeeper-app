import { useState, type ReactNode } from 'react';
import { Switch, View } from 'react-native';

import { Icon, PressableScale, Text, TextField } from '@/components/ui';
import { useT } from '@/i18n';
import { formatModifier } from '@/rules';
import { colors } from '@/theme';

import { styles } from './styles';
import type { SectionId } from './types';

export function FormSection({
  id,
  title,
  open,
  onToggle,
  children,
}: {
  id: SectionId;
  title: string;
  open: Set<SectionId>;
  onToggle: (id: SectionId) => void;
  children: ReactNode;
}) {
  const expanded = open.has(id);
  return (
    <View style={styles.section}>
      <PressableScale
        onPress={() => onToggle(id)}
        pressedScale={0.99}
        accessibilityRole="button"
        accessibilityState={{ expanded }}
        style={styles.sectionHead}
      >
        <Text variant="headline" color={expanded ? 'accent' : 'text'} style={styles.flex}>
          {title}
        </Text>
        <View style={expanded ? styles.chevronOpen : undefined}>
          <Icon name="chevron-down" color={colors.textMuted} size={20} />
        </View>
      </PressableScale>
      {expanded ? <View style={styles.sectionBody}>{children}</View> : null}
    </View>
  );
}

/**
 * One item of a list, folded to its name and a summary. An item without a name is new, so it starts open; an error
 * opens it, and replaces the summary if it is folded again.
 */
export function ItemDrawer({ title, detail, error, children }: { title: string; detail: string; error: string | null; children: ReactNode }) {
  const [expanded, setExpanded] = useState(title.trim() === '');
  const [hadError, setHadError] = useState(false);
  if ((error !== null) !== hadError) {
    setHadError(error !== null);
    if (error !== null) setExpanded(true);
  }
  const { t } = useT();
  // Open, the field itself shows the error.
  const summary = expanded ? detail : (error ?? detail);
  return (
    <View style={styles.itemDrawer}>
      <PressableScale
        onPress={() => setExpanded((open) => !open)}
        pressedScale={0.99}
        accessibilityRole="button"
        accessibilityState={{ expanded }}
        style={styles.itemDrawerHead}
      >
        <View style={styles.flex}>
          <Text variant="bodyStrong" color={expanded ? 'accent' : 'text'}>
            {title.trim() || t('characterForm.unnamed')}
          </Text>
          {summary === '' ? null : (
            <Text variant="caption" color={summary === error ? 'danger' : 'textMuted'}>
              {summary}
            </Text>
          )}
        </View>
        <View style={expanded ? styles.chevronOpen : undefined}>
          <Icon name="chevron-down" color={colors.textMuted} size={20} />
        </View>
      </PressableScale>
      {expanded ? <View style={styles.itemDrawerBody}>{children}</View> : null}
    </View>
  );
}

export function Row({ children }: { children: ReactNode }) {
  return <View style={styles.row}>{children}</View>;
}

export function Hint({ children }: { children: string }) {
  return (
    <Text variant="caption" color="textFaint">
      {children}
    </Text>
  );
}

export function SwitchRow({ label, value, onChange }: { label: string; value: boolean; onChange: (value: boolean) => void }) {
  return (
    <View style={styles.switchRow}>
      <Text variant="body" style={styles.flex}>
        {label}
      </Text>
      <Switch
        value={value}
        onValueChange={onChange}
        accessibilityLabel={label}
        trackColor={{ true: colors.accent, false: colors.borderStrong }}
        thumbColor={colors.switchThumb}
      />
    </View>
  );
}

export function OverrideField({
  label,
  value,
  onChange,
  computed,
  error,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  computed: number;
  error: string | null;
}) {
  const { t } = useT();
  return (
    <TextField
      label={t('characterForm.total')}
      accessibilityLabel={`${label}, ${t('characterForm.total')}`}
      value={value}
      onChangeText={onChange}
      keyboardType="numbers-and-punctuation"
      numeric
      maxLength={3}
      placeholder={t('characterForm.computedPlaceholder', { value: formatModifier(computed) })}
      error={error}
      style={styles.overrideField}
    />
  );
}

export function RemoveButton({ label, onPress }: { label: string; onPress: () => void }) {
  return (
    <PressableScale onPress={onPress} accessibilityRole="button" accessibilityLabel={label} hitSlop={8} style={styles.remove}>
      <Icon name="trash" color={colors.danger} size={18} />
    </PressableScale>
  );
}
