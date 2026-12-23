import { customOriginRef, customRefId } from './originRefs';

/**
 * Key of a feature worked out from the rules, which has no row in the database:
 * `<where it comes from>#<feature id>`, for example `class:monk#monks-focus`, `srd:2024:circle-of-the-land#lands-aid`
 * or `custom:12#f3`.
 */
const KEY_RE = /^(class:[a-z]+|srd:20(?:14|24):[a-z0-9/-]+|custom:[1-9][0-9]*)#[a-z0-9-]+$/;

export const featureKey = (owner: string, featureId: string): string => `${owner}#${featureId}`;

/** The keys of a stored list, null when the text is not one. */
export function parseFeatureKeys(json: string): string[] | null {
  try {
    const list: unknown = JSON.parse(json);
    return Array.isArray(list) && list.every((k) => typeof k === 'string' && KEY_RE.test(k)) ? (list as string[]) : null;
  } catch {
    return null;
  }
}

/** The stored list with the ids of its custom options replaced (`next`); a key whose option is unknown is dropped. */
export function remapFeatureKeys(json: string, next: (id: number) => number | string | undefined): string {
  const keys = (parseFeatureKeys(json) ?? []).flatMap((key) => {
    const [owner, feature] = key.split('#');
    const id = customRefId(owner);
    if (id === null) return [key];
    const to = next(id);
    if (to === undefined) return [];
    return [featureKey(typeof to === 'number' ? customOriginRef(to) : to, feature)];
  });
  return JSON.stringify(keys);
}
