import React from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { LuSparkles } from 'react-icons/lu';

export const SplashScreen = ({ visible }) => {
  return (
    <AnimatePresence>
      {visible && (
        <motion.div
          className="splash splash--premium"
          initial={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.34, ease: [0.22, 1, 0.36, 1] }}
        >
          <div className="splash__bg splash__bg--clean" aria-hidden="true" />

          <div className="splash__content splash__content--premium">
            <motion.div
              className="splash__emblem"
              initial={{ scale: 0.86, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              transition={{ duration: 0.38, ease: [0.22, 1, 0.36, 1] }}
            >
              <svg className="splash__spinner-svg" viewBox="0 0 88 88" fill="none" aria-hidden="true">
                <circle
                  cx="44"
                  cy="44"
                  r="40"
                  stroke="var(--cp-surface-highest)"
                  strokeWidth="2.5"
                />
                <circle
                  cx="44"
                  cy="44"
                  r="40"
                  stroke="var(--cp-accent)"
                  strokeWidth="2.5"
                  strokeLinecap="round"
                  strokeDasharray="68 184"
                />
              </svg>
              <div className="splash__core">
                <LuSparkles size={26} />
              </div>
            </motion.div>

            <motion.div
              className="splash__brand"
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.08, duration: 0.34, ease: [0.22, 1, 0.36, 1] }}
            >
              <h1 className="splash__title splash__title--premium">CozyPixels</h1>
              <p className="splash__subtitle">Curated Desktop Wallpapers</p>
            </motion.div>

            <div className="splash__bar-track splash__bar-track--premium">
              <div className="splash__bar-fill splash__bar-fill--premium" />
            </div>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
