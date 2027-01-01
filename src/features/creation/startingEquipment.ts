import { loadSrdEquipment, type EquipmentRef } from '../../data/equipment';
import type { LocalizedText } from '../../data/origins';
import type { Locale } from '../../db/spells';
import { isSrdClassId } from '../../rules/classes';
import { NO_DEFENSES, armors, type Defenses } from '../../rules/defenses';
import { weaponsOf } from '../../rules/weapons';
import { findBackground, localized } from '../origins/catalog';
import { primaryClass, srdClass } from './classData';
import type { StepContext } from './plan';

/** Ids of the packages the SRD gives: A and B, and C (gold only) for the Fighter. */
export const PACKAGE_IDS = ['a', 'b', 'c'] as const;
export type PackageId = (typeof PACKAGE_IDS)[number];
export const isPackageId = (id: unknown): id is PackageId => PACKAGE_IDS.some((p) => p === id);

/** What the user picked: a package of the class and one of the background (null = not chosen yet). */
export interface EquipmentChoice {
  class: PackageId | null;
  background: PackageId | null;
}

export const emptyEquipmentChoice = (): EquipmentChoice => ({ class: null, background: null });

export interface StartingItem {
  quantity: number;
  name: LocalizedText;
  /** What the parentheses say ("crystal", "prayers"). */
  detail: LocalizedText | null;
}

export interface StartingPackage {
  id: PackageId;
  items: StartingItem[];
  /** Gold pieces. */
  gold: number;
}

/** The packages of the class (2024: A and B, the Fighter has a gold-only C too); none for one of the user's own. */
export function classPackages(ctx: StepContext): StartingPackage[] {
  const chosen = primaryClass(ctx.choices);
  if (!chosen || !isSrdClassId(chosen.classId)) return [];
  return srdClass(chosen.classId).equipment.packages.map((p) => ({
    id: p.id,
    gold: p.gold,
    items: p.items.map(({ quantity, name, detail }) => ({ quantity, name, detail })),
  }));
}

/** The name of an item of the equipment chapter (the variant's when the reference names one). */
function refName(ref: EquipmentRef): LocalizedText | null {
  const eq = loadSrdEquipment();
  const lists = { weapon: eq.weapons, armor: eq.armors, tool: eq.tools, gear: eq.gear };
  const item = (lists[ref.kind] as { id: string; name: LocalizedText; variants?: { id: string; name: LocalizedText }[] }[]).find((i) => i.id === ref.id);
  return (ref.variant ? item?.variants?.find((v) => v.id === ref.variant)?.name : null) ?? item?.name ?? null;
}

/**
 * The packages of the background: A (items and gold) and B (50 GP). A background that is not in the SRD
 * (the user's own) has no list: A is empty, to be noted on the sheet.
 */
export function backgroundPackages(ctx: StepContext): StartingPackage[] {
  const { background } = ctx.choices;
  if (background === null) return [];
  const srd = findBackground(ctx.lookup.catalog, background.ref);
  const link = srd && loadSrdEquipment().starting.backgrounds.find((b) => b.id === srd.id && b.edition === srd.edition);
  if (!link) return [{ id: 'a', items: [], gold: 0 }, { id: 'b', items: [], gold: 50 }];
  return link.packages.map((p) => ({
    id: p.id,
    gold: p.gold,
    items: p.items.flatMap(({ quantity, ref, detail }) => {
      const name = ref && refName(ref);
      return name ? [{ quantity, name, detail }] : [];
    }),
  }));
}

/** The package picked for the class (`slot` 'class') or the background, null when none or no longer offered. */
export function pickedPackage(ctx: StepContext, slot: keyof EquipmentChoice): StartingPackage | null {
  const id = ctx.choices.equipment[slot];
  return (slot === 'class' ? classPackages(ctx) : backgroundPackages(ctx)).find((p) => p.id === id) ?? null;
}

/** The ids of the weapons and armors of the picked packages. */
function packageIds(ctx: StepContext): string[] {
  if (ctx.edition !== '2024') return [];
  const { equipment, background } = ctx.choices;
  const chosen = primaryClass(ctx.choices);
  const ofClass =
    chosen && isSrdClassId(chosen.classId) ? (srdClass(chosen.classId).equipment.packages.find((p) => p.id === equipment.class)?.items.map((i) => i.id) ?? []) : [];
  const srd = findBackground(ctx.lookup.catalog, background?.ref ?? null);
  const link = srd && loadSrdEquipment().starting.backgrounds.find((b) => b.id === srd.id && b.edition === srd.edition);
  const ofBackground = link?.packages.find((p) => p.id === equipment.background)?.items.flatMap(({ ref }) => (ref?.kind === 'weapon' || ref?.kind === 'armor' ? [ref.id] : [])) ?? [];
  return [...new Set([...ofClass, ...ofBackground])];
}

/** The weapons of the picked packages, by id: each is an attack of the sheet. */
export function packageWeapons(ctx: StepContext): string[] {
  const weapons = new Set(weaponsOf(ctx.edition).map((w) => w.id));
  return packageIds(ctx).filter((id) => weapons.has(id));
}

/** The armor and the Shield of the picked packages, worn from the start. */
export function packageDefenses(ctx: StepContext): Defenses {
  const ids = packageIds(ctx);
  return { ...NO_DEFENSES, armor: armors().find((a) => ids.includes(a.id))?.id ?? null, shield: ids.includes('shield') };
}

/** Those of the packages, then the others picked. */
export const startingWeapons = (ctx: StepContext): string[] => [...new Set([...packageWeapons(ctx), ...ctx.choices.weapons])];

/** "2× Dagger", "1× Book (prayers)". */
export function itemLine({ quantity, name, detail }: StartingItem, locale: Locale): string {
  return `${quantity}× ${localized(name, locale)}${detail ? ` (${localized(detail, locale)})` : ''}`;
}

/** Everything the two packages give: the item lines, and the gold in GP. */
export function startingKit(ctx: StepContext, locale: Locale): { lines: string[]; gold: number } {
  const picked = [pickedPackage(ctx, 'class'), pickedPackage(ctx, 'background')].flatMap((p) => p ?? []);
  return { lines: picked.flatMap((p) => p.items.map((i) => itemLine(i, locale))), gold: picked.reduce((sum, p) => sum + p.gold, 0) };
}
