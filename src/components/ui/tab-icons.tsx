import Svg, { Circle, Path, Rect } from 'react-native-svg';

/**
 * Solid versions of the tab icons, for the active tab. They follow the
 * outlines of the lucide icons used when inactive, with the inner details
 * (the door, the dates, the lens, the face) cut out in the pill's colour.
 */
type Props = { color: string; cut: string; size?: number };

const frame = (size: number) => ({ width: size, height: size, viewBox: '0 0 24 24' });

export function HomeFilled({ color, cut, size = 22 }: Props) {
  return (
    <Svg {...frame(size)}>
      <Path
        d="M3 10a2 2 0 0 1 .709-1.528l7-6a2 2 0 0 1 2.582 0l7 6A2 2 0 0 1 21 10v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"
        fill={color}
        stroke={color}
        strokeWidth={2}
        strokeLinejoin="round"
      />
      <Rect x={10} y={13.5} width={4} height={8.5} rx={1} fill={cut} />
    </Svg>
  );
}

export function CalendarFilled({ color, cut, size = 22 }: Props) {
  const dots = [8, 12, 16].flatMap((x) => [14, 18].map((y) => ({ x, y })));
  return (
    <Svg {...frame(size)}>
      <Rect x={3} y={4} width={18} height={18} rx={2} fill={color} stroke={color} strokeWidth={2} />
      <Path d="M8 2v4M16 2v4" stroke={color} strokeWidth={2} strokeLinecap="round" />
      <Path d="M3 10h18" stroke={cut} strokeWidth={1.6} />
      {dots.map((d) => (
        <Circle key={`${d.x}-${d.y}`} cx={d.x} cy={d.y} r={1.1} fill={cut} />
      ))}
    </Svg>
  );
}

export function CameraFilled({ color, cut, size = 22 }: Props) {
  return (
    <Svg {...frame(size)}>
      <Path
        d="M13.997 4a2 2 0 0 1 1.76 1.05l.486.9A2 2 0 0 0 18.003 7H20a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V9a2 2 0 0 1 2-2h1.997a2 2 0 0 0 1.759-1.048l.489-.904A2 2 0 0 1 10.004 4z"
        fill={color}
        stroke={color}
        strokeWidth={2}
        strokeLinejoin="round"
      />
      <Circle cx={12} cy={13} r={3.4} fill={cut} />
    </Svg>
  );
}

export function TeamFilled({ color, cut: _cut, size = 22 }: Props) {
  return (
    <Svg {...frame(size)}>
      <Path d="M18 21a8 8 0 0 0-16 0z" fill={color} stroke={color} strokeWidth={2} strokeLinejoin="round" />
      <Circle cx={10} cy={8} r={5} fill={color} stroke={color} strokeWidth={2} />
      <Path d="M22 20c0-3.37-2-6.5-4-8a5 5 0 0 0-.45-8.3" fill="none" stroke={color} strokeWidth={2} strokeLinecap="round" />
    </Svg>
  );
}

export function ProfileFilled({ color, cut, size = 22 }: Props) {
  return (
    <Svg {...frame(size)}>
      <Circle cx={12} cy={12} r={10} fill={color} stroke={color} strokeWidth={2} />
      <Circle cx={12} cy={10} r={3.6} fill={cut} />
      <Path d="M17.4 19.6a6 6 0 0 0-10.8 0A9 9 0 0 0 17.4 19.6z" fill={cut} />
    </Svg>
  );
}
