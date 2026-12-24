import { Platform, type TextStyle, type ViewStyle } from 'react-native';

// Four colours carry the whole app, like a swatch card:
//   Cloud     #F4F6FB  the calm surface everything sits on
//   Midnight  #0E1433  text, and the one dark card on a screen
//   Bokku Blue #2D47E6 actions, links, what is on
//   Sunbeam   #FFD233  Bokku's yellow, kept small: points, badges, the price tag
// The rest are tints of those four.
export const palette = {
  cloud: '#F4F6FB',
  midnight: '#0E1433',
  bokkuBlue: '#2D47E6',
  sunbeam: '#FFD233',
} as const;

export const color = {
  ink: palette.midnight,
  inkSoft: '#646B8C',
  blue: palette.bokkuBlue,
  blueDeep: '#1D33B8',
  blueSoft: '#E9EDFF',
  line: '#E4E7F1',
  wall: palette.cloud,
  paper: '#FFFFFF',
  yellow: palette.sunbeam,
  yellowSoft: '#FFF5CF',
  red: '#E0484E',
  night: '#1B2350',
} as const;

// One gutter. Text, packs and buttons all start on it.
export const gutter = 20;

export const radius = { card: 22, chip: 16, pill: 999 } as const;

export const font = {
  medium: 'PlusJakartaSans_500Medium',
  semi: 'PlusJakartaSans_600SemiBold',
  bold: 'PlusJakartaSans_700Bold',
  heavy: 'PlusJakartaSans_800ExtraBold',
  price: 'PlusJakartaSans_800ExtraBold',
} as const;

// A short scale. Weight does the work, not size. Nothing smaller than 12.5.
export const type = {
  display: { fontFamily: font.bold, fontSize: 30, lineHeight: 36, letterSpacing: -0.9 },
  title: { fontFamily: font.bold, fontSize: 20, lineHeight: 26, letterSpacing: -0.4 },
  head: { fontFamily: font.semi, fontSize: 16.5, lineHeight: 22, letterSpacing: -0.2 },
  body: { fontFamily: font.medium, fontSize: 15, lineHeight: 22, letterSpacing: -0.1 },
  strong: { fontFamily: font.semi, fontSize: 15, lineHeight: 20, letterSpacing: -0.1 },
  small: { fontFamily: font.medium, fontSize: 13, lineHeight: 18 },
  ticket: { fontFamily: font.semi, fontSize: 12.5, lineHeight: 16 },
} satisfies Record<string, TextStyle>;

// Shadows take the hue of what they fall on, never plain grey, and stay soft.
export const lift: ViewStyle = Platform.select({
  android: { elevation: 8, shadowColor: '#1B2A80' },
  default: { boxShadow: '0 12px 32px rgba(27, 42, 128, 0.14)' },
}) as ViewStyle;

export const soft: ViewStyle = Platform.select({
  android: { elevation: 3, shadowColor: '#1B2A80' },
  default: { boxShadow: '0 4px 16px rgba(27, 42, 128, 0.07)' },
}) as ViewStyle;

export const glow: ViewStyle = Platform.select({
  android: { elevation: 6, shadowColor: palette.bokkuBlue },
  default: { boxShadow: '0 10px 24px rgba(45, 71, 230, 0.32)' },
}) as ViewStyle;

export const barHeight = 64;
