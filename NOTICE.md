# Notice

## System Reference Document 5.2.1 (spells, English and French, 2024 rules)

This work includes material from the System Reference Document 5.2.1 ("SRD 5.2.1") by Wizards of the Coast LLC, available at https://www.dndbeyond.com/srd. The SRD 5.2.1 is licensed under the Creative Commons Attribution 4.0 International License, available at https://creativecommons.org/licenses/by/4.0/legalcode.

The same attribution in French, as given in the French edition of the SRD 5.2.1:

Cette œuvre inclut du matériel issu du System Reference Document 5.2.1 (« SRD 5.2.1 ») de Wizards of the Coast LLC, disponible à l’adresse https://www.dndbeyond.com/srd. Le SRD 5.2.1 est régi par la Licence Creative Commons Attribution 4.0 International, disponible à l’adresse https://creativecommons.org/licenses/by/4.0/legalcode.

The 339 spells embedded in the app (`src/data/srd-spells.json`) are taken from the English and French PDFs of the SRD 5.2.1:

- `SRD_CC_v5.2.1.pdf`, SHA-256 `8974902d109d6e63672d7c490bde9ccf052410503d9cfa768237154fbc5e3d87`
- `FR_SRD_CC_v5.2.1.pdf`, SHA-256 `480604d949a3bb77f639cf31c1e9e1e7ebb04ae481d943db662ba546828d94bf`

Changes made to the material: the text was extracted from the PDFs by `scripts/srd/` and reformatted for display (hyphenation at line ends removed, paragraphs, tables and lists marked up as plain text, units and wording unchanged; the few typos of the source PDFs are kept as printed, see `scripts/srd/README.md`). The ritual and concentration notes of the casting time and duration are stored as separate flags. No other attribution to Wizards of the Coast is given, as the SRD asks.

## System Reference Document 5.1 (2014 rules: spells, races, Acolyte, subclasses; English and French)

This work includes material taken from the System Reference Document 5.1 ("SRD 5.1") by Wizards of the Coast LLC and available at https://dnd.wizards.com/resources/systems-reference-document. The SRD 5.1 is licensed under the Creative Commons Attribution 4.0 International License available at https://creativecommons.org/licenses/by/4.0/legalcode.

The same attribution in French, as given in the French edition of the SRD 5.1:

Ce travail comprend la documentation tirée du Document de Référence du Système 5.1 (« SRD 5.1 ») par Wizards of the Coast LLC et disponible à l'adresse https://dnd.wizards.com/fr/resources/systems-reference-document. Le SRD 5.1 est distribué en vertu de la licence Creative Commons Attribution 4.0 International disponible à l'adresse https://creativecommons.org/licenses/by/4.0/legalcode.fr.

The 319 spells embedded in the app (`src/data/srd51-spells.json`, slugs prefixed `srd51-`) are taken from the English and French PDFs of the SRD 5.1:

- `SRD_CC_v5.1.pdf`, SHA-256 `2504d2a0abb0a4d491a939be4f17910a2dde0312570ab8d208080225ccf0a1f0`
- `SRD_CC_v5.1_FR.pdf`, SHA-256 `f5cdd4d34c8e61f9c2db5cbaeaf7c75f245a3de001136b7e9037a653c7aa1ccc`

Changes made to the material: same as for the SRD 5.2.1 above (text extracted from the PDFs by `scripts/srd/` and reformatted for display: hyphenation at line ends and stray characters after hyphens removed, paragraphs, tables and lists marked up as plain text, units and wording unchanged, typos of the source kept as printed). In addition, the class of each spell is read from the "Spell Lists" chapter of each PDF, and the ritual flag from the subtitle of the spell. No other attribution to Wizards of the Coast is given, as the SRD asks.

The footer of every page of the French PDF reads "Interdit à la revente. Vous êtes autorisés à imprimer ou photocopier ce document pour votre strict usage personnel" (not for resale, personal use only). It contradicts the Creative Commons Attribution 4.0 licence that the same PDF grants on its first page ("Vous êtes libre d'utiliser ce contenu par tout moyen autorisé en vertu de cette licence"). We treat it as a leftover of the printed edition and apply the licence, which is the legal term of the grant; the footer text is not part of the embedded data.

