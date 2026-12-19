# SRD origins build

`npm run srd:origins` generates `src/data/srd-origins.json` (and its small `.meta.json`): species and races, backgrounds, Origin feats and subclasses of the SRD 5.2.1 (2024 rules) and of the SRD 5.1 (2014 rules), in English and French. The types are in `src/data/origins.ts`. The generated files are committed; the PDFs are not (`scripts/srd/.cache/`, git-ignored).

Prerequisites, PDF reading and text markup are the same as for the spells, see `../README.md`. The build also needs `src/data/srd-spells.json` (spell slugs granted by lineages and legacies).

## Inputs (pinned in `sources.ts`, SHA-256 checked)

`SRD_CC_v5.2.1.pdf` and `FR_SRD_CC_v5.2.1.pdf` (the pins of `../sources.ts`), `SRD_CC_v5.1.pdf` and `SRD_CC_v5.1_FR.pdf` (media.wizards.com). The build fails on a hash mismatch.

## Content

| | 2024 (SRD 5.2.1) | 2014 (SRD 5.1) |
| --- | --- | --- |
| Species / races | 9, with Dragonborn ancestries (10), Elven lineages (3), Gnomish lineages (2), Giant ancestries (6), Fiendish legacies (3) | 9, with subraces (Hill Dwarf, High Elf, Lightfoot, Rock Gnome) and the 10 draconic ancestries |
| Backgrounds | Acolyte, Criminal, Sage, Soldier | Acolyte |
| Origin feats | Alert, Magic Initiate, Savage Attacker, Skilled | (none) |
| Subclasses | one per class | one per class |

## What the script does

1. `docs.ts` + `flow.ts` read each PDF into nodes (headings, paragraphs with their run-in bold lead, bullets, tables). The four PDFs share the logic; `layout52` / `layout51` hold the fonts, sizes and column edges.
2. `species.ts`, `backgrounds.ts`, `subclasses.ts` build the entries for each language and match English and French by position and by name (`names.ts` lists the official French names, the French of a trait is looked up, never guessed).
3. `build.ts` runs the checks and writes the files, or exits with code 1 and writes nothing.

Blocking checks: expected counts; same ids, same number of traits and features in both languages; no empty field; no soft hyphen, double space or blank line; no long text identical in both languages; same number of bullets and table rows in both languages; every table row has as many cells as its header, in both languages; every feat named by a background exists. `SRD_ORIGINS_DUMP=/some/file` writes the data even when a check failed (debugging).

## Known limits

- Paragraph breaks are the ones of the PDFs; the report prints the texts whose number of paragraphs differs between languages (none today).
- A table cell holding a list of spells is one cell ("Aid, Bless, Cure Wounds"), spells are not split out of it. The spells a lineage or legacy grants are also given as `spells` (slug and character level).
- 2014 sidebars of the class chapters (Sacred Plants and Wood, Your Pact Boon...) are left out; the report lists them.
- The 2014 draconic ancestry options carry the breath weapon shape as `text` and the damage type as `damageType`.
- The French SRD 5.1 prints "Vision ans le noir" for the Elf's Darkvision; the build writes "Vision dans le noir" (the report lists it).
- Some 2014 subclass features do not state their level in the text (oath tenets, expanded spell lists); they take the level of the next feature.
