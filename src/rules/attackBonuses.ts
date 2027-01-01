import { loadSrdClass } from '../data/classes';
import { loadSrd51Class } from '../data/classes51';
import type { LocalizedText } from '../data/origins';
import { abilityModifier, type Ability, type AbilityScores } from './abilities';
import type { DamageDice, DamageType } from './attacks';
import type { DiceFormula } from './dice';
import type { RulesEdition, SlotLevel } from './spellcasting';
import { isUnarmed, martialArtsDie } from './weapons';
import type { Weapon } from '../data/equipment';

/** What can be added to an attack, or changes its dice. */
export interface AttackBonus {
  id: string;
  name: LocalizedText;
  /** Added to the attack roll. */
  attack?: DiceFormula;
  damage?: DiceFormula;
  /** Of `damage`. Null: the type of the weapon. `choice`: the player picks it as the attack hits. */
  type?: DamageType | 'choice' | null;
  /** Added to a Critical Hit only, and not doubled. */
  critical?: DiceFormula;
  /** Takes the place of the dice of the weapon. */
  dice?: Pick<DamageDice, 'count' | 'sides'>;
  /** The 1s and 2s of the damage dice: rolled again once, or read as 3. */
  lowDice?: 'reroll' | 'three';
  /** `always`: nothing to choose. `lasting`: stays on from one attack to the next (Rage). `once`: for this attack. */
  mode: 'always' | 'lasting' | 'once';
  /** Only one of the same group at a time. */
  group?: string;
  /** Read in the text of a feature or a spell of the user (`textBonus.ts`): to check before counting on it. */
  read?: boolean;
  /** False: not something the sheet says the character has (a spell of an ally). */
  mine: boolean;
}

/** Extra damage paid with a spell slot once the attack has hit. */
export interface SlotStrike {
  id: string;
  name: LocalizedText;
  type: DamageType;
  minLevel: SlotLevel;
  pactOnly: boolean;
  /** One die more against a Fiend or an Undead. */
  fiend: boolean;
  damage: (slotLevel: SlotLevel, fiendOrUndead: boolean) => DiceFormula;
}

export interface BonusSource {
  edition: RulesEdition;
  /** Of the character. */
  level: number;
  classes: readonly { classId: string; level: number; subclassRef?: string | null }[];
  scores: AbilityScores;
  speciesRef: string | null;
  speciesOptionRef: string | null;
  /** Whether the sheet has a feature of this name (a Fighting Style, an Invocation). */
  has: (name: LocalizedText) => boolean;
  /** The edition of the spell the character has, by the slug of the 2024 one. */
  spell: (slug: string) => RulesEdition | null;
}

/** The attack. Without a weapon of the list, nothing is known of it: everything it could have is offered. */
export interface BonusTarget {
  weapon: Weapon | null;
  /** Undefined: not known (an attack typed by hand). */
  ability: Ability | null | undefined;
  /** Its dice; the first one counts for the extra dice of a Critical Hit. */
  dice: Pick<DamageDice, 'count' | 'sides'> | null;
  /** The attack of an animal (Wild Shape): never a spell nor a weapon. */
  beast?: 'melee' | 'ranged';
}

export interface AttackBonuses {
  bonuses: AttackBonus[];
  strikes: SlotStrike[];
  /** The lowest roll that is a Critical Hit. */
  criticalFrom: number;
}

export const diceFormula = (count: number, sides: number): DiceFormula => ({ terms: [{ count, sides, sign: 1 }], constant: 0 });
const flat = (constant: number): DiceFormula => ({ terms: [], constant });

/** The formula with the dice and the bonus of the others. */
export const addFormulas = (base: DiceFormula, others: readonly DiceFormula[]): DiceFormula => ({
  terms: [base, ...others].flatMap((f) => f.terms),
  constant: [base, ...others].reduce((sum, f) => sum + f.constant, 0),
});

