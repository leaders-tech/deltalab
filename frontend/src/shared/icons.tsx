/*
This file keeps the small SVG icons of the app: the logo (triangle of three trapezoids and the full "Delta Lab" logo) and the lab equipment.
Edit this file when an icon changes or a new piece of equipment needs an icon.
Copy one icon function here when you add another icon.
*/

type IconProps = { className?: string };

const LOGO_TRIANGLE =
  "M39.6 196Q27.5 203 41.5 203L214.5 203Q228.5 203 216.4 196L172.5 170.6Q167.3 167.6 161.3 167.6L94.7 167.6Q88.7 167.6 83.5 170.6Z M223.8 183.1Q236 190.1 229 178L142.4 28.1Q135.4 16 135.4 30L135.4 80.7Q135.4 86.7 138.4 91.9L171.7 149.5Q174.7 154.7 179.9 157.7Z M120.6 30Q120.6 16 113.6 28.1L27 178Q20 190.1 32.2 183.1L76.1 157.7Q81.3 154.7 84.3 149.5L117.6 91.9Q120.6 86.7 120.6 80.7Z";
const LOGO_WORDS =
  "M6.38 96V27.46H28.76Q39.73 27.46 47.83 31.84Q55.94 36.22 60.39 43.94Q64.84 51.67 64.84 61.72Q64.84 71.69 60.39 79.46Q55.94 87.22 47.83 91.61Q39.73 96 28.76 96ZM19.6 84.41H29.07Q35.94 84.41 40.97 81.6Q46 78.79 48.78 73.68Q51.56 68.58 51.56 61.65Q51.56 54.72 48.77 49.66Q45.99 44.6 40.97 41.83Q35.95 39.05 29.07 39.05H19.6Z M95.68 97.1Q87.84 97.1 82 93.59Q76.16 90.08 72.94 84.11Q69.72 78.14 69.72 70.85Q69.72 63.32 73.04 57.45Q76.37 51.58 82.02 48.19Q87.68 44.8 94.78 44.8Q100.67 44.8 105.21 46.7Q109.74 48.6 112.88 52Q116.02 55.4 117.66 59.82Q119.31 64.24 119.31 69.36Q119.31 70.75 119.18 72.13Q119.04 73.52 118.7 74.55H80.47V64.99H111.46L105.42 69.47Q106.32 65.35 105.16 62.13Q104.01 58.91 101.3 57.03Q98.6 55.15 94.78 55.15Q91.04 55.15 88.27 57Q85.49 58.84 84.07 62.38Q82.64 65.91 82.94 70.94Q82.56 75.42 84.09 78.81Q85.61 82.2 88.65 84.09Q91.69 85.97 95.83 85.97Q99.78 85.97 102.56 84.33Q105.34 82.7 106.93 79.93L117.2 84.85Q115.73 88.48 112.57 91.25Q109.42 94.01 105.12 95.56Q100.81 97.1 95.68 97.1Z M126.36 96V26.36H139.13V96Z M171.6 96.55Q162.86 96.55 158.06 91.79Q153.26 87.03 153.26 78.44V57.11H144.7V45.91H145.44Q149.19 45.91 151.23 43.95Q153.26 42 153.26 38.25V34.5H166.03V45.91H177.67V57.11H166.03V77.66Q166.03 80.22 166.92 81.95Q167.81 83.68 169.72 84.55Q171.63 85.42 174.51 85.42Q175.17 85.42 176.03 85.33Q176.88 85.24 177.78 85.14V96Q176.44 96.2 174.74 96.37Q173.05 96.55 171.6 96.55Z M200.18 97.1Q194.87 97.1 190.95 95.35Q187.04 93.59 184.92 90.35Q182.8 87.1 182.8 82.66Q182.8 78.49 184.7 75.24Q186.59 71.98 190.51 69.78Q194.44 67.57 200.34 66.65L216.29 64.05V73.59L202.7 75.99Q199.39 76.6 197.71 78.1Q196.03 79.61 196.03 82.23Q196.03 84.68 197.91 86.12Q199.79 87.56 202.6 87.56Q206.25 87.56 209.01 85.99Q211.76 84.41 213.29 81.71Q214.82 79.01 214.82 75.75V62.77Q214.82 59.68 212.42 57.63Q210.02 55.57 205.97 55.57Q202.16 55.57 199.27 57.63Q196.37 59.69 195.03 63.04L184.7 58.07Q186.16 54.01 189.35 51.04Q192.53 48.07 196.95 46.44Q201.36 44.8 206.51 44.8Q212.72 44.8 217.5 47.07Q222.27 49.35 224.93 53.39Q227.59 57.42 227.59 62.77V96H215.6V87.64L218.41 87.32Q216.34 90.55 213.67 92.73Q210.99 94.91 207.63 96Q204.27 97.1 200.18 97.1Z M253.51 96V27.46H263.89V86.69H293.65V96Z M315.17 97.1Q310.15 97.1 306.35 95.33Q302.55 93.56 300.44 90.37Q298.32 87.18 298.32 82.93Q298.32 78.91 300.1 75.69Q301.87 72.48 305.59 70.27Q309.31 68.06 314.98 67.14L332.57 64.24V72.19L317 74.85Q312.71 75.61 310.7 77.59Q308.7 79.57 308.7 82.57Q308.7 85.44 310.94 87.3Q313.18 89.16 316.63 89.16Q320.97 89.16 324.22 87.3Q327.47 85.44 329.28 82.26Q331.1 79.08 331.1 75.22V62.47Q331.1 58.73 328.3 56.34Q325.5 53.94 320.91 53.94Q316.77 53.94 313.62 56.09Q310.48 58.25 308.99 61.71L300.64 57.5Q302.06 53.89 305.15 51.12Q308.24 48.34 312.38 46.76Q316.53 45.18 321.19 45.18Q327.02 45.18 331.51 47.38Q336 49.57 338.51 53.46Q341.01 57.35 341.01 62.47V96H331.5V86.92L333.44 87.25Q331.74 90.25 329.05 92.46Q326.36 94.68 322.86 95.89Q319.37 97.1 315.17 97.1Z M378.1 97.1Q372.28 97.1 367.49 94.65Q362.71 92.19 360.09 87.58L361.28 85.77V96H351.76V26.36H361.68V56.68L360.13 54.39Q362.88 50.1 367.52 47.64Q372.16 45.18 378.14 45.18Q385.21 45.18 390.83 48.6Q396.44 52.02 399.72 57.87Q402.99 63.73 402.99 71.14Q402.99 78.46 399.74 84.36Q396.48 90.27 390.87 93.69Q385.25 97.1 378.1 97.1ZM377.17 87.79Q381.66 87.79 385.14 85.63Q388.63 83.47 390.62 79.69Q392.61 75.92 392.61 71.14Q392.61 66.32 390.62 62.59Q388.63 58.86 385.14 56.68Q381.66 54.5 377.17 54.5Q372.77 54.5 369.25 56.66Q365.73 58.82 363.7 62.6Q361.68 66.37 361.68 71.14Q361.68 75.92 363.7 79.69Q365.73 83.47 369.25 85.63Q372.77 87.79 377.17 87.79Z";

