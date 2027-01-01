import { loadSrdSpells } from '../../data/srdSpells';
import { loadSrd51Spells } from '../../data/srd51Spells';
import { DEFAULT_ABILITY_SCORES } from '../abilities';
import { unarmoredDefenses } from '../combat';
import { ARMOR_GROUPS, DEFENSE_SPELLS, DEFENSE_SPELL_IDS, NO_DEFENSES, armorClass, armors, parseDefenses, type Defenses } from '../defenses';

const ac = (dexterity: number, defenses: Partial<Defenses> = {}, more: Partial<Parameters<typeof armorClass>[0]> = {}) =>
  armorClass({ edition: '2024', scores: { ...DEFAULT_ABILITY_SCORES, dexterity, wisdom: 16 }, override: null, unarmored: [], defenses: { ...NO_DEFENSES, ...defenses }, ...more });
const monk = { unarmored: unarmoredDefenses('2024', [{ classId: 'monk', level: 1 }]) };

it('counts all the Dexterity in light armor, 2 at most in medium, none in heavy', () => {
  const of = (armor: string) => [8, 14, 20].map((dex) => ac(dex, { armor }).value);
  expect(of('leather-armor')).toEqual([10, 13, 16]);
  expect(of('breastplate')).toEqual([13, 16, 16]);
  expect(of('plate-armor')).toEqual([18, 18, 18]);
  expect(ac(14).value).toBe(12);
  expect(armors()).toHaveLength(12);
  expect(armors().every((a) => ARMOR_GROUPS.some((g) => g === a.category))).toBe(true);
});

it('adds the shield, which costs a Monk its Unarmored Defense', () => {
  expect(ac(14, { armor: 'chain-mail', shield: true }).value).toBe(18);
  expect([ac(14, {}, monk).value, ac(14, { shield: true }, monk).value]).toEqual([15, 14]);
  const barbarian = { unarmored: unarmoredDefenses('2024', [{ classId: 'barbarian', level: 1 }]), scores: { ...DEFAULT_ABILITY_SCORES, constitution: 18 } };
  expect(ac(10, { shield: true }, barbarian).value).toBe(16);
});

it('Mage Armor does nothing over an armor, and never lowers the Armor Class', () => {
  const spells: Defenses['spells'] = ['mage-armor'];
  expect(ac(16, { spells })).toMatchObject({ value: 16, armored: false });
  expect(ac(16, { spells, armor: 'leather-armor' })).toMatchObject({ value: 14, armored: true });
  expect(ac(14, { spells, shield: true }, monk).value).toBe(17);
  // A typed total: an armor when it is more than the body gives.
  expect(ac(16, { spells }, { override: 13 }).value).toBe(16);
  expect(ac(16, { spells }, { override: 15 })).toMatchObject({ value: 15, armored: true, computed: 13, overridden: true });
});

it('adds the bonuses, then the highest minimum', () => {
  expect(ac(10, { spells: ['shield-of-faith', 'shield', 'haste', 'warding-bond'] }).value).toBe(20);
  expect([ac(10, { spells: ['barkskin'] }).value, ac(10, { spells: ['barkskin'] }, { edition: '2014' }).value]).toEqual([17, 16]);
  expect(ac(10, { armor: 'plate-armor', spells: ['barkskin'] }).value).toBe(18);
  const effects: Defenses['effects'] = [
    { name: 'Anneau test', kind: 'bonus', value: 1, on: true },
    { name: 'Éteint', kind: 'bonus', value: 5, on: false },
    { name: 'Malus test', kind: 'bonus', value: -2, on: true },
  ];
  expect(ac(10, { effects })).toMatchObject({ value: 9, parts: [{ kind: 'unarmored', value: 10 }, { value: 1 }, { value: -2 }] });
  expect(ac(10, { shield: true }, { override: 14 }).value).toBe(16);
});

it('names the spells as the SRD does, in both editions', () => {
  for (const id of DEFENSE_SPELL_IDS) {
    for (const spell of [loadSrdSpells().find((s) => s.slug === id)!, loadSrd51Spells().find((s) => s.slug === `srd51-${id}`)!]) {
      expect([spell.translations?.en?.name, spell.translations?.fr?.name]).toEqual([DEFENSE_SPELLS[id].name.en, DEFENSE_SPELLS[id].name.fr]);
    }
  }
});

it('reads back what is stored, and refuses anything else', () => {
  const full: Defenses = { armor: 'scale-mail', shield: true, spells: ['haste'], effects: [{ name: 'X', kind: 'minimum', value: 16, on: true }] };
  expect(parseDefenses(JSON.stringify(full))).toEqual(full);
  expect([parseDefenses(undefined), parseDefenses('null')]).toEqual([NO_DEFENSES, NO_DEFENSES]);
  const bad = [{ armor: 3 }, { shield: 1 }, { spells: ['fly'] }, { spells: ['haste', 'haste'] }, { effects: [{ name: '', kind: 'bonus', value: 1, on: true }] }, { effects: [{ name: 'X', kind: 'minimum', value: 99, on: true }] }];
  for (const b of bad) expect(parseDefenses(JSON.stringify({ ...full, ...b }))).toBeUndefined();
  expect([parseDefenses('x'), parseDefenses('{}'), parseDefenses('3')]).toEqual([undefined, undefined, undefined]);
});
