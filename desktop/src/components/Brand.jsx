import { useId } from 'react';

/** The app icon, drawn inline so it stays sharp at any size. Mirrors src-tauri/icons/icon.svg. */
export function Mark({ size = 28 }) {
  const id = useId();
  const ref = (name) => `url(#${id}${name})`;
  return (
    <svg className="mark" width={size} height={size} viewBox="40 40 944 944" aria-hidden="true">
      <defs>
        <linearGradient id={`${id}sky`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#1f2350" />
          <stop offset=".42" stopColor="#5a5599" />
          <stop offset=".74" stopColor="#e58d80" />
          <stop offset="1" stopColor="#ffbe8c" />
        </linearGradient>
        <linearGradient id={`${id}sun`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#fff1cf" />
          <stop offset="1" stopColor="#ffb072" />
        </linearGradient>
        <clipPath id={`${id}tile`}>
          <rect x="40" y="40" width="944" height="944" rx="216" />
        </clipPath>
      </defs>
      <g clipPath={ref('tile')}>
        <rect width="1024" height="1024" fill={ref('sky')} />
        <circle cx="592" cy="520" r="200" fill={ref('sun')} />
        <path fill="#48468c" d="M0 1024V640h128v-64h64v-64h128v64h64v64h64v64h64v64h64v64h448v192z" />
        <path fill="#181b38" d="M0 1024V832h384v-64h192v-64h128v-64h192v64h128v320z" />
      </g>
    </svg>
  );
}

/** Three climbing pixels, used wherever something is in progress. */
export function PixelLoader({ label }) {
  return (
    <span className="pixels" role={label ? 'status' : undefined} aria-label={label}>
      <i />
      <i />
      <i />
    </span>
  );
}
