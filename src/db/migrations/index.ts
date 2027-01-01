import type { SqlDatabase } from '../types';
import { migration001Initial } from './001_initial';
import { migration002AppMeta } from './002_app_meta';
import { migration003CharacterSheet } from './003_character_sheet';
import { migration004SpellRuleset } from './004_spell_ruleset';
import { migration005Srd2014Spells } from './005_srd_2014_spells';
import { migration006OriginRefs } from './006_origin_refs';
import { migration007CharacterDrafts } from './007_character_drafts';
import { migration008ClassResources } from './008_class_resources';
import { migration009Features } from './009_features';
import { migration010CustomClasses } from './010_custom_classes';
import { migration011AttackBuilds } from './011_attack_builds';
import { migration012Metamagic } from './012_metamagic';
import { migration013ClassDefenseResource } from './013_class_defense_resource';
import { migration014ClassSpellSlots } from './014_class_spell_slots';
import { migration015SubclassSpells } from './015_subclass_spells';
import { migration016WildShape } from './016_wild_shape';
import { migration017FeatureBonus } from './017_feature_bonus';
import { migration018DefensesSpecies } from './018_defenses_species';

export interface Migration {
  /** Target `user_version`. Must be 1, 2, 3… in list order. */
  version: number;
  name: string;
  /** Runs inside a transaction opened by the runner; must not open its own. */
  up(db: SqlDatabase): Promise<void>;
  /** Set for table rebuilds; see `migrate.ts`. */
  disableForeignKeys?: boolean;
}

/** Ordered, append-only. Never edit a migration that has shipped. */
export const MIGRATIONS: readonly Migration[] = [
  migration001Initial,
  migration002AppMeta,
  migration003CharacterSheet,
  migration004SpellRuleset,
  migration005Srd2014Spells,
  migration006OriginRefs,
  migration007CharacterDrafts,
  migration008ClassResources,
  migration009Features,
  migration010CustomClasses,
  migration011AttackBuilds,
  migration012Metamagic,
  migration013ClassDefenseResource,
  migration014ClassSpellSlots,
  migration015SubclassSpells,
  migration016WildShape,
  migration017FeatureBonus,
  migration018DefensesSpecies,
];
