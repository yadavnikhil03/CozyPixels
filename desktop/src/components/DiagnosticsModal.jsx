import React from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { useFocusTrap } from '../useFocusTrap.js';
import { LuMonitor, LuRefreshCw, LuX } from 'react-icons/lu';

export const DiagnosticsModal = ({ show, data, loading, onClose, onRefresh, onReapply, onCopy }) => {
  const trapRef = useFocusTrap(show, onClose);
  if (!show) return null;

  const badgeStyle = (status) => ({
    display: 'inline-block',
    padding: '2px 8px',
    borderRadius: '999px',
    fontSize: '11px',
    fontWeight: 700,
    letterSpacing: '0.4px',
    background: status === 'PASS' ? 'rgba(46, 160, 67, 0.18)' : 'rgba(248, 81, 73, 0.18)',
    color: status === 'PASS' ? '#3fb950' : '#ff7b72',
  });

  return (
    <AnimatePresence>
      {show && (
        <motion.div
          className="update-backdrop"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={onClose}
          role="dialog"
          aria-modal="true"
          aria-label="Wallpaper Diagnostics"
          ref={trapRef}
          style={{ zIndex: 10000 }}
        >
          <motion.div
            className="update-modal"
            initial={{ opacity: 0, scale: 0.94, y: 24 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.94, y: 24 }}
            transition={{ type: 'spring', damping: 28, stiffness: 340 }}
            onClick={(e) => e.stopPropagation()}
            style={{ maxWidth: '520px', width: '92vw' }}
          >
            <div className="update-frame" style={{ padding: '22px' }}>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '14px' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                  <LuMonitor size={18} />
                  <h2 className="update-available-title" style={{ margin: 0, fontSize: '17px' }}>
                    Wallpaper Diagnostics
                  </h2>
                </div>
                <button
                  onClick={onClose}
                  aria-label="Close diagnostics"
                  style={{ background: 'none', border: 'none', color: 'var(--md-sys-color-on-surface-variant)', cursor: 'pointer', padding: '4px', display: 'flex' }}
                >
                  <LuX size={18} />
                </button>
              </div>

              {data && (
                <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap', marginBottom: '12px', alignItems: 'center' }}>
                  <span style={{ fontSize: '12px', opacity: 0.8 }}>
                    Coverage: <span style={badgeStyle(data.geometry_status)}>{data.geometry_status}</span>
                  </span>
                  <span style={{ fontSize: '12px', opacity: 0.8 }}>
                    Rendering: <span style={badgeStyle(data.rendering_status)}>{data.rendering_status}</span>
                  </span>
                  <span style={{ fontSize: '12px', opacity: 0.8 }}>
                    Playback: <span style={badgeStyle(data.continuous_playback_status)}>{data.continuous_playback_status}</span>
                  </span>
                  {data.is_raised_desktop && (
                    <span style={{ fontSize: '11px', opacity: 0.7 }}>
                      Win11 Raised Desktop ({data.host_window_class || 'Progman'})
                    </span>
                  )}
                  {data.power_state && (
                    <span style={{ fontSize: '11px', opacity: 0.78 }}>
                      Power: {data.power_state.profile} · {data.power_state.ac_connected === false ? `Battery${data.power_state.battery_percent != null ? ` ${data.power_state.battery_percent}%` : ''}` : 'AC'}
                      {data.power_state.fullscreen_active ? ' · Fullscreen' : ''}
                      {data.power_state.effective_paused ? ` · Paused (${data.power_state.pause_reason || 'policy'})` : ''}
                    </span>
                  )}
                </div>
              )}

              <pre
                style={{
                  margin: 0,
                  padding: '12px',
                  borderRadius: '10px',
                  background: 'var(--md-sys-color-surface-container-low)',
                  color: 'var(--md-sys-color-on-surface)',
                  fontFamily: 'ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace',
                  fontSize: '12px',
                  lineHeight: 1.5,
                  overflowX: 'auto',
                  maxHeight: '300px',
                  userSelect: 'text',
                  whiteSpace: 'pre-wrap',
                }}
              >
                {loading && !data ? 'Collecting diagnostics…' : (data?.formatted_report || 'No diagnostics available.')}
              </pre>

              {data?.issues?.length > 0 && (
                <div style={{ marginTop: '10px', fontSize: '12px', color: 'var(--md-sys-color-error)', lineHeight: 1.45 }}>
                  {data.issues.map((issue, idx) => (
                    <div key={idx}>• {issue}</div>
                  ))}
                </div>
              )}

              <div className="update-actions" style={{ justifyContent: 'flex-end', marginTop: '16px', gap: '8px', flexWrap: 'wrap' }}>
                <button className="update-btn update-btn--ghost" onClick={onReapply} disabled={loading}>
                  Re-align
                </button>
                <button className="update-btn update-btn--ghost" onClick={onRefresh} disabled={loading}>
                  <LuRefreshCw size={14} className={loading ? 'spin' : ''} /> Refresh
                </button>
                <button className="update-btn update-btn--primary" onClick={onCopy} disabled={!data?.formatted_report}>
                  Copy Report
                </button>
              </div>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
