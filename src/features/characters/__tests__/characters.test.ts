import { DEFAULT_ATTACK_BUILD } from '../../../rules/attacks';
import type { ClassId } from '../../../rules/classes';
import { NodeSqliteDatabase } from '../../../test-utils/nodeSqlite';
import { createCharacter, getCharacter, updateCharacter, type Character, type SpellRuleset } from '../../../db/characters';
import { migrateDatabase } from '../../../db/migrate';
import type { SpellEntry } from '../../spells/entries';
import { createCustomOrigin, deleteCustomOrigin, listCustomOrigins, updateCustomOrigin } from '../../../db/customOrigins';
import { deleteOrigin, getOriginCatalog, keptLabel, makeLookup, withDeletedOrigins } from '../../origins';
import {
  clearDraftBackground,
  clearDraftSpecies,
  clearDraftSubclass,
  draftFromCharacter,
  dropMissingCustomRefs,
  emptyAttackDraft,
  emptyClassDraft,
  emptyDraft,
  emptyFeatureDraft,
  hpCurrentAfterEdit,
  nextRank,
  originalSubclass,
  parseDecimal,
  parseInteger,
  removeDraftClass,
  restoreDraftBackground,
  restoreDraftSpecies,
  restoreDraftSubclass,
  setDraftBackground,
  setDraftClass,
  setDraftEdition,
  setDraftSpecies,
  setDraftSpellRuleset,
  setDraftSubclass,
  splitList,
  suggestedHpMax,
  totalDraftLevel,
  validateDraft,
  type CharacterDraft,
} from '../form';
import { formatInteger, formatSpeedValue, speedUnitFor } from '../display';
import { groupByLevel, sheetNumbers } from '../sheet';
import { castingClasses, defaultSourceClass, defaultStatus, filterByClasses, filterByRuleset, inRuleset, spellsById } from '../spellPicker';

let db: NodeSqliteDatabase;

beforeEach(async () => {
  db = new NodeSqliteDatabase();
  await migrateDatabase(db);
});

afterEach(() => db.close());

function validDraft(): CharacterDraft {
  const draft = emptyDraft('ft');
  draft.name = 'Aela';
  draft.classes = [{ ...emptyClassDraft('cleric'), level: '3' }];
  draft.hpMax = '24';
  return draft;
}

describe('parsing', () => {
  it('reads signed integers and decimals as typed on a phone', () => {
    expect(parseInteger('+3')).toBe(3);
    expect(parseInteger(' -2 ')).toBe(-2);
    expect(parseInteger('−4')).toBe(-4);
    expect(parseInteger('1 200')).toBe(1200);
    expect(parseInteger('3.5')).toBeNaN();
    expect(parseInteger('abc')).toBeNaN();
    expect(parseDecimal('10,5')).toBe(10.5);
    expect(parseDecimal('9')).toBe(9);
    expect(parseDecimal('-1')).toBeNaN();
    expect(splitList('Common, Elvish;Dwarvish\n  \nGiant')).toEqual(['Common', 'Elvish', 'Dwarvish', 'Giant']);
  });
});

describe('spell ruleset of the draft', () => {
  it('defaults to 2024 and is sent in the patch', () => {
    const draft = validDraft();
    expect(draft).toMatchObject({ spellRuleset: '2024', spellRulesetChosen: false });
    const result = validateDraft(draft, 'ft');
    expect(result.ok && result.patch).toMatchObject({ edition: '2024', spellRuleset: '2024' });
  });

  it('follows the edition until the user chooses', () => {
    const d2014 = setDraftEdition(emptyDraft('ft'), '2014');
    expect(d2014).toMatchObject({ edition: '2014', spellRuleset: '2014' });
    expect(setDraftEdition(d2014, '2024')).toMatchObject({ edition: '2024', spellRuleset: '2024' });

    const chosen = setDraftSpellRuleset(emptyDraft('ft'), 'homebrew');
    expect(chosen.spellRulesetChosen).toBe(true);
    expect(setDraftEdition(chosen, '2014')).toMatchObject({ edition: '2014', spellRuleset: 'homebrew' });
    // Choosing the same value as the edition is still a choice.
    expect(setDraftEdition(setDraftSpellRuleset(emptyDraft('ft'), '2024'), '2014').spellRuleset).toBe('2024');
  });

  it('treats a stored choice that differs from the edition as deliberate', async () => {
    const same = await createCharacter(db, { name: 'A', edition: '2014', spellRuleset: '2014' });
    expect(draftFromCharacter(same, 'ft')).toMatchObject({ spellRuleset: '2014', spellRulesetChosen: false });
    const mixed = await createCharacter(db, { name: 'B', edition: '2024', spellRuleset: '2014' });
    const draft = draftFromCharacter(mixed, 'ft');
    expect(draft).toMatchObject({ spellRuleset: '2014', spellRulesetChosen: true });
    const result = validateDraft(setDraftEdition({ ...draft, classes: validDraft().classes, hpMax: '10' }, '2014'), 'ft');
    expect(result.ok && result.patch.spellRuleset).toBe('2014');
  });
});

