import doomUrl from '../assets/doom-mark.webp';
import ironUrl from '../assets/iron-mark.webp';

/** Sidebar marks. Everything drawn here is a right half that is mirrored. */
const both = (half) => (
  <>
    <g transform="scale(-1 1)">{half}</g>
    {half}
  </>
);

export function DoomMark({ size = 40 }) {
  return (
    <svg className="mark" width={size} height={size} viewBox="-220 -264 440 500" aria-hidden="true">
      <image href={doomUrl} x="-220" y="-264" width="440" height="500" />
      {both(<path className="mark__eye" fill="#6dff72" d="M30-20 48-29 90-38 94-25 82-9 60-4 38-7z" />)}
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

export function IronMark({ size = 40 }) {
  return (
    <svg className="mark" width={size} height={size} viewBox="-257 -307 514 610" aria-hidden="true">
      <g transform="scale(1.07 0.93)">
        <image href={ironUrl} x="-240" y="-330" width="480" height="656" />
        {both(<path className="mark__eye mark__eye--arc" fill="#eafcff" d="M40-26 56-35 137-60 142-50 131-28 112-16 63-11z" />)}
      </g>
    </svg>
  );
}

export function VenomMark({ size = 36 }) {
  return (
    <svg className="mark" width={size} height={size} viewBox="-150 -180 300 360" aria-hidden="true">
      <path
        fill="#0b0c10"
        stroke="rgba(241,245,249,0.42)"
        strokeWidth="6"
        d="M0-172C94-172 138-100 132-8 126 84 68 172 0 176-68 172-126 84-132-8-138-100-94-172 0-172z"
      />
      {both(
        <path
          className="mark__lens"
          fill="#f8fafc"
          style={{ filter: 'drop-shadow(0 0 10px rgba(255,255,255,0.55))' }}
          d="M16 14C34-42 82-72 122-68 112-14 82 28 48 34 32 36 22 28 16 14z"
        />,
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
