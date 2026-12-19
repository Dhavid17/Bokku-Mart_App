import { Platform, type TextStyle, type ViewStyle } from 'react-native';

// Every blue below sits on hue 230, so shades read as one colour family.
export const color = {
  ink: '#0B1A5E',
  inkSoft: '#48558F',
  blue: '#1A35C9',
  blueDeep: '#12269A',
  line: '#C9D1F3',
  wall: '#EDF0FD',
  paper: '#FFFFFF',
  yellow: '#FFEE01',
  yellowSoft: '#FFF9A8',
  red: '#B3261E',
} as const;

// One gutter. Text, packs and buttons all start on it.
export const gutter = 20;

export const font = {
  medium: 'Asap_500Medium',
  semi: 'Asap_600SemiBold',
  bold: 'Asap_700Bold',
  heavy: 'Asap_800ExtraBold',
  price: 'AsapCondensed_800ExtraBold',
} as const;

// Nothing smaller than 13, nothing lighter than 500.
export const type = {
  display: { fontFamily: font.heavy, fontSize: 36, lineHeight: 39, letterSpacing: -0.9 },
  title: { fontFamily: font.heavy, fontSize: 24, lineHeight: 28, letterSpacing: -0.4 },
  head: { fontFamily: font.bold, fontSize: 18, lineHeight: 23, letterSpacing: -0.1 },
  body: { fontFamily: font.medium, fontSize: 16, lineHeight: 23 },
  strong: { fontFamily: font.semi, fontSize: 16, lineHeight: 21 },
  small: { fontFamily: font.semi, fontSize: 14, lineHeight: 19 },
  ticket: { fontFamily: font.semi, fontSize: 13, lineHeight: 16 },
} satisfies Record<string, TextStyle>;

// Shadows take the hue of what they fall on, never plain grey.
export const lift: ViewStyle = Platform.select({
  android: { elevation: 10, shadowColor: '#0B1A5E' },
  default: { boxShadow: '0 10px 26px rgba(11, 26, 94, 0.26)' },
}) as ViewStyle;

export const barHeight = 64;