describe('validateDraft', () => {
  it('builds a full patch from a valid draft', () => {
    const draft = validDraft();
    draft.skills.medicine = { rank: 2, override: '' };
    draft.skills.insight = { rank: 0, override: '+7' };
    draft.savingThrows.wisdom.proficient = true;
    draft.proficiencies.language = 'Common, Celestial';
    draft.features = [
      { ...emptyFeatureDraft(), name: 'Channel Divinity', maxUses: '2', recovery: 'short_rest' },
      emptyFeatureDraft(), // left blank: dropped
    ];
    draft.attacks = [{ ...emptyAttackDraft(), name: 'Mace', attackBonus: '+4', damage: '1d6+2' }];
    draft.coins.gp = '15';
    draft.slotOverrides[0] = '4';
    const result = validateDraft(draft, 'ft');
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.patch).toMatchObject({
      name: 'Aela',
      hpMax: 24,
      speedFt: 30,
      xp: 0,
      armorClassOverride: null,
      classes: [{ classId: 'cleric', level: 3, subclass: null, spellSaveDcOverride: null }],
      skills: { medicine: { rank: 2, override: null }, insight: { rank: 0, override: 7 } },
      savingThrows: { wisdom: { proficient: true, override: null } },
      proficiencies: { language: ['Common', 'Celestial'], tool: [] },
      coins: { gp: 15, cp: 0 },
    });
    expect(result.patch.features).toEqual([
      { id: undefined, name: 'Channel Divinity', description: '', source: 'class', maxUses: 2, recovery: 'short_rest', cost: null, bonus: null },
    ]);
    expect(result.patch.attacks?.[0]).toMatchObject({ name: 'Mace', attackBonus: 4 });
    expect(result.patch.slotOverrides?.slots.slice(0, 2)).toEqual([4, null]);
    expect(result.patch.slotOverrides?.pact).toBeNull();
  });

  it('reports every rule of the form', () => {
    const draft = emptyDraft('ft');
    draft.abilities.strength = '31';
    draft.abilities.dexterity = '0';
    draft.abilities.wisdom = 'x';
    draft.classes = [
      { ...emptyClassDraft('wizard'), level: '15' },
      { ...emptyClassDraft('wizard'), level: '6' },
      { ...emptyClassDraft(null), level: '21' },
    ];
    draft.features = [{ ...emptyFeatureDraft(), description: 'no name' }];
    draft.attacks = [{ ...emptyAttackDraft(), damage: '1d4', attackBonus: 'x' }];
    draft.pactSlotsMax = '2';
    const result = validateDraft(draft, 'ft');
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.errors).toMatchObject({
      name: { code: 'required' },
      hpMax: { code: 'required' },
      'abilities.strength': { code: 'range', min: 1, max: 30 },
      'abilities.dexterity': { code: 'range' },
      'abilities.wisdom': { code: 'integer' },
      'classes.1.classId': { code: 'duplicateClass' },
      'classes.2.classId': { code: 'classRequired' },
      'classes.2.level': { code: 'range', min: 1, max: 20 },
      classes: { code: 'totalLevel', max: 20 },
      'features.0.name': { code: 'required' },
      'attacks.0.name': { code: 'required' },
      'attacks.0.attackBonus': { code: 'integer' },
      pactSlotsMax: { code: 'pactIncomplete' },
    });
  });

  it('needs at least one class', () => {
    const draft = validDraft();
    draft.classes = [];
    const result = validateDraft(draft, 'ft');
    expect(!result.ok && result.errors.classes).toEqual({ code: 'noClass' });
  });

  it('reads the speed in meters in French', () => {
    const draft = validDraft();
    draft.speed = '10,5';
    const result = validateDraft(draft, 'm');
    expect(result.ok && result.patch.speedFt).toBe(35);
    draft.speed = 'vite';
    const bad = validateDraft(draft, 'm');
    expect(!bad.ok && bad.errors.speed).toEqual({ code: 'number' });
  });

  it('round-trips a stored character through the draft', async () => {
    const created = await createCharacter(db, {
      name: 'Round',
      edition: '2014',
      speedFt: 25,
      armorClassOverride: 16,
      initiativeBonus: 2,
      classes: [
        { classId: 'paladin', level: 2, spellSaveDcOverride: 12 },
        { classId: 'warlock', level: 1, subclass: 'Fiend' },
      ],
      hpMax: 20,
      skills: { athletics: { rank: 1 }, religion: { rank: 0, override: 2 } },
      savingThrows: { charisma: { proficient: true } },
      proficiencies: { armor: ['Light', 'Medium'] },
      features: [{ name: 'Lay on Hands', maxUses: 1, recovery: 'long_rest', source: 'class' }],
      attacks: [{ name: 'Longsword', attackBonus: 5, damage: '1d8+3', damageType: 'slashing' }, { name: 'Bow', build: { ...DEFAULT_ATTACK_BUILD, ability: 'dexterity', attackBonus: 1 } }],
      coins: { gp: 3 },
      slotOverrides: { slots: [2, null, null, null, null, null, null, null, null], pact: { max: 1, slotLevel: 1 } },
    });
    for (const unit of ['ft', 'm'] as const) {
      const draft = draftFromCharacter(created, unit);
      expect(draft.speed).toBe(unit === 'ft' ? '25' : '7.5');
      const result = validateDraft(draft, unit);
      expect(result.ok).toBe(true);
      if (!result.ok) return;
      const saved = await updateCharacter(db, created.id, result.patch);
      const comparable = (c: Character) => ({ ...c, updatedAt: '', features: c.features.map((f) => ({ ...f })) });
      expect(comparable(saved)).toEqual(comparable(created));
    }
  });

  it('reads a computed attack, and drops one left as it was added', () => {
    const draft = validDraft();
    const added = { ...emptyAttackDraft(), build: DEFAULT_ATTACK_BUILD };
    draft.attacks = [added, { ...added, name: 'Axe', magicBonus: '+2' }, { ...added, build: { ...DEFAULT_ATTACK_BUILD, proficient: false } }];
    expect(validateDraft(draft, 'ft')).toMatchObject({ ok: false, errors: { 'attacks.2.name': { code: 'required' } } });
    draft.attacks.pop();
    const result = validateDraft(draft, 'ft');
    expect(result.ok && result.patch.attacks).toEqual([{ id: undefined, name: 'Axe', notes: '', build: { ...DEFAULT_ATTACK_BUILD, attackBonus: 2 } }]);
    draft.attacks[1].magicBonus = 'x';
    expect(validateDraft(draft, 'ft')).toMatchObject({ ok: false, errors: { 'attacks.1.magicBonus': { code: 'integer' } } });
  });

  it('suggests the fixed Hit Point maximum and totals the levels', () => {
    const draft = validDraft();
    draft.abilities.constitution = '14';
    expect(suggestedHpMax(draft)).toBe(8 + 2 + 2 * (5 + 2));
    expect(totalDraftLevel(draft)).toBe(3);
    draft.classes.push(emptyClassDraft(null));
    expect(suggestedHpMax(draft)).toBeNull();
  });

  it('keeps full Hit Points full after an edit', () => {
    expect(hpCurrentAfterEdit(20, 20, 26)).toBe(26);
    expect(hpCurrentAfterEdit(20, 12, 26)).toBe(12);
    expect(hpCurrentAfterEdit(20, 12, 10)).toBe(10);
  });

  it('cycles the skill rank', () => {
    expect([nextRank(0), nextRank(1), nextRank(2)]).toEqual([1, 2, 0]);
  });
});

