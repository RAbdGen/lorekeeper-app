import { useRouter } from 'expo-router';
import { useMemo } from 'react';
import { StyleSheet, View } from 'react-native';

import { DigestCard, Markup, OptionChoice, UserText } from '@/components/origins';
import { Chip } from '@/components/spells';
import { PressableScale, Segmented, Text } from '@/components/ui';
import { useClassCardLine } from '@/components/wiki';
import { indexKey } from '@/data/officialIndex';
import {
  GUIDED_MAX_LEVEL,
  acquiredSkills,
  backgroundSkills,
  originSkills,
  raceSkillSpec,
  chooseClass,
  chooseSubclass,
  classChoiceSpecs,
  classSkillChoice,
  primaryClass,
  requiredClassSkills,
  setClassLevel,
  srdClass,
  stepLogic,
  toggled,
} from '@/features/creation';
import { localized, otherLocale, subclassEntries } from '@/features/origins';
import { useClassName, useCustomClasses } from '@/hooks/useClassName';
import { useClassIds } from '@/hooks/useClassIds';
import { useNavigationGuard } from '@/hooks/useNavigationGuard';
import { sortByLabel, useLocale, useT } from '@/i18n';
import { SKILL_IDS, isSrdClassId, type ClassId } from '@/rules';
import { colors, radii, spacing } from '@/theme';
import { OriginChoices } from './OriginChoices';
import { Heading, Intro } from './parts';
import type { StepProps } from './types';

/** The classes of the SRD and the user's own, with their level. */
export function ClassStep({ ctx, update }: StepProps) {
  const { t } = useT();
  const { locale } = useLocale();
  const router = useRouter();
  const guard = useNavigationGuard();
  const cardLine = useClassCardLine();
  const chosen = primaryClass(ctx.choices);
  const level = ctx.choices.classes[0].level;
  const ordered = useClassIds();
  const custom = useCustomClasses();
  const nameOf = useClassName();
  const levels = Array.from({ length: GUIDED_MAX_LEVEL }, (_, i) => ({ value: String(i + 1), label: String(i + 1) }));
  // 2014: level 1, and the wiki and the digests are the 2024 ones (there is no 2014 class text in the data).
  const is2014 = ctx.edition === '2014';
  const detailsLink = (id: ClassId) => (
    <PressableScale
      onPress={() => guard(() => router.push({ pathname: '/wiki/class/[id]', params: { id } }))}
      accessibilityRole="link"
      accessibilityLabel={t('creation.detailsLabel', { name: nameOf(id) })}
      hitSlop={{ top: 6, bottom: 6 }}
      style={styles.link}
    >
      <Text variant="label" color="accent">
        {t('creation.details')}
      </Text>
    </PressableScale>
  );
  return (
    <>
      <Intro text={t('creation.guide.class.intro')} />
      {is2014 ? (
        <Text variant="small" color="textMuted">
          {t('creation.guide.class.note2014')}
        </Text>
      ) : (
        <>
          <Heading>{t('creation.guide.class.levelTitle')}</Heading>
          <Text variant="small" color="textMuted">
            {t('creation.guide.class.levelHelp')}
          </Text>
          <Segmented
            options={levels}
            value={String(Math.min(level, GUIDED_MAX_LEVEL))}
            onChange={(value) => update((c) => setClassLevel(c, Number(value)))}
            accessibilityLabel={t('creation.guide.class.levelTitle')}
          />
        </>
      )}
      <View style={styles.list} accessibilityRole="radiogroup" accessibilityLabel={t('creation.step.class')}>
        {ordered.map((id) => {
          if (!isSrdClassId(id)) {
            const own = custom.get(id);
            if (!own) return null;
            const description = own.description[locale].trim() || own.description[otherLocale(locale)].trim();
            return (
              <OptionChoice
                key={id}
                title={nameOf(id)}
                selected={chosen?.classId === id}
                onPress={() => update((c) => chooseClass(c, id))}
                badges={{ tier: 'custom', edition: null }}
                // The page of one of the user's own classes is not tied to an edition.
                footer={detailsLink(id)}
              >
                <Text variant="small" color="textMuted">
                  {is2014 && own.savingThrows.length > 0
                    ? t('creation.guide.class.card2014', { die: own.hitDie, list: own.savingThrows.map((a) => t(`ability.${a}.name`)).join(', ') })
                    : `${t('wiki.class.hitDie')} · ${cardLine(id)}`}
                </Text>
                {!is2014 && own.savingThrows.length > 0 ? (
                  <Text variant="small" color="textFaint">
                    {t('creation.guide.class.saves', { list: own.savingThrows.map((a) => t(`ability.${a}.name`)).join(', ') })}
                  </Text>
                ) : null}
                {description ? <UserText text={description} selectable={false} /> : null}
              </OptionChoice>
            );
          }
          const cls = srdClass(id);
          const digest = is2014 ? undefined : ctx.lookup.catalog.digests.get(indexKey({ kind: 'class', edition: '2024', id }));
          return (
            <OptionChoice
              key={id}
              title={t(`class.${id}`)}
              selected={chosen?.classId === id}
              onPress={() => update((c) => chooseClass(c, id))}
              footer={is2014 ? undefined : detailsLink(id)}
            >
              {is2014 ? (
                <Text variant="small" color="textMuted">
                  {t('creation.guide.class.card2014', { die: cls.hitDie, list: cls.savingThrows.map((a) => t(`ability.${a}.name`)).join(', ') })}
                </Text>
              ) : (
                <>
                  <Text variant="small" color="textMuted">
                    {cardLine(id)}
                  </Text>
                  <Text variant="small" color="textFaint">
                    {t('creation.guide.class.saves', { list: cls.savingThrows.map((a) => t(`ability.${a}.name`)).join(', ') })}
                  </Text>
                </>
              )}
              {digest ? <DigestCard digest={digest} locale={locale} compact /> : null}
            </OptionChoice>
          );
        })}
      </View>
    </>
  );
}

