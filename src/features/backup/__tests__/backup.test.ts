import { isFeatureKey, remapFeatureKey, remapFeatureKeys } from '../../../db/featureKeys';
import { applyBackup, readBackupData, type BackupData } from '../../../db/backup';
import { createCharacterDraft, listCharacterDrafts } from '../../../db/characterDrafts';
import { listCharacterSpells } from '../../../db/characterSpells';
import { createCharacter, getCharacter, listCharacters, updateCharacter } from '../../../db/characters';
import { createCustomClass, deleteCustomClass, listCustomClasses, updateCustomClass } from '../../../db/customClasses';
import { createCustomOrigin, deleteCustomOrigin, listCustomOrigins, updateCustomOrigin } from '../../../db/customOrigins';
import { latestSchemaVersion } from '../../../db/migrate';
import { createCustomSpell, getSpellBySlug, updateUserSpell } from '../../../db/spells';
import { getCustomSubclasses } from '../../../rules/customClasses';
import { maxSpellSlots } from '../../../rules/spellcasting';
import { customClassInput, dump, emptyBackupDb, fillBackupDb } from '../../../test-utils/backupFixture';
import type { NodeSqliteDatabase } from '../../../test-utils/nodeSqlite';
import {
  BACKUP_STEPS,
  BackupError,
  FIRST_BACKUP_SCHEMA,
  MAX_BACKUP_BYTES,
  parseBackup,
  parseBackupBytes,
  upgradeData,
  type Backup,
} from '../format';
import { rescueDate, rescueName, sortRescues, stamp } from '../names';
import { addsSomething, defaultSelection, planImport } from '../plan';
import { MAX_RESCUES, createBackup, replaceAll, type BackupMeta, type RescueStore } from '../run';

const meta: BackupMeta = { now: '2026-01-02T03:04:05.678Z', appVersion: '9.9.9', settings: { locale: 'fr', grimoireEdition: 'both' } };

let source: NodeSqliteDatabase;
let target: NodeSqliteDatabase;
let text: string;
let backup: Backup;

beforeEach(async () => {
  source = await emptyBackupDb();
  target = await emptyBackupDb();
  await fillBackupDb(source);
  ({ text } = await createBackup(source, meta));
  backup = parseBackup(text);
});

afterEach(() => {
  source.close();
  target.close();
});

const all = (data: BackupData) => ({ kind: 'add' as const, characterIds: new Set(data.characters.map((c) => c.id)) });

/** The data with ids renumbered by order, so that two databases compare "up to the ids". */
function canonical(data: BackupData): BackupData {
  const ids = new Map<string, string>([
    ...data.customOrigins.map((o, i) => [`custom:${o.id}`, `custom:${i + 1}`] as const),
    ...data.customClasses.map((c, i) => [`custom-${c.id}`, `custom-${i + 1}`] as const),
  ]);
  const copy = JSON.parse(JSON.stringify(data), (key, value) => {
    if (key === 'pinned_features') return remapFeatureKeys(value, (id) => ids.get(`custom:${id}`), (id) => ids.get(id));
    if (key === 'resource_id' && isFeatureKey(String(value))) return remapFeatureKey(value, (id) => ids.get(`custom:${id}`), (id) => ids.get(id));
    if (key === 'spellcasting') return value.replace(/custom-\d+/, (id: string) => ids.get(id) ?? id);
    return typeof value === 'string' ? (ids.get(value) ?? value) : value;
  });
  copy.customClasses.forEach((c: { id: number }, i: number) => (c.id = i + 1));
  copy.customOrigins.forEach((o: { id: number }, i: number) => (o.id = i + 1));
  copy.characters.forEach((c: { id: number }, i: number) => (c.id = i + 1));
  return copy;
}

/** Same, whatever the order in which the options were given their ids. */
function sameUpToIds(a: BackupData, b: BackupData) {
  const order = (data: BackupData): BackupData => ({
    ...data,
    customOrigins: [...data.customOrigins].sort((x, y) =>
      `${x.row.name_fr}|${x.row.name_en}` < `${y.row.name_fr}|${y.row.name_en}` ? -1 : 1,
    ),
  });
  expect(canonical(order(a))).toEqual(canonical(order(b)));
}

/** Wastes ids, so that the copies cannot get the same ones by luck. */
async function shiftIds(db: NodeSqliteDatabase) {
  for (let i = 0; i < 7; i += 1) {
    await createCustomOrigin(db, { kind: 'background', name: { en: `Filler ${i}` } });
    await createCharacter(db, { name: `Filler ${i}` });
    await createCustomClass(db, customClassInput({ name: { fr: '', en: `Filler ${i}` } }));
  }
}

const tamper = (change: (b: any) => void): string => {
  const copy = JSON.parse(text);
  change(copy);
  return JSON.stringify(copy);
};

function codeOf(run: () => unknown): string | null {
  try {
    run();
    return null;
  } catch (e) {
    if (e instanceof BackupError) return e.code;
    throw e;
  }
}

describe('export', () => {
  it('is readable back, complete, and names nothing of the device', async () => {
    const made = await createBackup(source, meta);
    expect(made.verified).toBe(true);
    expect(JSON.parse(made.text)).toMatchObject({
      format: 'lorekeeper-backup',
      formatVersion: 1,
      schemaVersion: latestSchemaVersion(),
      exportedAt: meta.now,
      appVersion: '9.9.9',
      counts: { characters: 2, customClasses: 1, customOrigins: 6, spells: 2 },
      settings: { locale: 'fr', grimoireEdition: 'both' },
    });
    expect(Object.keys(JSON.parse(made.text)).sort()).toEqual(
      ['appVersion', 'counts', 'data', 'exportedAt', 'format', 'formatVersion', 'schemaVersion', 'settings'],
    );
    // SRD spells are named, never copied.
    expect(made.text).not.toContain('Test Bolt');
    expect(made.text).toContain('"spell":"test-bolt"');
  });

  it('says when the result would be refused', async () => {
    await source.runAsync("UPDATE spells SET source_url = 'ftp://x' WHERE source = 'imported'", []);
    const silent = jest.spyOn(console, 'error').mockImplementation(() => undefined);
    expect((await createBackup(source, meta)).verified).toBe(false);
    silent.mockRestore();
  });
});