/** A Critical Hit: every die twice, then what is added to it alone. */
export const criticalFormula = ({ terms, constant }: DiceFormula, extras: readonly DiceFormula[] = []): DiceFormula =>
  addFormulas({ terms: terms.map((t) => ({ ...t, count: t.count * 2 })), constant }, extras);

const text = (en: string, fr: string): LocalizedText => ({ en, fr });

/** SRD names of what a sheet may hold, and of the spells an ally casts: the sheet only has those of the character. */
const NAMES = {
  archery: text('Archery', 'Archerie'),
  dueling: text('Dueling', 'Duel'),
  greatWeapon: text('Great Weapon Fighting', 'Armes à deux mains'),
  twoWeapons: text('Two-Weapon Fighting', 'Combat à deux armes'),
  potent: text('Potent Spellcasting', 'Incantation puissante'),
  divineStrike: text('Divine Strike', 'Impact divin'),
  primalStrike: text('Primal Strike', 'Attaques primitives'),
  hordeBreaker: text('Horde Breaker', 'Briseur de hordes'),
  agonizing: text('Agonizing Blast', 'Décharge déchirante'),
  lifedrinker: text('Lifedrinker', 'Buveuse de vie'),
  eldritchSmite: text('Eldritch Smite', 'Frappe occulte'),
  irresistible: text('Boon of Irresistible Offense', 'Faveur d’attaque irrésistible'),
};

