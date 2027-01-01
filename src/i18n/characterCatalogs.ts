/**
 * Character screens: list, sheet, form, duplicate / delete sheets and spell
 * picker. Merged into `Catalog` (catalogs.ts).
 *
 * French rules terms come from the French SRD 5.2.1
 * (https://media.dndbeyond.com/compendium-images/srd/5.2/FR_SRD_CC_v5.2.1.pdf):
 *  - skills: table « Compétences » (p. 9);
 *  - « Perception passive », « Dés de vie » (DV), « Classe d’armure » (CA),
 *    « Initiative », « Points de vie temporaires », « Jets de sauvegarde
 *    contre la mort », « Inspiration héroïque », « Bonus de maîtrise »,
 *    « points d’expérience » (PX): « Création de personnage » (p. 22–24);
 *  - « DD de sauvegarde des sorts », « Bonus d’attaque de sort »,
 *    « caractéristique d’incantation »: p. 24;
 *  - « Maîtrise des jets de sauvegarde », « Maîtrises d’arme », « Formation
 *    aux armures », « Maîtrises d’outils »: « Traits de base » of each class;
 *  - « Espèce », « Historique », « Dons »; coins pc, pa, pe, po, pp
 *    (« Pièces »); « Repos court », « Repos long ».
 */
import type { CharacterSpellStatus } from '../db/characterSpells';
import type { DamageType } from '../rules/attacks';
import type { WeaponGroup } from '../rules/weapons';
import type { Coin, FeatureRecovery, FeatureSource, ProficiencyKind } from '../db/characters';
import type { FormErrorCode } from '../features/characters/form';
import type { SkillId } from '../rules/skills';

