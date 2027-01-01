/** Play mode: Hit Points, death saves, casting, rests and undo. Merged into `Catalog` (catalogs.ts). */
import type { DeathSaveOutcome, VitalStatus } from '../rules/vitals';

type Amounts = { damage: string; heal: string; temp: string; spend: string; regain: string };

export interface PlayCatalogText {
  play: {
    /** Button on the sheet. */
    open: string;
    leave: string;
    damage: string;
    heal: string;
    temp: string;
    /** Accessibility labels of the −1 / +1 buttons; `{{amount}}`. */
    quickDamage: string;
    quickHeal: string;
    amountTitle: Amounts;
    /** `{{amount}}`. */
    confirm: Amounts;
    confirmCritical: string;
    tempHint: string;
    clear: string;
    backspace: string;
    statusTitle: Record<Exclude<VitalStatus, 'up'>, string>;
    statusBody: Record<Exclude<VitalStatus, 'up'>, string>;
    deathSave: Record<DeathSaveOutcome, string>;
    tapToCast: string;
    /** `{{level}}`, `{{available}}`, `{{max}}`. */
    castSlot: string;
    castPact: string;
    cast: { cantrip: string; ritual: string; noSlot: string };
    readSpell: string;
    rest: string;
    shortRest: string;
    longRest: string;
    restHint: string;
    restNeedsHp: string;
    undo: string;
    ready: string;
    /** The sheet of the Armor Class. `{{name}}`, `{{value}}`, `{{min}}`, `{{max}}`. */
    armor: Record<
      | 'hint' | 'where' | 'spells' | 'spellsHint' | 'mageArmor' | 'noEffect' | 'minimum' | 'shieldSpell' | 'custom' | 'name' | 'namePlaceholder'
      | 'kind' | 'kindBonus' | 'kindMinimum' | 'valueError' | 'add' | 'remove' | 'on' | 'off',
      string
    > & { part: Record<'typed' | 'unarmored' | 'heldShield', string> };
    /** Last action. `{{amount}}`. */
    done: Amounts & {
      deathSave: string;
      /** `{{spell}}`, and `{{level}}` with a slot. */
      castSlot: string;
      castFree: string;
      shortRest: string;
      longRest: string;
      /** `{{name}}`: the message of the action. */
      undone: string;
      nothing: string;
    };
    error: string;
    noSlotLeft: string;
    /** Class resources (Ki, Rage, Lay on Hands…), also read on the sheet. `{{name}}` is the resource. */
    resources: {
      title: string;
      /** `{{name}}`, `{{available}}`, `{{max}}`. */
      label: string;
      spend: string;
      regain: string;
      spendAmount: string;
      regainAmount: string;
      spendTitle: string;
      regainTitle: string;
      /** `{{name}}`, `{{amount}}`. */
      spent: string;
      regained: string;
      none: string;
    };
    /** Pin of a feature; `{{name}}`. */
    pin: { label: string; title: string; hint: string };
    /** Arcane and Natural Recovery. `{{budget}}`, `{{level}}`, `{{count}}`, `{{left}}`; `done`: `{{name}}`. */
    recover: { hint: string; none: string; level: string; add: string; remove: string; confirm: string; skip: string; done: string };
    /** Sorcery Points and slots. `{{available}}`, `{{max}}`, `{{level}}`, `{{cost}}`, `{{points}}`. */
    convert: {
      open: string;
      title: string;
      points: string;
      createTitle: string;
      createHint: string;
      create: string;
      spendTitle: string;
      spend: string;
      created: string;
      converted: string;
    };
    /** A feature that costs points: `{{cost}}`; `used`: `{{name}}`. */
    /** `{{count}}`, `{{available}}`, `{{chosen}}`, `{{max}}`, `{{cost}}`, `{{text}}`, `{{names}}`. */
    metamagic: Record<
      'title' | 'where' | 'count' | 'rule_one' | 'rule_other' | 'without' | 'cast' | 'spellLevel' | 'withSpell' | 'done',
      string
    >;
    power: { cost: string; costOf: string; useOne: string; useMany: string; used: string };
    uses: { title: string; left: string; oneOnShortRest: string; spend: string; regain: string; label: string; spent: string; regained: string };
    /** `{{amount}}`, `{{level}}`. */
    xp: { label: string; title: string; hint: string; add: string; remove: string; ready: string; added: string; removed: string };
    inspiration: { hint: string; on: string; off: string };
    openHint: string;
    newSession: { button: string; title: string; body: string; confirm: string };
    /** Wild Shape. `{{cr}}`, `{{ac}}`, `{{hp}}`, `{{level}}`, `{{name}}`, `{{max}}`. */
    shape: Record<
      | 'open' | 'title' | 'cr' | 'ac' | 'hp' | 'burrow' | 'climb' | 'fly' | 'swim' | 'rules2014' | 'rules2024' | 'take' | 'noUse' | 'others' | 'all' | 'allHint'
      | 'taken' | 'leave' | 'left' | 'now' | 'ownHp' | 'noSpells',
      string
    >;
    /** Dice. `{{name}}`, `{{total}}`, `{{bonus}}`, `{{dice}}`, `{{class}}`. */
    roll: {
      button: string;
      title: string;
      others: string;
      d20: string;
      advantage: string;
      /** `{{level}}`, `{{available}}`. */
      smiteHint: string;
      smiteSlot: string;
      smitePact: string;
      smiteFiend: string;
      strikes: string;
      /** `{{dice}}`. */
      strikeAlone: string;
      readInText: string;
      history: string;
      clearHistory: string;
      criticalHit: string;
      /** `{{value}}`. */
      toHit: string;
      toHitAndDamage: string;
      onCritical: string;
      typeChoice: string;
      /** `{{list}}`. */
      included: string;
      more: string;
      /** `{{count}}`. */
      moreOn: string;
      freeAttack: string;
      freeDamage: string;
      freeError: string;
      disadvantage: string;
      damage: string;
      critical: string;
      natural20: string;
      natural1: string;
      result: string;
      count: string;
      bonus: string;
      spells: string;
      spellAttack: string;
      abilities: string;
      check: string;
      save: string;
      checkOf: string;
      saveOf: string;
      saveButton: string;
      checkButton: string;
      hint: string;
      deathSave: string;
      deathSaveTitle: string;
      /** `{{natural}}`, `{{outcome}}`. */
      deathSaveDone: string;
      deathOutcome: Record<DeathSaveOutcome, string>;
    };
    settingsSection: string;
    effects: string;
    effectsHint: string;
  };
}

