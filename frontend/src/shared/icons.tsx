/*
This file keeps the small SVG icons of the app: the logo and the lab equipment.
Edit this file when an icon changes or a new piece of equipment needs an icon.
Copy one icon function here when you add another icon.
*/

type IconProps = { className?: string };

export function Logo({ className }: IconProps) {
  return (
    <svg className={className} viewBox="0 0 24 24" aria-hidden="true">
      <path d="M12 3 21.5 20h-19z" fill="#1d1d1f" />
    </svg>
  );
}

const stroke = { fill: "none", stroke: "#1d1d1f", strokeWidth: 1.6, strokeLinecap: "round" as const, strokeLinejoin: "round" as const };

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
      <circle cx="12" cy="15.5" r="5.5" fill={color} stroke="#1d1d1f" strokeWidth="1.2" />
    </svg>
  );
}

export function TapeIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <rect x="9" y="2" width="6" height="20" rx="1" fill="#f3d54e" stroke="#1d1d1f" strokeWidth="1.2" />
      <path stroke="#1d1d1f" strokeWidth="1.2" d="M9 6h3M9 10h4M9 14h3M9 18h4" />
    </svg>
  );
}

export function ProtractorIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d="M3 7h18a9 9 0 0 1-18 0z" fill="#ebf4ff" stroke="#1d1d1f" strokeWidth="1.2" />
      <path stroke="#1d1d1f" strokeWidth="1.2" d="M12 7v4M7 9.5l1.4 1.4M17 9.5l-1.4 1.4" />
    </svg>
  );
}

export function StopwatchIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <circle cx="12" cy="13.5" r="7.5" fill="#fff" stroke="#1d1d1f" strokeWidth="1.4" />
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
      <path d="M80 6 92 44" stroke="#1d1d1f" strokeWidth="1.2" />
      <circle cx="93.5" cy="48" r="6" fill="#b8bec6" stroke="#1d1d1f" strokeWidth="1" />
      <path d="M80 6v40" stroke="#86868b" strokeWidth="1" strokeDasharray="2 3" />
    </svg>
  );
}