## Character origins (`src/data/srd-origins.json`)

The species, backgrounds, Origin feats and subclasses embedded in the app (`src/data/srd-origins.json`) come from the English and French PDFs of the SRD 5.2.1 (2024 rules, attribution above) and of the SRD 5.1 (2014 rules, attribution above):

- `SRD_CC_v5.2.1.pdf`, SHA-256 `8974902d109d6e63672d7c490bde9ccf052410503d9cfa768237154fbc5e3d87`
- `FR_SRD_CC_v5.2.1.pdf`, SHA-256 `480604d949a3bb77f639cf31c1e9e1e7ebb04ae481d943db662ba546828d94bf`
- `SRD_CC_v5.1.pdf`, SHA-256 `2504d2a0abb0a4d491a939be4f17910a2dde0312570ab8d208080225ccf0a1f0`
- `SRD_CC_v5.1_FR.pdf`, SHA-256 `f5cdd4d34c8e61f9c2db5cbaeaf7c75f245a3de001136b7e9037a653c7aa1ccc`

Changes made to the material: the text was extracted from the PDFs by `scripts/srd/origins/` and reformatted for display (hyphenation at line ends removed, paragraphs, tables and lists marked up as plain text, sidebars of the 2014 classes left out, one typo of the French SRD 5.1 corrected (the heading "Vision ans le noir" of the Elf), other typos kept as printed; the French name of the 2014 Life Domain's "Divine Strike", printed "Impact divin", is shown as "Frappe divine", its usual name in the 2014 rules). Structured fields (ability scores, speed, skills, spells granted, class level of each feature) are derived from the text. No other attribution to Wizards of the Coast is given, as the SRD asks.

## Classes and feats (`src/data/srd-classes.index.json`, `src/data/srd-classes/`, `src/data/srd-feats.json`)

The twelve classes and the feats embedded in the app come from the "Classes" and "Feats" chapters of the English and French PDFs of the SRD 5.2.1 (2024 rules, attribution above):

- `SRD_CC_v5.2.1.pdf`, SHA-256 `8974902d109d6e63672d7c490bde9ccf052410503d9cfa768237154fbc5e3d87`
- `FR_SRD_CC_v5.2.1.pdf`, SHA-256 `480604d949a3bb77f639cf31c1e9e1e7ebb04ae481d943db662ba546828d94bf`

Changes made to the material: the text was extracted from the PDFs by `scripts/srd/classes/` and reformatted for display (hyphenation at line ends removed, paragraphs, tables and lists marked up as plain text, run-in headings of the options of a feature stored as their names, sidebars stored apart; wording, units and typos as printed). Structured fields (levels, proficiencies, equipment, costs, prerequisites) are derived from the text. Subclasses, Origin feats and class spell lists are linked to the data above rather than repeated. No other attribution to Wizards of the Coast is given, as the SRD asks.

## 2014 classes (`src/data/srd51-classes/`)

The twelve classes of the 2014 rules embedded in the app come from the class chapters of the English and French PDFs of the SRD 5.1 (attribution above):

- `SRD_CC_v5.1.pdf`, SHA-256 `2504d2a0abb0a4d491a939be4f17910a2dde0312570ab8d208080225ccf0a1f0`
- `SRD_CC_v5.1_FR.pdf`, SHA-256 `f5cdd4d34c8e61f9c2db5cbaeaf7c75f245a3de001136b7e9037a653c7aa1ccc`

Changes made to the material: the text was extracted from the PDFs by `scripts/srd/classes51/` and reformatted for display (hyphenation at line ends and stray characters after hyphens removed, paragraphs, tables and lists marked up as plain text, sub-headings put at the start of their paragraph, sidebars and starting equipment left out, two French table headers put back in their cells; wording, units and typos as printed). The French PDF prints no weapon proficiencies for the sorcerer: its line for the wizard, whose list is the same in the English PDF, is used. The French name of the wizard's "Arcane Recovery", printed "Restauration magique", is shown as "Restauration arcanique", its usual name in the 2014 rules. Structured fields (levels, proficiencies, costs, prerequisites) are derived from the text. No other attribution to Wizards of the Coast is given, as the SRD asks.

## Equipment (`src/data/srd-equipment.json`)

The armor, weapons (with their properties and mastery properties), tools, adventuring gear, packs and coins embedded in the app come from the "Equipment" chapter of the English and French PDFs of the SRD 5.2.1 (2024 rules, attribution above):

- `SRD_CC_v5.2.1.pdf`, SHA-256 `8974902d109d6e63672d7c490bde9ccf052410503d9cfa768237154fbc5e3d87`
- `FR_SRD_CC_v5.2.1.pdf`, SHA-256 `480604d949a3bb77f639cf31c1e9e1e7ebb04ae481d943db662ba546828d94bf`

Changes made to the material: the text was extracted from the PDFs by `scripts/srd/equipment/` and reformatted for display (hyphenation at line ends removed, tables split into structured fields, prices, weights, damage dice and ranges read as printed in each language, one unit typo of the French text corrected: "m3" read as "m³", other typos kept as printed). The starting equipment of the classes and of the backgrounds is linked to these entries by a stable English identifier; the four items of the 2014 Acolyte (SRD 5.1) that the 5.2.1 chapter does not contain are listed as exceptions and are not embedded. Magic items, mounts, vehicles, services and crafting are left out. No other attribution to Wizards of the Coast is given, as the SRD asks.

## Beasts (`src/data/srd-beasts.json`)

The creatures of type Beast embedded in the app come from the "Animals" chapter of the English and French PDFs of the SRD 5.2.1 (2024 rules, attribution above) and from the "Monsters" chapter and the appendix of miscellaneous creatures of the SRD 5.1 (2014 rules, attribution above):

- `SRD_CC_v5.2.1.pdf`, SHA-256 `8974902d109d6e63672d7c490bde9ccf052410503d9cfa768237154fbc5e3d87`
- `FR_SRD_CC_v5.2.1.pdf`, SHA-256 `480604d949a3bb77f639cf31c1e9e1e7ebb04ae481d943db662ba546828d94bf`
- `SRD_CC_v5.1.pdf`, SHA-256 `2504d2a0abb0a4d491a939be4f17910a2dde0312570ab8d208080225ccf0a1f0`
- `SRD_CC_v5.1_FR.pdf`, SHA-256 `f5cdd4d34c8e61f9c2db5cbaeaf7c75f245a3de001136b7e9037a653c7aa1ccc`

Changes made to the material: the text was extracted from the PDFs by `scripts/srd/beasts/` and reformatted as structured data (hyphenation at line ends and stray characters after hyphens removed, values and attacks split into fields, distances of speeds also stored in feet, the descriptions printed under the 2014 stat blocks and their variant sidebars left out, one reach of the French SRD 5.1 corrected from "5 m" to "1,50 m"; wording, units and other typos as printed). No other attribution to Wizards of the Coast is given, as the SRD asks.

## 5e-bits/5e-database (build tooling)

The build scripts `scripts/srd/` use the spell index of [5e-bits/5e-database](https://github.com/5e-bits/5e-database) (files `src/2024/en/5e-SRD-Spells.json` for the SRD 5.2.1 and `src/2014/en/5e-SRD-Spells.json` for the SRD 5.1, MIT licence) to obtain the stable English slug of each spell (`magic-missile`) and to cross-check level, ritual, concentration and components against the PDF. Its descriptions are not used: they lose table rows and punctuation. Its `fr-FR` files are not used at all (not the official French text, licence unknown). Source commit:

- `b910e6981ce5de122738b331156954b6781b583e`
- `src/2024/en/5e-SRD-Spells.json` SHA-256 `16aa8e47a84c6b21ccc101c1ee7ab5b8a026da940985bc826b6b58aa1fe0b6bc`
- `src/2014/en/5e-SRD-Spells.json` SHA-256 `6ba39de71c28b8fa5439c1a0bdc0f57874aadc7b09b7281ac805e7fe16019d6f`

```
MIT License

Copyright (c) [2018-2020] [Adrian Padua, Christopher Ward]

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```