describe('origin refs of the draft', () => {
  it('starts without refs, and an imported text stays until a choice replaces it', () => {
    const draft = { ...validDraft(), species: 'Elfe test', background: 'Historique test' };
    expect([draft.speciesRef, draft.speciesOptionRef, draft.backgroundRef, draft.classes[0].subclassRef]).toEqual([null, null, null, null]);
    const result = validateDraft(draft, 'ft');
    expect(result.ok && result.patch).toMatchObject({ species: 'Elfe test', speciesRef: null, backgroundRef: null });

    const picked = setDraftBackground(setDraftSpecies(draft, 'srd:2024:elf', 'srd:2024:elf/drow', 'Elfe (Drow)'), 'srd:2024:sage', 'Sage');
    const key = picked.classes[0].key;
    const withSubclass = setDraftSubclass(picked, key, 'srd:2024:life-domain', 'Domaine de la Vie');
    const patch = validateDraft(withSubclass, 'ft');
    expect(patch.ok && patch.patch).toMatchObject({
      species: 'Elfe (Drow)',
      speciesRef: 'srd:2024:elf',
      speciesOptionRef: 'srd:2024:elf/drow',
      background: 'Sage',
      backgroundRef: 'srd:2024:sage',
      classes: [{ classId: 'cleric', subclass: 'Domaine de la Vie', subclassRef: 'srd:2024:life-domain' }],
    });
  });

  it('clears a choice with its text, and a class change drops its subclass', () => {
    let draft = setDraftSpecies(validDraft(), 'srd:2024:elf', 'srd:2024:elf/drow', 'Elfe (Drow)');
    draft = setDraftBackground(draft, 'srd:2024:sage', 'Sage');
    const key = draft.classes[0].key;
    draft = setDraftSubclass(draft, key, 'srd:2024:life-domain', 'Domaine de la Vie');
    expect(clearDraftSpecies(draft)).toMatchObject({ species: '', speciesRef: null, speciesOptionRef: null, backgroundRef: 'srd:2024:sage' });
    expect(clearDraftBackground(draft)).toMatchObject({ background: '', backgroundRef: null, speciesRef: 'srd:2024:elf' });
    expect(clearDraftSubclass(draft, key).classes[0]).toMatchObject({ subclass: '', subclassRef: null, classId: 'cleric' });
    expect(setDraftClass(draft, key, 'cleric').classes[0].subclassRef).toBe('srd:2024:life-domain');
    expect(setDraftClass(draft, key, 'wizard').classes[0]).toMatchObject({ classId: 'wizard', subclass: '', subclassRef: null });
  });

  it('drops the refs to custom options deleted while the draft was open, and keeps their text', async () => {
    const option = await createCustomOrigin(db, { kind: 'species_option', parentRef: 'srd:2014:elf', name: { fr: 'Lignage test' } });
    const subclass = await createCustomOrigin(db, { kind: 'subclass', classId: 'cleric', name: { fr: 'Domaine test' } });
    let draft = setDraftSpecies(validDraft(), 'srd:2014:elf', option.ref, 'Elfe (Lignage test)');
    draft = setDraftSubclass(draft, draft.classes[0].key, subclass.ref, 'Domaine test');
    draft = setDraftBackground(draft, 'srd:2014:acolyte', 'Acolyte');
    const created = await createCharacter(db, { name: 'Draft', hpMax: 24 });
    await deleteCustomOrigin(db, option.id);
    await deleteCustomOrigin(db, subclass.id);

    const save = async (d: CharacterDraft) => {
      const result = validateDraft(d, 'ft');
      if (!result.ok) throw new Error('invalid draft');
      return updateCharacter(db, created.id, result.patch);
    };
    await expect(save(draft)).rejects.toThrow(/No custom species_option/);
    const ids = new Set((await listCustomOrigins(db)).map((o) => o.id));
    expect(await save(dropMissingCustomRefs(draft, ids))).toMatchObject({
      species: 'Elfe (Lignage test)',
      speciesRef: null,
      speciesOptionRef: null,
      backgroundRef: 'srd:2014:acolyte',
      classes: [{ subclass: 'Domaine test', subclassRef: null }],
    });
    // Nothing missing, nothing changes.
    expect(dropMissingCustomRefs(draft, new Set([option.id, subclass.id]))).toBe(draft);
  });

  it('keeps a ref newer than the list it is compared to', () => {
    const draft = setDraftBackground(validDraft(), 'custom:8', 'Historique test');
    expect(dropMissingCustomRefs(draft, new Set([3]), { newest: 7 })).toBe(draft);
    expect(dropMissingCustomRefs(draft, new Set([3]), { newest: 8 })).toMatchObject({ background: 'Historique test', backgroundRef: null });
  });

  it('never takes an option created after a deletion for the deleted one', async () => {
    const past = await createCustomOrigin(db, { kind: 'background', name: { fr: 'Passé A' } });
    const draft = setDraftBackground(validDraft(), past.ref, 'Passé A');
    await deleteOrigin(db, past.id, 'fr');
    await createCustomOrigin(db, { kind: 'background', name: { fr: 'Passé B' } });
    const ids = new Set((await listCustomOrigins(db)).map((o) => o.id));
    expect(dropMissingCustomRefs(draft, ids)).toMatchObject({ background: 'Passé A', backgroundRef: null });
  });

  it('an open draft takes the name the deletion kept, not its own older text', async () => {
    const past = await createCustomOrigin(db, { kind: 'background', name: { fr: 'Ancien passé' } });
    const path = await createCustomOrigin(db, { kind: 'subclass', classId: 'cleric', name: { fr: 'Ancienne voie' } });
    const folk = await createCustomOrigin(db, { kind: 'species', name: { fr: 'Ancien peuple' } });
    const none = { species: null, background: null, subclasses: {} };
    const { id } = await createCharacter(db, {
      name: 'Draft',
      hpMax: 24,
      originals: none,
      species: 'Ancien peuple',
      speciesRef: folk.ref,
      background: 'Ancien passé',
      backgroundRef: past.ref,
      classes: [{ classId: 'cleric', level: 3, subclass: 'Ancienne voie', subclassRef: path.ref }],
    });
    const open = draftFromCharacter((await getCharacter(db, id))!, 'ft');
    for (const [o, fr] of [[past, 'Nouveau passé'], [path, 'Nouvelle voie'], [folk, 'Nouveau peuple']] as const) {
      await updateCustomOrigin(db, o.id, { name: { fr } });
      await deleteOrigin(db, o.id, 'fr');
    }
    const lookup = withDeletedOrigins(makeLookup(getOriginCatalog(), await listCustomOrigins(db)));
    const clean = dropMissingCustomRefs(open, new Set(), { label: (use) => keptLabel(lookup, use, 'fr') });
    const expected = {
      species: 'Nouveau peuple',
      speciesRef: null,
      background: 'Nouveau passé',
      backgroundRef: null,
      classes: [{ subclass: 'Nouvelle voie', subclassRef: null }],
      originals: { species: 'Nouveau peuple', background: 'Nouveau passé', subclasses: { cleric: 'Nouvelle voie' } },
    };
    const result = validateDraft(clean, 'ft');
    expect(result.ok && result.patch).toMatchObject(expected);
    expect(await getCharacter(db, id)).toMatchObject(expected);
    expect(result.ok && (await updateCharacter(db, id, result.patch))).toMatchObject(expected);
  });

  it('round-trips refs through the draft and the repository', async () => {
    const path = await createCustomOrigin(db, { kind: 'subclass', classId: 'ranger', name: { en: 'Test Ranger Path' } });
    const created = await createCharacter(db, {
      name: 'Brann',
      edition: '2014',
      species: 'Elfe (Haut-elfe)',
      speciesRef: 'srd:2014:elf',
      speciesOptionRef: 'srd:2014:elf/high-elf',
      background: 'Historique test',
      classes: [{ classId: 'ranger', level: 3, subclass: 'Test Ranger Path', subclassRef: path.ref }],
      hpMax: 20,
      metamagic: ['subtle-spell'],
    });
    const result = validateDraft(draftFromCharacter(created, 'ft'), 'ft');
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    const saved = await updateCharacter(db, created.id, result.patch);
    expect(saved).toMatchObject({
      metamagic: ['subtle-spell'],
      speciesRef: 'srd:2014:elf',
      speciesOptionRef: 'srd:2014:elf/high-elf',
      background: 'Historique test',
      backgroundRef: null,
    });
    expect(saved.classes[0]).toMatchObject({ subclass: 'Test Ranger Path', subclassRef: path.ref });
  });
});

