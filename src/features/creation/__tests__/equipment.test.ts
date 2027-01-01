import { validateDraft } from '../../characters/form';
import { getOriginCatalog, makeLookup } from '../../origins/catalog';
import { chooseBackground, chooseClass, chooseEquipment, emptyChoices, type GuidedChoices } from '../choices';
import { deriveCharacter, dropMissingChoices } from '../derive';
import { visibleSteps, type StepContext } from '../plan';
import { reconcileChoices } from '../reconcile';
import { backgroundPackages, classPackages, startingKit } from '../startingEquipment';
import { stepLogic, stepsWritten } from '../steps';
import { loadSrdEquipment } from '../../../data/equipment';
import { CLASS_IDS } from '../../../rules/classes';
import { DRAFT_VERSION, parseChoices, serializeChoices } from '../draftJson';

const lookup = makeLookup(getOriginCatalog(), []);
const ctx = (choices: GuidedChoices): StepContext => ({ edition: '2024', choices, lookup });
const text = { t: ((key: string, o?: object) => `${key} ${JSON.stringify(o ?? {})}`) as never, locale: 'en' as const };
const errors = (c: GuidedChoices) => stepLogic('equipment').errors(ctx(c));
const base = (): GuidedChoices => ({ ...chooseBackground(chooseClass(emptyChoices(), 'fighter'), 'srd:2024:soldier', 'Soldat'), name: 'Testeur' });
const picked = (c: GuidedChoices, cls: 'a' | 'b' | 'c', bg: 'a' | 'b') => chooseEquipment(chooseEquipment(c, 'class', cls), 'background', bg);
const saved = (c: GuidedChoices, locale: 'en' | 'fr' = 'en') => {
  const result = validateDraft({ ...deriveCharacter(ctx(c), 'ft', locale), hpMax: '10' }, 'ft');
  if (!result.ok) throw new Error(JSON.stringify(result.errors));
  return result.patch;
};

describe('equipment step', () => {
  it('shows once the class and the background are chosen, for 2024 only', () => {
    expect(visibleSteps(ctx(emptyChoices()), stepsWritten('2024'))).not.toContain('equipment');
    expect(visibleSteps(ctx(chooseClass(emptyChoices(), 'fighter')), stepsWritten('2024'))).not.toContain('equipment');
    expect(visibleSteps(ctx(base()), stepsWritten('2024'))).toContain('equipment');
    expect(stepsWritten('2014').has('equipment')).toBe(false);
  });

  it('wants both choices', () => {
    expect(errors(base())).toEqual(['classEquipmentRequired', 'backgroundEquipmentRequired']);
    expect(errors(chooseEquipment(base(), 'class', 'a'))).toEqual(['backgroundEquipmentRequired']);
    expect(errors(chooseEquipment(base(), 'background', 'b'))).toEqual(['classEquipmentRequired']);
    expect(errors(picked(base(), 'c', 'b'))).toEqual([]);
    // Nothing to choose yet is told by the class and background steps.
    expect(errors(emptyChoices())).toEqual([]);
  });

  it('sums up the packages and the gold', () => {
    const summary = (c: GuidedChoices) => stepLogic('equipment').summary(ctx(c), text);
    expect(summary(base())).toBeNull();
    expect(summary(picked(base(), 'a', 'a'))).toContain('"class":"A","background":"A","gold":18');
    expect(summary(picked(base(), 'b', 'b'))).toContain('"class":"B","background":"B","gold":61');
    expect(summary(chooseEquipment(base(), 'class', 'c'))).toContain('"class":"C","background":"–","gold":155');
  });

  it('makes an attack of each weapon of the packages and of each one picked, by the final scores', () => {
    const scores = { strength: 15, dexterity: 13, constitution: 14, intelligence: 8, wisdom: 10, charisma: 12 };
    const c = { ...picked(base(), 'a', 'a'), abilityScores: scores, weapons: ['longbow', 'flail'] };
    const { attacks = [] } = saved(c, 'fr');
    expect(attacks.map((a) => a.build?.weapon)).toEqual(['greatsword', 'flail', 'javelin', 'spear', 'shortbow', 'longbow']);
    expect(attacks[0]).toMatchObject({ name: 'Épée à deux mains', build: { ability: 'strength', proficient: true, dice: { count: 2, sides: 6, type: 'slashing' } } });
    expect(attacks[2].notes).toBe('Lancer (9/36 m)');
    expect(stepLogic('attacks').errors(ctx(base()))).toEqual([]);
    expect(stepLogic('attacks').summary(ctx(c), text)).toContain('Longbow');
    const c2014: StepContext = { ...ctx(c), edition: '2014' };
    expect(deriveCharacter(c2014, 'ft').attacks.map((a) => a.build?.weapon)).toEqual(['longbow', 'flail']);
    expect(parseChoices(DRAFT_VERSION, serializeChoices(c)).weapons).toEqual(['longbow', 'flail']);
  });

  it('knows the packages of every class and every SRD background, each item resolved', () => {
    const eq = loadSrdEquipment();
    for (const id of CLASS_IDS) {
      const packages = classPackages(ctx(chooseClass(emptyChoices(), id)));
      expect(packages.map((p) => p.id).slice(0, 2)).toEqual(['a', 'b']);
      expect(packages.some((p) => p.items.length === 0 && p.gold > 0)).toBe(true);
    }
    for (const bg of eq.starting.backgrounds.filter((b) => b.edition === '2024')) {
      const [a, b] = backgroundPackages(ctx(chooseBackground(emptyChoices(), `srd:2024:${bg.id}`, bg.id)));
      expect(a.items).toHaveLength(bg.packages[0].items.length);
      expect(a.items.length).toBeGreaterThan(0);
      expect(b).toMatchObject({ items: [], gold: 50 });
    }
  });

  it('a background of the user has no item list: A is empty, B is 50 GP', () => {
    const custom = chooseBackground(chooseClass(emptyChoices(), 'wizard'), 'custom:2', 'Perso');
    expect(backgroundPackages(ctx(custom))).toEqual([{ id: 'a', items: [], gold: 0 }, { id: 'b', items: [], gold: 50 }]);
  });
});