export interface CharacterCatalog {
  characters: {
    title: string;
    newCharacter: string;
    emptyTitle: string;
    emptyBody: string;
    /** Same, once the guided creation can be reached (`GUIDED_CREATION_ENABLED`). */
    emptyBodyGuided: string;
    loadError: string;
    retry: string;
    /** `{{level}}`. */
    levelShort: string;
    /** `{{current}}` and `{{max}}`. */
    hp: string;
    noClass: string;
    openLabel: string;
  };
  skill: Record<SkillId, string>;
  spellRuleset: {
    label: string;
    '2024': string;
    '2014': string;
    homebrew: string;
    hint: { '2024': string; '2014': string; homebrew: string };
    sheetLine: string;
    outOfMode: string;
  };
  edition: { label: string; '2024': string; '2014': string; badge2014: string };
  featureSource: Record<FeatureSource, string>;
  recovery: Record<FeatureRecovery, string> & { none: string };
  proficiencyKind: Record<ProficiencyKind, string>;
  coin: Record<Coin, { abbr: string; name: string }>;
  spellStatus: Record<CharacterSpellStatus, string>;
  sheet: {
    tabOverview: string;
    tabSkills: string;
    tabSpells: string;
    tabFeatures: string;
    tabProfile: string;
    edit: string;
    duplicate: string;
    delete: string;
    notFoundTitle: string;
    notFoundBody: string;
    /** `{{level}}`. */
    level: string;
    /** `{{xp}}`. */
    xp: string;
    /** `{{xp}}`. */
    nextLevel: string;
    edition2014Notice: string;
    armorClass: string;
    armorClassShort: string;
    hitPoints: string;
    hitPointsShort: string;
    /** `{{value}}`. */
    tempHp: string;
    initiative: string;
    speed: string;
    /** `{{value}}`. */
    speedValue: string;
    proficiencyBonus: string;
    hitDice: string;
    /** `{{available}}`, `{{total}}`, `{{die}}`. */
    hitDiceValue: string;
    inspiration: string;
    inspirationOn: string;
    inspirationOff: string;
    deathSaves: string;
    successes: string;
    failures: string;
    abilities: string;
    savingThrows: string;
    skills: string;
    passivePerception: string;
    /** `{{value}}` is the rules' result. */
    overridden: string;
    proficientMark: string;
    expertiseMark: string;
    proficientLabel: string;
    expertiseLabel: string;
    spellcasting: string;
    spellcastingAbility: string;
    spellSaveDc: string;
    spellAttack: string;
    spellSlots: string;
    pactSlots: string;
    /** `{{level}}`. */
    slotLevel: string;
    /** `{{used}}`, `{{max}}`, `{{level}}`. */
    slotsLabel: string;
    noSlots: string;
    spells: string;
    noSpells: string;
    manageSpells: string;
    /** `{{class}}`. */
    viaClass: string;
    viaOther: string;
    features: string;
    noFeatures: string;
    /** `{{spent}}`, `{{max}}`. */
    uses: string;
    attacks: string;
    noAttacks: string;
    attackBonus: string;
    damage: string;
    noAttackRoll: string;
    proficiencies: string;
    noProficiencies: string;
    coins: string;
    equipment: string;
    appearance: string;
    personality: string;
    backstory: string;
    notes: string;
    empty: string;
  };
  damageType: Record<DamageType, string>;
  characterForm: {
    newTitle: string;
    editTitle: string;
    save: string;
    saving: string;
    cancel: string;
    errorSummary: string;
    saveError: string;
    discard: { title: string; body: string; stay: string; leave: string };
    sectionIdentity: string;
    sectionClasses: string;
    sectionAbilities: string;
    sectionCombat: string;
    sectionSaves: string;
    sectionSkills: string;
    sectionSpellcasting: string;
    sectionFeatures: string;
    sectionAttacks: string;
    sectionProficiencies: string;
    sectionInventory: string;
    sectionStory: string;
    name: string;
    namePlaceholder: string;
    alignment: string;
    alignmentNone: string;
    editionHint: string;
    classLabel: string;
    chooseClass: string;
    level: string;
    decreaseLevel: string;
    increaseLevel: string;
    addClass: string;
    removeClass: string;
    /** `{{level}}`. */
    totalLevel: string;
    startingClassHint: string;
    hpMax: string;
    /** `{{value}}`. */
    useSuggestedHp: string;
    xp: string;
    armorClass: string;
    speedFt: string;
    speedM: string;
    initiativeBonus: string;
    initiativeHint: string;
    passivePerception: string;
    inspiration: string;
    /** `{{value}}`. */
    computedPlaceholder: string;
    overrideHint: string;
    total: string;
    proficient: string;
    /** `{{skill}}`, `{{rank}}`. */
    rankToggleLabel: string;
    rankNone: string;
    /** `{{class}}`. */
    spellcastingFor: string;
    spellSaveDcOverride: string;
    spellAttackOverride: string;
    slotOverridesTitle: string;
    slotOverridesHint: string;
    pactSlotsMax: string;
    pactSlotLevel: string;
    noSpellcasting: string;
    /** A feature or an attack without a name yet. */
    unnamed: string;
    featureName: string;
    featureCost: string;
    featureCostNone: string;
    featureCostAmount: string;
    featureDescription: string;
    featureSource: string;
    maxUses: string;
    recovery: string;
    addFeature: string;
    removeFeature: string;
    attackName: string;
    attackBonus: string;
    attackDamage: string;
    attackDamageType: string;
    attackNotes: string;
    attackComputed: string;
    attackFixedHint: string;
    attackPreview: string;
    attackAbility: string;
    attackAbilityNone: string;
    attackProficient: string;
    attackMagicBonus: string;
    magicDamage: string;
    magicDamageNone: string;
    magicDamageFlat: string;
    magicDamageDice: string;
    magicDamageValue: string;
    diceCount: string;
    diceSides: string;
    damageTypeNone: string;
    addAttack: string;
    pickWeapon: string;
    weaponGroup: Record<WeaponGroup, string>;
    armor: string;
    armorNone: string;
    armorHint: string;
    armorGroup: Record<'light' | 'medium' | 'heavy', string>;
    shield: string;
    sectionSpells: string;
    spellsNone: string;
    spellsNew: string;
    spellsManage: string;
    spellsHint: string;
    attackBonusHint: string;
    removeAttack: string;
    proficienciesHint: string;
    equipment: string;
    appearance: string;
    personality: string;
    backstory: string;
    notes: string;
    error: Record<FormErrorCode, string>;
  };
  duplicate: {
    title: string;
    name: string;
    changeLevel: string;
    newLevel: string;
    resetNote: string;
    confirm: string;
    cancel: string;
    error: string;
  };
  deleteSheet: {
    /** `{{name}}`. */
    title: string;
    body: string;
    confirm: string;
    cancel: string;
    error: string;
  };
  spellPicker: {
    title: string;
    myClasses: string;
    onSheet: string;
    sourceClass: string;
    otherSource: string;
    status: string;
    add: string;
    update: string;
    remove: string;
    viewSpell: string;
    close: string;
    error: string;
  };
}

