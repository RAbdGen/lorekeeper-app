/**
 * References from a character to an origin (species, species option,
 * background) or to a subclass. One TEXT column per reference, holding one of:
 *
 * - `srd:<edition>:<id>`: an entry of the embedded SRD catalog
 *   (`src/data/srd-origins.json`), e.g. `srd:2024:elf`, `srd:2014:champion`.
 *   Catalog ids are unique per edition only, hence the edition in the ref;
 * - `srd:<edition>:<speciesId>/<optionId>`: an option of an SRD species
 *   (lineage, legacy, ancestry, subrace), e.g. `srd:2024:elf/drow`. Option ids
 *   are unique within their species only, so the ref carries the species;
 * - `custom:<id>`: a row of `custom_origins`, the user's own options.
 *
 * `srd:` is the historical prefix of the whole official catalog, not a statement about its licence: it is
 * also the prefix of the entries of the official index (`src/data/official-index.json`), which are not in the
 * SRD. The provenance of a ref (its tier: `srd`, `index`, `custom`) is never read from the prefix: it is
 * the catalog that says which map holds the entry (`features/origins/catalog.ts`). The CHECK of the
 * database only knows the two prefixes, so no migration was needed for the index.
 *
 * Why one text column and not (edition, id, custom_id) columns: the SRD
 * catalog is embedded data, not rows, so a foreign key could only cover the
 * custom half anyway; a single value is atomic (no half-set reference), reads
 * clearly in a JSON export, is copied as is by a duplicate, and its format is
 * enforced by a CHECK. The custom half gets its integrity from triggers (see
 * migration 006). The database never checks that an SRD id exists in the
 * catalog: the schema does not depend on the version of the embedded data,
 * and a ref the catalog no longer knows falls back to the free text.
 */
export type OriginEdition = '2014' | '2024';

export interface SrdOriginRef {
  source: 'srd';
  edition: OriginEdition;
  /** Species, background or subclass id. */
  id: string;
  /** Option id for a species option ref, null otherwise. */
  optionId: string | null;
}

export interface CustomOriginRef {
  source: 'custom';
  id: number;
}

export type OriginRef = SrdOriginRef | CustomOriginRef;

const SLUG = '[a-z0-9]+(?:-[a-z0-9]+)*';
const SRD_RE = new RegExp(`^srd:(2014|2024):(${SLUG})(?:/(${SLUG}))?$`);
const CUSTOM_RE = /^custom:([1-9][0-9]{0,15})$/;

/** Parses a stored reference; null for null, empty or malformed values. */
export function parseOriginRef(value: string | null | undefined): OriginRef | null {
  if (!value) return null;
  const custom = CUSTOM_RE.exec(value);
  if (custom) {
    const id = Number(custom[1]);
    return Number.isSafeInteger(id) ? { source: 'custom', id } : null;
  }
  const srd = SRD_RE.exec(value);
  if (srd) return { source: 'srd', edition: srd[1] as OriginEdition, id: srd[2], optionId: srd[3] ?? null };
  return null;
}

export function formatOriginRef(ref: OriginRef): string {
  if (ref.source === 'custom') return customOriginRef(ref.id);
  return ref.optionId ? srdOptionRef(ref.edition, ref.id, ref.optionId) : srdRef(ref.edition, ref.id);
}

export function srdRef(edition: OriginEdition, id: string): string {
  return `srd:${edition}:${id}`;
}

export function srdOptionRef(edition: OriginEdition, speciesId: string, optionId: string): string {
  return `srd:${edition}:${speciesId}/${optionId}`;
}

export function customOriginRef(id: number): string {
  return `custom:${id}`;
}

/** Id of a `custom:<id>` ref, null for any other value. */
export function customRefId(value: string | null | undefined): number | null {
  const ref = parseOriginRef(value);
  return ref?.source === 'custom' ? ref.id : null;
}

/**
 * A valid ref for a slot: a species, background or subclass ref has no
 * option part; a species option ref is either custom or an SRD option.
 */
export function isValidOriginRef(value: string, slot: 'plain' | 'option'): boolean {
  const ref = parseOriginRef(value);
  if (!ref) return false;
  if (ref.source === 'custom') return true;
  return slot === 'option' ? ref.optionId !== null : ref.optionId === null;
}

/** The species ref an SRD option ref belongs to (`srd:2024:elf/drow` → `srd:2024:elf`); null for other values. */
export function srdOptionParent(value: string | null | undefined): string | null {
  const ref = parseOriginRef(value);
  return ref?.source === 'srd' && ref.optionId ? srdRef(ref.edition, ref.id) : null;
}
