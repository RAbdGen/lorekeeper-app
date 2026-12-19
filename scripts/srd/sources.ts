import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

/**
 * Pinned inputs of the SRD spell build. Changing any of them is a deliberate
 * act: update the hash, rerun `npm run srd:build`, review the report.
 */

/** Last commit of 5e-bits/5e-database that touches `src/2024/en/5e-SRD-Spells.json` (the repository is archived). */
export const FIVE_E_DATABASE_SHA = 'b910e6981ce5de122738b331156954b6781b583e';

export interface PinnedFile {
  /** File name in the cache directory. */
  name: string;
  url: string;
  sha256: string;
}

export const EN_JSON: PinnedFile = {
  name: '5e-SRD-Spells.json',
  url: `https://raw.githubusercontent.com/5e-bits/5e-database/${FIVE_E_DATABASE_SHA}/src/2024/en/5e-SRD-Spells.json`,
  sha256: '16aa8e47a84c6b21ccc101c1ee7ab5b8a026da940985bc826b6b58aa1fe0b6bc',
};

export const EN_PDF: PinnedFile = {
  name: 'SRD_CC_v5.2.1.pdf',
  url: 'https://media.dndbeyond.com/compendium-images/srd/5.2/SRD_CC_v5.2.1.pdf',
  sha256: '8974902d109d6e63672d7c490bde9ccf052410503d9cfa768237154fbc5e3d87',
};

export const FR_PDF: PinnedFile = {
  name: 'FR_SRD_CC_v5.2.1.pdf',
  url: 'https://media.dndbeyond.com/compendium-images/srd/5.2/FR_SRD_CC_v5.2.1.pdf',
  sha256: '480604d949a3bb77f639cf31c1e9e1e7ebb04ae481d943db662ba546828d94bf',
};

/** SRD 5.1 (2014 rules), CC-BY-4.0, English and French. Used by `npm run srd:build:51`. */
export const EN51_JSON: PinnedFile = {
  name: '5e-SRD-Spells-2014.json',
  url: `https://raw.githubusercontent.com/5e-bits/5e-database/${FIVE_E_DATABASE_SHA}/src/2014/en/5e-SRD-Spells.json`,
  sha256: '6ba39de71c28b8fa5439c1a0bdc0f57874aadc7b09b7281ac805e7fe16019d6f',
};

export const EN51_PDF: PinnedFile = {
  name: 'SRD_CC_v5.1.pdf',
  url: 'https://media.wizards.com/2023/downloads/dnd/SRD_CC_v5.1.pdf',
  sha256: '2504d2a0abb0a4d491a939be4f17910a2dde0312570ab8d208080225ccf0a1f0',
};

export const FR51_PDF: PinnedFile = {
  name: 'SRD_CC_v5.1_FR.pdf',
  url: 'https://media.wizards.com/2023/downloads/dnd/SRD_CC_v5.1_FR.pdf',
  sha256: 'f5cdd4d34c8e61f9c2db5cbaeaf7c75f245a3de001136b7e9037a653c7aa1ccc',
};

const HERE = dirname(fileURLToPath(import.meta.url));
/** Ignored by git (see .gitignore). */
export const CACHE_DIR = join(HERE, '.cache');

export function sha256Of(data: Uint8Array): string {
  return createHash('sha256').update(data).digest('hex');
}

/** Returns the local path of a pinned file, downloading it on first use, and checks its SHA-256 either way. */
export async function fetchPinned(file: PinnedFile, log: (line: string) => void): Promise<string> {
  mkdirSync(CACHE_DIR, { recursive: true });
  const path = join(CACHE_DIR, file.name);
  if (!existsSync(path)) {
    log(`downloading ${file.url}`);
    const response = await fetch(file.url);
    if (!response.ok) throw new Error(`GET ${file.url}: HTTP ${response.status}`);
    writeFileSync(path, new Uint8Array(await response.arrayBuffer()));
  }
  const actual = sha256Of(readFileSync(path));
  if (actual !== file.sha256) {
    rmSync(path);
    throw new Error(`SHA-256 mismatch for ${file.name}: expected ${file.sha256}, got ${actual} (file deleted)`);
  }
  log(`ok ${file.name} sha256=${actual}`);
  return path;
}
