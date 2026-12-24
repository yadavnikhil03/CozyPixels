import { motion } from 'motion/react';

/** Sunrise over the pixel hills from the app icon, shown while the catalog loads. */
export function Splash() {
  return (
    <motion.div
      className="splash"
      role="status"
      aria-label="Loading CozyPixels"
      exit={{ opacity: 0, scale: 1.04 }}
      transition={{ duration: 0.5, ease: [0.4, 0, 0.2, 1] }}
    >
      <div className="splash__glow" />
      <div className="splash__sun" />
      <svg className="splash__hills" viewBox="0 0 1600 480" preserveAspectRatio="xMidYMax slice" aria-hidden="true">
        <path
          fill="#48468c"
          d="M0 480V200h80v-40h80v-40h120v40h80v40h80v40h120v40h120v40h240v-40h120v-40h80v-40h80v-40h80v-40h120v40h80v40h80v40h40v240z"
        />
        <path
          fill="#2c2c5e"
          d="M0 480V320h120v-40h160v40h120v40h200v-40h120v-40h80v-40h160v40h120v40h160v40h120v-40h120v-40h120v200z"
        />
        <path fill="#14162b" d="M0 480V400h200v-40h160v40h880v-40h200v40h160v80z" />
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