export const enCharacters: CharacterCatalog = {
  characters: {
    title: 'Characters',
    newCharacter: 'New character',
    emptyTitle: 'No hero yet',
    emptyBody: 'Create your first character by hand, or import a PDF sheet from the AideDD builder (2014 rules).',
    emptyBodyGuided: 'Create your first character step by step with the guided builder, or by hand, or import a PDF sheet from the AideDD builder (2014 rules).',
    loadError: 'The characters could not be loaded.',
    retry: 'Try again',
    levelShort: 'Lv {{level}}',
    hp: '{{current}}/{{max}} HP',
    noClass: 'No class',
    openLabel: 'Open the sheet',
  },
  skill: {
    acrobatics: 'Acrobatics',
    'animal-handling': 'Animal Handling',
    arcana: 'Arcana',
    athletics: 'Athletics',
    deception: 'Deception',
    history: 'History',
    insight: 'Insight',
    intimidation: 'Intimidation',
    investigation: 'Investigation',
    medicine: 'Medicine',
    nature: 'Nature',
    perception: 'Perception',
    performance: 'Performance',
    persuasion: 'Persuasion',
    religion: 'Religion',
    'sleight-of-hand': 'Sleight of Hand',
    stealth: 'Stealth',
    survival: 'Survival',
  },
  spellRuleset: {
    label: 'Available spells',
    '2024': 'D&D 5.5 (2024)',
    '2014': 'D&D 5 (2014)',
    homebrew: 'Homebrew',
    hint: {
      '2024': 'The D&D 5.5 (2024) spells, plus your own. If you are not sure, ask your DM. Default: D&D 5.5 (2024).',
      '2014': 'The D&D 5 (2014) spells, plus your own. If you are not sure, ask your DM. Default: D&D 5.5 (2024).',
      homebrew:
        'Both 2014 and 2024 spells, plus your own, for tables that mix the two. If you are not sure, ask your DM. Default: D&D 5.5 (2024).',
    },
    sheetLine: 'Spells: {{ruleset}}',
    outOfMode: 'Not in {{year}} mode',
  },
  edition: { label: 'Rules', '2024': '2024 rules', '2014': '2014 rules', badge2014: '2014' },
  featureSource: { class: 'Class', species: 'Species', background: 'Background', feat: 'Feat', other: 'Other' },
  recovery: { short_rest: 'Short or Long Rest', long_rest: 'Long Rest', none: 'No recovery' },
  proficiencyKind: {
    language: 'Languages',
    weapon: 'Weapon Proficiencies',
    armor: 'Armor Training',
    tool: 'Tool Proficiencies',
  },
  coin: {
    cp: { abbr: 'CP', name: 'Copper' },
    sp: { abbr: 'SP', name: 'Silver' },
    ep: { abbr: 'EP', name: 'Electrum' },
    gp: { abbr: 'GP', name: 'Gold' },
    pp: { abbr: 'PP', name: 'Platinum' },
  },
  spellStatus: { known: 'Known', prepared: 'Prepared', always_prepared: 'Always prepared' },
  sheet: {
    tabOverview: 'Combat',
    tabSkills: 'Skills',
    tabSpells: 'Spells',
    tabFeatures: 'Features',
    tabProfile: 'Profile',
    edit: 'Edit',
    duplicate: 'Duplicate',
    delete: 'Delete',
    notFoundTitle: 'Character not found',
    notFoundBody: 'This character no longer exists.',
    level: 'Level {{level}}',
    xp: '{{xp}} XP',
    nextLevel: 'next level at {{xp}}',
    edition2014Notice:
      '2014 character: computed values and spell slots follow the 2024 rules. Enter the ones of your sheet in Edit when they differ.',
    armorClass: 'Armor Class',
    armorClassShort: 'AC',
    hitPoints: 'Hit Points',
    hitPointsShort: 'HP',
    tempHp: '+{{value}} temp.',
    initiative: 'Initiative',
    speed: 'Speed',
    speedValue: '{{value}} ft',
    proficiencyBonus: 'Proficiency Bonus',
    hitDice: 'Hit Point Dice',
    hitDiceValue: '{{available}}/{{total}} d{{die}}',
    inspiration: 'Heroic Inspiration',
    inspirationOn: 'Yes',
    inspirationOff: 'No',
    deathSaves: 'Death Saving Throws',
    successes: 'Successes',
    failures: 'Failures',
    abilities: 'Abilities',
    savingThrows: 'Saving Throws',
    skills: 'Skills',
    passivePerception: 'Passive Perception',
    overridden: 'From the sheet (rules: {{value}})',
    proficientMark: 'P',
    expertiseMark: 'E',
    proficientLabel: 'Proficient',
    expertiseLabel: 'Expertise',
    spellcasting: 'Spellcasting',
    spellcastingAbility: 'Ability',
    spellSaveDc: 'Spell save DC',
    spellAttack: 'Spell attack',
    spellSlots: 'Spell Slots',
    pactSlots: 'Pact Magic',
    slotLevel: 'Level {{level}}',
    slotsLabel: '{{used}} of {{max}} level {{level}} slots used',
    noSlots: 'No spell slot.',
    spells: 'Spells',
    noSpells: 'No spell on this sheet yet.',
    manageSpells: 'Add or remove spells',
    viaClass: '{{class}}',
    viaOther: 'Other source',
    features: 'Features and Traits',
    noFeatures: 'No feature yet.',
    uses: '{{spent}}/{{max}} used',
    attacks: 'Attacks',
    noAttacks: 'No attack yet.',
    attackBonus: 'Attack',
    damage: 'Damage',
    noAttackRoll: '—',
    proficiencies: 'Proficiencies and Languages',
    noProficiencies: 'None',
    coins: 'Coins',
    equipment: 'Equipment',
    appearance: 'Appearance',
    personality: 'Personality',
    backstory: 'Backstory',
    notes: 'Notes',
    empty: 'Nothing written yet.',
  },
  damageType: {
    acid: 'Acid',
    bludgeoning: 'Bludgeoning',
    cold: 'Cold',
    fire: 'Fire',
    force: 'Force',
    lightning: 'Lightning',
    necrotic: 'Necrotic',
    piercing: 'Piercing',
    poison: 'Poison',
    psychic: 'Psychic',
    radiant: 'Radiant',
    slashing: 'Slashing',
    thunder: 'Thunder',
  },
  characterForm: {
    newTitle: 'New character',
    editTitle: 'Edit',
    save: 'Save',
    saving: 'Saving…',
    cancel: 'Cancel',
    errorSummary: 'Some fields need a look: they are marked below.',
    saveError: 'The character could not be saved.',
    discard: {
      title: 'Discard your changes?',
      body: 'What you entered has not been saved. If you leave now, it will be lost.',
      stay: 'Keep editing',
      leave: 'Discard',
    },
    sectionIdentity: 'Identity',
    sectionClasses: 'Classes and levels',
    sectionAbilities: 'Ability scores',
    sectionCombat: 'Combat',
    sectionSaves: 'Saving throws',
    sectionSkills: 'Skills',
    sectionSpellcasting: 'Spellcasting',
    sectionFeatures: 'Features and traits',
    sectionAttacks: 'Attacks',
    sectionProficiencies: 'Proficiencies and languages',
    sectionInventory: 'Coins and equipment',
    sectionStory: 'Story and notes',
    name: 'Name',
    namePlaceholder: 'Character name',
    alignment: 'Alignment',
    alignmentNone: 'None',
    editionHint: '2014 is for characters built with the 2014 rules: their values are kept as you enter them.',
    classLabel: 'Class',
    chooseClass: 'Choose a class',
    level: 'Level',
    decreaseLevel: 'Lower the level',
    increaseLevel: 'Raise the level',
    addClass: 'Add a class (multiclass)',
    removeClass: 'Remove this class',
    totalLevel: 'Character level {{level}}',
    startingClassHint: 'The first class is the starting class.',
    hpMax: 'Hit Point maximum',
    useSuggestedHp: 'Use {{value}} (fixed values)',
    xp: 'Experience Points',
    armorClass: 'Armor Class',
    speedFt: 'Speed (ft)',
    speedM: 'Speed (m)',
    initiativeBonus: 'Initiative adjustment',
    initiativeHint: 'Added to the Dexterity modifier (Alert, magic item…).',
    passivePerception: 'Passive Perception',
    inspiration: 'Heroic Inspiration',
    computedPlaceholder: 'Auto ({{value}})',
    overrideHint: 'Leave a total empty to let the rules compute it. Type the one of your sheet to replace it.',
    total: 'Total',
    proficient: 'Proficient',
    rankToggleLabel: '{{skill}}: {{rank}}',
    rankNone: 'Not proficient',
    spellcastingFor: '{{class}}',
    spellSaveDcOverride: 'Save DC',
    spellAttackOverride: 'Attack bonus',
    slotOverridesTitle: 'Spell slot maximums',
    slotOverridesHint: 'Empty: from the 2024 tables. Fill them in for a 2014 or homebrew sheet.',
    pactSlotsMax: 'Pact slots',
    pactSlotLevel: 'Pact slot level',
    noSpellcasting: 'None of these classes casts spells.',
    unnamed: 'No name yet',
    featureName: 'Name',
    featureCost: 'Costs points',
    featureCostNone: 'No cost',
    featureCostAmount: 'Points',
    featureDescription: 'Description',
    featureSource: 'Source',
    maxUses: 'Uses',
    recovery: 'Recovery',
    addFeature: 'Add a feature',
    removeFeature: 'Remove this feature',
    attackName: 'Name',
    attackBonus: 'Attack bonus',
    attackDamage: 'Damage',
    attackDamageType: 'Damage type',
    attackNotes: 'Notes (range, properties)',
    attackComputed: 'Follow the sheet',
    attackFixedHint: 'Fixed values: they do not change with your level.',
    attackPreview: '{{bonus}} to hit · {{damage}}',
    attackAbility: 'Ability (attack and damage)',
    attackAbilityNone: 'None',
    attackProficient: 'Proficient (adds the Proficiency Bonus)',
    attackMagicBonus: 'Magic bonus to the attack roll (optional)',
    magicDamage: 'Magic bonus to damage',
    magicDamageNone: 'No bonus',
    magicDamageFlat: 'Fixed bonus',
    magicDamageDice: 'Bonus dice',
    magicDamageValue: 'Bonus',
    diceCount: 'Number of dice',
    diceSides: 'Die',
    damageTypeNone: 'Not set',
    addAttack: 'Custom attack',
    pickWeapon: 'Choose a weapon',
    armor: 'Armor worn',
    armorNone: 'No armor',
    armorHint: 'The Armor Class follows from it, with your Dexterity as each type of armor allows. Choosing an armor clears the total typed above.',
    armorGroup: { light: 'Light armor (full Dexterity)', medium: 'Medium armor (Dexterity, +2 at most)', heavy: 'Heavy armor (no Dexterity)' },
    shield: 'Shield (+2)',
    weaponGroup: { simple_melee: 'Simple melee weapons', simple_ranged: 'Simple ranged weapons', martial_melee: 'Martial melee weapons', martial_ranged: 'Martial ranged weapons' },
    sectionSpells: 'Spells',
    spellsNone: 'No spells yet.',
    spellsNew: 'Save the character first: its spells are then added here, or from its sheet.',
    spellsManage: 'Add or remove spells',
    spellsHint: 'They are saved as you choose them. If you just changed the class, save first to see its spells.',
    attackBonusHint: 'Sneak Attack, Rage and Divine Smite need no attack of their own: play mode offers them when you roll.',
    removeAttack: 'Remove this attack',
    proficienciesHint: 'Separate entries with commas.',
    equipment: 'Equipment',
    appearance: 'Appearance',
    personality: 'Personality',
    backstory: 'Backstory',
    notes: 'Notes',
    error: {
      required: 'Required.',
      integer: 'Whole number expected.',
      range: 'Between {{min}} and {{max}}.',
      number: 'Number expected.',
      noClass: 'Add at least one class.',
      classRequired: 'Choose a class.',
      duplicateClass: 'This class is already listed.',
      totalLevel: 'The levels add up to more than {{max}}.',
      pactIncomplete: 'Fill in both the number and the level, or neither.',
    },
  },
  duplicate: {
    title: 'Duplicate',
    name: 'Name of the copy',
    changeLevel: 'Change the level',
    newLevel: 'New level',
    resetNote: 'Hit Points, spell slots, Hit Point Dice and uses start fresh on the copy.',
    confirm: 'Duplicate',
    cancel: 'Cancel',
    error: 'The copy could not be made. Check the levels (20 in total at most).',
  },
  deleteSheet: {
    title: 'Delete {{name}}?',
    body: 'The character, with its spells, features and attacks, will be deleted for good. Spells stay in the grimoire.',
    confirm: 'Delete',
    cancel: 'Keep',
    error: 'The character could not be deleted.',
  },
  spellPicker: {
    title: 'Spells',
    myClasses: 'My classes',
    onSheet: 'On the sheet',
    sourceClass: 'Through',
    otherSource: 'Other (feat, species…)',
    status: 'Status',
    add: 'Add',
    update: 'Save',
    remove: 'Remove',
    viewSpell: 'Read the spell',
    close: 'Close',
    error: 'The change could not be saved.',
  },
};

