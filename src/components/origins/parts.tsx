import { Stack, useRouter } from 'expo-router';
import { useMemo, type ReactNode } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { Badge, DescriptionView } from '@/components/spells';
import { Button, Icon, PressableScale, Text } from '@/components/ui';
import { FeatureDrawer } from '@/components/wiki/FeatureDrawer';
import { digestPoints, localized, otherLocale, type GrantedSpellRef, type OriginTier } from '@/features/origins';
import { parseDescription, parsePlainText } from '@/features/spells';
import { useBottomInset } from '@/hooks/useBottomInset';
import { useNavigationGuard } from '@/hooks/useNavigationGuard';
import { useSpellNames } from '@/hooks/useSpellNames';
import { useLocale, useT, type Locale } from '@/i18n';
import type { OfficialDigest } from '@/data/officialIndex';
import type { AbilityBonuses } from '@/data/origins';
import type { CustomOrigin, OriginEdition } from '@/db';
import type { Ability } from '@/rules';
import { colors, radii, screenGutter, spacing } from '@/theme';

interface OriginBadgesProps {
  /** Provenance of the entry; null: no provenance badge (the edition only). */
  tier: OriginTier | null;
  edition: OriginEdition | null;
  characterEdition?: OriginEdition;
  mode?: 'differs' | 'always';
}

/**
 * Edition, "non-SRD" (index) and "custom" badges of an origin. The SRD has none: it is the default. `mode` as for spells: `differs` shows the edition only when it
 * is not the character's (a picker that mixes both), `always` on a detail page.
 */
export function OriginBadges(props: OriginBadgesProps) {
  const badges = useOriginBadges()(props);
  if (badges.length === 0) return null;
  return (
    <View style={styles.badges}>
      {badges.map((badge) => (
        <Badge key={badge.label} label={badge.label} tone={badge.tone} />
      ))}
    </View>
  );
}

/** The same badges for the label of a touchable card: a label replaces what is drawn inside it. */
export function useOriginBadges() {
  const { t } = useT();
  return ({ tier, edition, characterEdition, mode = 'differs' }: OriginBadgesProps) => {
    const badges: { label: string; tone: 'neutral' | 'accent' }[] = [];
    if (edition !== null && (mode === 'always' || edition !== characterEdition)) {
      badges.push(
        edition === '2014' ? { label: t('badge.edition2014'), tone: 'accent' } : { label: t('badge.edition2024'), tone: 'neutral' },
      );
    }
    if (tier === 'index') badges.push({ label: t('origins.official.badge'), tone: 'neutral' });
    if (tier === 'custom') badges.push({ label: t('badge.custom'), tone: 'neutral' });
    return badges;
  };
}

/** A label followed by its badges ("Elf, 2014"). */
export const withBadges = (label: string, badges: readonly { label: string }[]): string =>
  [label, ...badges.map((b) => b.label)].join(', ');

export function SectionTitle({ children }: { children: string }) {
  return (
    <Text variant="headline" color="accent" accessibilityRole="header">
      {children}
    </Text>
  );
}

/** A titled block of the detail page, with a rule above it. */
export function DetailSection({ title, children }: { title: string; children: ReactNode }) {
  return (
    <View style={styles.section}>
      <SectionTitle>{title}</SectionTitle>
      {children}
    </View>
  );
}

/** Catalog markup (paragraphs, "• " lists, "| " tables). */
export function Markup({ text, selectable }: { text: string; selectable?: boolean }) {
  const blocks = useMemo(() => parseDescription(text), [text]);
  return <DescriptionView blocks={blocks} selectable={selectable} />;
}

/** Description typed by the user: paragraphs and "• " lists only. */
export function UserText({ text, selectable }: { text: string; selectable?: boolean }) {
  const blocks = useMemo(() => parsePlainText(text), [text]);
  return <DescriptionView blocks={blocks} selectable={selectable} />;
}

/** The description of an option of the user, in the language of the app or else in the other one. */
export function CustomText({ origin }: { origin: CustomOrigin }) {
  const { locale } = useLocale();
  const text = origin.description[locale].trim() || origin.description[otherLocale(locale)].trim();
  return (
    <>
      {text ? <UserText text={text} selectable={false} /> : null}
      <CustomFeatures origin={origin} />
    </>
  );
}

