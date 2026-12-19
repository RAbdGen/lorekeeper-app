import type { OfficialIndexFile } from '../data/officialIndex';
import { loadSrdOrigins } from '../data/origins';
import { buildOriginCatalog } from '../features/origins/catalog';

/**
 * A synthetic index for the tests: invented names only, none of the official catalog. It exercises every kind,
 * both editions, an option under an SRD species and one under an index species, a digest of an SRD entry and
 * of index entries.
 */
const t = (en: string, fr: string) => ({ en, fr });
const digest = (idea: string) => ({
  idea: t(idea, `${idea} (fr)`),
  pros: [t('A strength', 'Un avantage')],
  cons: [t('A drawback', 'Un inconvénient')],
});

export const SYNTHETIC_INDEX: OfficialIndexFile = {
  version: 1,
  entries: [
    { kind: 'species', edition: '2024', id: 'zorblat', name: t('Zorblat', 'Zorblate'), book: 'phb-2024' },
    { kind: 'species_option', edition: '2024', id: 'zorblat-red', parentId: 'zorblat', name: t('Red Zorblat', 'Zorblate rouge'), book: 'phb-2024' },
    { kind: 'species_option', edition: '2024', id: 'elf-extra', parentId: 'elf', name: t('Extra', 'Extra'), book: 'phb-2024' },
    { kind: 'species_option', edition: '2024', id: 'elf-glade', parentId: 'elf', name: t('Elf of the Glade', 'Elfe de la clairière'), book: 'phb-2024' },
    { kind: 'species', edition: '2014', id: 'zorblat', name: t('Zorblat', 'Zorblate'), book: 'phb-2014' },
    { kind: 'species_option', edition: '2014', id: 'hill-zorblat', parentId: 'zorblat', name: t('Hill Zorblat', 'Zorblate des collines'), book: 'phb-2014' },
    { kind: 'background', edition: '2024', id: 'wanderer-of-nowhere', name: t('Wanderer of Nowhere', 'Errant de nulle part'), book: 'phb-2024' },
    { kind: 'background', edition: '2014', id: 'wanderer-of-nowhere', name: t('Wanderer of Nowhere', 'Errant de nulle part'), book: 'phb-2014' },
    { kind: 'subclass', edition: '2024', id: 'path-of-zorb', classId: 'barbarian', name: t('Path of Zorb', 'Voie de Zorb'), book: 'phb-2024' },
    { kind: 'subclass', edition: '2014', id: 'zorb-path', classId: 'barbarian', name: t('Zorb Path', 'Voie zorbique'), book: 'phb-2014' },
    { kind: 'subclass', edition: '2024', id: 'zorb-college', classId: 'zorbmancer', name: t('Zorb College', 'Collège de Zorb'), book: 'phb-2024' },
    { kind: 'class', edition: '2024', id: 'zorbmancer', name: t('Zorbmancer', 'Zorbomancien'), book: 'phb-2024' },
  ],
  digests: [
    { kind: 'species', edition: '2024', id: 'zorblat', ...digest('A synthetic folk') },
    { kind: 'species_option', edition: '2024', id: 'zorblat-red', parentId: 'zorblat', ...digest('A red synthetic folk') },
    { kind: 'background', edition: '2024', id: 'wanderer-of-nowhere', ...digest('A synthetic past') },
    { kind: 'subclass', edition: '2024', id: 'path-of-zorb', classId: 'barbarian', ...digest('A synthetic path') },
    // Digests of SRD entries.
    { kind: 'species', edition: '2024', id: 'dwarf', ...digest('A synthetic note on an SRD species') },
    { kind: 'species_option', edition: '2024', id: 'drow', parentId: 'elf', ...digest('A synthetic note on an SRD option') },
    { kind: 'background', edition: '2024', id: 'sage', ...digest('A synthetic note on an SRD background') },
  ],
};

export const syntheticCatalog = () => buildOriginCatalog(loadSrdOrigins(), SYNTHETIC_INDEX);