describe('round trip', () => {
  it('export, new database, import, export: the same up to the ids', async () => {
    await shiftIds(target);
    const before = await readBackupData(target);
    const result = await applyBackup(target, backup.data, all(backup.data));
    expect(result).toEqual({ added: { characters: 2, customClasses: 1, customOrigins: 6, spells: 2 }, missing: [] });
    const after = await readBackupData(target);
    const added: BackupData = {
      customClasses: after.customClasses.slice(before.customClasses.length),
      customOrigins: after.customOrigins.slice(before.customOrigins.length),
      spells: after.spells,
      characters: after.characters.slice(before.characters.length),
    };
    sameUpToIds(added, backup.data);
    expect(added.customOrigins[0].id).not.toBe(backup.data.customOrigins[0].id);
    // What was there did not move.
    expect(after.characters.slice(0, 7)).toEqual(before.characters);
    expect(after.customOrigins.slice(0, 7)).toEqual(before.customOrigins);
  });

  it('gives the repositories the same sheet, refs remapped, original texts and dates kept', async () => {
    await shiftIds(target);
    await applyBackup(target, backup.data, all(backup.data));
    const [from] = (await listCharacters(source)).filter((c) => c.name.startsWith('Test'));
    const [to] = (await listCharacters(target)).filter((c) => c.name.startsWith('Test'));
    const a = (await getCharacter(source, from.id))!;
    const b = (await getCharacter(target, to.id))!;
    expect(b.originals).toEqual({ species: 'Typed species', background: null, subclasses: { wizard: 'Typed school', bard: 'Gone class' } });
    expect([b.createdAt, b.updatedAt]).toEqual([a.createdAt, a.updatedAt]);
    const options = new Map((await listCustomOrigins(target)).map((o) => [o.ref, o]));
    expect(options.get(b.speciesRef!)?.name.fr).toBe('Peuple test');
    expect(options.get(b.speciesOptionRef!)?.parentRef).toBe(b.speciesRef);
    expect(options.get(b.backgroundRef!)?.name.en).toBe('Test past');
    expect(options.get(b.classes[0].subclassRef!)?.name.en).toBe('Test school');
    expect(b.speciesRef).not.toBe(a.speciesRef);
    expect(b.features.map((f) => f.usesSpent)).toEqual([2, 0]);
    await expect(target.runAsync("UPDATE character_original_texts SET text = 'x'", [])).rejects.toThrow('never replaced');
    expect(await target.getAllAsync('PRAGMA foreign_key_check', [])).toEqual([]);
  });

  it('replaces everything, and the export is the same up to the ids', async () => {
    await shiftIds(target);
    await fillBackupDb(target);
    await createCustomSpell(target, {
      level: 0,
      school: 'illusion',
      ritual: false,
      concentration: false,
      components: { verbal: true, somatic: false, material: false },
      classes: [],
      translations: { en: { name: 'Doomed', castingTime: '', range: '', material: null, duration: '', description: '', higherLevels: null } },
    });
    const last = (await listCustomOrigins(target)).at(-1)!.id;
    const expected = await readBackupData(target);
    await applyBackup(target, backup.data, { kind: 'replace', expected });
    const after = await readBackupData(target);
    sameUpToIds(after, backup.data);
    // Ids of custom options are never reused, and the SRD spells are still there.
    expect(Math.min(...after.customOrigins.map((o) => o.id))).toBeGreaterThan(last);
    expect(await target.getFirstAsync("SELECT COUNT(*) AS n FROM spells WHERE source = 'srd'", [])).toEqual({ n: 2 });
  });
});