/** What an option of the user gives: the skills of a background, the features of the others in drawers, by level. */
export function CustomFeatures({ origin }: { origin: CustomOrigin }) {
  const { t } = useT();
  const { locale } = useLocale();
  return (
    <>
      {origin.skills.length > 0 ? (
        <Text variant="body">{[t('origins.customForm.skills'), ...origin.skills.map((s) => `• ${t(`skill.${s}`)}`).sort((a, b) => a.localeCompare(b, locale))].join('\n')}</Text>
      ) : null}
      {origin.features.map((f) => (
        <FeatureDrawer key={f.id} title={localized(f.name, locale)} detail={[
            t('origins.detail.levelHeader', { level: f.level }),
            f.maxUses && `${t('characterForm.maxUses')} ${f.maxUses}`,
            f.recovery && t(`recovery.${f.recovery}`),
            f.cost && t('play.power.cost', { cost: f.cost.amount }),
          ]
            .filter(Boolean)
            .join(' · ')}
        >
          <UserText text={localized(f.description, locale)} selectable={false} />
        </FeatureDrawer>
      ))}
    </>
  );
}

/** A trait or a feature: its name, then its text. */
export function TraitBlock({ name, text }: { name: string; text: string }) {
  return (
    <View style={styles.trait}>
      <Text variant="bodyStrong" selectable>
        {name}
      </Text>
      <Markup text={text} />
    </View>
  );
}

/** Label / value rows in a card ("Size: Medium"). */
export function FactCard({ rows }: { rows: { label: string; value: string; note?: string | null }[] }) {
  return (
    <View style={styles.card}>
      {rows.map((row, i) => (
        <View key={row.label} style={[styles.fact, i === rows.length - 1 && styles.lastFact]}>
          <Text variant="small" color="textMuted" style={styles.factLabel}>
            {row.label}
          </Text>
          <View style={styles.factValue}>
            <Text variant="body" selectable>
              {row.value}
            </Text>
            {row.note ? (
              <Text variant="small" color="textMuted" selectable>
                {row.note}
              </Text>
            ) : null}
          </View>
        </View>
      ))}
    </View>
  );
}

/** Spells an origin grants, each one a link to its page when the spell base has it. */
export function GrantedSpells({
  spells,
  locale,
  levelText,
}: {
  spells: readonly GrantedSpellRef[];
  locale: Locale;
  /** Default: levels of the character, those of a species. */
  levelText?: (level: number) => string;
}) {
  const { t } = useT();
  const router = useRouter();
  const guard = useNavigationGuard();
  const names = useSpellNames(
    spells.map((s) => s.spellSlug),
    locale,
  );
  return (
    <View style={styles.card}>
      {spells.map((s, i) => {
        const name = names.get(s.spellSlug);
        const level = levelText ? levelText(s.level) : s.level <= 1 ? t('origins.detail.spellCantrip') : t('origins.detail.spellAtLevel', { level: s.level });
        const last = i === spells.length - 1;
        const body = (
          <>
            <View style={styles.flex}>
              <Text variant="body" color={name ? 'text' : 'textMuted'}>
                {name ?? s.slug}
              </Text>
              <Text variant="caption" color="textMuted">
                {level}
              </Text>
            </View>
            {name ? <Icon name="chevron-right" color={colors.textMuted} size={18} /> : null}
          </>
        );
        return name ? (
          <PressableScale
            key={`${s.spellSlug}-${s.level}`}
            onPress={() => guard(() => router.push({ pathname: '/spell/[slug]', params: { slug: s.spellSlug } }))}
            accessibilityRole="link"
            accessibilityLabel={`${name}, ${level}`}
            pressedScale={0.99}
            style={[styles.spellRow, last && styles.lastFact]}
          >
            {body}
          </PressableScale>
        ) : (
          <View key={`${s.spellSlug}-${s.level}`} style={[styles.spellRow, last && styles.lastFact]}>
            {body}
          </View>
        );
      })}
    </View>
  );
}

/** "SRD 5.2.1, CC BY 4.0" or "SRD 5.1, CC BY 4.0", as under a spell. */
export function SrdFooter({ edition }: { edition: OriginEdition }) {
  const { t } = useT();
  return (
    <Text variant="caption" color="textFaint" style={styles.footer}>
      {edition === '2014' ? t('spell.sourceSrd51') : t('spell.sourceSrd')}
    </Text>
  );
}

/**
 * What an entry of the official index says about its provenance: "Official option, not in the SRD" and its
 * book. Never a mention of the SRD licence: that is for SRD text only (`SrdFooter`).
 */
export function OfficialLine({ book }: { book: string }) {
  const { t } = useT();
  return (
    <View style={styles.official}>
      <Text variant="bodyStrong" color="accent">
        {t('origins.official.label')}
      </Text>
      <Text variant="small" color="textMuted" selectable>
        {t('origins.official.book', { book })}
      </Text>
    </View>
  );
}

