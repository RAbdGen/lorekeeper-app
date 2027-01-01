# SRD spell build

`npm run srd:build` generates `src/data/srd-spells.json` (the 339 spells of the SRD 5.2.1 in English and French) and `src/data/srd-spells.meta.json`. The generated files are committed; the downloaded PDFs are not (`scripts/srd/.cache/` is git-ignored).

## Prerequisites

- Node >= 22.18 (the scripts are TypeScript run directly by Node, no build step).
- poppler's `pdftohtml` on the PATH: `sudo pacman -S poppler`, `apt install poppler-utils` or `brew install poppler`. It gives the position, size and style of every text fragment, which is what lets the parser tell titles, labels, body text, tables and stat blocks apart and read the two columns in order. Plain `pdftotext` interleaves the columns with the page footers.
- Network on the first run (11 MB of downloads, then cached).

## Inputs (pinned in `sources.ts`, SHA-256 checked, the build fails on a mismatch)

| File | Used for |
| --- | --- |
| `5e-bits/5e-database` at commit `b910e69`, `src/2024/en/5e-SRD-Spells.json` | English slug of each spell; cross-check of level, school, classes, ritual, concentration |
| `SRD_CC_v5.2.1.pdf` | English text |
| `FR_SRD_CC_v5.2.1.pdf` | French text |

The 5e-database descriptions are **not** used: they drop the rows of most tables (Confusion, Prismatic Spray, Teleport...), merge run-in lists, lose dashes and hyphens, copy stat blocks into the higher-level field, and for Control Water contain the text of Control Weather. Its `components` are wrong for 9 spells and its `concentration` flag is wrong for Protection from Evil and Good. It is only used for slugs, paragraph breaks and cross-checks.

## What the script does

1. `pdfLayout.ts` reads the PDFs. 2. `parseChapter.ts` parses the "Spell Descriptions" chapter of each into blocks (title, subtitle, four labelled lines, body), with the same code for both languages (`EN` / `FR` configs). 3. `paragraphs.ts` completes the English paragraph breaks (the English PDF rarely indents paragraphs) from 5e-database. 4. `match.ts` attaches each French spell to an English slug. 5. `build.ts` runs the checks, prints the report and writes the output, or exits with code 1 and writes nothing.

### French to English matching

Both PDFs are alphabetical in their own language, so the order is useless. The signature (level, school, class set, V/S/M, ritual, concentration) splits the spells into groups that must have the same size in both languages; 311 spells have a unique signature. The 28 others are matched inside their group by the Hungarian algorithm on a similarity of numbers (dice, costs, durations), distances (feet converted to metres) and text length. A pair whose score is not clearly above the runner-up must be settled by an entry of `manualMatches.json` (French title to English slug); the build fails otherwise. The file is currently empty: no pair needed it.

### Text format of `description` and `higherLevels`

One paragraph per line (`\n`). A line starting with `• ` is a list item, `| ` a table row (cells separated by ` | `, the first row is the header), `> ` a line of a stat block (summoned creature). `higherLevels` holds the "Using a Higher-Level Spell Slot" / "Cantrip Upgrade" paragraph without its run-in heading. The ritual and concentration notes of the PDF ("1 minute or Ritual", "Concentration, up to 1 hour") are removed from `castingTime` and `duration`, and kept as the `ritual` and `concentration` flags.

## Known limits of the source

- The English PDF and 5e-database both stop Telekinesis at "such as manipulating a simple tool," and the French one ends "outil rudimentaire." without the rest of the sentence. Kept as printed.
- Two French sentences lack their final period in the PDF (Contact glacial, Couteau de glace), as do the bullet lists of a few spells.
- English paragraph breaks are best effort: 8 spells have one paragraph more in French than in English or the reverse (`build.ts` lists them). Stat blocks of summoned creatures are included as `> ` lines; their ability score table is rewritten as `Str 16 (mod +3, save +3)`.
- The English title of Acid Splash is garbled in the PDF (small caps), its name comes from 5e-database.

## SRD 5.1 (2014 rules): `npm run srd:build:51`

`scripts/srd/build51.ts` generates `src/data/srd51-spells.json` (the 319 spells of the SRD 5.1 in English and French) and `srd51-spells.meta.json`, with the same prerequisites and the same fail-closed behaviour as `srd:build`. It does not touch the 5.2.1 files (`npm run srd:build` still gives the same `srd-spells.json`, byte for byte).

Inputs (pinned in `sources.ts`, SHA-256 checked): `SRD_CC_v5.1.pdf` (English) and `SRD_CC_v5.1_FR.pdf` (French), both published by Wizards of the Coast under CC-BY-4.0 at `media.wizards.com/2023/downloads/dnd/`, and `src/2014/en/5e-SRD-Spells.json` of `5e-bits/5e-database` at the same commit as the 2024 file, used for the English slugs and as a cross-check only. **Never use its `fr-FR` files**: they are not the official French text and their licence is unknown.

The 5.1 layout is not the 5.2.1 one, so it has its own parser (`parseChapter51.ts`, which reuses the line reader, the hyphen joiner and the French/English matcher):