describe('adding', () => {
  it('a second import of the same file adds nothing by default', async () => {
    const first = await planImport(target, backup);
    expect(first.characters.map((c) => c.status)).toEqual(['new', 'new']);
    await applyBackup(target, backup.data, { kind: 'add', characterIds: defaultSelection(first) });
    const before = await dump(target);

    const second = await planImport(target, backup);
    expect(second.characters.map((c) => c.status)).toEqual(['identical', 'identical']);
    expect(second.customOrigins).toEqual({ total: 6, known: 6 });
    expect(second.spells).toEqual({ total: 2, known: 2 });
    expect(defaultSelection(second).size).toBe(0);
    expect(addsSomething(second, defaultSelection(second))).toBe(false);
    await applyBackup(target, backup.data, { kind: 'add', characterIds: defaultSelection(second) });
    expect(await dump(target)).toBe(before);
  });

  it('a file imported in the database it comes from is recognized too', async () => {
    const plan = await planImport(source, backup);
    expect(plan.characters.every((c) => c.status === 'identical')).toBe(true);
    expect(addsSomething(plan, defaultSelection(plan))).toBe(false);
  });

  it('reuses the options and spells for a character chosen on purpose, and only adds that one', async () => {
    await applyBackup(target, backup.data, all(backup.data));
    const [hero] = backup.data.characters;
    const result = await applyBackup(target, backup.data, { kind: 'add', characterIds: new Set([hero.id]) });
    expect(result.added).toEqual({ characters: 1, customClasses: 0, customOrigins: 0, spells: 0 });
    const after = await readBackupData(target);
    expect(after.characters).toHaveLength(3);
    expect(after.customOrigins).toHaveLength(6);
    expect(after.characters[2].row.species_ref).toBe(after.characters[0].row.species_ref);
  });

  it('a sheet or an option changed since is a new one, and the one here is not touched', async () => {
    await applyBackup(target, backup.data, all(backup.data));
    await target.runAsync("UPDATE characters SET hp_current = 0 WHERE name = 'Second test'", []);
    await target.runAsync("UPDATE custom_origins SET description_en = 'Edited here' WHERE name_en = 'Test past'", []);
    const before = await readBackupData(target);
    const plan = await planImport(target, backup);
    // The hero uses the edited option: it is another sheet now.
    expect(plan.characters.map((c) => c.status)).toEqual(['sameName', 'sameName']);
    expect(plan.customOrigins).toEqual({ total: 6, known: 5 });
    await applyBackup(target, backup.data, all(backup.data));
    const after = await readBackupData(target);
    expect(after.characters.slice(0, 2)).toEqual(before.characters);
    expect(after.customOrigins.slice(0, 6)).toEqual(before.customOrigins);
    expect(after.customOrigins).toHaveLength(7);
  });

  it('gives another slug to a different spell that has the same one', async () => {
    await applyBackup(target, backup.data, all(backup.data));
    await target.runAsync("UPDATE spells SET level = 9 WHERE source = 'custom'", []);
    await applyBackup(target, backup.data, all(backup.data));
    const slugs = (await readBackupData(target)).spells.map((s) => s.row.slug);
    expect(slugs).toEqual(['custom-sort-test', 'imported-2014-imported-test', 'custom-sort-test-2']);
    const known = (await readBackupData(target)).characters[2].children.character_spells.map((s) => s.spell);
    expect(known).toEqual(['custom-sort-test-2', 'test-bolt', 'imported-2014-imported-test']);
  });

  it('twins stay twins: two identical options are not merged, nor doubled by a second import', async () => {
    await createCustomOrigin(source, { kind: 'background', name: { en: 'Test past' }, description: { fr: 'Été.\n• a' } });
    const { data } = parseBackup((await createBackup(source, meta)).text);
    await applyBackup(target, data, all(data));
    expect((await readBackupData(target)).customOrigins).toHaveLength(7);
    await applyBackup(target, data, all(data));
    expect((await readBackupData(target)).customOrigins).toHaveLength(7);
  });

  it('imports a character that has an unknown SRD spell without it, and reports it', async () => {
    const other = parseBackup(tamper((b) => (b.data.characters[0].children.character_spells[1].spell = 'future-spell')));
    const plan = await planImport(target, other);
    expect(plan.characters.map((c) => c.missing)).toEqual([['future-spell'], []]);
    const result = await applyBackup(target, other.data, all(other.data));
    expect(result.added.characters).toBe(2);
    expect(result.missing).toEqual([{ character: backup.data.characters[0].row.name, slug: 'future-spell' }]);
    expect((await readBackupData(target)).characters[0].children.character_spells).toHaveLength(2);
    // And it is still the same character next time.
    expect((await planImport(target, other)).characters[0].status).toBe('identical');
  });

  it('restores an imported spell whose SRD base is unknown, without its base', async () => {
    const other = parseBackup(tamper((b) => (b.data.spells[1].base = 'future-spell')));
    await applyBackup(target, other.data, all(other.data));
    expect((await readBackupData(target)).spells[1].base).toBeNull();
    expect((await planImport(target, other)).spells).toEqual({ total: 2, known: 2 });
  });

  it('accepts spells that are the base of each other', async () => {
    const loop = parseBackup(
      tamper((b) => {
        b.data.spells[0].base = b.data.spells[1].row.slug;
        b.data.spells[1].base = b.data.spells[0].row.slug;
      }),
    );
    await applyBackup(target, loop.data, all(loop.data));
    expect((await planImport(target, loop)).spells).toEqual({ total: 2, known: 2 });
  });
});

describe('classes of the user', () => {
  it('follow their new id everywhere, and the rules know them at once', async () => {
    await shiftIds(target);
    await applyBackup(target, backup.data, all(backup.data));
    const cls = (await listCustomClasses(target)).at(-1)!;
    expect(cls.name.fr).toBe('Classe test');
    expect(cls.classId).not.toBe('custom-1');
    const id = (await listCharacters(target)).find((c) => c.name === 'Second test')!.id;
    const other = (await getCharacter(target, id))!;
    expect(other.classes.map((c) => c.classId)).toEqual(['fighter', cls.classId]);
    expect(other.originals.subclasses).toEqual({ [cls.classId]: 'Voie tapée' });
    expect(other.pinnedFeatures).toEqual([`class:${cls.classId}#f1`]);
    const branch = (await listCustomOrigins(target)).find((o) => o.name.fr === 'Voie test')!;
    expect(branch.classId).toBe(cls.classId);
    expect(other.classes[1].subclassRef).toBe(branch.ref);
    const [spell] = await listCharacterSpells(target, id, 'fr');
    expect(spell.sourceClass).toBe(cls.classId);
    expect(spell.spell.classes).toEqual([cls.classId, 'wizard']);
    expect(maxSpellSlots(other.classes, '2024').slots[0]).toBe(3);
  });

  it('changed since on this phone, are added again with what belongs to them', async () => {
    await applyBackup(target, backup.data, all(backup.data));
    const [here] = await listCustomClasses(target);
    await updateCustomClass(target, here.id, { ...here, hitDie: 12 });
    const plan = await planImport(target, backup);
    expect(plan.customClasses).toEqual({ total: 1, known: 0 });
    // The subclass and the spell of that class.
    expect([plan.customOrigins, plan.spells]).toEqual([{ total: 6, known: 5 }, { total: 2, known: 1 }]);
    expect(plan.characters.map((c) => c.status)).toEqual(['sameName', 'sameName']);
    expect(plan.characters[1].classes[1]).toMatchObject({ customName: { fr: 'Classe test', en: '' }, level: 4 });
    const result = await applyBackup(target, backup.data, all(backup.data));
    expect(result.added).toMatchObject({ customClasses: 1, customOrigins: 1, spells: 1 });
    expect((await listCustomClasses(target)).map((c) => c.hitDie)).toEqual([12, 10]);
  });

  it('deleted since, leave a text that the import drops, and the sheet is recognized next time', async () => {
    const other = (await listCharacters(source)).find((c) => c.name === 'Second test')!.id;
    const [cls] = await listCustomClasses(source);
    await updateCharacter(source, other, { classes: [{ classId: 'fighter', level: 1 }] });
    const wizard = await getSpellBySlug(source, 'custom-sort-test', 'fr');
    await updateUserSpell(source, wizard!.id, { classes: ['wizard'] });
    const branch = (await listCustomOrigins(source)).find((o) => o.classId === cls.classId)!;
    await deleteCustomOrigin(source, branch.id);
    await deleteCustomClass(source, cls.id);
    const made = await createBackup(source, meta);
    expect(made.verified).toBe(true);
    const file = parseBackup(made.text);
    await shiftIds(target);
    await applyBackup(target, file.data, all(file.data));
    expect((await planImport(target, file)).characters.map((c) => c.status)).toEqual(['identical', 'identical']);
    expect(await target.getAllAsync("SELECT 1 FROM character_original_texts WHERE class_id GLOB 'custom-*'", [])).toEqual([]);
  });
});

