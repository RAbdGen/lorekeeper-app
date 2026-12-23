import type { useRouter } from 'expo-router';

import type { CustomOriginKind, OriginEdition } from '@/db';
import type { OriginListKind } from '@/features/origins';
import type { ClassId } from '@/rules';

/**
 * Routes of the origin pickers. Every parameter is a string (route params);
 * the empty ones are left out.
 *
 * - `/origins/pick/{species,background,subclass}`: the list of a picker;
 * - `/origins/{species,background,subclass}?ref=…`: the detail of one entry, read-only, or with a
 *   "Choose" button when `requestId` names a waiting request (see `pickChannel.ts`);
 * - `/origins/custom`: create or edit a custom option;
 * - `/origins/class`: create or edit one of the user's own classes (their page is `/wiki/class/custom-<id>`).
 *
 * `depth` is how many screens of the picker flow sit above the form: choosing dismisses that many, so
 * the form is shown again whatever the path (list → detail, list → create, detail → create…).
 */
export interface PickerParams {
  requestId: string;
  edition: OriginEdition;
  current?: string | null;
  currentOption?: string | null;
  /** Free text of the field, offered as the name of a new custom option. */
  text?: string | null;
  classId?: ClassId;
  /** Class level, for the subclass features gained so far. */
  level?: number;
}

export interface DetailParams {
  ref: string;
  /** Species option to show as chosen. */
  option?: string | null;
  requestId?: string;
  depth?: number;
  level?: number;
}

export interface CustomFormParams {
  kind: CustomOriginKind;
  /** Edit this option (`depth`: the screens to close if it is deleted); without, create one. */
  id?: number;
  classId?: ClassId;
  parentRef?: string;
  edition?: OriginEdition;
  name?: string;
  requestId?: string;
  depth?: number;
}

type Params = Record<string, string>;
type Router = ReturnType<typeof useRouter>;

export function routeParams(values: Record<string, string | number | null | undefined>): Params {
  const params: Params = {};
  for (const [key, value] of Object.entries(values)) {
    if (value !== null && value !== undefined && value !== '') params[key] = String(value);
  }
  return params;
}

const PICK_PATH = {
  species: '/origins/pick/species',
  background: '/origins/pick/background',
  subclass: '/origins/pick/subclass',
} as const;

const DETAIL_PATH = {
  species: '/origins/species',
  background: '/origins/background',
  subclass: '/origins/subclass',
} as const;

export function openPicker(router: Router, kind: OriginListKind, params: PickerParams): void {
  router.push({ pathname: PICK_PATH[kind], params: routeParams({ ...params }) });
}

export function openOriginDetail(router: Router, kind: OriginListKind, params: DetailParams): void {
  router.push({ pathname: DETAIL_PATH[kind], params: routeParams({ ...params }) });
}

export function openCustomForm(router: Router, params: CustomFormParams): void {
  router.push({ pathname: '/origins/custom', params: routeParams({ ...params }) });
}

/** `id`: edit this class (`depth`: the screens to close if it is deleted); without, create one. */
export function openClassForm(router: Router, params: { id?: number; depth?: number } = {}): void {
  router.push({ pathname: '/origins/class', params: routeParams(params) });
}

/** Detail kind of a custom option kind (a species option opens with its species). */
export function listKindOf(kind: CustomOriginKind): OriginListKind {
  return kind === 'species_option' ? 'species' : kind;
}

/** A positive integer route param, else `fallback`. */
export function intParam(value: string | string[] | undefined, fallback: number): number {
  const n = Number(Array.isArray(value) ? value[0] : value);
  return Number.isInteger(n) && n > 0 ? n : fallback;
}

export function stringParam(value: string | string[] | undefined): string | undefined {
  const v = Array.isArray(value) ? value[0] : value;
  return v === undefined || v === '' ? undefined : v;
}

export function editionParam(value: string | string[] | undefined): OriginEdition | undefined {
  const v = stringParam(value);
  return v === '2014' || v === '2024' ? v : undefined;
}
