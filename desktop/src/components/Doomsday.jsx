import { useId } from 'react';
import { motion } from 'motion/react';

/*
 * Artwork for the Doomsday theme. Everything symmetrical is drawn as its right half around x = 0
 * and mirrored, so both sides of the mask can also move on their own.
 */
const BREATHS = [18, 34, 50];
const RIVETS = [[96, 48], [108, 86], [100, 176], [86, 226], [62, 270]];

function HalfMask({ plate, edge }) {
  return (
    <>
      <path fill={plate} d="M0 0 62 8 110 42 122 118 108 204 80 268 40 310 0 322z" />
      {/* Brow */}
      <path fill={edge} d="M0 62 28 92 112 74 116 98 30 116 0 104z" />
      {/* Cheek seam */}
      <path fill="none" stroke="#0a0d0c" strokeWidth="3" d="M92 148 72 196 80 268M72 196 0 214" />
      <path fill="none" stroke="#fff" strokeOpacity=".16" strokeWidth="1.5" d="M95 149 75 197 83 267" />
      <path fill="#060807" d="M24 122 100 106 98 130 84 146 34 148z" />
      {/* Nose ridge */}
      <path fill={edge} d="M0 100 11 116 20 188 0 206z" />
      {BREATHS.map((x, i) => (
        <path key={x} fill="#060807" d={`M${x - 4} ${232 - i * 2}h8v${44 - i * 11}l-4 6-4-6z`} />
      ))}
      {RIVETS.map(([x, y]) => (
        <g key={y}>
          <circle cx={x} cy={y} r="4.6" fill="#0c100f" />
          <circle cx={x - 0.8} cy={y - 1} r="3" fill="#a9b3ae" />
        </g>
      ))}
    </>
  );
}

const Eye = () => <path className="doom-eye" d="M38 127 92 115 90 127 80 138 42 140z" />;
const Mirrored = ({ children }) => <g transform="scale(-1 1)">{children}</g>;

function Metal({ id }) {
  return (
    <>
      <linearGradient id={`${id}plate`} x1="0" y1="0" x2="1" y2="1">
        <stop offset="0" stopColor="#a7b0ab" />
        <stop offset=".45" stopColor="#66706b" />
        <stop offset="1" stopColor="#2c3431" />
      </linearGradient>
      <linearGradient id={`${id}shade`} x1="0" y1="0" x2="1" y2="1">
        <stop offset="0" stopColor="#7d8782" />
        <stop offset="1" stopColor="#1f2624" />
      </linearGradient>
      <linearGradient id={`${id}edge`} x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stopColor="#ccd3cf" />
        <stop offset="1" stopColor="#5b6560" />
      </linearGradient>
      <linearGradient id={`${id}cloak`} x1="0" y1="0" x2="1" y2="1">
        <stop offset="0" stopColor="#3b5a47" />
        <stop offset=".5" stopColor="#1f3529" />
        <stop offset="1" stopColor="#0b1510" />
      </linearGradient>
      <radialGradient id={`${id}gold`} cx=".35" cy=".3">
        <stop offset="0" stopColor="#f3dca0" />
        <stop offset=".5" stopColor="#b48a45" />
        <stop offset="1" stopColor="#4a3515" />
      </radialGradient>
    </>
  );
}

/** Rivets and seams turn to mud at icon size, so the mark keeps only the big shapes. */
const SmallMask = ({ plate }) => (
  <>
    <path fill={plate} d="M0-4 62 4 108 40 118 118 104 206 78 270 40 312 0 324z" />
    <path fill="#060807" d="M20 96 106 76 100 142 80 160 28 162zM12 226h18v52l-9 12-9-12zM46 222h18v38l-9 12-9-12z" />
    <path className="doom-eye" d="M34 120 98 100 93 132 80 146 40 148z" />
  </>
);

/** Sidebar mark: the mask under its hood. */
export function DoomMark({ size = 30 }) {
  const id = useId();
  const ref = (name) => `url(#${id}${name})`;
  const hood = 'M0-92C74-84 142-20 158 90 168 180 156 262 176 350H0z';
  return (
    <svg className="mark" width={size} height={size} viewBox="-182 -100 364 440" aria-hidden="true">
      <defs>
        <Metal id={id} />
      </defs>
      <path fill={ref('cloak')} d={hood} />
      <Mirrored>
        <path fill={ref('cloak')} d={hood} />
      </Mirrored>
      <path fill="#040605" d="M0-52C62-44 112 10 124 96 132 180 122 262 134 350H-134C-122 262-132 180-124 96-112 10-62-44 0-52z" />
      <Mirrored>
        <SmallMask plate="#c3cbc6" />
      </Mirrored>
      <SmallMask plate="#828d87" />
    </svg>
  );
}

const FORTRESS =
  'M0 1000V640h46v-60l22-70 22 70v60h40V470h-10v-26h22v-60l34-128 34 128v60h22v26h-10v120h56v-50l18-56 18 56v50h40V520h-8v-22h18v-44l26-92 26 92v44h18v22h-8v150h70v-40l20-64 20 64v40h50v350z';

