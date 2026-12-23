import { isCustomClassId } from '../rules/classes';
import { customOriginRef, customRefId } from './originRefs';

/**
 * Key of a feature worked out from the rules, which has no row in the database:
 * `<where it comes from>#<feature id>`, for example `class:monk#monks-focus`, `class:custom-3#f1`, `srd:2024:circle-of-the-land#lands-aid`
 * or `custom:12#f3`.
 */
const KEY_RE = /^(class:(?:[a-z]+|custom-[1-9][0-9]*)|srd:20(?:14|24):[a-z0-9/-]+|custom:[1-9][0-9]*)#[a-z0-9-]+$/;

export const featureKey = (owner: string, featureId: string): string => `${owner}#${featureId}`;

export const isFeatureKey = (value: string): boolean => KEY_RE.test(value);

function parseStrings(json: string, item: RegExp): string[] | null {
  try {
    const list: unknown = JSON.parse(json);
    return Array.isArray(list) && list.every((k) => typeof k === 'string' && item.test(k)) ? (list as string[]) : null;
  } catch {
    return null;
  }
}

/** The keys of a stored list, null when the text is not one. */
export const parseFeatureKeys = (json: string): string[] | null => parseStrings(json, KEY_RE);

/** The ids of a stored list of Metamagic options, null when the text is not one. */
export const parseMetamagic = (json: string): string[] | null => parseStrings(json, /^[a-z]+(?:-[a-z]+)*$/);

type NextId = (id: number) => number | string | undefined;
type NextClass = (classId: string) => string | undefined;

/** The key with the id of its custom option (`next`) or class (`nextClass`) replaced, null when that one is unknown. */
export function remapFeatureKey(key: string, next: NextId, nextClass: NextClass): string | null {
  const [owner, feature] = key.split('#');
  const classId = owner.startsWith('class:') ? owner.slice(6) : '';
  if (isCustomClassId(classId)) {
    const to = nextClass(classId);
    return to === undefined ? null : featureKey(`class:${to}`, feature);
  }
  const id = customRefId(owner);
  if (id === null) return key;
  const to = next(id);
  if (to === undefined) return null;
  return featureKey(typeof to === 'number' ? customOriginRef(to) : to, feature);
}

/** The stored list, each key remapped, without those whose option or class is unknown. */
export function remapFeatureKeys(json: string, next: NextId, nextClass: NextClass): string {
  return JSON.stringify((parseFeatureKeys(json) ?? []).flatMap((key) => remapFeatureKey(key, next, nextClass) ?? []));
}