describe('original texts of the draft', () => {
  const save = (d: CharacterDraft) => {
    const result = validateDraft(d, 'ft');
    if (!result.ok) throw new Error(JSON.stringify(result.errors));
    return result.patch;
  };
  const sheet = {
    name: 'Import',
    edition: '2014' as const,
    hpMax: 10,
    species: 'Texte espèce',
    background: 'Texte historique',
    classes: [{ classId: 'cleric' as const, level: 3, subclass: 'Texte domaine' }],
  };

  it('keeps them through choices, clears and repeated edits, and restores them', async () => {
    const { id } = await createCharacter(db, sheet);
    const reopen = async () => {
      const c = await getCharacter(db, id);
      if (!c) throw new Error('missing');
      return draftFromCharacter(c, 'ft');
    };
    const first = await reopen();
    expect(first.originals).toEqual({ species: 'Texte espèce', background: 'Texte historique', subclasses: { cleric: 'Texte domaine' } });

    // First edit: choices. Second: other choices. Third: everything cleared.
    let d = setDraftBackground(setDraftSpecies(first, 'srd:2014:elf', null, 'Elfe'), 'srd:2014:acolyte', 'Acolyte');
    await updateCharacter(db, id, save(setDraftSubclass(d, d.classes[0].key, 'srd:2014:life-domain', 'Domaine de la Vie')));
    d = await reopen();
    expect([d.species, d.originals]).toEqual(['Elfe', first.originals]);
    await updateCharacter(db, id, save(setDraftSpecies(d, 'srd:2014:dwarf', null, 'Nain')));
    d = await reopen();
    await updateCharacter(db, id, save(clearDraftSubclass(clearDraftBackground(clearDraftSpecies(d)), d.classes[0].key)));
    d = await reopen();
    expect([d.species, d.background, d.classes[0].subclass]).toEqual(['', '', '']);
    expect(d.originals).toEqual(first.originals);

    // Back to what the sheet said.
    const restored = restoreDraftSubclass(restoreDraftBackground(restoreDraftSpecies(d)), d.classes[0].key);
    expect(await updateCharacter(db, id, save(restored))).toMatchObject({
      species: 'Texte espèce',
      speciesRef: null,
      background: 'Texte historique',
      backgroundRef: null,
      classes: [{ subclass: 'Texte domaine', subclassRef: null }],
      originals: first.originals,
    });
  });

  it('restoring drops the species option with the species', () => {
    const d = setDraftSpecies({ ...validDraft(), originals: { species: 'Texte', background: null, subclasses: {} } }, 'srd:2014:elf', 'srd:2014:elf/high-elf', 'Haut-elfe');
    expect(restoreDraftSpecies(d)).toMatchObject({ species: 'Texte', speciesRef: null, speciesOptionRef: null });
  });

  it('a class change keeps a typed or imported text, and drops the label of a choice', async () => {
    const created = await createCharacter(db, sheet);
    const draft = draftFromCharacter(created, 'ft');
    const key = draft.classes[0].key;
    const wizard = setDraftClass(draft, key, 'wizard');
    expect(wizard.classes[0]).toMatchObject({ classId: 'wizard', subclass: 'Texte domaine', subclassRef: null });
    expect((await updateCharacter(db, created.id, save(wizard))).classes[0].subclass).toBe('Texte domaine');

    const picked = setDraftClass(setDraftSubclass(draft, key, 'srd:2014:life-domain', 'Domaine de la Vie'), key, 'wizard');
    expect(picked.classes[0]).toMatchObject({ subclass: '', subclassRef: null });
    // The stored original belongs to its class: offered again if the class comes back.
    expect(originalSubclass(picked, picked.classes[0])).toBeNull();
    const back = setDraftClass(picked, key, 'cleric');
    expect(restoreDraftSubclass(back, key).classes[0].subclass).toBe('Texte domaine');
    expect((await updateCharacter(db, created.id, save(picked))).originals.subclasses).toEqual({ cleric: 'Texte domaine' });
  });

  it('a free text without original becomes one before a choice, a clear or a removal takes it away', async () => {
    const path = await createCustomOrigin(db, { kind: 'subclass', classId: 'cleric', name: { fr: 'Voie test' } });
    const none = { species: null, background: null, subclasses: {} };
    const { id } = await createCharacter(db, {
      ...sheet,
      originals: none,
      classes: [{ classId: 'cleric', level: 3, subclass: 'Voie test', subclassRef: path.ref }, { classId: 'rogue', level: 1, subclass: 'Texte roublard' }],
    });
    const open = draftFromCharacter((await getCharacter(db, id))!, 'ft');
    const [cleric, rogue] = open.classes.map((c) => c.key);
    expect(open.originals).toEqual(none);

    const cleared = clearDraftBackground(clearDraftSpecies(open));
    expect(cleared).toMatchObject({ species: '', background: '', originals: { species: 'Texte espèce', background: 'Texte historique' } });
    expect(restoreDraftSpecies(cleared).species).toBe('Texte espèce');
    const chosen = setDraftBackground(setDraftSpecies(open, 'srd:2014:elf', null, 'Elfe'), 'srd:2014:acolyte', 'Acolyte');
    expect(chosen.originals).toMatchObject({ species: 'Texte espèce', background: 'Texte historique' });
    // A second choice replaces a label, which is no original.
    expect(setDraftSpecies(chosen, 'srd:2014:dwarf', null, 'Nain').originals).toEqual(chosen.originals);
    expect(clearDraftSubclass(open, cleric).classes[0].original).toBeNull();

    const cleredRogue = clearDraftSubclass(chosen, rogue);
    expect(restoreDraftSubclass(cleredRogue, rogue).classes[1].subclass).toBe('Texte roublard');
    const removed = removeDraftClass(chosen, rogue);
    expect([removed.classes.length, removed.originals.subclasses]).toEqual([1, { rogue: 'Texte roublard' }]);
    const saved = await updateCharacter(db, id, save(setDraftSubclass(chosen, rogue, 'srd:2014:thief', 'Voleur')));
    expect(saved.originals).toEqual({ species: 'Texte espèce', background: 'Texte historique', subclasses: { rogue: 'Texte roublard' } });
  });

  it('a character made in the app has none, but the name of an option deleted before saving', async () => {
    const option = await createCustomOrigin(db, { kind: 'background', name: { fr: 'Historique perso' } });
    const draft = setDraftBackground(validDraft(), option.ref, 'Historique perso');
    await deleteCustomOrigin(db, option.id);
    const created = await createCharacter(db, save(dropMissingCustomRefs(draft, new Set())));
    expect(created).toMatchObject({ background: 'Historique perso', backgroundRef: null });
    expect(created.originals).toEqual({ species: null, background: 'Historique perso', subclasses: {} });
    const chosen = setDraftBackground(setDraftSpecies(validDraft(), 'srd:2024:elf', null, 'Elfe'), 'srd:2024:sage', 'Sage');
    const cleared = save(clearDraftSpecies(setDraftBackground(chosen, 'srd:2024:acolyte', 'Acolyte')));
    expect((await createCharacter(db, cleared)).originals).toEqual({ species: null, background: null, subclasses: {} });
  });
});