describe('when an earlier choice changes', () => {
  it('another class clears the class package only, another background the background one only', () => {
    const c = picked(base(), 'a', 'b');
    expect(chooseClass(c, 'wizard').equipment).toEqual({ class: null, background: 'b' });
    expect(chooseClass(c, 'fighter')).toBe(c);
    expect(chooseBackground(c, 'srd:2024:sage', 'Sage').equipment).toEqual({ class: 'a', background: null });
    expect(chooseBackground(c, 'srd:2024:soldier', 'Soldat')).toBe(c);
  });

  it('a package that the class or background does not offer goes, the others stay', () => {
    const c = picked(base(), 'c', 'a');
    expect(reconcileChoices(ctx(c))).toBe(c);
    // Wizard has no package C; the choice was made for another class.
    const wizard = { ...c, classes: [{ ...c.classes[0], classId: 'wizard' as const }] };
    expect(reconcileChoices(ctx(wizard)).equipment).toEqual({ class: null, background: 'a' });
    const empty = emptyChoices();
    expect(reconcileChoices(ctx(empty))).toBe(empty);
    const noClass = { ...emptyChoices(), equipment: { class: 'a' as const, background: 'b' as const } };
    expect(reconcileChoices(ctx(noClass)).equipment).toEqual({ class: null, background: null });
  });

  it('a background whose option was deleted loses its package', () => {
    const c = picked(base(), 'a', 'a');
    // The ref of the background is gone from the user's options: only its name is left.
    const gone = { ...c, background: { ref: 'custom:2', label: 'Perso' } };
    expect(dropMissingChoices(ctx(gone), new Set()).equipment).toEqual({ class: 'a', background: null });
    expect(dropMissingChoices(ctx(c), new Set()).equipment).toEqual({ class: 'a', background: 'a' });
  });
});

describe('stored equipment', () => {
  it('comes back as it was', () => {
    const c = picked(base(), 'b', 'a');
    expect(parseChoices(DRAFT_VERSION, serializeChoices(c)).equipment).toEqual({ class: 'b', background: 'a' });
    expect(DRAFT_VERSION).toBe(1);
  });
});

describe('the saved equipment', () => {
  it('Fighter and Soldier, A and A: the items as lines, the gold in GP', () => {
    const patch = saved(picked(base(), 'a', 'a'));
    expect(patch.equipment).toBe(
      [
        '1× Chain Mail',
        '1× Greatsword',
        '1× Flail',
        '8× Javelins',
        '1× Dungeoneer’s Pack',
        '1× Spear',
        '1× Shortbow',
        '20× Arrows',
        '1× Gaming Set (same as above)',
        '1× Healer’s Kit',
        '1× Quiver',
        '1× Clothes, Traveler’s',
      ].join('\n'),
    );
    expect(patch.coins).toEqual({ cp: 0, sp: 0, ep: 0, gp: 18, pp: 0 });
  });

  it('Fighter and Soldier, B and B: gold of the class package and 50 GP', () => {
    const patch = saved(picked(base(), 'b', 'b'));
    expect(patch.equipment?.split('\n')).toEqual([
      '1× Studded Leather Armor',
      '1× Scimitar',
      '1× Shortsword',
      '1× Longbow',
      '20× Arrows',
      '1× Quiver',
      '1× Dungeoneer’s Pack',
    ]);
    expect(patch.coins?.gp).toBe(61);
  });

  it('gold only: no item, and the French names', () => {
    const c = picked(base(), 'c', 'b');
    expect(startingKit(ctx(c), 'en')).toEqual({ lines: [], gold: 205 });
    expect(saved(c).equipment).toBe('');
    expect(saved(picked(base(), 'a', 'a'), 'fr').equipment?.split('\n')[0]).toBe('1× Cotte de mailles');
  });

  it('is empty before anything is chosen, and a 2014 character keeps its own', () => {
    expect(deriveCharacter(ctx(base()), 'ft')).toMatchObject({ equipment: '', coins: { gp: '' } });
    const old = deriveCharacter({ edition: '2014', choices: picked(base(), 'a', 'a'), lookup }, 'ft');
    expect(old).toMatchObject({ equipment: '', coins: { gp: '' } });
  });

  it('follows a change of mind: no trace of the first package', () => {
    const wander = chooseEquipment(picked(base(), 'a', 'a'), 'class', 'b');
    expect(wander.equipment).toEqual({ class: 'b', background: 'a' });
    expect(deriveCharacter(ctx(wander), 'ft')).toMatchObject({ equipment: deriveCharacter(ctx(picked(base(), 'b', 'a')), 'ft').equipment, coins: { gp: '25' } });
  });
});
