import { memo, type ReactNode } from 'react';
import Svg, { Circle, Ellipse, G, Path, Rect, Text as SvgText } from 'react-native-svg';

import type { PackKind } from './catalog';
import { color, font } from './theme';

// Plain private label packs: one flat colour, one shade for the side, one big word.
// Every pack stands on y = 100 so a whole shelf shares a floor.
const W = '#FFFFFF';

function Word({ text, x = 50, y, size = 15, fill = W, turn }: { text: string; x?: number; y: number; size?: number; fill?: string; turn?: number }) {
  const fit = text.length > 6 ? size * 0.8 : size;
  return (
    <SvgText x={x} y={y} fontFamily={font.price} fontSize={fit} fill={fill} textAnchor="middle" transform={turn ? `rotate(${turn} ${x} ${y})` : undefined}>
      {text}
    </SvgText>
  );
}

const Shade = ({ d }: { d: string }) => <Path d={d} fill={color.ink} opacity={0.16} />;

const draw: Record<PackKind, (c: string, label: string) => ReactNode> = {
  loaf: (c, t) => (
    <G>
      <Path d="M6 100V62c-5-5-3-19 9-19h70c12 0 14 14 9 19v38z" fill="#E7A654" />
      <Path d="M6 62c-5-5-3-19 9-19h70c12 0 14 14 9 19z" fill={c} />
      <Path d="M27 44c5 4 5 12 0 18M50 44c5 4 5 12 0 18M73 44c5 4 5 12 0 18" stroke="#8F4E17" strokeWidth={2.4} fill="none" strokeLinecap="round" />
      <Rect x={20} y={69} width={60} height={22} fill={color.yellow} />
      <Word text={t} y={85.5} size={17} fill={color.ink} />
    </G>
  ),
  eggs: (c, t) => (
    <G>
      {[20, 40, 60, 80].map((x) => <Ellipse key={x} cx={x} cy={62} rx={9} ry={12.5} fill="#F3D3AE" />)}
      {[10, 30, 50, 70, 90].map((x) => <Ellipse key={x} cx={x} cy={69} rx={9.4} ry={13} fill="#E2B184" />)}
      <Path d="M0 72c4 6 14 6 20 0 5 6 15 6 20 0 5 6 15 6 20 0 5 6 15 6 20 0 6 6 16 6 20 0l-5 28H5z" fill={c} />
      <Word text={t} y={94} size={15} />
    </G>
  ),
  tub: (c, t) => (
    <G>
      <Path d="M15 60h70l-7 40H22z" fill={c} />
      <Shade d="M64 60h21l-7 40H60z" />
      <Rect x={11} y={50} width={78} height={11} rx={3} fill={color.ink} />
      <Word text={t} y={86} size={18} fill={color.ink} />
    </G>
  ),
  sack: (c, t) => (
    <G>
      <Path d="M20 12h60l3 7-4 6c6 20 6 55 3 75H18c-3-20-3-55 3-75l-4-6z" fill="#F7F3E6" />
      <Shade d="M70 25h9c6 20 6 55 3 75H70c4-20 4-55 0-75z" />
      <Path d="M17 19h66l-4 6H21z" fill={c} />
      <Path d="M17.500 44h65q1.400 18 .7 34H16.800q-.7-16 .7-34z" fill={c} />
      <Word text={t} y={69} size={25} />
    </G>
  ),
  pillow: (c, t) => (
    <G>
      <Path d="M9 49l3-3 3 3 3-3 3 3 3-3 3 3 3-3 3 3 3-3 3 3 3-3 3 3 3-3 3 3 3-3 3 3 3-3 3 3 3-3 3 3 3-3 3 3 3-3 3 3 3-3 3 3 3-3 1 3c-4 14-4 34 0 49l-82 2c4-17 4-37 0-51z" fill={c} />
      <Shade d="M74 46h17c-4 14-4 34 0 52H74c4-17 4-35 0-52z" />
      <Path d="M22 88c6-5 9 4 15 0s9 4 15 0 9 4 15 0 9 4 12 1" stroke="#FFE08A" strokeWidth={3} fill="none" strokeLinecap="round" />
      <Word text={t} y={76} size={21} />
    </G>
  ),
  case: (c, t) => (
    <G>
      <Rect x={4} y={34} width={92} height={66} fill={c} />
      <Shade d="M78 34h18v66H78z" />
      <Rect x={4} y={34} width={92} height={9} fill="#E9C896" />
      <Rect x={12} y={54} width={58} height={32} fill="#E2571E" />
      <Word text={t} x={41} y={76} size={19} />
    </G>
  ),
  slim: (c, t) => (
    <G>
      <Rect x={34} y={4} width={32} height={96} rx={2} fill={c} />
      <Rect x={39} y={58} width={22} height={34} fill="#F3CF75" />
      <Path d="M44 58v34M49 58v34M54 58v34M58 58v34" stroke="#C9962B" strokeWidth={1.4} />
      <Word text={t} x={55.500} y={31} size={18} turn={-90} />
    </G>
  ),
  bottle: (c, t) => (
    <G>
      <Rect x={41} y={5} width={18} height={11} rx={2} fill={color.ink} />
      <Path d="M43 16h14v9c0 7 13 9 13 22v49c0 3-2 4-4 4H34c-2 0-4-1-4-4V47c0-13 13-15 13-22z" fill={c} />
      <Shade d="M57 16v9c0 7 13 9 13 22v49c0 3-2 4-4 4h-7V16z" />
      <Rect x={30} y={55} width={40} height={28} fill={W} />
      <Word text={t} y={74} size={t.length > 6 ? 15 : 16} fill={color.ink} />
    </G>
  ),
  jug: (c, t) => (
    <G>
      <Rect x={26} y={6} width={18} height={10} rx={2} fill={color.ink} />
      <Path fillRule="evenodd" d="M28 16h14v6h22c12 0 18 8 18 20v54c0 3-2 4-4 4H22c-2 0-4-1-4-4V40c0-10 10-12 10-20zm24 16c-3 0-4 2-4 4v4c0 2 2 4 4 4h14c3 0 5-2 4-5-1-5-4-7-8-7z" fill={c} />
      <Shade d="M68 50h14v46c0 3-2 4-4 4H68z" />
      <Rect x={18} y={55} width={64} height={30} fill={W} />
      <Word text={t} y={77} size={23} fill={color.ink} />
    </G>
  ),
  tin: (c, t) => (
    <G>
      <Path d="M24 48c0-7 52-7 52 0v46c0 8-52 8-52 0z" fill={c} />
      <Shade d="M62 44c9 1 14 2 14 4v46c0 3-6 5-14 5z" />
      <Ellipse cx={50} cy={48} rx={26} ry={5} fill="#D6DCEF" />
      <Ellipse cx={50} cy={48} rx={20} ry={3.2} fill="#AEB8DB" />
      <Word text={t} y={79} size={t.length > 5 ? 15.5 : 18} />
    </G>
  ),
  box: (c, t) => (
    <G>
      <Path d="M18 26h54v74H18z" fill={c} />
      <Path d="M72 26l10-6v76l-10 4z" fill={c} />
      <Shade d="M72 26l10-6v76l-10 4z" />
      <Path d="M18 26l10-6h54l-10 6z" fill={W} opacity={0.9} />
      <Rect x={18} y={44} width={54} height={24} fill={color.yellow} />
      <Word text={t} x={45} y={62.500} size={19} fill={color.ink} />
    </G>
  ),
  pouch: (c, t) => (
    <G>
      <Path d="M22 24h56l-2 9c6 20 6 50 2 67H22c-4-17-4-47 2-67z" fill={c} />
      <Shade d="M68 33h8c6 20 6 50 2 67H68c4-17 4-47 0-67z" />
      <Path d="M22 24h56l-2 9H24z" fill={W} opacity={0.88} />
      <Word text={t} y={70} size={21} />
      <Rect x={34} y={78} width={32} height={4} fill={color.yellow} />
    </G>
  ),
  can: (c, t) => (
    <G>
      <Path d="M33 36l4-5h26l4 5v58l-4 6H37l-4-6z" fill={c} />
      <Shade d="M56 31h7l4 5v58l-4 6h-7z" />
      <Path d="M33 36l4-5h26l4 5z" fill="#C4CCE8" />
      <Path d="M33 94h34l-4 6H37z" fill="#C4CCE8" />
      <Rect x={33} y={54} width={34} height={22} fill={color.yellow} />
      <Word text={t} y={71} size={17} fill={color.ink} />
    </G>
  ),
  carton: (c, t) => (
    <G>
      <Path d="M28 30h44v70H28z" fill={c} />
      <Shade d="M60 30h12v70H60z" />
      <Path d="M28 30l7-14h30l7 14z" fill="#FFD49A" />
      <Rect x={35} y={10} width={30} height={7} fill={c} />
      <Circle cx={50} cy={50} r={13} fill="#FFD000" />
      <Path d="M50 37c5-7 10-7 13-5-2 5-7 7-13 5z" fill="#2E7D4F" />
      <Word text={t} y={86} size={19} />
    </G>
  ),
  bale: (c, t) => (
    <G>
      {[14, 32, 50, 68, 86].map((x) => (
        <G key={x}>
          <Rect x={x - 4} y={36} width={8} height={7} rx={1.500} fill={color.blue} />
          <Path d={`M${x - 4} 43h8c0 5 5 6 5 13v44h-18V56c0-7 5-8 5-13z`} fill={c} opacity={0.78} />
        </G>
      ))}
      <Rect x={5} y={64} width={90} height={24} fill={color.blue} />
      <Word text={t} y={82} size={20} />
    </G>
  ),
  bar: (c, t) => (
    <G>
      <Path d="M10 68l8-8h74l-8 8z" fill={W} opacity={0.9} />
      <Path d="M10 68h74v32H10z" fill={c} />
      <Path d="M84 68l8-8v32l-8 8z" fill={c} />
      <Shade d="M84 68l8-8v32l-8 8z" />
      <Word text={t} x={47} y={91} size={21} />
    </G>
  ),
  tube: (c, t) => (
    <G>
      <Path d="M36 6h28l5 78H31z" fill={W} />
      <Path d="M36 6h28l.5 8h-29z" fill={c} />
      <Path d="M32.500 60h35l1.500 24H31z" fill={c} />
      <Shade d="M56 6h8l5 78H58z" />
      <Rect x={37} y={84} width={26} height={16} rx={2} fill={color.ink} />
      <Word text={t} y={44} size={18} fill={color.ink} />
    </G>
  ),
  rolls: (c, t) => (
    <G>
      {[[27, 49], [73, 49], [27, 82], [73, 82]].map(([x, y]) => (
        <G key={`${x}${y}`}>
          <Rect x={x - 22} y={y - 17} width={44} height={34} rx={5} fill="#F8F9FE" stroke={color.line} strokeWidth={1.5} />
          <Ellipse cx={x} cy={y - 14} rx={20} ry={5} fill="#DDE3F7" />
          <Ellipse cx={x} cy={y - 14} rx={6} ry={1.8} fill={color.inkSoft} />
        </G>
      ))}
      <Rect x={5} y={57} width={90} height={22} fill={c} />
      <Word text={t} y={74} size={19} />
    </G>
  ),
};

const topOf: Record<PackKind, number> = {
  loaf: 43, eggs: 49, tub: 50, sack: 12, pillow: 46, case: 34, slim: 4, bottle: 5, jug: 6, tin: 43, box: 20, pouch: 24, can: 31, carton: 10, bale: 36, bar: 60, tube: 6, rolls: 32,
};

/** On a shelf packs stand on the floor of the box. In a list, `middle` centres them instead. */
export const Pack = memo(function Pack({ kind, tone, label, size, middle }: { kind: PackKind; tone: string; label: string; size: number; middle?: boolean }) {
  return (
    <Svg width={size} height={size} viewBox={`0 ${middle ? topOf[kind] / 2 : 0} 100 100`} aria-hidden>
      {draw[kind](tone, label)}
    </Svg>
  );
});
