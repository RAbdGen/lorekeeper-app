import type { SqlDatabase, SqlValue } from '../types';
import {
  CHARACTERS,
  CHILD_TABLES,
  CUSTOM_CLASSES,
  CUSTOM_ORIGINS,
  SPELLS,
  SPELL_CLASSES,
  SPELL_TRANSLATIONS,
  childSpec,
  type BackupCharacter,
  type BackupData,
  type Row,
  type TableSpec,
} from './schema';

/** A NUL has no meaning in a text and SQLite cuts some functions there: it is the one thing not copied. */
const clean = (value: SqlValue): SqlValue => (typeof value === 'string' ? value.replace(/\0/g, '') : value);

/** The listed columns of a row. A plain object: `node:sqlite` rows have no prototype. */
function pick(source: Row, spec: TableSpec): Row {
  return Object.fromEntries(Object.keys(spec.columns).map((column) => [column, clean(source[column])]));
}

function columnList(spec: TableSpec, prefix = ''): string {
  return Object.keys(spec.columns)
    .map((column) => prefix + column)
    .join(', ');
}

function groupBy(rows: Row[], column: string): Map<SqlValue, Row[]> {
  const groups = new Map<SqlValue, Row[]>();
  for (const row of rows) {
    const group = groups.get(row[column]);
    if (group) group.push(row);
    else groups.set(row[column], [row]);
  }
  return groups;
}

/** Everything the user owns in the database. No transaction, so it can run inside one. */
export async function readBackupData(db: SqlDatabase): Promise<BackupData> {
  const customClasses = await db.getAllAsync<Row>(
    `SELECT id, ${columnList(CUSTOM_CLASSES)} FROM custom_classes ORDER BY ${CUSTOM_CLASSES.orderBy}`,
    [],
  );
  const origins = await db.getAllAsync<Row>(
    `SELECT id, ${columnList(CUSTOM_ORIGINS)} FROM custom_origins ORDER BY ${CUSTOM_ORIGINS.orderBy}`,
    [],
  );

  const spells = await db.getAllAsync<Row>(
    `SELECT s.id, b.slug AS base, ${columnList(SPELLS, 's.')}
     FROM spells s LEFT JOIN spells b ON b.id = s.base_spell_id WHERE s.source <> 'srd' ORDER BY s.id`,
    [],
  );
  const spellRows = async (table: string, spec: TableSpec) =>
    groupBy(
      await db.getAllAsync<Row>(
        `SELECT spell_id, ${columnList(spec)} FROM ${table}
         WHERE spell_id IN (SELECT id FROM spells WHERE source <> 'srd') ORDER BY spell_id, ${spec.orderBy}`,
        [],
      ),
      'spell_id',
    );
  const classes = await spellRows('spell_classes', SPELL_CLASSES);
  const translations = await spellRows('spell_translations', SPELL_TRANSLATIONS);

  const characters = await db.getAllAsync<Row>(
    `SELECT id, ${columnList(CHARACTERS)} FROM characters ORDER BY ${CHARACTERS.orderBy}`,
    [],
  );
  const children = new Map<string, Map<SqlValue, Row[]>>();
  for (const table of CHILD_TABLES) {
    const spec = childSpec(table);
    const spell = table === 'character_spells' ? ', (SELECT slug FROM spells WHERE id = spell_id) AS spell' : '';
    const rows = await db.getAllAsync<Row>(
      `SELECT character_id, ${columnList(spec)}${spell} FROM ${table} ORDER BY character_id, ${spec.orderBy}`,
      [],
    );
    children.set(table, groupBy(rows, 'character_id'));
  }

  return {
    customClasses: customClasses.map((row) => ({ id: Number(row.id), row: pick(row, CUSTOM_CLASSES) })),
    customOrigins: origins.map((row) => ({ id: Number(row.id), row: pick(row, CUSTOM_ORIGINS) })),
    spells: spells.map((row) => ({
      row: pick(row, SPELLS),
      base: row.base === null ? null : String(row.base),
      classes: (classes.get(row.id) ?? []).map((r) => pick(r, SPELL_CLASSES)),
      translations: (translations.get(row.id) ?? []).map((r) => pick(r, SPELL_TRANSLATIONS)),
    })),
    characters: characters.map((row) => ({
      id: Number(row.id),
      row: pick(row, CHARACTERS),
      children: Object.fromEntries(
        CHILD_TABLES.map((table) => [
          table,
          (children.get(table)?.get(row.id) ?? []).map((r) => ({
            ...pick(r, childSpec(table)),
            ...(table === 'character_spells' ? { spell: r.spell } : {}),
          })),
        ]),
      ) as BackupCharacter['children'],
    })),
  };
}

/** Slugs of the SRD spells of the database. */
export async function readSrdSlugs(db: SqlDatabase): Promise<Set<string>> {
  const rows = await db.getAllAsync<{ slug: string }>("SELECT slug FROM spells WHERE source = 'srd'", []);
  return new Set(rows.map((r) => r.slug));
}

export interface BackupCounts {
  characters: number;
  customClasses: number;
  customOrigins: number;
  spells: number;
}

/** Counted by SQL, apart from `readBackupData`, to check that a copy is complete. */
export async function countUserData(db: SqlDatabase): Promise<BackupCounts> {
  const row = await db.getFirstAsync<BackupCounts>(
    `SELECT (SELECT COUNT(*) FROM characters) AS characters,
            (SELECT COUNT(*) FROM custom_classes) AS customClasses,
            (SELECT COUNT(*) FROM custom_origins) AS customOrigins,
            (SELECT COUNT(*) FROM spells WHERE source <> 'srd') AS spells`,
    [],
  );
  return {
    characters: row?.characters ?? 0,
    customClasses: row?.customClasses ?? 0,
    customOrigins: row?.customOrigins ?? 0,
    spells: row?.spells ?? 0,
  };
}
