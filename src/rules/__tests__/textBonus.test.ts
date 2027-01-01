import { loadSrdClass } from '../../data/classes';
import { loadSrd51Class } from '../../data/classes51';
import { loadSrdOrigins, type LocalizedText } from '../../data/origins';
import spells24 from '../../data/srd-spells.json';
import spells14 from '../../data/srd51-spells.json';
import { DEFAULT_ABILITY_SCORES } from '../abilities';
import { CLASS_IDS } from '../classes';
import { formatFormula } from '../dice';
import { textBonuses } from '../textBonus';

const scores = { ...DEFAULT_ABILITY_SCORES, strength: 14, wisdom: 16, charisma: 16 };
const read = (text: string) => textBonuses(text, scores).map((b) => [b.attack && formatFormula(b.attack), b.damage && formatFormula(b.damage), b.type]);

it.each<[string, (string | null | undefined)[][]]>([
  ['Vous recevez un bonus de +2 aux jets d’attaque et de dégâts avec cette arme.', [['2', '2', null]]],
  ['Bonus de +1 aux jets d’attaque et aux jets de dégâts.', [['1', '1', null]]],
  ['You gain a +1 bonus to attack and damage rolls made with it.', [['1', '1', null]]],
  ['Un bonus de +2 aux jets d’attaque.', [['2', undefined, null]]],
  ['Vous ajoutez 1d4 à vos jets d’attaque.', [['1d4', undefined, null]]],
  ['L’attaque inflige 1d6 dégâts supplémentaires.', [[undefined, '1d6', null]]],
  ['Elle inflige 2d8 dégâts de feu supplémentaires à la cible.', [[undefined, '2d8', 'fire']]],
  ['La cible subit 1d6 points de dégâts nécrotiques supplémentaires.', [[undefined, '1d6', 'necrotic']]],
  ['The target takes an extra 3 cold damage.', [[undefined, '3', 'cold']]],
  ['The weapon deals 1d10 extra damage.', [[undefined, '1d10', null]]],
  ['Un bonus de +3 aux dégâts, puis 1d6 dégâts de froid supplémentaires.', [[undefined, '3', null], [undefined, '1d6', 'cold']]],
  ['Vous ajoutez votre modificateur de Charisme aux dégâts.', [[undefined, '3', null]]],
  ['Votre arme inflige des dégâts supplémentaires égaux à votre modificateur de Force.', [[undefined, '2', null]]],
  ['It deals an extra 1d8 Necrotic or Radiant damage.', [[undefined, '1d8', 'choice']]],
  ['1d6 dégâts supplémentaires. Plus loin : 1d6 dégâts supplémentaires.', [[undefined, '1d6', null]]],
  // Nothing added to an attack.
  ['Vous recevez un bonus de +1 à la CA.', []],
  ['La cible subit 8d6 dégâts de feu.', []],
  ['Vous avez la résistance aux dégâts de feu et l’avantage aux jets d’attaque.', []],
  ['', []],
])('%s', (text, expected) => expect(read(text)).toEqual(expected));

/** The texts of the SRD with a bonus, in the language. */
function srdTexts(locale: 'fr' | 'en'): string[] {
  const found: string[] = [];
  const scan = (id: string, text: LocalizedText | null) => text && textBonuses(text[locale], scores).length > 0 && found.push(id);
  for (const load of [loadSrdClass, loadSrd51Class]) {
    for (const id of CLASS_IDS) {
      for (const f of load(id).features) {
        scan(`${id}#${f.id}`, f.text);
        f.options?.list.forEach((o) => scan(`${id}#${o.id}`, o.text));
      }
      load(id).optionLists.forEach((l) => l.options.forEach((o) => scan(`${id}/${o.id}`, o.text)));
    }
  }
  for (const s of loadSrdOrigins().subclasses) s.features.forEach((f) => scan(`${s.edition} ${s.id}#${f.id}`, f.text));
  for (const s of loadSrdOrigins().species) s.options.forEach((o) => scan(`${s.edition} ${o.id}`, o.text));
  for (const file of [spells24, spells14] as unknown as { spells: { slug: string; translations: Record<'fr' | 'en', { description: string }> }[] }[]) {
    for (const { slug, translations } of file.spells) scan(slug, { fr: translations.fr.description, en: translations.en.description });
  }
  return found;
}

it('reads the same texts of the SRD in both languages: a new one is to be added to `attackBonuses.ts`', () => {
  const [fr, en] = [srdTexts('fr'), srdTexts('en')];
  // The French text of this one says it in a way of its own.
  expect(en.filter((id) => !fr.includes(id))).toEqual(['druid#primal-strike']);
  expect(fr.filter((id) => !en.includes(id))).toEqual([]);
  expect(en).toHaveLength(45);
});