export const enPlay: PlayCatalogText = {
  play: {
    open: 'Play',
    leave: 'Leave play mode',
    damage: 'Damage',
    heal: 'Heal',
    temp: 'Temp HP',
    quickDamage: 'Take {{amount}} damage',
    quickHeal: 'Regain {{amount}} Hit Points',
    amountTitle: {
      damage: 'Damage taken',
      heal: 'Hit Points regained',
      temp: 'Temporary Hit Points',
      spend: 'Points spent',
      regain: 'Points regained',
    },
    confirm: {
      damage: 'Take {{amount}}',
      heal: 'Regain {{amount}}',
      temp: 'Gain {{amount}}',
      spend: 'Spend {{amount}}',
      regain: 'Regain {{amount}}',
    },
    confirmCritical: 'Critical hit (two failures)',
    tempHint: 'Temporary Hit Points do not add up: the higher amount is kept.',
    clear: 'Clear',
    backspace: 'Delete last digit',
    statusTitle: { dying: 'You are dying', stable: 'You are stable', dead: 'You are dead' },
    statusBody: {
      dying: 'Roll a death saving throw at the start of each of your turns.',
      stable: 'Unconscious at 0 Hit Points, no more death saves. Any damage starts them again.',
      dead: 'Healing brings the character back if magic allows it at your table.',
    },
    deathSave: { success: 'Success (10+)', failure: 'Failure', natural20: 'Natural 20', natural1: 'Natural 1' },
    tapToCast: 'Opens the ways to cast this spell',
    castSlot: 'Level {{level}} slot · {{available}}/{{max}}',
    castPact: 'Pact slot, level {{level}} · {{available}}/{{max}}',
    cast: { cantrip: 'Cast', ritual: 'As a ritual, no slot', noSlot: 'Without a slot (feat, item…)' },
    readSpell: 'Read the spell',
    rest: 'Rest',
    shortRest: 'Short Rest',
    longRest: 'Long Rest',
    restHint: 'Short: Pact slots, class resources that come back and short-rest features. Long: Hit Points, every slot and resource, features and Hit Dice.',
    restNeedsHp: 'You need at least 1 Hit Point to rest.',
    undo: 'Undo',
    armor: {
      hint: 'Shield and effects',
      where: 'The armor worn is chosen in "Edit", under Combat.',
      part: { typed: 'Total typed on the sheet', unarmored: 'Without armor', heldShield: 'Shield (held)' },
      spells: 'Spells on you',
      spellsHint: 'Cast by you or by an ally. They end with a Long Rest.',
      mageArmor: '13 + Dexterity',
      noEffect: 'no effect, armor worn',
      minimum: '{{value}} minimum',
      shieldSpell: '{{name}} (spell)',
      custom: 'Other effects',
      name: 'Name of the effect',
      namePlaceholder: 'Ring of Protection, cover…',
      kind: 'Type of effect',
      kindBonus: 'Bonus to AC',
      kindMinimum: 'Minimum AC',
      valueError: 'A whole number from {{min}} to {{max}}, not 0.',
      add: 'Add the effect',
      remove: 'Remove {{name}}',
      on: 'Armor Class: {{name}} on',
      off: 'Armor Class: {{name}} off',
    },
    ready: 'Every action can be undone here.',
    done: {
      damage: 'Damage taken: {{amount}}',
      heal: 'Healing received: {{amount}}',
      temp: 'Temporary Hit Points: {{amount}}',
      spend: 'Points spent: {{amount}}',
      regain: 'Points regained: {{amount}}',
      deathSave: 'Death save noted',
      castSlot: '{{spell}}: level {{level}} slot spent',
      castFree: '{{spell}} cast',
      shortRest: 'Short Rest taken',
      longRest: 'Long Rest taken',
      undone: 'Undone: {{name}}',
      nothing: 'Nothing to change',
    },
    error: 'This action could not be saved.',
    noSlotLeft: 'No slot left at this level.',
    resources: {
      title: 'Class resources',
      label: '{{name}}: {{available}} of {{max}} left',
      spend: '{{name}}: spend one',
      regain: '{{name}}: get one back',
      spendAmount: '{{name}}: spend points',
      regainAmount: '{{name}}: get points back',
      spendTitle: '{{name}}: spend',
      regainTitle: '{{name}}: regain',
      spent: '{{name}}: −{{amount}}',
      regained: '{{name}}: +{{amount}}',
      none: 'Not enough left.',
    },
    pin: { label: 'Show {{name}} on the play screen', title: 'Pinned', hint: 'The pin shows a feature on the play screen.' },
    recover: {
      hint: 'Choose spent slots, up to {{budget}} levels in all. You get this back on a Long Rest.',
      none: 'No spent slot of level 5 or lower to recover.',
      level: 'Level {{level}} · {{count}} spent',
      add: 'One more level {{level}} slot',
      remove: 'One less level {{level}} slot',
      confirm: 'Recover (levels left: {{left}})',
      skip: 'Not now',
      done: '{{name}}: slots recovered',
    },
    convert: {
      open: 'Convert points and slots',
      title: 'Font of Magic',
      points: 'Sorcery Points: {{available}} of {{max}} left',
      createTitle: 'Points into a slot',
      createHint: 'Gives back a slot you have spent.',
      create: 'Level {{level}} slot · {{cost}} points',
      spendTitle: 'A slot into points',
      spend: 'Level {{level}} slot · +{{points}}',
      created: 'Level {{level}} slot created: −{{cost}} points',
      converted: 'Level {{level}} slot converted into points',
    },
    metamagic: {
      title: 'Metamagic',
      where: 'To choose your options, open the sheet: Edit, then Features and traits.',
      count: 'Chosen: {{chosen}}. Your level gives {{max}}.',
      rule_one: 'One option per spell, unless its text says otherwise. Sorcery Points left: {{available}}.',
      rule_other: 'Two options per spell while Innate Sorcery is active, otherwise one, unless the text says otherwise. Sorcery Points left: {{available}}.',
      without: 'Cast without Metamagic',
      cast: 'Cast · Sorcery Points: {{cost}}',
      spellLevel: 'level of the spell',
      withSpell: 'Choose it when you cast the spell: its cost depends on the level.',
      done: '{{text}} · {{names}}: −{{cost}}',
    },
    power: { cost: 'Cost: {{cost}}', costOf: 'Cost: {{cost}} ({{resource}})', useOne: 'Spend {{cost}} point', useMany: 'Spend {{cost}} points', used: '{{name}}: −{{cost}}' },
    uses: {
      title: 'Limited features',
      left: '{{available}}/{{max}} left',
      oneOnShortRest: 'One per Short Rest, all on a Long Rest',
      spend: '{{name}}: spend a use',
      regain: '{{name}}: get a use back',
      label: '{{name}}: {{available}} of {{max}} uses left',
      spent: '{{name}}: one use spent',
      regained: '{{name}}: one use back',
    },
    xp: {
      label: 'XP',
      title: 'Experience Points',
      hint: 'Opens the entry of XP',
      add: 'Add {{amount}} XP',
      remove: 'Take away {{amount}} XP',
      ready: 'Enough for level {{level}}',
      added: 'XP gained: {{amount}}',
      removed: 'XP taken away: {{amount}}',
    },
    inspiration: { hint: 'Turns it on or off', on: 'Inspiration gained', off: 'Inspiration spent' },
    openHint: 'Opens play mode',
    newSession: {
      button: 'New session',
      title: 'Start a new session?',
      body: 'Hit Points, spell slots, class resources, feature uses and Hit Dice all come back. Temporary Hit Points and death saves are cleared. Inspiration and XP stay. This cannot be undone.',
      confirm: 'Start',
    },
    shape: {
      open: 'Take the form of an animal',
      title: 'Wild Shape',
      cr: 'CR {{cr}}',
      ac: 'AC {{ac}}',
      hp: '{{hp}} HP',
      burrow: 'burrow',
      climb: 'climb',
      fly: 'fly',
      swim: 'swim',
      rules2014: 'You take the Hit Points of the animal. At 0 you are back to your normal form, and the damage left over goes through. You keep your Intelligence, Wisdom, Charisma and proficiencies.',
      rules2024: 'You keep your Hit Points and gain {{level}} temporary ones. You also keep your Intelligence, Wisdom, Charisma and proficiencies.',
      take: 'Transform (1 use)',
      noUse: 'No use of Wild Shape left',
      others: 'Other animals',
      all: 'Show every animal',
      allHint: 'Beyond what your level allows, if your subclass or your DM permits it.',
      taken: 'Wild Shape: {{name}}',
      leave: 'Back to normal form',
      left: 'Back to normal form',
      now: 'Form: {{name}}',
      ownHp: 'Your own Hit Points: {{hp}}/{{max}}',
      noSpells: 'In this form you cannot cast spells, except with a feature that says otherwise.',
    },
    roll: {
      button: 'Dice',
      title: 'Roll the dice',
      others: 'Another roll',
      d20: 'Roll d20 {{bonus}}',
      advantage: 'Advantage',
      smiteHint: 'After a hit: rolls the damage of the weapon and of the strike, and spends the slot.',
      smiteSlot: 'Level {{level}} ({{available}})',
      smitePact: 'Pact, level {{level}} ({{available}})',
      smiteFiend: 'Fiend or Undead +1d8',
      strikes: 'Strikes paid with a slot',
      readInText: 'Read in the text of your features and spells, to check:',
      strikeAlone: 'Without the weapon: {{dice}}',
      history: 'Roll history',
      clearHistory: 'Clear the history',
      criticalHit: 'Critical hit',
      toHit: '{{value}} to hit',
      toHitAndDamage: '{{value}} to hit and damage',
      onCritical: '{{value}} on a critical',
      typeChoice: '(type of your choice)',
      included: 'Already counted: {{list}}',
      more: 'Other bonuses',
      moreOn: 'Other bonuses ({{count}} on)',
      freeAttack: 'Bonus to hit',
      freeDamage: 'Bonus damage',
      freeError: 'For example 1d6, +2 or 1d4+1.',
      disadvantage: 'Disadvantage',
      damage: 'Damage {{dice}}',
      critical: 'Critical {{dice}}',
      natural20: 'Natural 20!',
      natural1: 'Natural 1',
      result: '{{name}}: {{total}}',
      count: 'Number of dice',
      bonus: 'Bonus',
      spells: 'Spells',
      spellAttack: 'Spell attack ({{class}})',
      abilities: 'Abilities',
      check: 'Check',
      save: 'Save',
      checkOf: '{{name}} check',
      saveOf: '{{name}} saving throw',
      saveButton: 'Saving throw {{bonus}}',
      checkButton: 'Ability check {{bonus}}',
      hint: 'Opens the dice',
      deathSave: 'Roll the d20',
      deathSaveTitle: 'Death saving throw',
      deathSaveDone: 'Death save: {{natural}}, {{outcome}}',
      deathOutcome: { success: 'success', failure: 'failure', natural20: 'back to 1 Hit Point', natural1: 'two failures' },
    },
    settingsSection: 'Play mode',
    effects: 'Visual effects and vibrations',
    effectsHint: 'Blood on the edges at low Hit Points, spell and dice animations, vibrations.',
  },
};

