/*
 * Unveil transition style registry.
 * Pure, GPU-composited visual math returning inline styles for the reveal layer
 * and the optional restrained boundary accent element at progress p in [0, 1].
 */

export function easeCinematic(t) {
  // Smooth cubic-bezier-like ease-in-out with brisk entry and poised landing.
  const c = Math.max(0, Math.min(1, t));
  return c < 0.5
    ? 4 * c * c * c
    : 1 - Math.pow(-2 * c + 2, 3) / 2;
}

export function easeOutQuint(t) {
  const c = Math.max(0, Math.min(1, t));
  return 1 - Math.pow(1 - c, 5);
}

/**
 * Computes reveal layer and boundary edge styles for the given style, direction,
 * and normalized progress `rawProgress` (0..1).
 */
export function computeTransitionFrame(styleId, direction, rawProgress) {
  const p = Math.max(0, Math.min(1, rawProgress));
  const eased = easeCinematic(p);
  const edgeFade = p <= 0.01 || p >= 0.99
    ? 0
    : Math.sin(Math.min(1, p) * Math.PI);

  if (styleId === 'fade') {
    return {
      revealStyle: {
        opacity: eased,
        clipPath: 'none',
        transform: 'translate3d(0, 0, 0)',
      },
      edgeStyle: { opacity: 0 },
      baseStyle: { opacity: 1 },
    };
  }

  if (styleId === 'radial') {
    // 75% radius covers every corner of a 16:9 / 21:9 viewport cleanly (sqrt(50^2+50^2) ≈ 70.71%).
    const radiusPct = easeOutQuint(p) * 76;
    return {
      revealStyle: {
        opacity: 1,
        clipPath: `circle(${radiusPct.toFixed(2)}% at 50% 50%)`,
        transform: 'translate3d(0, 0, 0)',
      },
      edgeStyle: {
        opacity: edgeFade * 0.55,
        width: `${(radiusPct * 2).toFixed(2)}vmax`,
        height: `${(radiusPct * 2).toFixed(2)}vmax`,
        borderRadius: '9999px',
        left: '50%',
        top: '50%',
        right: 'auto',
        bottom: 'auto',
        transform: 'translate(-50%, -50%)',
        background: 'transparent',
        boxShadow: '0 0 0 1px rgba(255,255,255,0.42), 0 0 28px rgba(255,255,255,0.16)',
      },
      baseStyle: { opacity: 1 },
    };
  }

  if (styleId === 'eclipse') {
    const pct = (1 - eased) * 100;
    const bandPos = 100 - pct;
    const isVert = direction === 'ttb' || direction === 'btt';
    let clipPath;
    let edgeStyle;
    let parallax;

    if (direction === 'ltr') {
      clipPath = `inset(0 ${pct.toFixed(2)}% 0 0)`;
      parallax = `translate3d(${((1 - eased) * -2.2).toFixed(2)}%, 0, 0)`;
      edgeStyle = {
        opacity: edgeFade * 0.85,
        top: '-10%',
        bottom: '-10%',
        width: '12%',
        left: `${(bandPos - 6).toFixed(2)}%`,
        background: 'linear-gradient(90deg, rgba(0,0,0,0) 0%, rgba(5,6,10,0.78) 46%, rgba(255,255,255,0.22) 52%, rgba(0,0,0,0) 100%)',
        transform: 'skewX(-4deg)',
      };
    } else if (direction === 'ttb') {
      clipPath = `inset(0 0 ${pct.toFixed(2)}% 0)`;
      parallax = `translate3d(0, ${((1 - eased) * -2.2).toFixed(2)}%, 0)`;
      edgeStyle = {
        opacity: edgeFade * 0.85,
        left: '-10%',
        right: '-10%',
        height: '14%',
        top: `${(bandPos - 7).toFixed(2)}%`,
        background: 'linear-gradient(180deg, rgba(0,0,0,0) 0%, rgba(5,6,10,0.78) 46%, rgba(255,255,255,0.22) 52%, rgba(0,0,0,0) 100%)',
      };
    } else if (direction === 'btt') {
      clipPath = `inset(${pct.toFixed(2)}% 0 0 0)`;
      parallax = `translate3d(0, ${((1 - eased) * 2.2).toFixed(2)}%, 0)`;
      edgeStyle = {
        opacity: edgeFade * 0.85,
        left: '-10%',
        right: '-10%',
        height: '14%',
        top: `${(pct - 7).toFixed(2)}%`,
        background: 'linear-gradient(0deg, rgba(0,0,0,0) 0%, rgba(5,6,10,0.78) 46%, rgba(255,255,255,0.22) 52%, rgba(0,0,0,0) 100%)',
      };
    } else {
      // Default: rtl
      clipPath = `inset(0 0 0 ${pct.toFixed(2)}%)`;
      parallax = `translate3d(${((1 - eased) * 2.2).toFixed(2)}%, 0, 0)`;
      edgeStyle = {
        opacity: edgeFade * 0.85,
        top: '-10%',
        bottom: '-10%',
        width: '12%',
        left: `${(pct - 6).toFixed(2)}%`,
        background: 'linear-gradient(270deg, rgba(0,0,0,0) 0%, rgba(5,6,10,0.78) 46%, rgba(255,255,255,0.22) 52%, rgba(0,0,0,0) 100%)',
        transform: 'skewX(4deg)',
      };
    }

    const baseShift = isVert
      ? `translate3d(0, ${(direction === 'ttb' ? eased * 1.4 : -eased * 1.4).toFixed(2)}%, 0)`
      : `translate3d(${(direction === 'ltr' ? eased * 1.4 : -eased * 1.4).toFixed(2)}%, 0, 0)`;

    return {
      revealStyle: {
        opacity: 1,
        clipPath,
        transform: parallax,
      },
      edgeStyle,
      baseStyle: {
        opacity: 1 - eased * 0.16,
        transform: baseShift,
      },
    };
  }

  // Default: Glide (and liquid's CSS clip-path fallback when WebGL2 renders the organic edge overlay)
  const pct = (1 - eased) * 100;
  let clipPath;
  let transform;
  let edgeStyle;
  let baseTransform;

  if (direction === 'ltr') {
    clipPath = `inset(0 ${pct.toFixed(2)}% 0 0)`;
    transform = `translate3d(${((1 - eased) * -2.0).toFixed(2)}%, 0, 0)`;
    baseTransform = `translate3d(${(eased * 1.2).toFixed(2)}%, 0, 0)`;
    edgeStyle = {
      opacity: edgeFade * 0.8,
      top: 0,
      bottom: 0,
      width: '28px',
      left: `calc(${(100 - pct).toFixed(2)}% - 14px)`,
      background: 'linear-gradient(90deg, rgba(255,255,255,0) 0%, rgba(255,255,255,0.22) 48%, rgba(255,255,255,0.65) 50%, rgba(255,255,255,0.12) 56%, rgba(255,255,255,0) 100%)',
    };
  } else if (direction === 'ttb') {
    clipPath = `inset(0 0 ${pct.toFixed(2)}% 0)`;
    transform = `translate3d(0, ${((1 - eased) * -2.0).toFixed(2)}%, 0)`;
    baseTransform = `translate3d(0, ${(eased * 1.2).toFixed(2)}%, 0)`;
    edgeStyle = {
      opacity: edgeFade * 0.8,
      left: 0,
      right: 0,
      height: '28px',
      top: `calc(${(100 - pct).toFixed(2)}% - 14px)`,
      background: 'linear-gradient(180deg, rgba(255,255,255,0) 0%, rgba(255,255,255,0.22) 48%, rgba(255,255,255,0.65) 50%, rgba(255,255,255,0.12) 56%, rgba(255,255,255,0) 100%)',
    };
  } else if (direction === 'btt') {
    clipPath = `inset(${pct.toFixed(2)}% 0 0 0)`;
    transform = `translate3d(0, ${((1 - eased) * 2.0).toFixed(2)}%, 0)`;
    baseTransform = `translate3d(0, ${(-eased * 1.2).toFixed(2)}%, 0)`;
    edgeStyle = {
      opacity: edgeFade * 0.8,
      left: 0,
      right: 0,
      height: '28px',
      top: `calc(${pct.toFixed(2)}% - 14px)`,
      background: 'linear-gradient(0deg, rgba(255,255,255,0) 0%, rgba(255,255,255,0.22) 48%, rgba(255,255,255,0.65) 50%, rgba(255,255,255,0.12) 56%, rgba(255,255,255,0) 100%)',
    };
  } else {
    // Default: rtl (enters from right edge, reveals right -> left)
    clipPath = `inset(0 0 0 ${pct.toFixed(2)}%)`;
    transform = `translate3d(${((1 - eased) * 2.0).toFixed(2)}%, 0, 0)`;
    baseTransform = `translate3d(${(-eased * 1.2).toFixed(2)}%, 0, 0)`;
    edgeStyle = {
      opacity: edgeFade * 0.8,
      top: 0,
      bottom: 0,
      width: '28px',
      left: `calc(${pct.toFixed(2)}% - 14px)`,
      background: 'linear-gradient(270deg, rgba(255,255,255,0) 0%, rgba(255,255,255,0.22) 48%, rgba(255,255,255,0.65) 50%, rgba(255,255,255,0.12) 56%, rgba(255,255,255,0) 100%)',
    };
  }

  return {
    revealStyle: {
      opacity: 1,
      clipPath,
      transform,
    },
    edgeStyle,
    baseStyle: {
      opacity: 1,
      transform: baseTransform,
    },
  };
}

