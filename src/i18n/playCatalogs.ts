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
    /** Last action. `{{amount}}`. */
    done: Amounts & {
      deathSave: string;
      /** `{{spell}}`, and `{{level}}` with a slot. */
      castSlot: string;
      castFree: string;
      shortRest: string;
      longRest: string;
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
      undone: 'Last action undone',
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
    settingsSection: 'Play mode',
    effects: 'Visual effects and vibrations',
    effectsHint: 'Blood on the edges at low Hit Points, spell animations, vibrations.',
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
    restHint: 'Court : emplacements de pacte, ressources de classe qui reviennent et aptitudes de repos court. Long : PV, tous les emplacements et ressources, aptitudes et dés de vie.',
    restNeedsHp: 'Il vous faut au moins 1 PV pour vous reposer.',
    undo: 'Annuler',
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
      undone: 'Dernière action annulée',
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
    settingsSection: 'Mode Jeu',
    effects: 'Effets visuels et vibrations',
    effectsHint: 'Sang sur les bords quand vos PV sont bas, animations des sorts, vibrations.',
  },
};
