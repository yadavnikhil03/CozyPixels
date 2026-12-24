import React from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { LuSparkles, LuChevronDown, LuChevronUp, LuPlay } from 'react-icons/lu';
import {
  TRANSITION_SYSTEM_NAME,
  UNVEIL_DIRECTIONS,
  UNVEIL_DURATIONS,
  UNVEIL_PERFORMANCE_MODES,
  UNVEIL_STYLES,
  isDirectionalStyle,
} from '../unveil/unveilConfig.js';
import '../unveil/unveil.css';

export const WallpaperTransitionsSettings = ({
  settings,
  onChange,
  expanded,
  onToggleExpanded,
  onOpenPreview,
}) => {
  const activeStyle = UNVEIL_STYLES.find((s) => s.id === settings.style) || UNVEIL_STYLES[0];
  const showDirection = isDirectionalStyle(settings.style);

  const update = (patch) => onChange({ ...settings, ...patch });

  return (
    <>
      <div
        className="panel-row"
        onClick={onToggleExpanded}
        style={{ cursor: 'pointer' }}
      >
        <div className="panel-icon-wrap" style={{ width: '32px', height: '32px' }}>
          <LuSparkles size={14} />
        </div>
        <div className="panel-text">
          <span className="panel-title" style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
            Wallpaper Transitions
            {expanded
              ? <LuChevronUp size={14} color="var(--md-sys-color-outline)" />
              : <LuChevronDown size={14} color="var(--md-sys-color-outline)" />}
          </span>
          <span className="panel-desc">
            {settings.enabled ? `${TRANSITION_SYSTEM_NAME} · ${activeStyle.label}` : 'Instant swap'}
          </span>
        </div>
        <div
          className={`premium-toggle ${settings.enabled ? 'on' : ''}`}
          onClick={(e) => {
            e.stopPropagation();
            update({ enabled: !settings.enabled });
          }}
          style={{ transform: 'scale(0.85)', transformOrigin: 'right' }}
          role="switch"
          aria-checked={settings.enabled}
          aria-label="Enable wallpaper transitions"
        >
          <div className="premium-toggle__thumb" />
        </div>
      </div>

      <AnimatePresence>
        {expanded && (
          <motion.div
            className="panel-expand unveil-settings"
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
          >
            <div className="unveil-settings__label">Style</div>
            <div className="unveil-settings__grid unveil-settings__grid--styles" role="group" aria-label="Transition style">
              {UNVEIL_STYLES.map((st) => (
                <button
                  key={st.id}
                  type="button"
                  className={`theme-pill ${settings.style === st.id ? 'active' : ''}`}
                  aria-pressed={settings.style === st.id}
                  onClick={() => update({ style: st.id })}
                >
                  {st.label}
                </button>
              ))}
            </div>
            <div className="unveil-settings__desc">{activeStyle.description}</div>

            <div className="unveil-settings__label">Duration</div>
            <div className="unveil-settings__grid" role="group" aria-label="Transition duration">
              {UNVEIL_DURATIONS.map((d) => (
                <button
                  key={d.id}
                  type="button"
                  className={`theme-pill ${settings.duration === d.id ? 'active' : ''}`}
                  aria-pressed={settings.duration === d.id}
                  onClick={() => update({ duration: d.id })}
                  title={`${d.ms} ms`}
                >
                  {d.label}
                </button>
              ))}
            </div>

            {showDirection && (
              <>
                <div className="unveil-settings__label">Direction</div>
                <div className="unveil-settings__grid unveil-settings__grid--dirs" role="group" aria-label="Transition direction">
                  {UNVEIL_DIRECTIONS.map((dir) => (
                    <button
                      key={dir.id}
                      type="button"
                      className={`theme-pill ${settings.direction === dir.id ? 'active' : ''}`}
                      aria-pressed={settings.direction === dir.id}
                      onClick={() => update({ direction: dir.id })}
                    >
                      {dir.label}
                    </button>
                  ))}
                </div>
              </>
            )}

            <div className="unveil-settings__label">Performance Mode</div>
            <select
              className="power-select"
              aria-label="Transition performance mode"
              value={settings.performanceMode}
              onChange={(e) => update({ performanceMode: e.target.value })}
            >
              {UNVEIL_PERFORMANCE_MODES.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.label}
                </option>
              ))}
            </select>

            <button
              type="button"
              className="unveil-settings__preview-btn"
              onClick={onOpenPreview}
            >
              <LuPlay size={13} />
              <span>Preview Transition</span>
            </button>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
};