describe('spells of a subclass of the user', () => {
  const branchOf = async (db: NodeSqliteDatabase) => (await listCustomOrigins(db)).filter((o) => o.name.fr === 'Voie test').at(-1)!;

  it('follow the new slug of a spell and the new id of a class, in a database that holds others', async () => {
    await shiftIds(target);
    // Another spell under the same slug.
    const other = (await getSpellBySlug(source, 'custom-sort-test', 'fr'))!;
    await createCustomSpell(target, { ...other, level: 9, classes: [], translations: { fr: { ...other, name: 'Sort test' } } });
    await applyBackup(target, backup.data, all(backup.data));
    const branch = await branchOf(target);
    expect(branch.classId).not.toBe('custom-1');
    expect(branch.spells).toEqual([{ slug: 'custom-sort-test-2', level: 3 }, { slug: 'test-bolt', level: 5 }]);
    expect(branch.spellcasting).toEqual({ ability: 'charisma', list: branch.classId });
    // The rules know them at once, and a second import recognizes everything.
    expect(getCustomSubclasses().get(branch.ref)).toEqual(branch);
    const plan = await planImport(target, backup);
    expect([plan.customOrigins, plan.spells]).toEqual([{ total: 6, known: 6 }, { total: 2, known: 2 }]);
    expect(plan.characters.map((c) => c.status)).toEqual(['identical', 'identical']);
  });

  it('leave out a spell deleted since, never another one of the same name, and keep an SRD one unknown here', async () => {
    const branch = await branchOf(source);
    await updateCustomOrigin(source, branch.id, { spells: [...branch.spells, { slug: 'future-bolt', level: 9 }] });
    await source.runAsync("DELETE FROM character_spells WHERE spell_id = (SELECT id FROM spells WHERE slug = 'custom-sort-test')", []);
    await source.runAsync("DELETE FROM spells WHERE slug = 'custom-sort-test'", []);
    const file = parseBackup((await createBackup(source, meta)).text);
    await applyBackup(target, file.data, all(file.data));
    expect((await branchOf(target)).spells).toEqual([{ slug: 'test-bolt', level: 5 }, { slug: 'future-bolt', level: 9 }]);
    expect((await planImport(target, file)).characters.map((c) => c.status)).toEqual(['identical', 'identical']);
  });

  it('are none in a backup of schema 14, and a broken one is refused', () => {
    const old = parseBackup(tamper((b) => {
      b.schemaVersion = 14;
      for (const o of b.data.customOrigins) for (const column of ['spells', 'spellcasting']) delete o.row[column];
    }));
    expect(old.data.customOrigins.every((o) => o.row.spells === '[]' && o.row.spellcasting === 'null')).toBe(true);
    for (const bad of ['null', '[{"slug":"x"}]', '[{"slug":"X y","level":1}]', '[{"slug":"x","level":21}]', '[{"slug":"x","level":1},{"slug":"x","level":2}]']) {
      expect(codeOf(() => parseBackup(tamper((b) => (b.data.customOrigins[0].row.spells = bad))))).toBe('invalid');
    }
    for (const bad of ['[]', '{}', '{"ability":"luck","list":"wizard"}', '{"ability":"wisdom","list":"artificer"}']) {
      expect(codeOf(() => parseBackup(tamper((b) => (b.data.customOrigins[0].row.spellcasting = bad))))).toBe('invalid');
    }
  });
});

describe('failure in the middle', () => {
  /** Fails the nth INSERT. */
  function failAt(db: NodeSqliteDatabase, n: number) {
    const run = db.runAsync.bind(db);
    let count = 0;
    return jest.spyOn(db, 'runAsync').mockImplementation(async (sql, params) => {
      if (sql.startsWith('INSERT')) count += 1;
      if (count === n) throw new Error('disk I/O error');
      return run(sql, params);
    });
  }

  it.each([1, 4, 8, 12, 20, 30])('leaves the database as it was when write %i fails (add and replace)', async (n) => {
    await fillBackupDb(target);
    const before = await dump(target);
    const add = failAt(target, n);
    const other = parseBackup(tamper((b) => {
      b.data.customOrigins.forEach((o: any) => (o.row.name_en += ' x'));
      b.data.spells.forEach((s: any) => (s.row.level = 9));
    }));
    await expect(applyBackup(target, other.data, all(other.data))).rejects.toThrow('disk I/O error');
    add.mockRestore();
    expect(await dump(target)).toBe(before);

    const expected = await readBackupData(target);
    const replace = failAt(target, n);
    await expect(applyBackup(target, backup.data, { kind: 'replace', expected })).rejects.toThrow('disk I/O error');
    replace.mockRestore();
    expect(await dump(target)).toBe(before);
    expect(await target.getFirstAsync('PRAGMA foreign_keys', [])).toEqual({ foreign_keys: 1 });
    // Released: the next import works.
    await applyBackup(target, backup.data, { kind: 'replace', expected });
  });

  it('refuses to replace data that changed since the safety copy', async () => {
    await fillBackupDb(target);
    const expected = await readBackupData(target);
    await createCharacter(target, { name: 'Late' });
    const before = await dump(target);
    await expect(applyBackup(target, backup.data, { kind: 'replace', expected })).rejects.toThrow('changed since');
    expect(await dump(target)).toBe(before);
  });

  it('refuses a second import while one is running', async () => {
    const first = applyBackup(target, backup.data, all(backup.data));
    await expect(applyBackup(target, backup.data, all(backup.data))).rejects.toThrow('already running');
    await first;
    expect((await readBackupData(target)).characters).toHaveLength(2);
  });
});

describe('play mode effects of a backup', () => {
  it('are kept when known, ignored otherwise', () => {
    const read = (playEffects: unknown) => parseBackup(JSON.stringify({ ...JSON.parse(text), settings: { playEffects } })).settings;
    expect(read('off')).toEqual({ playEffects: 'off' });
    expect(read('loud')).toEqual({});
  });
});

