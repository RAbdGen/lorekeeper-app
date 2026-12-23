import type { TFunction } from 'i18next';

import { customOriginName } from '../../db/customOrigins';
import type { Locale } from '../../db/spells';
import { isSrdClassId, type ClassId } from '../../rules/classes';
import type { CustomClasses } from '../../rules/customClasses';

/** Name of any class: an SRD one is translated, one of the user's own has its names, a deleted one says so. */
export function className(id: ClassId, classes: CustomClasses, t: TFunction, locale: Locale): string {
  if (isSrdClassId(id)) return t(`class.${id}`);
  const custom = classes.get(id);
  return custom ? customOriginName(custom, locale) : t('customClass.unknown');
}
