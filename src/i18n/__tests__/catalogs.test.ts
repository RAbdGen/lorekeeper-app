import { CHARACTER_SPELL_STATUSES } from '../../db/characterSpells';
import { ALIGNMENTS, COINS, FEATURE_RECOVERIES, FEATURE_SOURCES, PROFICIENCY_KINDS } from '../../db/characters';
import { SKILL_IDS } from '../../rules/skills';
import { LOCALES, SPELL_SCHOOLS } from '../../db/spells';
import { ABILITIES } from '../../rules/abilities';
import { CLASS_IDS } from '../../rules/classes';
import { CUSTOM_ORIGIN_KINDS } from '../../db/customOrigins';
import { loadSrdOrigins } from '../../data/origins';
import { en, fr } from '../catalogs';
import { ORIGIN_DAMAGE_TYPES } from '../originCatalogs';
import { THEME_IDS } from '../../theme/themes';

function flatten(value: unknown, prefix = ''): Record<string, unknown> {
  if (typeof value !== 'object' || value === null) return { [prefix]: value };
  return Object.entries(value).reduce<Record<string, unknown>>(
    (acc, [key, child]) => Object.assign(acc, flatten(child, prefix ? `${prefix}.${key}` : key)),
    {},
  );
}

describe('catalogs', () => {
  const flatEn = flatten(en);
  const flatFr = flatten(fr);

  it('have the same keys in French and English', () => {
    expect(Object.keys(flatFr).sort()).toEqual(Object.keys(flatEn).sort());
  });

  it('have no empty value', () => {
    for (const flat of [flatEn, flatFr]) {
      for (const [key, value] of Object.entries(flat)) {
        expect(typeof value).toBe('string');
        expect((value as string).trim()).not.toBe('');
        expect(key).not.toBe('');
      }
    }
  });

  it('use the same interpolation placeholders in both languages', () => {
    const placeholders = (s: string) => (s.match(/{{\w+}}/g) ?? []).sort();
    for (const key of Object.keys(flatEn)) {
      expect(placeholders(flatFr[key] as string)).toEqual(placeholders(flatEn[key] as string));
    }
  });

  it('cover every domain code', () => {
    for (const catalog of [en, fr]) {
      expect(Object.keys(catalog.school).sort()).toEqual([...SPELL_SCHOOLS].sort());
      expect(Object.keys(catalog.class).sort()).toEqual([...CLASS_IDS].sort());
      expect(Object.keys(catalog.alignment).sort()).toEqual([...ALIGNMENTS].sort());
      expect(Object.keys(catalog.ability).sort()).toEqual([...ABILITIES].sort());
      expect(Object.keys(catalog.spell.cantripOf).sort()).toEqual([...SPELL_SCHOOLS].sort());
      expect(Object.keys(catalog.spell.languageName).sort()).toEqual([...LOCALES].sort());
      expect(Object.keys(catalog.skill).sort()).toEqual([...SKILL_IDS].sort());
      expect(Object.keys(catalog.featureSource).sort()).toEqual([...FEATURE_SOURCES].sort());
      expect(Object.keys(catalog.recovery).sort()).toEqual([...FEATURE_RECOVERIES, 'none'].sort());
      expect(Object.keys(catalog.proficiencyKind).sort()).toEqual([...PROFICIENCY_KINDS].sort());
      expect(Object.keys(catalog.coin).sort()).toEqual([...COINS].sort());
      expect(Object.keys(catalog.spellStatus).sort()).toEqual([...CHARACTER_SPELL_STATUSES].sort());
      expect(Object.keys(catalog.origins.customForm.kind).sort()).toEqual([...CUSTOM_ORIGIN_KINDS].sort());
      expect(Object.keys(catalog.theme.name).sort()).toEqual([...THEME_IDS].sort());
    }
  });

  it('cover every code of the origin catalog (sizes, option kinds, damage types)', () => {
    const origins = loadSrdOrigins();
    const sizes = new Set(origins.species.flatMap((s) => s.sizes));
    const optionKinds = new Set(origins.species.flatMap((s) => s.options.map((o) => o.kind)));
    const damageTypes = new Set(origins.species.flatMap((s) => s.options.flatMap((o) => (o.damageType ? [o.damageType] : []))));
    expect([...damageTypes].sort()).toEqual([...ORIGIN_DAMAGE_TYPES].sort());
    for (const catalog of [en, fr]) {
      for (const size of sizes) expect(catalog.origins.size[size]).toBeTruthy();
      for (const kind of optionKinds) {
        expect(catalog.origins.optionKind[kind]).toBeTruthy();
        expect(catalog.origins.chooseOption[kind]).toBeTruthy();
        expect(catalog.origins.optionCount[kind].many).toContain('{{count}}');
      }
      for (const type of ORIGIN_DAMAGE_TYPES) expect(catalog.origins.damageType[type]).toBeTruthy();
    }
  });

  it('use the French SRD 5.2.1 names of the 18 skills (table « Compétences »)', () => {
    expect(fr.skill).toEqual({
      acrobatics: 'Acrobaties',
      'animal-handling': 'Dressage',
      arcana: 'Arcanes',
      athletics: 'Athlétisme',
      deception: 'Tromperie',
      history: 'Histoire',
      insight: 'Intuition',
      intimidation: 'Intimidation',
      investigation: 'Investigation',
      medicine: 'Médecine',
      nature: 'Nature',
      perception: 'Perception',
      performance: 'Représentation',
      persuasion: 'Persuasion',
      religion: 'Religion',
      'sleight-of-hand': 'Escamotage',
      stealth: 'Discrétion',
      survival: 'Survie',
    });
    expect(fr.sheet.passivePerception).toBe('Perception passive');
    expect(fr.sheet.hitDice).toBe('Dés de vie');
    expect(fr.sheet.armorClassShort).toBe('CA');
    expect(fr.sheet.inspiration).toBe('Inspiration héroïque');
    expect(fr.sheet.deathSaves).toBe('Jets de sauvegarde contre la mort');
    expect(Object.values(fr.coin).map((c) => c.abbr)).toEqual(['pc', 'pa', 'pe', 'po', 'pp']);
  });

  it('spell the French cantrip line with the right elision', () => {
    expect(fr.spell.cantripOf.evocation).toBe('Sort mineur d’évocation');
    expect(fr.spell.cantripOf.necromancy).toBe('Sort mineur de nécromancie');
    expect(fr.spell.cantripOf.conjuration).toBe('Sort mineur d’invocation');
    expect(fr.spell.levelOf).toBe('{{school}} de niveau {{level}}');
  });

  it('use the official French SRD 5.2.1 terms', () => {
    expect(fr.class.sorcerer).toBe('Ensorceleur');
    expect(fr.class.warlock).toBe('Occultiste');
    expect(fr.class.ranger).toBe('Rôdeur');
    expect(fr.school.conjuration).toBe('Invocation');
    expect(fr.school.necromancy).toBe('Nécromancie');
    expect(fr.alignment['lawful-good']).toBe('Loyal Bon');
    expect(fr.ability.wisdom.abbr).toBe('SAG');
    expect(fr.spellLevel.cantrip).toBe('Sort mineur');
  });
});