describe('sheetNumbers', () => {
  it('computes the sheet with overrides', async () => {
    const c = await createCharacter(db, {
      name: 'S',
      abilities: { dexterity: 14, wisdom: 16, intelligence: 18, charisma: 12 },
      classes: [
        { classId: 'wizard', level: 4 },
        { classId: 'fighter', level: 1 },
        { classId: 'warlock', level: 1, spellAttackOverride: 9 },
      ],
      skills: { perception: { rank: 1 }, arcana: { rank: 2 } },
      savingThrows: { intelligence: { proficient: true } },
      initiativeBonus: 1,
      armorClassOverride: 15,
    });
    const n = sheetNumbers(c);
    expect(n.level).toBe(6);
    expect(n.proficiencyBonus).toBe(3);
    expect(n.abilities.find((a) => a.ability === 'intelligence')).toMatchObject({ modifier: 4, save: { value: 7 } });
    expect(n.skills.find((s) => s.skill === 'arcana')!.bonus.value).toBe(10);
    expect(n.passivePerception).toMatchObject({ value: 16, overridden: false });
    expect(n.initiative).toBe(3);
    expect(n.armorClass).toMatchObject({ value: 15, computed: 12, overridden: true });
    expect(n.hitDice.map((d) => [d.die, d.total])).toEqual([
      [10, 1],
      [8, 1],
      [6, 4],
    ]);
    expect(n.spellcasting).toEqual([
      { classId: 'wizard', ability: 'intelligence', saveDc: { value: 15, computed: 15, overridden: false }, attack: { value: 7, computed: 7, overridden: false } },
      { classId: 'warlock', ability: 'charisma', saveDc: { value: 12, computed: 12, overridden: false }, attack: { value: 9, computed: 4, overridden: true } },
    ]);
    expect(n.nextLevelXp).toBe(23_000);
  });

  it('copes with a character without class (v2 data)', async () => {
    const c = (await getCharacter(db, (await createCharacter(db, { name: 'Empty' })).id))!;
    const n = sheetNumbers(c);
    expect(n.level).toBe(1);
    expect(n.proficiencyBonus).toBe(2);
    expect(n.nextLevelXp).toBeNull();
    expect(n.spellcasting).toEqual([]);
  });

  it('groups spells by level', () => {
    const s = (level: number, id: number) => ({ id, spell: { level } });
    expect(groupByLevel([s(1, 1), s(0, 2), s(1, 3)]).map((g) => [g.level, g.spells.map((x) => x.id)])).toEqual([
      [0, [2]],
      [1, [1, 3]],
    ]);
  });
});

