import qrcode from 'qrcode-generator';
import { useMemo } from 'react';
import Svg, { Path } from 'react-native-svg';

import { color } from './theme';

export function Qr({ value, size }: { value: string; size: number }) {
  const { d, n } = useMemo(() => {
    const q = qrcode(0, 'M');
    q.addData(value);
    q.make();
    const n = q.getModuleCount();
    let d = '';
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (q.isDark(y, x)) d += `M${x} ${y}h1v1h-1z`;
    return { d, n };
  }, [value]);
  return (
    <Svg width={size} height={size} viewBox={`-2 -2 ${n + 4} ${n + 4}`} accessibilityLabel="Exit pass code">
      <Path d={d} fill={color.ink} />
    </Svg>
  );
}