function Cloak({ id }) {
  const ref = (name) => `url(#${id}${name})`;
  return (
    <>
      <path fill={ref('cloak')} d="M0-150C92-138 176-54 196 78 208 176 194 250 232 322 330 372 520 420 600 800H0z" />
      <path fill="none" stroke="#050a07" strokeWidth="7" strokeOpacity=".5" d="M190 330C230 470 250 620 262 800M270 366C350 500 392 640 410 800M350 410C450 520 500 660 520 800" />
      <path fill="none" stroke="#86a893" strokeWidth="2" strokeOpacity=".28" d="M0-149C92-137 175-54 195 78 207 176 193 250 231 322M197 330C237 470 257 620 269 800M277 366C357 500 399 640 417 800" />
      {/* Inside of the hood, then the tunic */}
      <path fill="#040605" d="M0-96C70-88 138-22 150 84 160 180 142 262 170 352L0 470z" />
      <path fill="#101a14" d="M0 340 150 330 176 372 120 800H0z" />
      <path fill="none" stroke="#b48a45" strokeOpacity=".75" strokeWidth="4" d="M0 446C60 440 120 416 172 372" />
      <circle cx="178" cy="362" r="34" fill={ref('gold')} />
      <circle cx="178" cy="362" r="22" fill="none" stroke="#3c2a10" strokeWidth="3" />
      <path fill="#3c2a10" d="m178 346 5 11 11 5-11 5-5 11-5-11-11-5 11-5z" />
    </>
  );
}

const SLAM = { duration: 0.6, ease: [0.7, 0, 0.2, 1], delay: 0.25 };

/** The mask is forged shut in front of the fortress, then its eyes open. */
export function DoomSplash() {
  const id = useId();
  const ref = (name) => `url(#${id}${name})`;
  return (
    <motion.div
      className="splash doom-splash"
      role="status"
      aria-label="Loading CozyPixels"
      exit={{ opacity: 0, scale: 1.06 }}
      transition={{ duration: 0.55, ease: [0.4, 0, 0.2, 1] }}
    >
      <svg viewBox="0 0 1600 1000" preserveAspectRatio="xMidYMax slice" aria-hidden="true">
        <defs>
          <Metal id={id} />
          <radialGradient id={`${id}storm`} cx=".5" cy=".36" r=".62">
            <stop offset="0" stopColor="#b9c4b8" />
            <stop offset=".3" stopColor="#66756c" />
            <stop offset=".68" stopColor="#212a27" />
            <stop offset="1" stopColor="#090c0b" />
          </radialGradient>
          <linearGradient id={`${id}ground`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#060807" stopOpacity="0" />
            <stop offset="1" stopColor="#060807" />
          </linearGradient>
        </defs>
        <rect width="1600" height="1000" fill={ref('storm')} />
        <g fill="#2b3632" className="doom-far">
          <path transform="translate(330 170) scale(.8)" d={FORTRESS} />
          <path transform="translate(1270 170) scale(-.8 .8)" d={FORTRESS} />
        </g>
        <g fill="#121816">
          <path transform="translate(-60 60)" d={FORTRESS} />
          <path transform="translate(1660 60) scale(-1 1)" d={FORTRESS} />
        </g>
        <g transform="translate(800 300)">
          <Cloak id={id} />
          <Mirrored>
            <Cloak id={id} />
          </Mirrored>
          <Mirrored>
            <motion.g initial={{ x: 120, opacity: 0 }} animate={{ x: 0, opacity: 1 }} transition={SLAM}>
              <HalfMask plate={ref('plate')} edge={ref('edge')} />
            </motion.g>
            <Eye />
          </Mirrored>
          <motion.g initial={{ x: 120, opacity: 0 }} animate={{ x: 0, opacity: 1 }} transition={SLAM}>
            <HalfMask plate={ref('shade')} edge={ref('edge')} />
          </motion.g>
          <Eye />
        </g>
        <rect y="620" width="1600" height="380" fill={ref('ground')} />
      </svg>
      <div className="splash__title">
        CozyPixels
        <span className="pixels" aria-hidden="true">
          <i />
          <i />
          <i />
        </span>
      </div>
    </motion.div>
  );
}

const lancet = (x, width, top) => {
  const at = (part) => x + width * part;
  return `M${x} 378V${top + 130}C${x} ${top + 76} ${at(0.28)} ${top + 34} ${at(0.5)} ${top}C${at(0.72)} ${top + 34} ${at(1)} ${top + 76} ${at(1)} ${top + 130}V378z`;
};
const WINDOWS = [lancet(40, 250, 70), lancet(322, 356, 20), lancet(710, 250, 70)].join('');

/** Stone tracery laid over the daily pick, so it is seen through three cathedral windows. */
export function DoomWindows() {
  return (
    <svg className="doom-windows" viewBox="0 0 1000 400" preserveAspectRatio="none" aria-hidden="true">
      <path className="doom-windows__wall" fillRule="evenodd" d={`M-2-2H1002V402H-2z${WINDOWS}`} />
      <path className="doom-windows__edge" d={WINDOWS} />
      <path className="doom-windows__bars" d="M165 72V378M835 72V378M40 238H290M710 238H960" />
    </svg>
  );
}