/** The skills of the class, then each option the data lists for it. */
export function ClassChoicesStep({ ctx, update }: StepProps) {
  const { t } = useT();
  const { locale } = useLocale();
  const chosen = primaryClass(ctx.choices);
  if (!chosen) return null;
  const skills = classSkillChoice(ctx.edition, chosen.classId);
  const count = requiredClassSkills(ctx);
  const own = !isSrdClassId(chosen.classId);
  const { classSkills, classOptions, raceSkills } = ctx.choices;
  const acquired = acquiredSkills(ctx);
  const granted = originSkills(ctx);
  const race = raceSkillSpec(ctx);
  // The skills of the race are asked here too (2014 Half-Elf), from all skills but those the background or the class already have.
  const raceOffered = SKILL_IDS.filter((s) => (!backgroundSkills(ctx).includes(s) && !classSkills.includes(s)) || raceSkills.includes(s));
  // A skill taken twice (the background changed afterwards) stays visible, so that it can be given up.
  const offered = skills.from.filter((s) => !granted.includes(s) || classSkills.includes(s));
  const specs = classChoiceSpecs(chosen.classId, chosen.level, ctx.edition);
  return (
    <>
      <Intro text={t('creation.guide.classChoices.intro')} />
      {acquired.length > 0 ? (
        <View style={styles.acquired}>
          <Heading>{t('creation.guide.classChoices.acquiredTitle')}</Heading>
          {acquired.map(({ source, skills }) => (
            <Text key={source} variant="body">
              {t(`creation.guide.classChoices.acquired.${source}`, { list: skills.map((s) => t(`skill.${s}`)).sort((a, b) => a.localeCompare(b, locale)).join(', ') })}
            </Text>
          ))}
        </View>
      ) : null}
      {race.pick > 0 ? (
        <>
          <Heading>{t('creation.guide.classChoices.raceSkillsTitle')}</Heading>
          <Text variant="small" color="textMuted">
            {t('creation.guide.classChoices.raceSkillsCount', { picked: raceSkills.length, count: race.pick })}
          </Text>
          <View style={styles.chips} accessibilityLabel={t('creation.guide.classChoices.raceSkillsTitle')}>
            {sortByLabel(raceOffered, (s) => t(`skill.${s}`), locale).map((skill) => (
              <Chip
                key={skill}
                label={t(`skill.${skill}`)}
                selected={raceSkills.includes(skill)}
                onPress={() => update((c) => ({ ...c, raceSkills: toggled(c.raceSkills, skill, race.pick) }))}
              />
            ))}
          </View>
        </>
      ) : null}
      {count > 0 || classSkills.length > 0 ? (
        <>
          <Heading>{t('creation.guide.classChoices.skillsTitle')}</Heading>
          <Text variant="small" color="textMuted">
            {t('creation.guide.classChoices.skillsCount', { picked: classSkills.length, count })}
          </Text>
          <View style={styles.chips} accessibilityLabel={t('creation.guide.classChoices.skillsTitle')}>
            {sortByLabel(offered, (s) => t(`skill.${s}`), locale).map((skill) => (
              <Chip
                key={skill}
                label={t(`skill.${skill}`)}
                selected={classSkills.includes(skill)}
                onPress={() => update((c) => ({ ...c, classSkills: toggled(c.classSkills, skill, count) }))}
              />
            ))}
          </View>
        </>
      ) : (
        <Text variant="small" color="textMuted">
          {t('creation.guide.classChoices.noSkills')}
        </Text>
      )}
      {specs.map((spec) => {
        const picked = classOptions[spec.id] ?? [];
        return (
          <View key={spec.id} style={styles.list} accessibilityRole="radiogroup" accessibilityLabel={localized(spec.name, locale)}>
            <Heading>{localized(spec.name, locale)}</Heading>
            <Text variant="small" color="textMuted">
              {t('creation.guide.classChoices.pickCount', { count: spec.count, picked: picked.length })}
            </Text>
            {sortByLabel(spec.options, (o) => localized(o.name, locale), locale).map((option) => {
              const selected = picked.includes(option.id);
              return (
                <OptionChoice
                  key={option.id}
                  title={localized(option.name, locale)}
                  selected={selected}
                  onPress={() =>
                    update((c) => {
                      const now = c.classOptions[spec.id] ?? [];
                      const next = spec.count === 1 ? [option.id] : toggled(now, option.id, spec.count);
                      return { ...c, classOptions: { ...c.classOptions, [spec.id]: next } };
                    })
                  }
                >
                  {option.requires ? (
                    <Text variant="caption" color="textMuted">
                      {t('creation.guide.classChoices.requires', { text: localized(option.requires, locale) })}
                    </Text>
                  ) : null}
                  {selected || spec.options.length <= 4 ? <Markup text={localized(option.text, locale)} /> : null}
                </OptionChoice>
              );
            })}
          </View>
        );
      })}
      {own ? null : (
        <Text variant="small" color="textMuted">
          {t(ctx.edition === '2014' ? 'creation.guide.classChoices.notGuided2014' : 'creation.guide.classChoices.notGuided')}
        </Text>
      )}
    </>
  );
}