/** SRD 5.1 and 5.2.1: the table or the text of each feature gives the numbers, by the level of the class. */
export function attackBonuses(source: BonusSource, target: BonusTarget): AttackBonuses {
  const { edition, classes, scores, has } = source;
  const { weapon, ability, beast } = target;
  const is2024 = edition === '2024';
  const bonuses: AttackBonus[] = [];
  const add = (bonus: Omit<AttackBonus, 'mine'> & { mine?: boolean }) => bonuses.push({ mine: true, ...bonus });
  const levelOf = (id: string) => classes.find((c) => c.classId === id)?.level ?? 0;
  const levelWith = (subclass: string) => classes.find((c) => c.subclassRef === `srd:${edition}:${subclass}`)?.level ?? 0;
  const modifier = (a: Ability) => abilityModifier(scores[a]);
  const classData = (id: 'rogue' | 'barbarian' | 'monk' | 'paladin') => (is2024 ? loadSrdClass(id) : loadSrd51Class(id));
  const nameOf = (id: 'rogue' | 'barbarian' | 'monk' | 'paladin', feature: string) => classData(id).features.find((f) => f.id === feature)!.name;
  const column = (id: 'barbarian', name: string, level: number) => classData(id).levels[level - 1]?.values[name];

  const unknown = weapon === null && !beast;
  const unarmed = isUnarmed(weapon);
  const melee = unknown || beast === 'melee' || weapon?.kind === 'melee';
  const ranged = unknown || beast === 'ranged' || weapon?.kind === 'ranged';
  const property = (id: string) => unknown || (weapon?.properties.includes(id) ?? false);
  const strong = ability === undefined || ability === 'strength';
  const weaponDie = target.dice && target.dice.sides > 1 ? diceFormula(1, target.dice.sides) : null;

  // --- The weapon itself
  if (weapon?.versatile) {
    const [count, sides] = weapon.versatile.split('d').map(Number);
    add({ id: 'two_hands', name: text('Two hands', 'À deux mains'), dice: { count, sides: sides as DamageDice['sides'] }, mode: 'lasting', group: 'dice' });
  }
  const added = ability ? modifier(ability) : 0;
  // "You don't add your ability modifier to the extra attack's damage unless that modifier is negative."
  if (weapon?.properties.includes('light') && added > 0 && !has(NAMES.twoWeapons)) {
    add({ id: 'off_hand', name: text('Extra attack (Light)', 'Attaque supplémentaire (Légère)'), damage: flat(-added), type: null, mode: 'once' });
  }

  // --- Barbarian
  const barbarian = levelOf('barbarian');
  const rage = barbarian > 0 ? Number(column('barbarian', 'rage-damage', barbarian) ?? 0) : 0;
  if (rage > 0 && strong && (melee || is2024)) {
    add({ id: 'rage', name: nameOf('barbarian', 'rage'), damage: flat(rage), type: null, mode: 'lasting' });
    if (is2024 && levelWith('path-of-the-berserker') >= 3) {
      add({ id: 'frenzy', name: text('Frenzy', 'Frénésie'), damage: diceFormula(rage, 6), type: null, mode: 'once' });
    }
    if (is2024 && barbarian >= 9) {
      add({ id: 'brutal_strike', name: nameOf('barbarian', 'brutal-strike'), damage: diceFormula(barbarian >= 17 ? 2 : 1, 10), type: null, mode: 'once' });
    }
  }
  if (!is2024 && barbarian >= 9 && melee && weaponDie) {
    const count = barbarian >= 17 ? 3 : barbarian >= 13 ? 2 : 1;
    add({ id: 'brutal_critical', name: nameOf('barbarian', 'brutal-critical'), critical: diceFormula(count, weaponDie.terms[0].sides), mode: 'always' });
  }

  // --- Rogue
  const rogue = levelOf('rogue');
  if (rogue > 0 && !beast && (ranged || property('finesse'))) {
    add({ id: 'sneak_attack', name: nameOf('rogue', 'sneak-attack'), damage: diceFormula(Math.ceil(rogue / 2), 6), type: null, mode: 'once' });
  }

  // --- Monk: its die in place of that of a Monk weapon, when it is a better one
  const monk = levelOf('monk');
  const monkWeapon =
    unknown ||
    (weapon?.kind === 'melee' &&
      (is2024
        ? weapon.category === 'simple' || weapon.properties.includes('light')
        : weapon.id === 'shortsword' || (weapon.category === 'simple' && !weapon.properties.includes('two-handed') && !weapon.properties.includes('heavy'))));
  if (monk > 0 && monkWeapon) {
    const sides = martialArtsDie(edition, monk);
    if (sides !== null && (!target.dice || sides > target.dice.count * target.dice.sides)) {
      add({ id: 'martial_arts', name: nameOf('monk', 'martial-arts'), dice: { count: 1, sides }, mode: 'lasting', group: 'dice' });
    }
  }

  // --- Cleric and Druid
  const cleric = levelOf('cleric');
  const druid = levelOf('druid');
  const withWeapon = !beast && !unarmed;
  if (is2024 && cleric >= 7 && withWeapon && !has(NAMES.potent)) {
    add({ id: 'divine_strike', name: NAMES.divineStrike, damage: diceFormula(cleric >= 14 ? 2 : 1, 8), type: 'choice', mode: 'once' });
  }
  const life = levelWith('life-domain');
  if (!is2024 && life >= 8 && withWeapon) {
    add({ id: 'divine_strike', name: text('Divine Strike', 'Frappe divine'), damage: diceFormula(life >= 14 ? 2 : 1, 8), type: 'radiant', mode: 'once' });
  }
  if (is2024 && druid >= 7 && !unarmed && !has(NAMES.potent)) {
    add({ id: 'primal_strike', name: NAMES.primalStrike, damage: diceFormula(druid >= 15 ? 2 : 1, 8), type: 'choice', mode: 'once' });
  }

  // --- Fighting Styles: those of the sheet, or to pick under the others for a class that has one
  const styled = levelOf('fighter') >= 1 || levelOf('paladin') >= 2 || levelOf('ranger') >= 2;
  const style = (name: LocalizedText, bonus: Omit<AttackBonus, 'mine' | 'name'>) => {
    const mine = has(name);
    if (mine || styled) add({ ...bonus, name, mine, mode: mine ? bonus.mode : 'lasting' });
  };
  if (!beast) {
    if (ranged) style(NAMES.archery, { id: 'archery', attack: flat(2), mode: unknown ? 'lasting' : 'always' });
    if (melee && !unarmed && (unknown || !property('two-handed')) && (!is2024 || has(NAMES.dueling))) {
      style(NAMES.dueling, { id: 'dueling', damage: flat(2), type: null, mode: 'lasting' });
    }
    if (melee && (property('two-handed') || property('versatile'))) {
      style(NAMES.greatWeapon, { id: 'great_weapon', lowDice: is2024 ? 'three' : 'reroll', mode: 'lasting' });
    }
  }

  // --- Paladin and Ranger
  const paladin = levelOf('paladin');
  if (paladin >= 11 && melee && !beast) {
    add({ id: 'radiant_strikes', name: nameOf('paladin', is2024 ? 'radiant-strikes' : 'improved-divine-smite'), damage: diceFormula(1, 8), type: 'radiant', mode: 'always' });
  }
  if (levelWith('oath-of-devotion') >= 3 && withWeapon && (melee || !is2024)) {
    add({ id: 'sacred_weapon', name: text('Sacred Weapon', 'Arme sacrée'), attack: flat(Math.max(1, modifier('charisma'))), mode: 'lasting' });
  }
  if (levelWith('hunter') >= 3 && withWeapon && !has(NAMES.hordeBreaker)) {
    add({ id: 'colossus_slayer', name: text('Colossus Slayer', 'Goût du sang'), damage: diceFormula(1, 8), type: null, mode: 'once' });
  }
  const ranger = levelOf('ranger');
  const wisdom = modifier('wisdom');
  if (!is2024 && ranger >= 20 && wisdom !== 0) {
    const name = text('Foe Slayer', 'Tueur implacable');
    add({ id: 'foe_slayer_attack', name, attack: flat(wisdom), mode: 'once', group: 'foe_slayer' });
    add({ id: 'foe_slayer_damage', name, damage: flat(wisdom), type: null, mode: 'once', group: 'foe_slayer' });
  }

  // --- Warlock
  const warlock = levelOf('warlock');
  const charisma = modifier('charisma');
  if (warlock >= (is2024 ? 9 : 12) && !beast) {
    add({
      id: 'lifedrinker',
      name: NAMES.lifedrinker,
      damage: is2024 ? diceFormula(1, 6) : flat(Math.max(1, charisma)),
      type: is2024 ? 'choice' : 'necrotic',
      mode: is2024 ? 'once' : 'lasting',
      mine: has(NAMES.lifedrinker),
    });
  }

  // --- An attack that may be a spell (Eldritch Blast typed by hand): one modifier more
  const spellDamage = (id: string, name: LocalizedText, a: Ability, mine = true) => {
    if (modifier(a) !== 0) add({ id, name, damage: flat(modifier(a)), type: null, mode: 'lasting', mine });
  };
  if (unknown) {
    if (warlock >= 2) spellDamage('agonizing_blast', NAMES.agonizing, 'charisma', has(NAMES.agonizing));
    if (is2024 && Math.max(cleric, druid) >= 7) spellDamage('potent_spellcasting', NAMES.potent, 'wisdom', has(NAMES.potent));
    if (levelWith(is2024 ? 'draconic-sorcery' : 'draconic-bloodline') >= 6) spellDamage('elemental_affinity', text('Elemental Affinity', 'Affinité élémentaire'), 'charisma');
    if (levelWith(is2024 ? 'evoker' : 'school-of-evocation') >= 10) spellDamage('empowered_evocation', text('Empowered Evocation', 'Évocation améliorée'), 'intelligence');
  }

  // --- Species and feats
  if (source.speciesOptionRef === 'srd:2024:goliath/fire-giant') add({ id: 'fires_burn', name: text('Fire Giant', 'Géants du feu'), damage: diceFormula(1, 10), type: 'fire', mode: 'once' });
  if (source.speciesOptionRef === 'srd:2024:goliath/frost-giant') add({ id: 'frosts_chill', name: text('Frost Giant', 'Géants du givre'), damage: diceFormula(1, 6), type: 'cold', mode: 'once' });
  if (source.speciesRef === 'srd:2014:half-orc' && melee && weaponDie) add({ id: 'savage_attacks', name: text('Savage Attacks', 'Sauvagerie'), critical: weaponDie, mode: 'always' });
  if (has(NAMES.irresistible)) add({ id: 'irresistible_offense', name: NAMES.irresistible, critical: flat(Math.max(scores.strength, scores.dexterity)), mode: 'always' });

  addSpells(source, { add, beast: beast !== undefined, unarmed, natural: unknown || unarmed });

  const champion = levelWith('champion');
  return {
    bonuses,
    strikes: beast ? [] : slotStrikes(source, { melee, paladin }),
    criticalFrom: beast || champion < 3 ? 20 : champion >= 15 ? 18 : 19,
  };
}

