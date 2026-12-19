import type { Locale } from '../../db/spells';
import { feetToMeters } from '../../rules/combat';
import type { SpeedUnit } from './form';

/** French sheets give speeds in meters, English ones in feet. */
export function speedUnitFor(locale: Locale): SpeedUnit {
  return locale === 'fr' ? 'm' : 'ft';
}

/** Integer with thousands separators: 48,000 / 48 000 (narrow no-break space). */
export function formatInteger(value: number, locale: Locale): string {
  const sign = value < 0 ? '-' : '';
  const digits = String(Math.abs(Math.trunc(value))).replace(/\B(?=(\d{3})+(?!\d))/g, locale === 'fr' ? ' ' : ',');
  return sign + digits;
}

/** Speed in the unit of the locale, number only: "30" (ft) or "9" / "10,5" (m). */
export function formatSpeedValue(feet: number, locale: Locale): string {
  if (locale !== 'fr') return String(feet);
  return String(feetToMeters(feet)).replace('.', ',');
}
