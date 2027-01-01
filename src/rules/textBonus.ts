import { ABILITIES, abilityModifier, type Ability, type AbilityScores } from './abilities';
import { DAMAGE_TYPES, type DamageType } from './attacks';
import { parseBonus, type DiceFormula } from './dice';

/** A bonus to the attacks read in a text: a feature typed by the user, a spell of its own. */
export interface TextBonus {
  attack?: DiceFormula;
  damage?: DiceFormula;
  /** Of `damage`. Null: not said, so the type of the weapon. `choice`: several are named. */
  type: DamageType | 'choice' | null;
}

const TYPES: Record<DamageType, string> = {
  acid: "acid|d'acide|acides?",
  bludgeoning: 'bludgeoning|contondants?',
  cold: 'cold|de froid',
  fire: 'fire|de feu',
  force: 'force|de force',
  lightning: 'lightning|de foudre',
  necrotic: 'necrotic|necrotiques?',
  piercing: 'piercing|perforants?',
  poison: 'poison|de poison',
  psychic: 'psychic|psychiques?',
  radiant: 'radiant|radiants?',
  slashing: 'slashing|tranchants?',
  thunder: 'thunder|de tonnerre',
};
const ABILITY_WORDS: Record<Ability, string> = {
  strength: 'strength|force',
  dexterity: 'dexterity|dexterite',
  constitution: 'constitution',
  intelligence: 'intelligence',
  wisdom: 'wisdom|sagesse',
  charisma: 'charisma|charisme',
};

const ANY_TYPE = `(?:${Object.values(TYPES).join('|')})`;
const MODIFIER = `(?:your|votre) (?:(?:${Object.values(ABILITY_WORDS).join('|')}) modifier|modificateur de (?:${Object.values(ABILITY_WORDS).join('|')}))`;
/** "1d6", "+2", "2d8+1", "your Charisma modifier". */
const AMOUNT = `(\\+?\\d+(?:d\\d+)?(?: ?\\+ ?\\d+)?|${MODIFIER})`;
const OTHER_TYPES = `(?:(?:,|,? (?:or|and|ou|et)) ${ANY_TYPE})*`;
const ATTACK = "(?:weapon )?(?:attack rolls?|jets? d'attaque)";
const DAMAGE = "(?:(?:the |your |weapon )?damage(?: rolls?)?|(?:les |ses |vos |des |de |aux |les jets de |jets de |jets? des )?degats)";