export function Logo({ className }: IconProps) {
  return (
    <svg className={className} viewBox="16 -2.5 224 224" aria-hidden="true">
      <path d={LOGO_TRIANGLE} fill="currentColor" />
    </svg>
  );
}

export function LogoFull({ className }: IconProps) {
  return (
    <svg className={className} viewBox="0 0 542 112" role="img" aria-label="DeltaLab">
      <g fill="currentColor">
        <path transform="translate(0 5) scale(.45)" d={LOGO_TRIANGLE} />
        <path transform="translate(136.55 -3)" d={LOGO_WORDS} />
      </g>
    </svg>
  );
}

/** The arrow in the white circle of the main button (.btn.arrow in shared/ui.css): put it after the text of the button. */
export function ButtonArrow() {
  return (
    <i aria-hidden="true">
      <svg viewBox="0 0 14 14" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
        <path d="M3 11 11 3M4.5 3H11v6.5" />
      </svg>
    </i>
  );
}

const stroke = { fill: "none", stroke: "#0d2633", strokeWidth: 1.6, strokeLinecap: "round" as const, strokeLinejoin: "round" as const };

export function StandIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path {...stroke} d="M7 21h10M9 21V3" />
    </svg>
  );
}

export function ClampIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path {...stroke} d="M6 3v18" />
      <rect x="4" y="8" width="4" height="4" rx="1" fill="#2e3642" />
      <path {...stroke} d="M8 10h12" />
      <circle cx="19.5" cy="11" r="1.2" {...stroke} />
    </svg>
  );
}

export function StringIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path {...stroke} d="M12 3v14" />
      <path {...stroke} d="M8 4c2 0 2 2 4 2s2-2 4-2" opacity=".5" />
    </svg>
  );
}

export function BallIcon({ color = "#b8bec6" }: { color?: string }) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path {...stroke} d="M12 2v8" />
      <circle cx="12" cy="15.5" r="5.5" fill={color} stroke="#0d2633" strokeWidth="1.2" />
    </svg>
  );
}

export function TapeIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <rect x="9" y="2" width="6" height="20" rx="1" fill="#f3d54e" stroke="#0d2633" strokeWidth="1.2" />
      <path stroke="#0d2633" strokeWidth="1.2" d="M9 6h3M9 10h4M9 14h3M9 18h4" />
    </svg>
  );
}

export function ProtractorIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d="M3 7h18a9 9 0 0 1-18 0z" fill="#ebf4ff" stroke="#0d2633" strokeWidth="1.2" />
      <path stroke="#0d2633" strokeWidth="1.2" d="M12 7v4M7 9.5l1.4 1.4M17 9.5l-1.4 1.4" />
    </svg>
  );
}

export function StopwatchIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <circle cx="12" cy="13.5" r="7.5" fill="#fff" stroke="#0d2633" strokeWidth="1.4" />
      <path {...stroke} d="M10 3h4M12 3v3M12 13.5l3-3" />
    </svg>
  );
}

export function PencilIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path {...stroke} d="M4 20h4L19 9l-4-4L4 16z" />
    </svg>
  );
}

// The plus of the "New project" card: two strokes crossing at the exact centre of the box (a "+" letter sits low).
export function PlusIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path fill="none" stroke="currentColor" strokeWidth={2.4} strokeLinecap="round" d="M12 5v14M5 12h14" />
    </svg>
  );
}

export function TrashIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path {...stroke} d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13" />
    </svg>
  );
}

export function PendulumArt() {
  return (
    <svg viewBox="0 0 120 64" width="120" height="64" aria-hidden="true">
      <path d="M30 60h60" stroke="#2e3642" strokeWidth="3" strokeLinecap="round" />
      <path d="M40 60V6h40" stroke="#b9bdc4" strokeWidth="2.5" fill="none" strokeLinecap="round" />
      <path d="M80 6 92 44" stroke="#0d2633" strokeWidth="1.2" />
      <circle cx="93.5" cy="48" r="6" fill="#b8bec6" stroke="#0d2633" strokeWidth="1" />
      <path d="M80 6v40" stroke="#86868b" strokeWidth="1" strokeDasharray="2 3" />
    </svg>
  );
}