describe('theme of a backup', () => {
  const withTheme = (theme: unknown) => parseBackup(JSON.stringify({ ...JSON.parse(text), settings: { locale: 'fr', theme } }));
  it('is kept when known, ignored (never refused) otherwise', () => {
    expect(withTheme('vellum').settings).toEqual({ locale: 'fr', theme: 'vellum' });
    expect(withTheme('zz-unknown').settings).toEqual({ locale: 'fr' });
    expect(withTheme(3).settings).toEqual({ locale: 'fr' });
  });
});

describe('replace everything, with its safety copy', () => {
  function store(overrides: Partial<RescueStore> = {}) {
    const files = new Map<string, string>();
    const fake: RescueStore = {
      async write(content, at) {
        files.set(rescueName(at), content);
        return rescueName(at);
      },
      list: async () => sortRescues([...files.keys()]),
      async remove(name) {
        files.delete(name);
      },
      ...overrides,
    };
    return { files, fake };
  }
  const at = (n: number): BackupMeta => ({ ...meta, now: `2026-01-0${n}T00:00:00.000Z` });

  it('writes the copy before touching anything, and the copy restores what was there', async () => {
    await shiftIds(target);
    const before = await readBackupData(target);
    let seen = -1;
    const { files, fake } = store();
    const write = fake.write;
    fake.write = async (content, when) => {
      seen = (await readBackupData(target)).characters.length;
      return write(content, when);
    };
    await replaceAll(target, backup, fake, at(1));
    expect(seen).toBe(7);
    expect(files.size).toBe(1);
    const rescue = parseBackup([...files.values()][0]);
    expect(rescue.data).toEqual(before);

    await replaceAll(target, rescue, fake, at(2));
    sameUpToIds(await readBackupData(target), before);
  });

  it('replaces nothing when the copy cannot be written', async () => {
    await fillBackupDb(target);
    const before = await dump(target);
    const { fake } = store({ write: async () => Promise.reject(new Error('ENOSPC')) });
    await expect(replaceAll(target, backup, fake, at(1))).rejects.toMatchObject({ code: 'rescueFailed' });
    expect(await dump(target)).toBe(before);
  });

  it('replaces nothing when the copy could not be restored', async () => {
    await fillBackupDb(target);
    await target.runAsync("UPDATE spells SET source_url = 'ftp://x' WHERE source = 'imported'", []);
    const before = await dump(target);
    const { files, fake } = store();
    const silent = jest.spyOn(console, 'error').mockImplementation(() => undefined);
    await expect(replaceAll(target, backup, fake, at(1))).rejects.toMatchObject({ code: 'rescueFailed' });
    silent.mockRestore();
    expect(files.size).toBe(0);
    expect(await dump(target)).toBe(before);
  });

  it('keeps the last three copies, and none for an empty database', async () => {
    const { files, fake } = store();
    await replaceAll(target, backup, fake, at(1));
    expect(files.size).toBe(0);
    for (const n of [2, 3, 4, 5, 6]) await replaceAll(target, backup, fake, at(n));
    expect(sortRescues([...files.keys()])).toEqual([4, 5, 6].map((n) => rescueName(at(n).now)));
    expect(files.size).toBe(MAX_RESCUES);
  });

  it('keeps the copy when the database is not proven unchanged after a failure', async () => {
    const { fake, files } = store({
      async write(value, date) {
        files.set(date, value);
        // Another write slips in between the copy and the replacement.
        await target.runAsync('UPDATE characters SET name = ?', ['Changed']);
        return date;
      },
    });
    await replaceAll(target, backup, store().fake, at(1));
    await expect(replaceAll(target, backup, fake, at(2))).rejects.toThrow('changed since');
    expect(files.size).toBe(1);
  });

  it('removes the new copy, and no other, when the replacement fails', async () => {
    const { files, fake } = store();
    await replaceAll(target, backup, fake, at(1));
    for (const n of [2, 3, 4]) await replaceAll(target, backup, fake, at(n));
    const before = [...files.keys()];
    const broken = { ...backup, data: { ...backup.data, characters: [{ ...backup.data.characters[0], row: { ...backup.data.characters[0].row, hp_max: -1 } }] } };
    const state = await dump(target);
    await expect(replaceAll(target, broken, fake, at(5))).rejects.toThrow();
    expect([...files.keys()]).toEqual(before);
    expect(await dump(target)).toBe(state);
  });

  it('names the copies by date', () => {
    expect(rescueDate(rescueName(meta.now))).toBe(meta.now);
    expect(sortRescues(['rescue-20.json', 'writing.tmp', 'rescue-3.json', '../rescue-1.json', 'rescue-x.json'])).toEqual([
      'rescue-3.json',
      'rescue-20.json',
    ]);
    expect(stamp(meta.now)).toBe('2026-01-02-030405');
  });
});

describe('drafts of characters', () => {
  const draft = { mode: 'guided', edition: '2024', step: 'species', draftVersion: 1, json: '{"secret":"brouillon"}' } as const;

  it('are never in a backup, and no import touches those of the phone', async () => {
    await createCharacterDraft(source, draft);
    const made = await createBackup(source, meta);
    expect(made.verified).toBe(true);
    expect(made.text).not.toContain('brouillon');

    await createCharacterDraft(target, draft);
    await createCharacterDraft(target, { ...draft, json: 'damaged' });
    const before = await listCharacterDrafts(target);
    await applyBackup(target, backup.data, all(backup.data));
    await applyBackup(target, backup.data, { kind: 'replace', expected: await readBackupData(target) });
    expect(await listCharacterDrafts(target)).toEqual(before);
  });
});

