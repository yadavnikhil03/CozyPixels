import { motion } from 'motion/react';
import { useFocusTrap } from '../hooks/useFocusTrap.js';
import { PixelLoader } from './Brand.jsx';

export function Dialog({ title, onClose, children }) {
  const ref = useFocusTrap(onClose);
  return (
    <motion.div
      className="scrim scrim--center"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.18 }}
      onClick={onClose}
    >
      <motion.div
        ref={ref}
        className="dialog"
        role="dialog"
        aria-modal="true"
        aria-label={title}
        initial={{ y: 12, scale: 0.98 }}
        animate={{ y: 0, scale: 1 }}
        transition={{ duration: 0.22, ease: [0.2, 0, 0, 1] }}
        onClick={(e) => e.stopPropagation()}
      >
        <h2>{title}</h2>
        {children}
      </motion.div>
    </motion.div>
  );
}

export function ConfirmDialog({ title, message, confirmLabel, onConfirm, onCancel }) {
  return (
    <Dialog title={title} onClose={onCancel}>
      <p>{message}</p>
      <div className="dialog__actions">
        <button className="btn" data-autofocus onClick={onCancel}>
          Cancel
        </button>
        <button className="btn btn--danger" onClick={onConfirm}>
          {confirmLabel}
        </button>
      </div>
    </Dialog>
  );
}

/** Release notes are Markdown; show the headings and points without a Markdown library. */
function Notes({ text }) {
  const lines = text
    .split(/\r?\n/)
    .map((line) => line.replace(/\*\*|`/g, '').replace(/\[([^\]]+)\]\([^)]+\)/g, '$1').trim())
    .filter((line) => /^(###|-|\*) /.test(line));
  if (!lines.length) return null;
  return (
    <div className="notes" tabIndex={0} role="region" aria-label="What's new">
      {lines.map((line, i) => (line.startsWith('###') ? <h3 key={i}>{line.slice(4)}</h3> : <p key={i}>{line.slice(2)}</p>))}
    </div>
  );
}

const PROBLEMS = { error: "Couldn't check for updates", failed: "Couldn't install the update" };

export function UpdateDialog({ status, onInstall, onClose }) {
  const { state, version, notes, progress, error } = status;
  if (state === 'available') {
    return (
      <Dialog title={`Version ${version} is available`} onClose={onClose}>
        <Notes text={notes} />
        <p>CozyPixels will restart to finish installing.</p>
        <div className="dialog__actions">
          <button className="btn" onClick={onClose}>
            Later
          </button>
          <button className="btn btn--primary" data-autofocus onClick={onInstall}>
            Install update
          </button>
        </div>
      </Dialog>
    );
  }
  if (state === 'installing') {
    return (
      <Dialog title="Installing update">
        <progress className="progress" value={progress || undefined} aria-label="Download progress" />
        <p>Keep the app open. It restarts by itself.</p>
      </Dialog>
    );
  }
  if (state === 'checking') {
    return (
      <Dialog title="Checking for updates" onClose={onClose}>
        <PixelLoader label="Checking for updates" />
      </Dialog>
    );
  }
  return (
    <Dialog title={PROBLEMS[state] ?? "You're up to date"} onClose={onClose}>
      <p>{PROBLEMS[state] ? error : 'You have the latest version of CozyPixels.'}</p>
      <div className="dialog__actions">
        <button className="btn btn--primary" onClick={onClose}>
          Close
        </button>
      </div>
    </Dialog>
  );
}
