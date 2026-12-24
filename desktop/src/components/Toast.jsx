import { AnimatePresence, motion } from 'motion/react';
import { LuCheck, LuTriangleAlert } from 'react-icons/lu';
import { PixelLoader } from './Brand.jsx';

const ICONS = {
  success: <LuCheck size={16} />,
  error: <LuTriangleAlert size={16} />,
  busy: <PixelLoader />,
};

export function Toast({ toast }) {
  return (
    <div className="toasts" aria-live="polite">
      <AnimatePresence mode="popLayout">
        {toast && (
          <motion.div
            key={toast.id}
            className={`toast toast--${toast.type}`}
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 8 }}
            transition={{ duration: 0.2 }}
          >
            {ICONS[toast.type]}
            <span>{toast.message}</span>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