/** Spells that change the attacks: those the character has, and those an ally may have cast on it. */
function addSpells(source: BonusSource, { add, beast, unarmed, natural }: { add: (bonus: Omit<AttackBonus, 'mine'> & { mine?: boolean }) => void; beast: boolean; unarmed: boolean; natural: boolean }) {
  const { edition, level, classes, spell } = source;
  const own = (slug: string, bonus: (of: RulesEdition) => Omit<AttackBonus, 'mine' | 'id'> | null) => {
    const of = spell(slug);
    const found = of && bonus(of);
    if (found) add({ id: slug, ...found });
  };
  const rangerLevel = classes.find((c) => c.classId === 'ranger')?.level ?? 0;
  own('hex', () => ({ name: text('Hex', 'Maléfice'), damage: diceFormula(1, 6), type: 'necrotic', mode: 'lasting' }));
  own('hunters-mark', (of) =>
    beast && of === '2014'
      ? null
      : {
          name: text('Hunter’s Mark', 'Marque du chasseur'),
          // SRD 5.2.1, Ranger 20, "Foe Slayer": a d10.
          damage: diceFormula(1, edition === '2024' && rangerLevel >= 20 ? 10 : 6),
          type: of === '2024' ? 'force' : null,
          mode: 'lasting',
        },
  );
  own('bestow-curse', () => ({ name: text('Bestow Curse', 'Malédiction'), damage: diceFormula(1, 8), type: 'necrotic', mode: 'lasting' }));
  if (!beast) {
    own('divine-favor', () => ({ name: text('Divine Favor', 'Faveur divine'), damage: diceFormula(1, 4), type: 'radiant', mode: 'lasting' }));
    own('true-strike', (of) =>
      of === '2024' && !unarmed && level >= 5
        ? { name: text('True Strike', 'Coup au but'), damage: diceFormula(level >= 17 ? 3 : level >= 11 ? 2 : 1, 6), type: 'radiant', mode: 'once' }
        : null,
    );
  }
  // A natural weapon, so an attack typed by hand or an Unarmed Strike.
  if (natural && spell('alter-self') === '2014') {
    add({ id: 'alter-self', name: text('Alter Self', 'Modification d’apparence'), attack: flat(1), damage: flat(1), type: null, mode: 'lasting' });
  }
  if (spell('conjure-minor-elementals') === '2024') {
    for (const slot of [4, 5, 6, 7, 8, 9]) {
      add({
        id: `conjure-minor-elementals-${slot}`,
        name: text('Conjure Minor Elementals', 'Invocation d’élémentaires mineurs'),
        damage: diceFormula(slot - 2, 8),
        type: 'choice',
        mode: 'lasting',
        group: 'conjure-minor-elementals',
        mine: slot === 4,
      });
    }
  }

  const shared = (slug: string, bonus: Omit<AttackBonus, 'mine'>) => add({ ...bonus, mine: spell(slug) !== null });
  shared('bless', { id: 'bless', name: text('Bless', 'Bénédiction'), attack: diceFormula(1, 4), mode: 'lasting' });
  if (!beast && !unarmed) {
    for (const bonus of [1, 2, 3]) {
      add({
        id: `magic-weapon-${bonus}`,
        name: text('Magic Weapon', 'Arme magique'),
        attack: flat(bonus),
        damage: flat(bonus),
        type: null,
        mode: 'lasting',
        group: 'magic-weapon',
        mine: bonus === 1 && spell('magic-weapon') !== null,
      });
    }
  }
  shared('enlarge-reduce', { id: 'enlarge', name: text('Enlarge', 'Agrandissement'), damage: diceFormula(1, 4), type: null, mode: 'lasting', group: 'enlarge' });
  const less = (sides: number): DiceFormula => ({ terms: [{ count: 1, sides, sign: -1 }], constant: 0 });
  add({ id: 'reduce', name: text('Reduce', 'Rapetissement'), damage: less(4), type: null, mode: 'lasting', group: 'enlarge', mine: false });
  for (const sides of [6, 8, 10, 12]) {
    add({ id: `bardic-inspiration-${sides}`, name: text('Bardic Inspiration', 'Inspiration bardique'), attack: diceFormula(1, sides), mode: 'once', group: 'bardic-inspiration', mine: false });
  }
  add({ id: 'bane', name: edition === '2024' ? text('Bane', 'Imprécation') : text('Bane', 'Fléau'), attack: less(4), mode: 'lasting', mine: false });
  if (edition === '2024') add({ id: 'ray-of-enfeeblement', name: text('Ray of Enfeeblement', 'Rayon affaiblissant'), damage: less(8), type: null, mode: 'lasting', mine: false });
}