describe('spell picker', () => {
  const entry = (id: number, classes: SpellEntry['classes'], level = 1) =>
    ({ id, classes, level }) as unknown as SpellEntry;
  const sheet = (...ids: ClassId[]) => ids.map((classId) => ({ classId }));

  it('prefilters on the casting classes', () => {
    expect(castingClasses(sheet('fighter', 'wizard', 'warlock', 'rogue')).map((c) => c.list)).toEqual(['wizard', 'warlock']);
    const entries = [entry(1, ['wizard']), entry(2, ['cleric']), entry(3, ['cleric', 'warlock'])];
    expect(filterByClasses(entries, ['wizard', 'warlock']).map((e) => e.id)).toEqual([1, 3]);
    expect(filterByClasses(entries, []).map((e) => e.id)).toEqual([1, 2, 3]);
  });

  it('filters spells by ruleset, custom spells always visible', () => {
    const spell = (id: number, source: SpellEntry['source'], edition: SpellEntry['edition']) =>
      ({ id, source, edition }) as unknown as SpellEntry;
    const entries = [
      spell(1, 'srd', '2024'),
      spell(2, 'imported', '2024'),
      spell(3, 'imported', '2014'),
      spell(4, 'srd', '2014'),
      spell(5, 'custom', '2024'),
      spell(6, 'custom', '2014'),
    ];
    const ids = (r: SpellRuleset) => filterByRuleset(entries, r).map((e) => e.id);
    expect(ids('2024')).toEqual([1, 2, 5, 6]);
    expect(ids('2014')).toEqual([3, 4, 5, 6]);
    expect(ids('homebrew')).toEqual([1, 2, 3, 4, 5, 6]);
    expect(filterByRuleset([], '2014')).toEqual([]);
    expect(filterByRuleset([spell(1, 'srd', '2024')], '2014')).toEqual([]);
    // Spells already on the sheet stay, whatever the mode.
    const owned = new Map([[1, true], [3, true]]);
    expect(filterByRuleset(entries, '2014', owned).map((e) => e.id)).toEqual([1, 3, 4, 5, 6]);
    expect(filterByRuleset(entries, '2024', new Set([4])).map((e) => e.id)).toEqual([1, 2, 4, 5, 6]);
    expect(filterByRuleset([spell(1, 'srd', '2024')], '2014', owned)).toHaveLength(1);
    expect(inRuleset(entries[0], '2014')).toBe(false);
    expect(inRuleset(entries[0], 'homebrew')).toBe(true);
    expect(inRuleset(entries[4], '2014')).toBe(true);
  });

  it('proposes a source class and a status', () => {
    const existing = [{ spellId: 3, sourceClass: null }] as never[];
    expect(defaultSourceClass(entry(3, ['cleric', 'warlock']), sheet('fighter', 'wizard', 'warlock'), [])).toBe('warlock');
    expect(defaultSourceClass(entry(4, ['druid']), sheet('fighter', 'wizard'), [])).toBe('wizard');
    expect(defaultSourceClass(entry(4, ['druid']), sheet('fighter'), [])).toBeNull();
    expect(defaultSourceClass(entry(3, ['warlock']), sheet('warlock'), existing)).toBeNull();
    expect(spellsById([{ spellId: 1 }, { spellId: 1 }, { spellId: 2 }] as never[]).get(1)).toHaveLength(2);
    expect(defaultStatus(0)).toBe('known');
    expect(defaultStatus(3)).toBe('prepared');
  });
});