/** Idea of an entry, with its strengths and drawbacks where its kind has them (`digestPoints`), as written for Lorekeeper. */
export function DigestCard({ digest, locale, compact = false }: { digest: OfficialDigest; locale: Locale; compact?: boolean }) {
  const { t } = useT();
  const pick = (text: { en: string; fr: string }) => text[locale].trim() || text[locale === 'fr' ? 'en' : 'fr'];
  const { pros, cons } = digestPoints(digest);
  const points = (title: string, list: OfficialDigest['pros'], mark: string) => list.length === 0 ? null : (
    <View style={styles.points}>
      <Text variant="label" color="textMuted">
        {title}
      </Text>
      {list.map((point, i) => (
        <View key={i} style={styles.point}>
          <Text variant="small" color="accent" accessible={false}>
            {mark}
          </Text>
          <Text variant="small" style={styles.flex} selectable={!compact}>
            {pick(point)}
          </Text>
        </View>
      ))}
    </View>
  );
  return (
    <View style={[styles.digest, compact && styles.digestCompact]}>
      {compact ? null : (
        <Text variant="label" color="accent" accessibilityRole="header">
          {t('origins.official.digestTitle')}
        </Text>
      )}
      <Text variant={compact ? 'small' : 'body'} selectable={!compact}>
        {pick(digest.idea)}
      </Text>
      {points(t('origins.official.pros'), pros, '+')}
      {points(t('origins.official.cons'), cons, '–')}
      {compact ? null : (
        <Text variant="caption" color="textFaint">
          {t('origins.official.digestNote')}
        </Text>
      )}
    </View>
  );
}

/** Where the full text of an official option will go once it can be imported. A statement, not a control. */
export function FullTextSlot() {
  const { t } = useT();
  return (
    <DetailSection title={t('origins.official.fullTextTitle')}>
      <Text variant="small" color="textMuted">
        {t('origins.official.fullTextSlot')}
      </Text>
    </DetailSection>
  );
}

/** Bottom bar of a picker detail: the choose button above the system navigation bar. */
export function ChooseBar({ label, hint, onPress }: { label: string; hint?: string | null; onPress: () => void }) {
  const bottom = useBottomInset(spacing.md);
  return (
    <View style={[styles.bar, { paddingBottom: bottom }]}>
      {hint ? (
        <Text variant="caption" color="textMuted">
          {hint}
        </Text>
      ) : null}
      <Button label={label} icon="check" variant="primary" block onPress={onPress} />
    </View>
  );
}

interface OptionChoiceProps {
  title: string;
  selected: boolean;
  /** Without it the card is read-only. */
  onPress?: () => void;
  badges?: OriginBadgesProps;
  children?: ReactNode;
  /** Links of the card (spells, edit): outside of the part that selects it. */
  footer?: ReactNode;
}

/**
 * Card of a species option (lineage, subrace…). Screen readers get one radio button (the title row) and
 * read the text after it; a tap on that text selects the card as well, so it must not be `selectable`.
 */
export function OptionChoice({ title, selected, onPress, badges, children, footer }: OptionChoiceProps) {
  const badgesOf = useOriginBadges();
  const head = (
    <>
      {onPress ? (
        <View style={[styles.radio, selected && styles.radioOn]}>{selected ? <View style={styles.radioDot} /> : null}</View>
      ) : null}
      <Text variant="item" style={styles.flex}>
        {title}
      </Text>
      {badges ? <OriginBadges {...badges} /> : null}
    </>
  );
  return (
    <View style={[styles.option, selected && styles.optionOn]}>
      {onPress ? (
        <>
          <PressableScale
            onPress={onPress}
            pressedScale={0.99}
            accessibilityRole="radio"
            accessibilityState={{ checked: selected }}
            accessibilityLabel={badges ? withBadges(title, badgesOf(badges)) : title}
            style={styles.optionHead}
          >
            {head}
          </PressableScale>
          <Pressable onPress={onPress} accessible={false} style={styles.optionBody}>
            {children}
          </Pressable>
        </>
      ) : (
        <>
          <View style={styles.optionHead}>{head}</View>
          <View style={styles.optionBody}>{children}</View>
        </>
      )}
      {footer}
    </View>
  );
}

/** "Edit" link of one of the user's own options. */
export function EditLink({ onPress, accessibilityLabel }: { onPress: () => void; accessibilityLabel?: string }) {
  const { t } = useT();
  return (
    <PressableScale
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      hitSlop={{ top: 6, bottom: 6 }}
      style={detailStyles.editLink}
    >
      <Icon name="edit" color={colors.accent} size={16} />
      <Text variant="label" color="accent">
        {t('origins.detail.edit')}
      </Text>
    </PressableScale>
  );
}

