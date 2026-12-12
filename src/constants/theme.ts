import type { TextStyle } from 'react-native';

/**
 * Monochrome. Black is the only accent; hierarchy comes from weight, size
 * and three shades of grey. The single exception is `alert`, reserved for
 * things that are actually late (an overdue payment or delivery).
 */
export const Colors = {
  light: {
    background: '#FFFFFF',
    surface: '#F6F5F3',
    raised: '#FFFFFF',
    sunken: '#E3E2DE',

    text: '#141414',
    textSecondary: '#6F6E6A',
    textTertiary: '#A3A29E',

    border: '#DFDED9',
    ink: '#141414',
    onInk: '#FFFFFF',
    track: '#DAD9D4',
    /** Behind the active tab's icon. */
    pill: '#EEEDEA',
    alert: '#D2402C',
    alertSoft: '#F6DED9',
    /** Done, delivered, saved. */
    success: '#1F8A4C',
    successSoft: '#DCEFE2',
    /** Needs doing, but not late yet. */
    warning: '#B26F0A',
    warningSoft: '#F6E8CF',
  },
  dark: {
    background: '#0E0E0E',
    surface: '#171717',
    raised: '#1E1E1E',
    sunken: '#121212',

    text: '#F2F2F0',
    textSecondary: '#9B9A96',
    textTertiary: '#5F5E5B',

    border: '#262626',
    ink: '#F2F2F0',
    onInk: '#0E0E0E',
    track: '#2A2A2A',
    pill: '#262626',
    alert: '#FF6B5A',
    alertSoft: '#331714',
    success: '#4CC98A',
    successSoft: '#12291C',
    warning: '#F2B24C',
    warningSoft: '#2E2311',
  },
} as const;

export type Palette = { [K in keyof typeof Colors.light]: string };

/** Geist, loaded per weight: Android ignores fontWeight for custom fonts. */
export const Font = {
  regular: 'Geist_400Regular',
  medium: 'Geist_500Medium',
  semibold: 'Geist_600SemiBold',
} as const;

export const Type = {
  largeTitle: { fontFamily: Font.medium, fontSize: 25, lineHeight: 30, letterSpacing: -0.7 },
  title: { fontFamily: Font.medium, fontSize: 19, lineHeight: 24, letterSpacing: -0.4 },
  figure: { fontFamily: Font.medium, fontSize: 26, lineHeight: 30, letterSpacing: -0.9 },
  headline: { fontFamily: Font.medium, fontSize: 15, lineHeight: 20, letterSpacing: -0.2 },
  body: { fontFamily: Font.regular, fontSize: 14, lineHeight: 19, letterSpacing: -0.1 },
  caption: { fontFamily: Font.regular, fontSize: 12.5, lineHeight: 17 },
  micro: { fontFamily: Font.medium, fontSize: 11, lineHeight: 14 },
} satisfies Record<string, TextStyle>;

export const Space = { xs: 4, sm: 8, md: 12, lg: 16, xl: 20, xxl: 28 } as const;

export const Radius = { sm: 10, md: 16, lg: 22, pill: 999 } as const;