describe('display', () => {
  it('formats numbers and speeds per locale', () => {
    expect(formatInteger(48_000, 'en')).toBe('48,000');
    expect(formatInteger(355_000, 'fr')).toBe('355\u202f000');
    expect(formatInteger(900, 'fr')).toBe('900');
    expect(formatSpeedValue(35, 'fr')).toBe('10,5');
    expect(formatSpeedValue(30, 'en')).toBe('30');
    expect([speedUnitFor('fr'), speedUnitFor('en')]).toEqual(['m', 'ft']);
  });
});

describe('an existing original is never replaced in the draft', () => {
  it('keeps the original when a different free text gives way to a choice or a clear', () => {
    const start = emptyDraft('m');
    const draft = {
      ...start,
      species: 'Kept name',
      background: 'Kept name',
      originals: { ...start.originals, species: 'From the sheet', background: 'From the sheet' },
    };
    expect(setDraftSpecies(draft, 'srd:2024:elf', null, 'Elf').originals.species).toBe('From the sheet');
    expect(clearDraftSpecies(draft).originals.species).toBe('From the sheet');
    expect(setDraftBackground(draft, 'srd:2024:sage', 'Sage').originals.background).toBe('From the sheet');
    expect(clearDraftBackground(draft).originals.background).toBe('From the sheet');
  });
});
