import type { TextStyle } from 'react-native';

/**
 * Font family names, as registered by `useAppFonts` (`fonts.ts`).
 *
 * - Display: Cormorant Garamond, a high-contrast Garamond with an elegant
 *   manuscript feel. Used only for titles, from 20 dp up, where its fine
 *   strokes stay legible.
 * - Text: Instrument Sans, a neutral, open sans-serif with a generous x-height,
 *   made for reading on screens.
 *
 * Each weight is its own family on Android, so styles pick a family and never
 * set `fontWeight`.
 */
export const fontFamilies = {
  display: 'CormorantGaramond_600SemiBold',
  displayItalic: 'CormorantGaramond_500Medium_Italic',
  body: 'InstrumentSans_400Regular',
  bodyItalic: 'InstrumentSans_400Regular_Italic',
  bodyMedium: 'InstrumentSans_500Medium',
  bodySemiBold: 'InstrumentSans_600SemiBold',
} as const;

export type TextVariant =
  | 'display'
  | 'title'
  | 'headline'
  | 'item'
  | 'subtitle'
  | 'body'
  | 'bodyStrong'
  | 'small'
  | 'smallStrong'
  | 'caption'
  | 'label';

/** Cormorant has a small x-height: its sizes are larger than the sans ones. */
export const textStyles: Record<TextVariant, TextStyle> = {
  display: { fontFamily: fontFamilies.display, fontSize: 38, lineHeight: 42, letterSpacing: 0.2 },
  title: { fontFamily: fontFamilies.display, fontSize: 30, lineHeight: 34, letterSpacing: 0.2 },
  headline: { fontFamily: fontFamilies.display, fontSize: 24, lineHeight: 28, letterSpacing: 0.2 },
  item: { fontFamily: fontFamilies.display, fontSize: 21, lineHeight: 25, letterSpacing: 0.15 },
  subtitle: { fontFamily: fontFamilies.displayItalic, fontSize: 20, lineHeight: 24 },
  body: { fontFamily: fontFamilies.body, fontSize: 16, lineHeight: 24 },
  bodyStrong: { fontFamily: fontFamilies.bodySemiBold, fontSize: 16, lineHeight: 24 },
  small: { fontFamily: fontFamilies.body, fontSize: 14, lineHeight: 20 },
  smallStrong: { fontFamily: fontFamilies.bodyMedium, fontSize: 14, lineHeight: 20 },
  caption: { fontFamily: fontFamilies.body, fontSize: 12, lineHeight: 16 },
  label: { fontFamily: fontFamilies.bodyMedium, fontSize: 13, lineHeight: 18, letterSpacing: 0.1 },
};