export const frCharacters: CharacterCatalog = {
  characters: {
    title: 'Personnages',
    newCharacter: 'Nouveau personnage',
    emptyTitle: 'Aucun héros pour l’instant',
    emptyBody: 'Créez votre premier personnage à la main, ou importez une fiche PDF du builder AideDD (règles 2014).',
    emptyBodyGuided: 'Créez votre premier personnage pas à pas avec l’assistant de création, ou à la main, ou importez une fiche PDF du builder AideDD (règles 2014).',
    loadError: 'Impossible de charger les personnages.',
    retry: 'Réessayer',
    levelShort: 'Niv. {{level}}',
    hp: '{{current}}/{{max}} PV',
    noClass: 'Sans classe',
    openLabel: 'Ouvrir la fiche',
  },
  skill: {
    acrobatics: 'Acrobaties',
    'animal-handling': 'Dressage',
    arcana: 'Arcanes',
    athletics: 'Athlétisme',
    deception: 'Tromperie',
    history: 'Histoire',
    insight: 'Intuition',
    intimidation: 'Intimidation',
    investigation: 'Investigation',
    medicine: 'Médecine',
    nature: 'Nature',
    perception: 'Perception',
    performance: 'Représentation',
    persuasion: 'Persuasion',
    religion: 'Religion',
    'sleight-of-hand': 'Escamotage',
    stealth: 'Discrétion',
    survival: 'Survie',
  },
  spellRuleset: {
    label: 'Sorts disponibles',
    '2024': 'D&D 5.5 (2024)',
    '2014': 'D&D 5 (2014)',
    homebrew: 'Maison',
    hint: {
      '2024':
        'Les sorts de D&D 5.5 (2024), plus les vôtres. Si vous ne savez pas, demandez à votre MJ. Par défaut : D&D 5.5 (2024).',
      '2014':
        'Les sorts de D&D 5 (2014), plus les vôtres. Si vous ne savez pas, demandez à votre MJ. Par défaut : D&D 5.5 (2024).',
      homebrew:
        'Les sorts 2014 et 2024 à la fois, plus les vôtres, pour les tables qui mélangent les deux. Si vous ne savez pas, demandez à votre MJ. Par défaut : D&D 5.5 (2024).',
    },
    sheetLine: 'Sorts : {{ruleset}}',
    outOfMode: 'Hors mode {{year}}',
  },
  edition: { label: 'Règles', '2024': 'Règles 2024', '2014': 'Règles 2014', badge2014: '2014' },
  featureSource: { class: 'Classe', species: 'Espèce', background: 'Historique', feat: 'Don', other: 'Autre' },
  recovery: { short_rest: 'Repos court ou long', long_rest: 'Repos long', none: 'Sans récupération' },
  proficiencyKind: {
    language: 'Langues',
    weapon: 'Maîtrises d’arme',
    armor: 'Formation aux armures',
    tool: 'Maîtrises d’outils',
  },
  coin: {
    cp: { abbr: 'pc', name: 'Cuivre' },
    sp: { abbr: 'pa', name: 'Argent' },
    ep: { abbr: 'pe', name: 'Électrum' },
    gp: { abbr: 'po', name: 'Or' },
    pp: { abbr: 'pp', name: 'Platine' },
  },
  spellStatus: { known: 'Connu', prepared: 'Préparé', always_prepared: 'Toujours préparé' },
  sheet: {
    tabOverview: 'Combat',
    tabSkills: 'Compétences',
    tabSpells: 'Sorts',
    tabFeatures: 'Capacités',
    tabProfile: 'Profil',
    edit: 'Modifier',
    duplicate: 'Dupliquer',
    delete: 'Supprimer',
    notFoundTitle: 'Personnage introuvable',
    notFoundBody: 'Ce personnage n’existe plus.',
    level: 'Niveau {{level}}',
    xp: '{{xp}} PX',
    nextLevel: 'niveau suivant à {{xp}}',
    edition2014Notice:
      'Personnage 2014 : les valeurs calculées et les emplacements suivent les règles 2024. Saisissez ceux de votre fiche dans Modifier s’ils diffèrent.',
    armorClass: 'Classe d’armure',
    armorClassShort: 'CA',
    hitPoints: 'Points de vie',
    hitPointsShort: 'PV',
    tempHp: '+{{value}} temp.',
    initiative: 'Initiative',
    speed: 'Vitesse',
    speedValue: '{{value}} m',
    proficiencyBonus: 'Bonus de maîtrise',
    hitDice: 'Dés de vie',
    hitDiceValue: '{{available}}/{{total}} d{{die}}',
    inspiration: 'Inspiration héroïque',
    inspirationOn: 'Oui',
    inspirationOff: 'Non',
    deathSaves: 'Jets de sauvegarde contre la mort',
    successes: 'Réussites',
    failures: 'Échecs',
    abilities: 'Caractéristiques',
    savingThrows: 'Jets de sauvegarde',
    skills: 'Compétences',
    passivePerception: 'Perception passive',
    overridden: 'Valeur de la fiche (règles : {{value}})',
    proficientMark: 'M',
    expertiseMark: 'E',
    proficientLabel: 'Maîtrise',
    expertiseLabel: 'Expertise',
    spellcasting: 'Incantation',
    spellcastingAbility: 'Caractéristique',
    spellSaveDc: 'DD des sorts',
    spellAttack: 'Attaque de sort',
    spellSlots: 'Emplacements de sort',
    pactSlots: 'Magie de pacte',
    slotLevel: 'Niveau {{level}}',
    slotsLabel: '{{used}} emplacements de niveau {{level}} dépensés sur {{max}}',
    noSlots: 'Aucun emplacement de sort.',
    spells: 'Sorts',
    noSpells: 'Aucun sort sur cette fiche pour l’instant.',
    manageSpells: 'Ajouter ou retirer des sorts',
    viaClass: '{{class}}',
    viaOther: 'Autre source',
    features: 'Capacités et traits',
    noFeatures: 'Aucune capacité pour l’instant.',
    uses: '{{spent}}/{{max}} utilisées',
    attacks: 'Attaques',
    noAttacks: 'Aucune attaque pour l’instant.',
    attackBonus: 'Attaque',
    damage: 'Dégâts',
    noAttackRoll: '—',
    proficiencies: 'Maîtrises et langues',
    noProficiencies: 'Aucune',
    coins: 'Pièces',
    equipment: 'Équipement',
    appearance: 'Apparence',
    personality: 'Personnalité',
    backstory: 'Historique du personnage',
    notes: 'Notes',
    empty: 'Rien d’écrit pour l’instant.',
  },
  damageType: {
    acid: 'Acide',
    bludgeoning: 'Contondants',
    cold: 'Froid',
    fire: 'Feu',
    force: 'Force',
    lightning: 'Foudre',
    necrotic: 'Nécrotiques',
    piercing: 'Perforants',
    poison: 'Poison',
    psychic: 'Psychiques',
    radiant: 'Radiants',
    slashing: 'Tranchants',
    thunder: 'Tonnerre',
  },
  characterForm: {
    newTitle: 'Nouveau personnage',
    editTitle: 'Modifier',
    save: 'Enregistrer',
    saving: 'Enregistrement…',
    cancel: 'Annuler',
    errorSummary: 'Certains champs sont à revoir : ils sont signalés plus bas.',
    saveError: 'Impossible d’enregistrer le personnage.',
    discard: {
      title: 'Abandonner vos modifications ?',
      body: 'Ce que vous avez saisi n’est pas enregistré. Si vous quittez maintenant, tout sera perdu.',
      stay: 'Continuer à modifier',
      leave: 'Abandonner',
    },
    sectionIdentity: 'Identité',
    sectionClasses: 'Classes et niveaux',
    sectionAbilities: 'Valeurs de caractéristique',
    sectionCombat: 'Combat',
    sectionSaves: 'Jets de sauvegarde',
    sectionSkills: 'Compétences',
    sectionSpellcasting: 'Incantation',
    sectionFeatures: 'Capacités et traits',
    sectionAttacks: 'Attaques',
    sectionProficiencies: 'Maîtrises et langues',
    sectionInventory: 'Pièces et équipement',
    sectionStory: 'Histoire et notes',
    name: 'Nom',
    namePlaceholder: 'Nom du personnage',
    alignment: 'Alignement',
    alignmentNone: 'Aucun',
    editionHint: '2014 sert aux personnages créés avec les règles 2014 : leurs valeurs sont gardées telles que vous les saisissez.',
    classLabel: 'Classe',
    chooseClass: 'Choisir une classe',
    level: 'Niveau',
    decreaseLevel: 'Baisser le niveau',
    increaseLevel: 'Monter le niveau',
    addClass: 'Ajouter une classe (multiclassage)',
    removeClass: 'Retirer cette classe',
    totalLevel: 'Niveau de personnage {{level}}',
    startingClassHint: 'La première classe est la classe de départ.',
    hpMax: 'Maximum de points de vie',
    useSuggestedHp: 'Utiliser {{value}} (valeurs fixes)',
    xp: 'Points d’expérience',
    armorClass: 'Classe d’armure',
    speedFt: 'Vitesse (pieds)',
    speedM: 'Vitesse (m)',
    initiativeBonus: 'Ajustement d’Initiative',
    initiativeHint: 'S’ajoute au modificateur de Dextérité (Vigilance, objet magique…).',
    passivePerception: 'Perception passive',
    inspiration: 'Inspiration héroïque',
    computedPlaceholder: 'Auto ({{value}})',
    overrideHint: 'Laissez un total vide pour que les règles le calculent. Saisissez celui de votre fiche pour le remplacer.',
    total: 'Total',
    proficient: 'Maîtrise',
    rankToggleLabel: '{{skill}} : {{rank}}',
    rankNone: 'Sans maîtrise',
    spellcastingFor: '{{class}}',
    spellSaveDcOverride: 'DD des sorts',
    spellAttackOverride: 'Bonus d’attaque',
    slotOverridesTitle: 'Emplacements de sort maximum',
    slotOverridesHint: 'Vide : d’après les tables 2024. Remplissez-les pour une fiche 2014 ou maison.',
    pactSlotsMax: 'Emplacements de pacte',
    pactSlotLevel: 'Niveau des emplacements de pacte',
    noSpellcasting: 'Aucune de ces classes ne lance de sorts.',
    unnamed: 'Sans nom',
    featureName: 'Nom',
    featureCost: 'Coûte des points',
    featureCostNone: 'Aucun coût',
    featureCostAmount: 'Points',
    featureDescription: 'Description',
    featureSource: 'Origine',
    maxUses: 'Utilisations',
    recovery: 'Récupération',
    addFeature: 'Ajouter une capacité',
    removeFeature: 'Retirer cette capacité',
    attackName: 'Nom',
    attackBonus: 'Bonus d’attaque',
    attackDamage: 'Dégâts',
    attackDamageType: 'Type de dégâts',
    attackNotes: 'Notes (portée, propriétés)',
    attackComputed: 'Calculer d’après la fiche',
    attackFixedHint: 'Valeurs fixes : elles ne changent pas avec le niveau.',
    attackPreview: '{{bonus}} pour toucher · {{damage}}',
    attackAbility: 'Caractéristique (attaque et dégâts)',
    attackAbilityNone: 'Aucune',
    attackProficient: 'Arme maîtrisée (bonus de maîtrise)',
    attackMagicBonus: 'Bonus magique au jet d’attaque (facultatif)',
    magicDamage: 'Bonus magique aux dégâts',
    magicDamageNone: 'Pas de bonus',
    magicDamageFlat: 'Bonus fixe',
    magicDamageDice: 'Dé bonus',
    magicDamageValue: 'Bonus',
    diceCount: 'Nombre de dés',
    diceSides: 'Type de dé',
    damageTypeNone: 'Non précisé',
    addAttack: 'Attaque personnalisée',
    pickWeapon: 'Choisir une arme',
    armor: 'Armure portée',
    armorNone: 'Aucune armure',
    armorHint: 'La classe d’armure en découle, avec votre Dextérité selon le type d’armure. Choisir une armure efface le total saisi au-dessus.',
    armorGroup: { light: 'Armures légères (Dextérité complète)', medium: 'Armures intermédiaires (Dextérité, +2 au plus)', heavy: 'Armures lourdes (sans Dextérité)' },
    shield: 'Bouclier (+2)',
    weaponGroup: { simple_melee: 'Armes courantes de corps à corps', simple_ranged: 'Armes courantes à distance', martial_melee: 'Armes de guerre de corps à corps', martial_ranged: 'Armes de guerre à distance' },
    sectionSpells: 'Sorts',
    spellsNone: 'Aucun sort pour l’instant.',
    spellsNew: 'Enregistrez d’abord le personnage : ses sorts s’ajoutent ensuite ici, ou depuis sa fiche.',
    spellsManage: 'Ajouter ou retirer des sorts',
    spellsHint: 'Ils sont enregistrés dès que vous les choisissez. Si vous venez de changer la classe, enregistrez d’abord pour voir ses sorts.',
    attackBonusHint: 'Attaque sournoise, rage et châtiment divin n’ont pas besoin d’une attaque à part : le mode Jeu les propose au moment du jet.',
    removeAttack: 'Retirer cette attaque',
    proficienciesHint: 'Séparez les entrées par des virgules.',
    equipment: 'Équipement',
    appearance: 'Apparence',
    personality: 'Personnalité',
    backstory: 'Historique du personnage',
    notes: 'Notes',
    error: {
      required: 'Obligatoire.',
      integer: 'Nombre entier attendu.',
      range: 'Entre {{min}} et {{max}}.',
      number: 'Nombre attendu.',
      noClass: 'Ajoutez au moins une classe.',
      classRequired: 'Choisissez une classe.',
      duplicateClass: 'Cette classe est déjà dans la liste.',
      totalLevel: 'Le total des niveaux dépasse {{max}}.',
      pactIncomplete: 'Remplissez le nombre et le niveau, ou aucun des deux.',
    },
  },
  duplicate: {
    title: 'Dupliquer',
    name: 'Nom de la copie',
    changeLevel: 'Changer le niveau',
    newLevel: 'Nouveau niveau',
    resetNote: 'Points de vie, emplacements de sort, dés de vie et utilisations repartent à neuf sur la copie.',
    confirm: 'Dupliquer',
    cancel: 'Annuler',
    error: 'Impossible de créer la copie. Vérifiez les niveaux (20 au total au maximum).',
  },
  deleteSheet: {
    title: 'Supprimer {{name}} ?',
    body: 'Le personnage, ses sorts, ses capacités et ses attaques seront supprimés définitivement. Les sorts restent dans le grimoire.',
    confirm: 'Supprimer',
    cancel: 'Garder',
    error: 'Impossible de supprimer le personnage.',
  },
  spellPicker: {
    title: 'Sorts',
    myClasses: 'Mes classes',
    onSheet: 'Sur la fiche',
    sourceClass: 'Par',
    otherSource: 'Autre (don, espèce…)',
    status: 'État',
    add: 'Ajouter',
    update: 'Enregistrer',
    remove: 'Retirer',
    viewSpell: 'Lire le sort',
    close: 'Fermer',
    error: 'Impossible d’enregistrer la modification.',
  },
};
