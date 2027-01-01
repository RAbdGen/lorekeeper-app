import type { LocalizedText } from '../../data/origins';
import type { Character } from '../../db/characters';
import type { CharacterSpell } from '../../db/characterSpells';
import type { Locale } from '../../db/spells';
import { findDice } from '../../rules/dice';
import { attackBonuses, type AttackBonus, type AttackBonuses, type BonusTarget } from '../../rules/attackBonuses';
import type { AttackBuild, DamageDice } from '../../rules/attacks';
import { bonusFormula, type FeatureBonus } from '../../rules/featureBonus';
import type { RulesEdition } from '../../rules/spellcasting';
import { weaponsOf } from '../../rules/weapons';
import type { OriginLookup } from '../origins/catalog';
import { normalizeText } from '../spells/normalize';
import { autoFeatures } from './autoFeatures';

type Sheet = Pick<Character, 'edition' | 'level' | 'abilities' | 'classes' | 'species' | 'speciesRef' | 'speciesOptionRef' | 'features'>;

const SLUG_2014 = /^srd51-/;

/** The attack of a sheet, as the bonuses see it. */
export function attackTarget({ build, damage }: { build: AttackBuild | null; damage: string }, edition: RulesEdition): BonusTarget {
  if (build) return { weapon: weaponsOf(edition).find((w) => w.id === build.weapon) ?? null, ability: build.ability, dice: build.dice };
  const [term] = findDice(damage)[0]?.terms ?? [];
  return { weapon: null, ability: undefined, dice: term ? { count: term.count, sides: term.sides as DamageDice['sides'] } : null };
}

/**
 * What can be added to an attack: by the rules (`attackBonuses`), by the features typed on the sheet, and by those of
 * the user's own options at their level.
 */
export function sheetAttackBonuses(
  character: Sheet,
  spells: readonly Pick<CharacterSpell, 'spell'>[],
  target: BonusTarget,
  lookup: OriginLookup,
  locale: Locale,
): AttackBonuses {
  const names = new Set(character.features.map((f) => normalizeText(f.name)));
  const known = new Map<string, RulesEdition>(
    spells.map(({ spell: { slug } }) => [slug.replace(SLUG_2014, ''), SLUG_2014.test(slug) ? '2014' : '2024'] as const),
  );
  const found = attackBonuses(
    {
      edition: character.edition,
      level: Math.max(1, character.level),
      classes: character.classes,
      scores: character.abilities,
      speciesRef: character.speciesRef,
      speciesOptionRef: character.speciesOptionRef,
      has: (name: LocalizedText) => names.has(normalizeText(name.fr)) || names.has(normalizeText(name.en)),
      spell: (slug) => known.get(slug) ?? null,
    },
    target,
  );
  const typed = (id: string, name: string, bonus: FeatureBonus, gained: number): AttackBonus[] => {
    if (!fits(bonus, target)) return [];
    const formula = bonusFormula(bonus, gained, character.abilities);
    return [
      {
        id,
        name: { fr: name, en: name },
        ...(bonus.target === 'attack' ? { attack: formula } : { damage: formula, type: bonus.type }),
        mode: bonus.always ? 'always' : 'lasting',
        mine: true,
      },
    ];
  };
  const own = [
    ...character.features.flatMap((f) => (f.bonus ? typed(`own:${f.id}`, f.name, f.bonus, character.level - 1) : [])),
    ...autoFeatures(character, lookup, locale).flatMap((g) => g.features.flatMap((f) => (f.bonus ? typed(f.key, f.name, f.bonus.value, f.bonus.gained) : []))),
  ];
  return { ...found, bonuses: [...own, ...found.bonuses] };
}

function fits({ weapons }: FeatureBonus, { weapon, beast }: BonusTarget): boolean {
  const kind = beast ?? weapon?.kind;
  if (weapons === 'any' || kind === undefined) return true;
  if (weapons === 'sneak') return kind === 'ranged' || (weapon?.properties.includes('finesse') ?? false);
  return kind === weapons;
}
