/** Sidebar marks. Both are drawn as a right half that is mirrored. */
const both = (half) => (
  <>
    <g transform="scale(-1 1)">{half}</g>
    {half}
  </>
);

export function DoomMark({ size = 34 }) {
  return (
    <svg className="mark" width={size} height={size} viewBox="-190 -120 380 470" aria-hidden="true">
      {both(
        <>
          <path fill="#0a120c" stroke="#8fd46a" strokeWidth="7" d="M-1-108C80-98 150-24 166 88 176 180 162 258 184 344H-1z" />
          <path fill="#aeb9b3" d="M0-4 62 4 108 40 118 118 104 206 78 270 40 312 0 324z" />
          <path fill="#050805" d="M20 96 106 76 100 142 80 160 28 162zM12 226h18v52l-9 12-9-12zM46 222h18v38l-9 12-9-12z" />
          <path className="mark__eye" fill="#5dff70" d="M34 120 98 100 93 132 80 146 40 148z" />
        </>,
      )}
    </svg>
  );
}

export function SpiderMark({ size = 34 }) {
  return (
    <svg className="mark" width={size} height={size} viewBox="-150 -180 300 360" aria-hidden="true">
      <path fill="#d11a28" d="M0-174C92-174 136-104 132-14 128 78 66 168 0 174-66 168-128 78-132-14-136-104-92-174 0-174z" />
      <g fill="none" stroke="#2a0307" strokeWidth="6">
        {both(<path d="M0 30V-174M0 30 60-166M0 30 124-84M0 30 126 40M0 30 84 128M0 30 24 170M0-34Q34-28 62-6 66 30 48 62 28 84 0 86M0-104Q60-96 112-58M0 134Q50 124 88 82" />)}
      </g>
      {both(
        <path className="mark__lens" fill="#f4f8ff" stroke="#0a0708" strokeWidth="15" strokeLinejoin="round" d="M20 12C34-34 78-66 116-66 120-22 96 24 58 32 38 34 26 26 20 12z" />,
      )}
    </svg>
  );
}

/** Hangs from its thread and drops to the selected item. */
export function Spider() {
  return (
    <svg className="spider" viewBox="-12 -10 24 22" aria-hidden="true">
      <path
        fill="none"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
        strokeLinejoin="round"
        d="M-2-1-7-5-8-9M2-1 7-5 8-9M-3 1-9-1-11-4M3 1 9-1 11-4M-3 3-9 4-11 8M3 3 9 4 11 8M-2 5-6 8-6 11M2 5 6 8 6 11"
      />
      <ellipse cy="4" rx="3.4" ry="4.6" fill="currentColor" />
      <circle cy="-2" r="2.5" fill="currentColor" />
    </svg>
  );
}