describe('damaged and hostile files', () => {
  it('refuses a cut file at any length, and what is not a backup', () => {
    for (let i = 0; i < text.length; i += Math.ceil(text.length / 60)) {
      expect(codeOf(() => parseBackup(text.slice(0, i)))).toBe('unreadable');
    }
    expect(codeOf(() => parseBackup('[]'))).toBe('notBackup');
    expect(codeOf(() => parseBackup('null'))).toBe('notBackup');
    expect(codeOf(() => parseBackup('"x"'))).toBe('notBackup');
    expect(codeOf(() => parseBackup('{"format":"other"}'))).toBe('notBackup');
    expect(codeOf(() => parseBackup('{"format":"lorekeeper-backup"}'))).toBe('invalid');
    expect(codeOf(() => parseBackup('['.repeat(200_000)))).toBe('unreadable');
    expect(codeOf(() => parseBackup(' '.repeat(MAX_BACKUP_BYTES + 1)))).toBe('tooLarge');
    expect(codeOf(() => parseBackup('é'.repeat(MAX_BACKUP_BYTES / 2 + 1)))).toBe('tooLarge');
  });

  it('reads UTF-8 bytes, with or without a BOM, and refuses anything else', () => {
    const bytes = new TextEncoder().encode(text);
    expect(parseBackupBytes(bytes)).toEqual(backup);
    expect(parseBackupBytes(new Uint8Array([0xef, 0xbb, 0xbf, ...bytes]))).toEqual(backup);
    expect(codeOf(() => parseBackupBytes(new Uint8Array([...bytes.slice(0, 50), 0xff, ...bytes.slice(50)])))).toBe('unreadable');
    expect(codeOf(() => parseBackupBytes(new Uint8Array([0x25, 0x50, 0x44, 0x46])))).toBe('unreadable');
  });

  const hero = (b: any) => b.data.characters[0];
  const child = (b: any, table: string) => hero(b).children[table];
  const cases: [string, (b: any) => void][] = [
    ['no data', (b) => delete b.data],
    ['data as a list', (b) => (b.data = [])],
    ['characters as an object', (b) => (b.data.characters = { length: 1 })],
    ['a null character', (b) => (b.data.characters[0] = null)],
    ['wrong counts', (b) => (b.counts.characters = 1)],
    ['a missing column', (b) => delete hero(b).row.notes],
    ['a missing table', (b) => delete hero(b).children.character_attacks],
    ['a number as text', (b) => (hero(b).row.hp_max = '22')],
    ['a decimal', (b) => (hero(b).row.hp_max = 1.5)],
    ['a huge number', (b) => (hero(b).row.xp = 1e300)],
    ['a negative number', (b) => (hero(b).row.hp_current = -1)],
    ['a boolean for an integer', (b) => (hero(b).row.inspiration = true)],
    ['a null in a required column', (b) => (hero(b).row.name = null)],
    ['a blank name', (b) => (hero(b).row.name = '  ')],
    ['a NUL in a text', (b) => (hero(b).row.notes = 'a\0b')],
    ['a text too long', (b) => (hero(b).row.notes = 'x'.repeat(1_000_001))],
    ['an object as text', (b) => (hero(b).row.notes = { toString: 'x' })],
    ['an ability out of range', (b) => (hero(b).row.strength = 31)],
    ['an unknown alignment', (b) => (hero(b).row.alignment = 'toString')],
    ['an unknown class', (b) => (child(b, 'character_classes')[0].class = 'artificer')],
    ['a total level above 20', (b) => child(b, 'character_classes').forEach((c: any) => (c.level = 11))],
    ['a class listed twice', (b) => child(b, 'character_classes').push(child(b, 'character_classes')[0])],
    ['a proficiency twice, by case', (b) => child(b, 'character_proficiencies').push({ ...child(b, 'character_proficiencies')[0], name: 'TEST TONGUE' })],
    ['a date that is not one', (b) => (hero(b).row.created_at = 'yesterday')],
    ['an impossible date', (b) => (hero(b).row.created_at = '2026-99-99T00:00:00.000Z')],
    ['two characters with the same id', (b) => (b.data.characters[1].id = hero(b).id)],
    ['a malformed ref', (b) => (hero(b).row.background_ref = "custom:1' OR 1=1")],
    ['a ref to an option that is not in the file', (b) => (hero(b).row.background_ref = 'custom:999')],
    ['a ref to an option of another kind', (b) => (hero(b).row.background_ref = hero(b).row.species_ref)],
    ['an option of another species', (b) => (hero(b).row.species_ref = 'srd:2024:elf')],
    ['an option without a species', (b) => (hero(b).row.species_ref = null)],
    ['a subclass of another class', (b) => (child(b, 'character_classes')[0].class = 'cleric')],
    ['an original text of a class without a class', (b) => (child(b, 'character_original_texts').find((o: any) => o.field === 'subclass').class_id = '')],
    ['two original texts of a field', (b) => child(b, 'character_original_texts').push(child(b, 'character_original_texts')[0])],
    ['a blank original text', (b) => (child(b, 'character_original_texts')[0].text = ' ')],
    ['a feature with a recovery and no uses', (b) => (child(b, 'character_features')[0].max_uses = null)],
    ['a user spell that is not in the file', (b) => (child(b, 'character_spells')[0].spell = 'custom-nowhere')],
    ['a slug that is not one', (b) => (child(b, 'character_spells')[0].spell = '../x')],
    ['a spell that claims to be SRD', (b) => (b.data.spells[0].row.source = 'srd')],
    ['a custom spell with an SRD slug', (b) => (b.data.spells[0].row.slug = 'test-bolt')],
    ['an imported spell without a date', (b) => (b.data.spells[1].row.imported_at = null)],
    ['a custom spell with an address', (b) => (b.data.spells[0].row.source_url = 'https://example.org')],
    ['an address that is not a web one', (b) => (b.data.spells[1].row.source_url = 'intent://x#Intent;end')],
    ['two spells with the same slug', (b) => b.data.spells.push(b.data.spells[0])],
    ['two translations of a language', (b) => b.data.spells[0].translations.push(b.data.spells[0].translations[0])],
    ['an option without a name', (b) => (b.data.customOrigins[0].row.name_fr = '')],
    ['an option id of 0', (b) => (b.data.customOrigins[0].id = 0)],
    ['a subclass without a class', (b) => (b.data.customOrigins.find((o: any) => o.row.kind === 'subclass').row.class_id = null)],
    ['an option under an option', (b) => {
      const options = b.data.customOrigins.filter((o: any) => o.row.kind === 'species_option');
      options[0].row.parent_ref = `custom:${options[1].id}`;
    }],
    ['a class that is not in the file', (b) => (child({ data: { characters: [b.data.characters[1]] } }, 'character_classes')[1].class = 'custom-999')],
    ['a source class that is not in the file', (b) => (child(b, 'character_spells')[0].source_class = 'custom-999')],
    ['a spell of a class that is not in the file', (b) => (b.data.spells[0].classes[0].class = 'custom-999')],
    ['a malformed class', (b) => (child(b, 'character_classes')[0].class = 'custom-01')],
    ['a class without a name', (b) => (b.data.customClasses[0].row.name_fr = ' ')],
    ['a die that does not exist', (b) => (b.data.customClasses[0].row.hit_die = 7)],
    ['spellcasting without an ability', (b) => (b.data.customClasses[0].row.spell_ability = null)],
    ['three saving throws', (b) => (b.data.customClasses[0].row.saving_throws = '["strength","wisdom","charisma"]')],
    ['two classes with the same id', (b) => b.data.customClasses.push(b.data.customClasses[0])],
    ['too many rows', (b) => (hero(b).children.character_attacks = Array(5_001).fill(child(b, 'character_attacks')[0]))],
    ['an unknown setting value', (b) => (b.settings.locale = 'de')],
    ['a schema that is not a number', (b) => (b.schemaVersion = '6')],
    ['a schema older than the format', (b) => (b.schemaVersion = FIRST_BACKUP_SCHEMA - 1)],
  ];

  it.each(cases)('refuses %s', (_name, change) => {
    expect(codeOf(() => parseBackup(tamper(change)))).toBe('invalid');
  });

  it('never lets an unknown key reach the SQL, nor the prototype', async () => {
    const hostile = text
      .replace('"row":{', '"row":{"__proto__":{"polluted":1},"hp_max = 1; DROP TABLE characters; --":1,"rowid":77,"portrait_uri":"file:///x",')
      .replace('"data":{', '"__proto__":{"polluted":1},"extra":[],"data":{"app_meta":[{"key":"srd_spells_version","value":"x"}],')
      .replace('"character_skills":[{', '"constructor":[1],"character_skills":[{"character_id":1,"id":5,');
    const parsed = parseBackup(hostile);
    expect(parsed).toEqual(backup);
    expect(({} as any).polluted).toBeUndefined();

    // Even a caller that skipped the validation: the columns come from the code.
    const raw = JSON.parse(hostile).data as BackupData;
    const sql: string[] = [];
    const run = target.runAsync.bind(target);
    jest.spyOn(target, 'runAsync').mockImplementation(async (statement, params) => {
      sql.push(statement);
      return run(statement, params);
    });
    await applyBackup(target, raw, all(raw));
    expect(sql.join('\n')).not.toMatch(/DROP|rowid|portrait_uri|polluted|app_meta/);
    expect(await target.getAllAsync('SELECT key FROM app_meta', [])).toEqual([]);
  });
});