/** The subclasses of the class: the SRD one, the index's, the user's own. */
export function SubclassStep({ ctx, update, optionsFailed, retryOptions }: StepProps) {
  const { t } = useT();
  const { locale } = useLocale();
  const nameOf = useClassName();
  const { lookup, choices } = ctx;
  const classId = choices.classes[0].classId;
  const entries = useMemo(() => (classId ? subclassEntries(lookup, classId, locale) : []), [lookup, classId, locale]);
  // Nothing chosen and nothing asked: the user's own class has no subclass yet.
  const none = choices.classes[0].subclass === null && stepLogic('subclass').errors(ctx).length === 0;
  return (
    <OriginChoices
      kind="subclass"
      classId={classId ?? undefined}
      label={t('origins.title.subclass', { class: classId ? nameOf(classId) : '' })}
      intro={t(none ? 'creation.guide.subclass.none' : 'creation.guide.subclass.intro')}
      entries={entries}
      current={choices.classes[0].subclass}
      onChoose={(entry) => update((c) => chooseSubclass(c, entry.ref, entry.name))}
      ctx={ctx}
      optionsFailed={optionsFailed}
      retryOptions={retryOptions}
    />
  );
}

const styles = StyleSheet.create({
  list: { gap: spacing.md },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  acquired: {
    gap: spacing.sm,
    padding: spacing.lg,
    borderRadius: radii.lg,
    borderWidth: 1,
    borderColor: colors.accent,
    backgroundColor: colors.accentSubtle,
  },
  link: { alignSelf: 'flex-start', minHeight: 36, justifyContent: 'center' },
});