/** A detail whose ref resolves to nothing (deleted custom option, catalog changed). Blank while loading. */
export function OriginMissing({ loading }: { loading: boolean }) {
  const { t } = useT();
  return (
    <View style={detailStyles.center}>
      <Stack.Screen options={{ title: '' }} />
      {loading ? null : (
        <>
          <Text variant="headline" style={detailStyles.centerText}>
            {t('origins.detail.notFoundTitle')}
          </Text>
          <Text variant="body" color="textMuted" style={detailStyles.centerText}>
            {t('origins.detail.notFoundBody')}
          </Text>
        </>
      )}
    </View>
  );
}

/** "Constitution +2, Wisdom +1 ; +1 to 2 other abilities of your choice (not Charisma)". */
export function useAbilityBonusText(): (bonuses: AbilityBonuses | null) => string | null {
  const { t } = useT();
  return (bonuses) => {
    if (!bonuses) return null;
    const fixed = (Object.entries(bonuses.fixed) as [Ability, number][]).map(
      ([ability, amount]) => `${t(`ability.${ability}.name`)} ${amount >= 0 ? '+' : ''}${amount}`,
    );
    const choices = bonuses.choices.map((c) => {
      const text =
        c.count === 1
          ? t('origins.detail.abilityChoice.one', { amount: c.amount })
          : t('origins.detail.abilityChoice.many', { amount: c.amount, count: c.count });
      if (c.except.length === 0) return text;
      const except = c.except.map((a) => t(`ability.${a}.name`)).join(', ');
      return `${text} (${t('origins.detail.abilityExcept', { abilities: except })})`;
    });
    return [fixed.join(', '), ...choices].filter((s) => s !== '').join(' · ');
  };
}

export const detailStyles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  content: { paddingHorizontal: screenGutter, gap: spacing.xl, paddingTop: spacing.sm },
  titleBlock: { gap: spacing.xs },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: spacing.sm, paddingHorizontal: screenGutter },
  centerText: { textAlign: 'center' },
  note: { fontStyle: 'italic' },
  stack: { gap: spacing.md },
  editLink: { flexDirection: 'row', alignItems: 'center', alignSelf: 'flex-start', gap: spacing.xs, minHeight: 36 },
});

const styles = StyleSheet.create({
  flex: { flex: 1 },
  badges: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs },
  section: {
    gap: spacing.md,
    paddingTop: spacing.lg,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.borderStrong,
  },
  trait: { gap: spacing.xs },
  card: {
    borderRadius: radii.lg,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    paddingHorizontal: spacing.lg,
  },
  fact: {
    flexDirection: 'row',
    gap: spacing.lg,
    paddingVertical: spacing.md,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.border,
  },
  lastFact: { borderBottomWidth: 0 },
  // Content-sized (never narrower than 104): a longer label ("Caractéristiques") must not break mid-word.
  factLabel: { minWidth: 104, flexShrink: 0 },
  factValue: { flex: 1, gap: spacing.xxs },
  spellRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    minHeight: 56,
    paddingVertical: spacing.sm,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.border,
  },
  footer: { marginTop: spacing.md },
  official: { gap: spacing.xxs },
  digest: {
    gap: spacing.sm,
    padding: spacing.lg,
    borderRadius: radii.lg,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  digestCompact: { padding: 0, borderWidth: 0, backgroundColor: 'transparent', gap: spacing.xs },
  points: { gap: spacing.xxs },
  point: { flexDirection: 'row', gap: spacing.sm },
  bar: {
    gap: spacing.sm,
    paddingTop: spacing.md,
    paddingHorizontal: screenGutter,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.borderStrong,
    backgroundColor: colors.surface,
  },
  option: {
    gap: spacing.sm,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.sm,
    borderRadius: radii.lg,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  optionOn: { borderColor: colors.accent, backgroundColor: colors.accentSubtle },
  optionHead: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, minHeight: 48 },
  optionBody: { gap: spacing.sm },
  radio: {
    width: 22,
    height: 22,
    borderRadius: radii.pill,
    borderWidth: 2,
    borderColor: colors.borderStrong,
    alignItems: 'center',
    justifyContent: 'center',
  },
  radioOn: { borderColor: colors.accent },
  radioDot: { width: 10, height: 10, borderRadius: radii.pill, backgroundColor: colors.accent },
});