describe('versions', () => {
  it('refuses a newer format or schema, clearly and before reading the data', () => {
    expect(codeOf(() => parseBackup(tamper((b) => (b.formatVersion = 2))))).toBe('tooNew');
    expect(codeOf(() => parseBackup(tamper((b) => { b.schemaVersion = latestSchemaVersion() + 1; b.data = 'whatever'; })))).toBe('tooNew');
  });

  it('has a step for every schema since the first backup', () => {
    for (let v = FIRST_BACKUP_SCHEMA; v < latestSchemaVersion(); v += 1) expect(BACKUP_STEPS[v]).toBeDefined();
  });

  /** The data without the user's own classes, nor anything that names one, nor computed attacks (schema 11) nor Metamagic (schema 12). */
  function withoutClasses(data: any) {
    const isOwn = (value: unknown) => String(value).startsWith('custom-');
    data.customClasses = [];
    data.customOrigins = data.customOrigins.filter((o: any) => !isOwn(o.row.class_id));
    for (const s of data.spells) s.classes = s.classes.filter((c: any) => !isOwn(c.class));
    for (const c of data.characters) {
      c.children.character_classes = c.children.character_classes.filter((r: any) => !isOwn(r.class));
      c.children.character_spells = c.children.character_spells.filter((r: any) => !isOwn(r.source_class));
      c.children.character_original_texts = c.children.character_original_texts.filter((r: any) => !isOwn(r.class_id));
      c.children.character_resources = c.children.character_resources.filter((r: any) => !isOwn(r.resource_id));
      for (const f of c.children.character_features) if (isOwn(f.resource_id)) Object.assign(f, { resource_id: null, resource_cost: null });
      c.row.pinned_features = remapFeatureKeys(c.row.pinned_features, (id) => id, () => undefined);
      for (const a of c.children.character_attacks) a.build = 'null';
      c.row.metamagic = '[]';
    }
    return data;
  }

  it('restores a backup written by schema 9, by addition and by replacement', async () => {
    const read = parseBackup(tamper((b) => {
      b.schemaVersion = 9;
      delete withoutClasses(b.data).customClasses;
      delete b.counts.customClasses;
      b.counts.customOrigins = 5;
    }));
    expect(read.counts).toEqual({ ...backup.counts, customClasses: 0, customOrigins: 5 });
    const expected = withoutClasses(parseBackup(text).data);
    await applyBackup(target, read.data, all(read.data));
    sameUpToIds(await readBackupData(target), expected);
    await applyBackup(target, read.data, { kind: 'replace', expected: await readBackupData(target) });
    sameUpToIds(await readBackupData(target), expected);
  });

  it('restores schema 10, with attacks typed by hand and no Metamagic, and refuses a broken build', async () => {
    const attacks = (data: BackupData) => data.characters.flatMap((c) => c.children.character_attacks);
    expect(attacks(backup.data).some((a) => a.build !== 'null')).toBe(true);
    const read = parseBackup(tamper((b) => {
      b.schemaVersion = 10;
      for (const c of b.data.customClasses) for (const column of ['unarmored_defense', 'resource', 'spell_slots']) delete c.row[column];
      for (const c of b.data.characters) {
        for (const a of c.children.character_attacks) delete a.build;
        delete c.row.metamagic;
      }
    }));
    expect(backup.data.characters.some((c) => c.row.metamagic !== '[]')).toBe(true);
    expect(read.data.characters.every((c) => c.row.metamagic === '[]')).toBe(true);
    expect(read.data.customClasses.map((c) => [c.row.unarmored_defense, c.row.resource, c.row.spell_slots])).toEqual([['null', 'null', 'null']]);
    expect(attacks(read.data).every((a) => a.build === 'null')).toBe(true);
    await applyBackup(target, read.data, all(read.data));
    sameUpToIds(await readBackupData(target), read.data);
    expect(() => parseBackup(tamper((b) => {
      for (const c of b.data.characters) for (const a of c.children.character_attacks) a.build = '{"ability":"luck"}';
    }))).toThrow();
  });

  // An older database cannot be read by this app, so the old file is the current one with what schemas 8 to 10
  // added taken out.
  it.each([6, 7, 8])('restores a backup written by schema %i, by addition and by replacement', async (version) => {
    const old = tamper((b) => {
      b.schemaVersion = version;
      delete withoutClasses(b.data).customClasses;
      delete b.counts.customClasses;
      b.counts.customOrigins = 5;
      for (const o of b.data.customOrigins) for (const column of ['features', 'skills']) delete o.row[column];
      for (const c of b.data.characters) {
        if (version < 8) delete c.children.character_resources;
        delete c.row.pinned_features;
        for (const f of c.children.character_features) for (const column of ['pinned', 'resource_id', 'resource_cost']) delete f[column];
      }
    });
    const read = parseBackup(old);
    expect(read.counts).toEqual({ ...backup.counts, customClasses: 0, customOrigins: 5 });
    const expected: BackupData = withoutClasses(parseBackup(text).data);
    expect(expected.characters.some((c) => c.children.character_resources.length > 0)).toBe(true);
    for (const o of expected.customOrigins) Object.assign(o.row, { features: '[]', skills: '[]' });
    for (const c of expected.characters) {
      if (version < 8) c.children.character_resources = [];
      c.row.pinned_features = '[]';
      for (const f of c.children.character_features) Object.assign(f, { pinned: 0, resource_id: null, resource_cost: null });
    }
    await applyBackup(target, read.data, all(read.data));
    sameUpToIds(await readBackupData(target), expected);
    await applyBackup(target, read.data, { kind: 'replace', expected: await readBackupData(target) });
    sameUpToIds(await readBackupData(target), expected);
  });

  it('carries the class resources through a backup, and refuses an unknown one', async () => {
    // The uses of custom features and the points of custom classes change key with the ids: see the round trip.
    const rows = (data: BackupData) =>
      data.characters.flatMap((c) => c.children.character_resources).filter((r) => !isFeatureKey(String(r.resource_id)) && !String(r.resource_id).startsWith('custom-'));
    expect(rows(backup.data)).toEqual([
      { resource_id: 'lay_on_hands', used: 15 },
      { resource_id: 'rage', used: 2 },
    ]);
    await applyBackup(target, backup.data, all(backup.data));
    expect(rows(await readBackupData(target))).toEqual(rows(backup.data));
    const bad = tamper((b) => (b.data.characters[0].children.character_resources[0].resource_id = 'mana'));
    expect(codeOf(() => parseBackup(bad))).toBe('invalid');
  });

  it('carries the defense and the points of a class under its new id, and drops those of a class deleted since', async () => {
    const points = (data: BackupData) => ({
      used: data.characters.flatMap((c) => c.children.character_resources).filter((r) => String(r.resource_id).startsWith('custom-')),
      paid: data.characters.flatMap((c) => c.children.character_features).filter((f) => f.name === 'Paid'),
    });
    const other = await createCustomClass(target, customClassInput({ name: { fr: 'Autre', en: '' } }));
    await applyBackup(target, backup.data, all(backup.data));
    const restored = await readBackupData(target);
    const cls = restored.customClasses.find((c) => c.row.resource !== 'null')!;
    expect(cls.id).not.toBe(other.id);
    expect(points(restored)).toMatchObject({ used: [{ resource_id: `custom-${cls.id}`, used: 3 }], paid: [{ resource_id: `custom-${cls.id}`, resource_cost: 1 }] });
    expect(restored.customClasses.map((c) => c.row.unarmored_defense)).toContain('{"base":11,"abilities":["dexterity","wisdom"]}');

    // A character that no longer has the class, in a file without it.
    const lost = parseBackup(tamper((b) => {
      const kept = b.data.characters.map((c: any) => ({ ...c.children, character_resources: [...c.children.character_resources], character_features: c.children.character_features.map((f: any) => ({ ...f })) }));
      withoutClasses(b.data);
      b.data.characters.forEach((c: any, i: number) => Object.assign(c.children, { character_resources: kept[i].character_resources, character_features: kept[i].character_features }));
      b.counts.customClasses = 0;
      b.counts.customOrigins = 5;
    }));
    expect(points(lost.data).used).toHaveLength(1);
    await applyBackup(target, lost.data, { kind: 'replace', expected: restored });
    expect(points(await readBackupData(target))).toMatchObject({ used: [], paid: [{ resource_id: null, resource_cost: null }] });
    expect(restored.customClasses.some((c) => c.row.spell_slots !== 'null')).toBe(true);
    for (const bad of ['[]', '["2"]', '{}', '"2"']) {
      expect(codeOf(() => parseBackup(tamper((b) => (b.data.customClasses[0].row.spell_slots = bad))))).toBe('invalid');
    }
    for (const bad of ['{"base":99,"abilities":[]}', '{"base":10}', 'x']) {
      expect(codeOf(() => parseBackup(tamper((b) => (b.data.customClasses[0].row.unarmored_defense = bad))))).toBe('invalid');
    }
  });

  it('leaves the data of the current schema alone', () => {
    const data = { a: 1 };
    expect(upgradeData(data, 6, 6)).toBe(data);
    expect(upgradeData(backup.data, latestSchemaVersion())).toBe(backup.data);
  });

  it('runs the steps of an older file in order, and refuses a missing or failing one', () => {
    const steps = {
      3: (d: any) => ({ ...d, trace: [...d.trace, 3] }),
      4: (d: any) => ({ ...d, trace: [...d.trace, 4], added: 'default' }),
      5: (d: any) => ({ ...d, trace: [...d.trace, 5] }),
    };
    const old = Object.freeze({ trace: Object.freeze([]) });
    expect(upgradeData(old, 3, 6, steps)).toEqual({ trace: [3, 4, 5], added: 'default' });
    expect(old).toEqual({ trace: [] });
    expect(codeOf(() => upgradeData(old, 2, 6, steps))).toBe('invalid');
    expect(codeOf(() => upgradeData(null, 3, 6, steps))).toBe('invalid');
    expect(codeOf(() => upgradeData(old, 7, 6, steps))).toBe('tooNew');
  });
});