- the subtitle has no class list ("2nd-level evocation", "Évocation du 2e niveau (rituel)"): classes come from the "Spell Lists" / "Listes de sorts" chapter of each PDF, and the ritual flag from the subtitle;
- a paragraph starts with two or more spaces in the PDF text (the English layout does not indent), which gives the paragraph breaks without help from 5e-database;
- every hyphen of the English PDF is followed by three stray characters (soft hyphen, U+2010, U+2011), removed;
- tables are cut into cells on the one-space-wider gap the PDF leaves between cells (4+ spaces in English, 2+ in French), and their wrapped cells are re-attached; cantrip scaling is a plain paragraph (there is no "Cantrip Upgrade" heading in 5.1).

Slugs are `srd51-<slug>` (`srd51-fireball` is the 2014 Fireball, `fireball` the 2024 one) and each row carries `"edition":"2014"`. The link with the 2024 equivalent is computed in code by adding or removing the prefix.

Blocking checks: 319 spells in each language, counts per level (24, 49, 54, 42, 31, 37, 31, 20, 16, 15), every spell found in a class list, level / ritual / concentration / V-S-M identical to 5e-database, French and English identical in level, school, classes, components, ritual, concentration, number of paragraphs, bullets, table rows and higher-level paragraph, no empty field, no stray character. The report also lists, for information, where the CC PDF differs from the older 5e-database text (3 schools, 5 class lists and some header wording; the PDF is the licensed text and English and French agree on it).

Known limits: the footer of the French PDF says "Interdit à la revente… usage strictement personnel", which contradicts the CC-BY-4.0 licence printed on its first page; the licence prevails (see `NOTICE.md`). Spell text is kept as printed, including straight apostrophes in a few places of the English PDF.

## SRD 5.1 classes (2014 rules): `scripts/srd/classes51/`

```sh
node --disable-warning=MODULE_TYPELESS_PACKAGE_JSON scripts/srd/classes51/build.ts
```

Generates `src/data/srd51-classes/<class>.json` (the twelve classes in English and French, read through `src/data/classes51.ts`) and `srd51-classes.meta.json`, with the same prerequisites, pinned PDFs and fail-closed behaviour as the other builds. Subclasses are not extracted again: each class links to the 2014 ones of `srd-origins.json`. It reuses the line reader and the paragraph builder of `origins/`; `SRD_CLASSES51_DUMP=/some/file` writes the data even when a check failed.

What the pages need that the 2024 build does not (`read.ts`, `names.ts`):

- the features and spell tables are read line by line: their layout differs from one language to the other (the number of cantrips is in one table or the other), the dashes of the English PDF are lost glyphs, and the monk's features are printed beside their rows;
- hit points, proficiencies and starting equipment are cut out before the paragraphs are built, as they land in the middle of the features when the columns are read in order;
- `TEXT_FIXES` holds the three places where the geometry of the page misleads the reader, `TABLE_ALIASES` the table cells that are not named like their feature, `FRENCH_NAMES` the one French name the app shows otherwise than printed.

Blocking checks: 12 classes, same features in both languages at the same levels (row by row), levels 1 to 20, hit dice, proficiency bonus and spell slots equal to `src/rules`, subclass levels equal to those of `srd-origins.json`, level named by a feature's text among those of the table, options and prerequisites matched one to one, same bullets and table shapes, no empty field, no page number, footer (the French "usage personnel" one included), cut word or half sentence. The report also lists, to be read by a human, the words the text layer may have cut or glued.

Source defects: the French PDF has no "Armes" line for the sorcerer (p. 25); the wizard's is used, after checking that the English lists are identical. Sidebars (druids and the gods, breaking your oath...) are left out.

## Beasts: `scripts/srd/beasts/`

```sh
node --disable-warning=MODULE_TYPELESS_PACKAGE_JSON scripts/srd/beasts/build.ts
```

Generates `src/data/srd-beasts.json` (the creatures of type Beast of the SRD 5.2.1 and of the SRD 5.1, in English and French, one entry per edition, read through `src/data/beasts.ts`) and `srd-beasts.meta.json`, with the same prerequisites, pinned PDFs and fail-closed behaviour as the other builds. `SRD_BEASTS_DUMP=/some/file` writes the data even when a check failed.

Only the bestiary is read ("Animals" in 5.2.1; "Monsters" and the appendix of miscellaneous creatures in 5.1), by the type printed under the name. Stat blocks of spells and magic items (Giant Insect, the Ebony Fly's Giant Fly) are not creatures. Swarms of Beasts are kept, marked `swarm`.

What the layout imposes (`read.ts`, `names.ts`):

- the French PDFs sort beasts and actions alphabetically in French, so the languages are paired by name (`ENGLISH_NAMES`, `ENTRY_NAMES`) and every number is then compared;
- SRD 5.1 prints the description of a creature under its stat block, in the same type: it is cut off after the last entry, and the report lists each cut (the same creatures in both languages, checked).

Blocking checks: 90 beasts (2024) and 92 (2014), the same in English and French; size, Armor Class, Hit Points, speeds (metres to feet, 0.3 m a foot), scores, skills, challenge, attacks and the numbers of every text equal between the languages; printed modifiers, saving throws and dice averages consistent; every attack read; no unknown line in a header, no empty, unfinished or glued text, no page header or footer.

Source defects: the French SRD 5.1 prints the Giant Elk twice (p. 409 and 435, identical) and gives the Swarm of Ravens a reach of "5 m" where the English has "5 ft." (corrected to 1,50 m). "1 inch" of the 2024 Octopus is "2,5 cm" in French. The attack damage data only holds what every hit deals: conditional damage (charge, Bloodied or halved swarm, saving throw) is in the text.