export const frPlay: PlayCatalogText = {
  play: {
    open: 'Jouer',
    leave: 'Quitter le mode Jeu',
    damage: 'Dégâts',
    heal: 'Soins',
    temp: 'PV temp.',
    quickDamage: 'Subir {{amount}} de dégâts',
    quickHeal: 'Récupérer {{amount}} PV',
    amountTitle: {
      damage: 'Dégâts subis',
      heal: 'Points de vie récupérés',
      temp: 'Points de vie temporaires',
      spend: 'Points dépensés',
      regain: 'Points rendus',
    },
    confirm: {
      damage: 'Subir {{amount}}',
      heal: 'Récupérer {{amount}}',
      temp: 'Gagner {{amount}}',
      spend: 'Dépenser {{amount}}',
      regain: 'Rendre {{amount}}',
    },
    confirmCritical: 'Coup critique (deux échecs)',
    tempHint: 'Les PV temporaires ne s’additionnent pas : le montant le plus élevé est gardé.',
    clear: 'Effacer',
    backspace: 'Effacer le dernier chiffre',
    statusTitle: { dying: 'Vous êtes mourant', stable: 'Votre état est stable', dead: 'Votre personnage est mort' },
    statusBody: {
      dying: 'Faites un jet de sauvegarde contre la mort au début de chacun de vos tours.',
      stable: 'Inconscient à 0 PV, sans jet à faire. Le moindre dégât relance les jets contre la mort.',
      dead: 'Des soins le ramènent à la vie, si la magie le permet à votre table.',
    },
    deathSave: { success: 'Réussite (10+)', failure: 'Échec', natural20: '20 naturel', natural1: '1 naturel' },
    tapToCast: 'Ouvre les façons de lancer ce sort',
    castSlot: 'Emplacement niv. {{level}} · {{available}}/{{max}}',
    castPact: 'Magie de pacte niv. {{level}} · {{available}}/{{max}}',
    cast: { cantrip: 'Lancer', ritual: 'En rituel, sans emplacement', noSlot: 'Sans emplacement (don, objet…)' },
    readSpell: 'Lire le sort',
    rest: 'Repos',
    shortRest: 'Repos court',
    longRest: 'Repos long',
    restHint: 'Court : emplacements de pacte, ressources de classe qui reviennent et capacités de repos court. Long : PV, tous les emplacements et ressources, capacités et dés de vie.',
    restNeedsHp: 'Il vous faut au moins 1 PV pour vous reposer.',
    undo: 'Annuler',
    armor: {
      hint: 'Bouclier et effets',
      where: 'L’armure portée se choisit dans « Modifier », section Combat.',
      part: { typed: 'Total saisi sur la fiche', unarmored: 'Sans armure', heldShield: 'Bouclier (en main)' },
      spells: 'Sorts sur vous',
      spellsHint: 'Lancés par vous ou par un allié. Un repos long y met fin.',
      mageArmor: '13 + Dextérité',
      noEffect: 'sans effet, armure portée',
      minimum: '{{value}} minimum',
      shieldSpell: '{{name}} (sort)',
      custom: 'Autres effets',
      name: 'Nom de l’effet',
      namePlaceholder: 'Anneau de protection, abri…',
      kind: 'Type d’effet',
      kindBonus: 'Bonus à la CA',
      kindMinimum: 'CA minimale',
      valueError: 'Un nombre entier de {{min}} à {{max}}, sauf 0.',
      add: 'Ajouter l’effet',
      remove: 'Retirer {{name}}',
      on: 'Classe d’armure : {{name}} activé',
      off: 'Classe d’armure : {{name}} désactivé',
    },
    ready: 'Chaque action peut être annulée ici.',
    done: {
      damage: 'Dégâts subis : {{amount}}',
      heal: 'Soins reçus : {{amount}} PV',
      temp: 'PV temporaires : {{amount}}',
      spend: 'Points dépensés : {{amount}}',
      regain: 'Points rendus : {{amount}}',
      deathSave: 'Jet contre la mort noté',
      castSlot: '{{spell}} : emplacement niv. {{level}} dépensé',
      castFree: '{{spell}} lancé',
      shortRest: 'Repos court terminé',
      longRest: 'Repos long terminé',
      undone: 'Annulé : {{name}}',
      nothing: 'Rien à changer',
    },
    error: 'Cette action n’a pas pu être enregistrée.',
    noSlotLeft: 'Plus d’emplacement de ce niveau.',
    resources: {
      title: 'Ressources de classe',
      label: '{{name}} : {{available}} sur {{max}} disponibles',
      spend: '{{name}} : en dépenser un',
      regain: '{{name}} : en rendre un',
      spendAmount: '{{name}} : dépenser des points',
      regainAmount: '{{name}} : rendre des points',
      spendTitle: '{{name}} : dépenser',
      regainTitle: '{{name}} : rendre',
      spent: '{{name}} : −{{amount}}',
      regained: '{{name}} : +{{amount}}',
      none: 'Il n’en reste pas assez.',
    },
    pin: { label: 'Afficher {{name}} dans le mode Jeu', title: 'Épinglées', hint: 'L’épingle affiche une capacité dans le mode Jeu.' },
    recover: {
      hint: 'Choisissez des emplacements dépensés, {{budget}} niveaux au plus en tout. À nouveau possible après un repos long.',
      none: 'Aucun emplacement dépensé de niveau 5 ou moins à récupérer.',
      level: 'Niveau {{level}} · dépensés : {{count}}',
      add: 'Un emplacement de niveau {{level}} de plus',
      remove: 'Un emplacement de niveau {{level}} de moins',
      confirm: 'Récupérer (niveaux restants : {{left}})',
      skip: 'Pas maintenant',
      done: '{{name}} : emplacements récupérés',
    },
    convert: {
      open: 'Convertir points et emplacements',
      title: 'Réserve arcanique',
      points: 'Points de sorcellerie : {{available}} sur {{max}}',
      createTitle: 'Des points contre un emplacement',
      createHint: 'Vous rend un emplacement déjà dépensé.',
      create: 'Emplacement niv. {{level}} · {{cost}} points',
      spendTitle: 'Un emplacement contre des points',
      spend: 'Emplacement niv. {{level}} · +{{points}}',
      created: 'Emplacement niv. {{level}} créé : −{{cost}} points',
      converted: 'Emplacement niv. {{level}} converti en points',
    },
    metamagic: {
      title: 'Métamagie',
      where: 'Pour choisir vos options, ouvrez la fiche : Modifier, puis Capacités et traits.',
      count: 'Choisies : {{chosen}}. Votre niveau en donne {{max}}.',
      rule_one: 'Une option par sort, sauf si son texte dit le contraire. Points de Sorcellerie restants : {{available}}.',
      rule_other: 'Deux options par sort tant que Sorcellerie innée est active, sinon une seule, sauf si le texte dit le contraire. Points de Sorcellerie restants : {{available}}.',
      without: 'Lancer sans Métamagie',
      cast: 'Lancer · Points de Sorcellerie : {{cost}}',
      spellLevel: 'niveau du sort',
      withSpell: 'À choisir en lançant le sort : son coût dépend du niveau.',
      done: '{{text}} · {{names}} : −{{cost}}',
    },
    power: { cost: 'Coût : {{cost}}', costOf: 'Coût : {{cost}} ({{resource}})', useOne: 'Dépenser {{cost}} point', useMany: 'Dépenser {{cost}} points', used: '{{name}} : −{{cost}}' },
    uses: {
      title: 'Capacités limitées',
      left: 'Reste {{available}}/{{max}}',
      oneOnShortRest: 'Une au repos court, toutes au repos long',
      spend: '{{name}} : dépenser une utilisation',
      regain: '{{name}} : rendre une utilisation',
      label: '{{name}} : {{available}} utilisations sur {{max}}',
      spent: '{{name}} : une utilisation dépensée',
      regained: '{{name}} : une utilisation rendue',
    },
    xp: {
      label: 'XP',
      title: 'Points d’expérience',
      hint: 'Ouvre la saisie d’XP',
      add: 'Ajouter {{amount}} XP',
      remove: 'Retirer {{amount}} XP',
      ready: 'Assez pour le niveau {{level}}',
      added: 'XP gagnés : {{amount}}',
      removed: 'XP retirés : {{amount}}',
    },
    inspiration: { hint: 'L’active ou la retire', on: 'Inspiration gagnée', off: 'Inspiration dépensée' },
    openHint: 'Ouvre le mode Jeu',
    newSession: {
      button: 'Nouvelle session',
      title: 'Commencer une nouvelle session ?',
      body: 'Vous récupérez vos PV, emplacements de sort, ressources de classe, utilisations de capacités et dés de vie. Les PV temporaires et les jets contre la mort sont effacés. L’inspiration et l’XP restent. Impossible à annuler.',
      confirm: 'Commencer',
    },
    shape: {
      open: 'Prendre la forme d’un animal',
      title: 'Forme sauvage',
      cr: 'FP {{cr}}',
      ac: 'CA {{ac}}',
      hp: '{{hp}} PV',
      burrow: 'fouissement',
      climb: 'escalade',
      fly: 'vol',
      swim: 'nage',
      rules2014: 'Vous prenez les points de vie de l’animal. À 0, vous reprenez votre forme normale et les dégâts en trop vous touchent. Vous gardez votre Intelligence, votre Sagesse, votre Charisme et vos maîtrises.',
      rules2024: 'Vous gardez vos points de vie et gagnez {{level}} points de vie temporaires. Vous gardez aussi votre Intelligence, votre Sagesse, votre Charisme et vos maîtrises.',
      take: 'Se transformer (1 utilisation)',
      noUse: 'Plus d’utilisation de Forme sauvage',
      others: 'Autres animaux',
      all: 'Montrer tous les animaux',
      allHint: 'Au-delà de ce que votre niveau permet, si votre sous-classe ou votre MJ l’autorise.',
      taken: 'Forme sauvage : {{name}}',
      leave: 'Reprendre sa forme normale',
      left: 'Retour à la forme normale',
      now: 'Forme : {{name}}',
      ownHp: 'Vos propres points de vie : {{hp}}/{{max}}',
      noSpells: 'Sous cette forme, vous ne pouvez pas lancer de sorts, sauf capacité contraire.',
    },
    roll: {
      button: 'Dés',
      title: 'Lancer les dés',
      others: 'Un autre jet',
      d20: 'Lancer d20 {{bonus}}',
      advantage: 'Avantage',
      smiteHint: 'Après une touche : lance les dégâts de l’arme et du châtiment, et dépense l’emplacement.',
      smiteSlot: 'Niveau {{level}} ({{available}})',
      smitePact: 'Pacte, niveau {{level}} ({{available}})',
      smiteFiend: 'Fiélon ou mort-vivant +1d8',
      strikes: 'Frappes payées d’un emplacement',
      readInText: 'Lu dans le texte de vos capacités et sorts, à vérifier :',
      strikeAlone: 'Sans l’arme : {{dice}}',
      history: 'Historique des jets',
      clearHistory: 'Effacer l’historique',
      criticalHit: 'Coup critique',
      toHit: '{{value}} pour toucher',
      toHitAndDamage: '{{value}} toucher et dégâts',
      onCritical: '{{value}} en critique',
      typeChoice: '(type au choix)',
      included: 'Déjà compté : {{list}}',
      more: 'Autres bonus',
      moreOn: 'Autres bonus ({{count}} actifs)',
      freeAttack: 'Bonus pour toucher',
      freeDamage: 'Bonus aux dégâts',
      freeError: 'Par exemple 1d6, +2 ou 1d4+1.',
      disadvantage: 'Désavantage',
      damage: 'Dégâts {{dice}}',
      critical: 'Critique {{dice}}',
      natural20: '20 naturel !',
      natural1: '1 naturel',
      result: '{{name}} : {{total}}',
      count: 'Nombre de dés',
      bonus: 'Bonus',
      spells: 'Sorts',
      spellAttack: 'Attaque de sort ({{class}})',
      abilities: 'Caractéristiques',
      check: 'Test',
      save: 'Sauveg.',
      checkOf: 'Test de caractéristique : {{name}}',
      saveOf: 'Jet de sauvegarde : {{name}}',
      saveButton: 'Jet de sauvegarde {{bonus}}',
      checkButton: 'Jet de caractéristique {{bonus}}',
      hint: 'Ouvre les dés',
      deathSave: 'Lancer le d20',
      deathSaveTitle: 'Jet contre la mort',
      deathSaveDone: 'Jet contre la mort : {{natural}}, {{outcome}}',
      deathOutcome: { success: 'réussite', failure: 'échec', natural20: 'retour à 1 PV', natural1: 'deux échecs' },
    },
    settingsSection: 'Mode Jeu',
    effects: 'Effets visuels et vibrations',
    effectsHint: 'Sang sur les bords quand vos PV sont bas, animations des sorts et des dés, vibrations.',
  },
};
