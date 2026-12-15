/**
 * ATHLETIC OS – Design Tokens
 * 1:1-Übersetzung des SaniAlarmPlaner-Layouts in dunkel:
 *  - Kacheln/Next-Card sind DUNKLE Flächen (--card:#272727) auf hellem Grund →
 *    hier: dunkle Flächen (#1C1D21) auf tiefstem Grund (#0F1013)
 *  - Content-Karten sind helle Flächen (--surface:#FFFFFF) → hier: erhöhte
 *    dunkle Flächen (#232529)
 *  - Werte groß & LIGHT (font-weight 300, 40px) wie .stat .val
 *  - Buttons: Pill-Form (radius 99), Primary mit farbigem Schatten
 *  - Segmented Control: eingefärbte Gruppe mit weißem aktiven Segment
 *  - Eyebrow 12px/1.2px letter-spacing, Pills blau-Ton wie .pill
 */
export const colors = {
  // Basis: tiefdunkler Grund, dunkle Kacheln, erhöhte Karten
  bg: '#0F1013',            // entspricht var(--bg) (Seite)
  card: '#1C1D21',          // entspricht var(--card) – dunkle Stat-Kacheln & Next-Card
  surface: '#232529',       // entspricht var(--surface) – Content-Karten & Inputs
  surfaceAlt: '#1C1D21',    // Sekundärflächen (wie .blk-Fläche)
  border: 'rgba(255,255,255,0.07)',
  borderStrong: 'rgba(255,255,255,0.13)',

  // Text
  text: '#F2F2F0',
  textDim: '#A9A9A3',       // exakt --muted/#A9A9A3 aus der Sani-App
  textFaint: '#6F6E68',     // exakt --muted

  // Akzent (Strava-Orange statt Sani-Blau)
  accent: '#FC5200',
  accentSoft: 'rgba(252,82,0,0.16)',
  // Sani-.pill-Blau für Infos/Pills beibehalten
  infoBlue: '#6FB2FF',

  // Kategorien (Sani-Farbwelt, angepasst)
  school: '#3B6FD8',
  strength: '#D2588F',
  run: '#2F8F6B',
  rowing: '#1F8FA0',
  sprint: '#C8741F',
  nutrition: '#8FA31F',
  sleep: '#8A6FE0',         // näher an Sani-Lavender (#C8A8F6 dunkel adaptiert)
  project: '#A146C0',
  leisure: '#3E7C8B',

  // Status (Sani: --green/--red/--orange)
  success: '#34C759',
  warning: '#FFC107',
  danger: '#DC3545',
} as const;

export type CategoryColor = typeof colors;

export const typography = {
  display: { fontSize: 34, fontWeight: '400' as const, letterSpacing: -0.6 },  // wie h1 (34px, w400)
  title: { fontSize: 26, fontWeight: '400' as const, letterSpacing: -0.3 },    // wie .next .date
  heading: { fontSize: 17, fontWeight: '600' as const, letterSpacing: -0.1 },
  body: { fontSize: 15, fontWeight: '400' as const },
  caption: { fontSize: 13, fontWeight: '400' as const },
  micro: { fontSize: 11, fontWeight: '600' as const, letterSpacing: 0.6 },
} as const;

export const spacing = (n: number) => n * 4;

export const radius = {
  sm: 9,      // .seg button
  md: 14,     // .blk / inputs (12–14px)
  lg: 22,     // .card (22px) & .next
  tile: 20,   // .stat (20px)
  full: 99,   // .btn / .pill
} as const;