/** Each way to say it, on a text without accents nor capitals. Group 1 is the amount. */
const BOTH = [
  new RegExp(`bonus (?:de|of) ${AMOUNT} (?:aux|sur les|a ses|a vos) ${ATTACK} et (?:aux jets |sur les jets )?(?:de |aux )?degats`, 'g'),
  new RegExp(`${AMOUNT} bonus (?:to|on) (?:the |your |its |all )?attack(?: rolls?)? and (?:to )?${DAMAGE}`, 'g'),
  new RegExp(`${AMOUNT} (?:aux|a vos|a ses) ${ATTACK} et (?:aux jets )?(?:de |aux )?degats`, 'g'),
];
const TO_HIT = [
  new RegExp(`bonus (?:de|of) ${AMOUNT} (?:aux|au|sur les|a ses|a vos) ${ATTACK}`, 'g'),
  new RegExp(`${AMOUNT} bonus (?:to|on) (?:the |your |its |all )?${ATTACK}`, 'g'),
  new RegExp(`(?:add|adds|ajoutez|ajouter|ajoute) ${AMOUNT} (?:to|aux|au|a vos|a ses) (?:the |your |its |any )?${ATTACK}`, 'g'),
  new RegExp(`jets? d'attaque[^.]{0,80}? ajoutez? ${AMOUNT} au (?:resultat|jet|total)`, 'g'),
];
const TO_DAMAGE = [
  new RegExp(`bonus (?:de|of) ${AMOUNT} (?:aux|sur les|a ses|a vos) (?:jets de )?degats`, 'g'),
  new RegExp(`${AMOUNT} bonus (?:to|on) ${DAMAGE}`, 'g'),
  new RegExp(`(?:extra|additional) ${AMOUNT} (?:${ANY_TYPE}${OTHER_TYPES} )?damage`, 'g'),
  new RegExp(`${AMOUNT} (?:extra|additional) (?:${ANY_TYPE}${OTHER_TYPES} )?damage`, 'g'),
  new RegExp(`${AMOUNT} (?:points de )?degats (?:${ANY_TYPE}${OTHER_TYPES} )?(?:supplementaires|en plus|additionnels)`, 'g'),
  new RegExp(`degats (?:${ANY_TYPE}${OTHER_TYPES} )?(?:supplementaires|additionnels) (?:de|egaux a) ${AMOUNT}`, 'g'),
  new RegExp(`(?:add|adds|ajoutez|ajouter|ajoute) ${AMOUNT} (?:to|aux|a vos|a ses) (?:that spell's |this spell's )?(?:jets de )?${DAMAGE}`, 'g'),
  new RegExp(`(?:extra|additional) (?:${ANY_TYPE}${OTHER_TYPES} )?damage equal to ${AMOUNT}`, 'g'),
  new RegExp(`also deals? ${AMOUNT} (?:${ANY_TYPE}${OTHER_TYPES} )?damage`, 'g'),
  new RegExp(`infligez? ${AMOUNT} (?:points de )?degats (?:${ANY_TYPE}${OTHER_TYPES} )?[^.]{0,40}(?:chaque fois que|quand|lorsque) vous (?:la |le |les )?touche`, 'g'),
  new RegExp(`infliger? egalement ${AMOUNT} (?:points de )?degats(?: ${ANY_TYPE}${OTHER_TYPES})?`, 'g'),
];

const plain = (text: string) =>
  text.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[’`]/g, "'").replace(/[\s\u00a0\u202f]+/g, ' ').toLowerCase();

function typeIn(words: string): TextBonus['type'] {
  const named = DAMAGE_TYPES.filter((type) => new RegExp(`(?:^|[^a-z])(?:${TYPES[type]})(?![a-z])`).test(words));
  return named.length > 1 ? 'choice' : (named[0] ?? null);
}

function amountOf(words: string, scores: AbilityScores): DiceFormula | null {
  const ability = ABILITIES.find((a) => new RegExp(`(?:${ABILITY_WORDS[a]})`).test(words.replace(/^your |^votre /, '')));
  return /modif/.test(words) && ability ? { terms: [], constant: abilityModifier(scores[ability]) } : parseBonus(words);
}

/**
 * The bonuses a text gives, in French or in English: "a +X bonus to attack and damage rolls", "deals an extra X
 * damage"… X is a number, dice or a modifier. Only a hint, offered as the attack is rolled: a text can say more (a
 * condition, a level) than what is read here. The same bonus said twice counts once.
 */
export function textBonuses(text: string, scores: AbilityScores): TextBonus[] {
  let rest = plain(text);
  const found = new Map<string, TextBonus>();
  const read = (patterns: readonly RegExp[], make: (formula: DiceFormula, words: string) => TextBonus) => {
    for (const pattern of patterns) {
      rest = rest.replace(pattern, (words: string, amount: string) => {
        const formula = amountOf(amount, scores);
        if (!formula || (formula.terms.length === 0 && formula.constant === 0)) return words;
        const bonus = make(formula, words);
        found.set(JSON.stringify(bonus), bonus);
        // Read once: "to attack and damage rolls" also holds "to attack rolls".
        return ' ; ';
      });
    }
  };
  read(BOTH, (formula) => ({ attack: formula, damage: formula, type: null }));
  read(TO_HIT, (formula) => ({ attack: formula, type: null }));
  read(TO_DAMAGE, (formula, words) => ({ damage: formula, type: typeIn(words.replace(MODIFIER_WORDS, '')) }));
  return [...found.values()];
}

/** "votre modificateur de force" is not Force damage. */
const MODIFIER_WORDS = new RegExp(MODIFIER, 'g');
