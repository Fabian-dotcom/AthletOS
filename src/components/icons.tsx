/** Navigations-Icons: schlanke SVG-Glyphen (kein Icon-Package nötig) */
import Svg, { Path, Circle, Rect } from "react-native-svg";

interface P {
  color: string | null;
  size?: number;
}

export const HomeIcon = ({ color, size = 24 }: P) => (
  <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
    <Path
      d="M3 10.5 12 3l9 7.5"
      stroke={color}
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
    />
    <Path
      d="M5 9.5V21h5v-6h4v6h5V9.5"
      stroke={color}
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  </Svg>
);

export const CalendarIcon = ({ color, size = 24 }: P) => (
  <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
    <Rect
      x="3"
      y="5"
      width="18"
      height="16"
      rx="3"
      stroke={color}
      strokeWidth={2}
    />
    <Path
      d="M8 3v4M16 3v4M3 10h18"
      stroke={color}
      strokeWidth={2}
      strokeLinecap="round"
    />
  </Svg>
);

export const DumbbellIcon = ({ color, size = 24 }: P) => (
  <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
    <Path
      d="M4 9v6M7 7v10M17 7v10M20 9v6M7 12h10"
      stroke={color}
      strokeWidth={2}
      strokeLinecap="round"
    />
  </Svg>
);

export const ChartIcon = ({ color, size = 24 }: P) => (
  <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
    <Path
      d="M4 20V10M10 20V4M16 20v-8M22 20H2"
      stroke={color}
      strokeWidth={2}
      strokeLinecap="round"
    />
  </Svg>
);

export const UserIcon = ({ color, size = 24 }: P) => (
  <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
    <Circle cx="12" cy="8" r="4" stroke={color} strokeWidth={2} />
    <Path
      d="M4 21c1.5-4 5-5.5 8-5.5s6.5 1.5 8 5.5"
      stroke={color}
      strokeWidth={2}
      strokeLinecap="round"
    />
  </Svg>
);

/** Icon-Symbole für Karten/Kategorien (Text-Glyphen, plattformunabhängig) */
export const glyphFor: Record<string, string> = {
  school: "🎓",
  run: "🏃",
  strength: "🏋️",
  rowing: "🚣",
  sprint: "⚡",
  nutrition: "🍎",
  sleep: "😴",
  project: "🛠️",
  leisure: "✨",
  sport: "🏅",
  other: "📌",
  tasks: "✅",
  calendar: "📅",
  stats: "📈",
  settings: "⚙️",
  check: "✓",
};