function slotStrikes({ edition, classes, has, spell }: BonusSource, { melee, paladin }: { melee: boolean; paladin: number }): SlotStrike[] {
  const strikes: SlotStrike[] = [];
  const byLevel = (sides: number, more = 0) => (slot: SlotLevel) => diceFormula(slot + more, sides);
  if (melee && (paladin >= 2 || spell('divine-smite') !== null)) {
    strikes.push({
      id: 'divine-smite', name: text('Divine Smite', 'Châtiment divin'), type: 'radiant', minLevel: 1, pactOnly: false, fiend: true,
      // SRD 5.1, Paladin: 2d8, 1d8 more for each slot level above 1, 5d8 at most. SRD 5.2.1, the spell: no maximum.
      damage: (slot, fiendOrUndead) => diceFormula((edition === '2014' ? Math.min(5, slot + 1) : slot + 1) + (fiendOrUndead ? 1 : 0), 8),
    });
  }
  const common = { pactOnly: false, fiend: false };
  if (melee && spell('searing-smite') === '2024') strikes.push({ ...common, id: 'searing-smite', name: text('Searing Smite', 'Châtiment de fournaise'), type: 'fire', minLevel: 1, damage: byLevel(6) });
  if (melee && spell('shining-smite') === '2024') strikes.push({ ...common, id: 'shining-smite', name: text('Shining Smite', 'Châtiment de révélation'), type: 'radiant', minLevel: 2, damage: byLevel(6) });
  if (spell('branding-smite') === '2014') strikes.push({ ...common, id: 'branding-smite', name: text('Branding Smite', 'Châtiment révélateur'), type: 'radiant', minLevel: 2, damage: byLevel(6) });
  if (classes.some((c) => c.classId === 'warlock') && has(NAMES.eldritchSmite)) {
    strikes.push({ ...common, id: 'eldritch-smite', name: NAMES.eldritchSmite, type: 'force', minLevel: 1, pactOnly: true, damage: byLevel(8, 1) });
  }
  return strikes;
}