/**
 * Generates an organic multi-harmonic wave polygon clip-path string for Liquid mode
 * so even without WebGL2 texture upload overhead, Liquid stays ultra-fast and sharp
 * on both static images and live 4K videos (zero video-to-texture copy!).
 */
export function computeLiquidClipPolygon(direction, rawProgress) {
  const p = Math.max(0, Math.min(1, rawProgress));
  const eased = easeCinematic(p);
  const amp = Math.sin(p * Math.PI) * 5.2;
  const steps = 18;
  const phase = p * Math.PI * 3.0;

  const waveOffset = (t) => (
    Math.sin(t * Math.PI * 2.2 + phase) * amp
    + Math.cos(t * Math.PI * 4.7 - phase * 1.3) * (amp * 0.42)
  );

  const pts = [];
  if (direction === 'ltr') {
    const front = eased * 100;
    pts.push('0% 0%');
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      const x = Math.max(0, Math.min(100, front + waveOffset(t)));
      pts.push(`${x.toFixed(2)}% ${(t * 100).toFixed(2)}%`);
    }
    pts.push('0% 100%');
  } else if (direction === 'ttb') {
    const front = eased * 100;
    pts.push('0% 0%');
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      const y = Math.max(0, Math.min(100, front + waveOffset(t)));
      pts.push(`${(t * 100).toFixed(2)}% ${y.toFixed(2)}%`);
    }
    pts.push('100% 0%');
  } else if (direction === 'btt') {
    const front = (1 - eased) * 100;
    pts.push('0% 100%');
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      const y = Math.max(0, Math.min(100, front - waveOffset(t)));
      pts.push(`${(t * 100).toFixed(2)}% ${y.toFixed(2)}%`);
    }
    pts.push('100% 100%');
  } else {
    // rtl
    const front = (1 - eased) * 100;
    pts.push('100% 0%');
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      const x = Math.max(0, Math.min(100, front - waveOffset(t)));
      pts.push(`${x.toFixed(2)}% ${(t * 100).toFixed(2)}%`);
    }
    pts.push('100% 100%');
  }

  return `polygon(${pts.join(', ')})`;
}
