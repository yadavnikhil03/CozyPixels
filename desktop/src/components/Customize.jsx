import { LuX } from 'react-icons/lu';

function Control({ setting, value, onChange }) {
  const { type, label, options, min, max, step } = setting;
  const common = { 'aria-label': label };
  if (type === 'checkbox') return <button className="switch" role="switch" aria-checked={Boolean(value)} onClick={() => onChange(!value)} {...common} />;
  if (type === 'slider') {
    return <input type="range" min={min} max={max} step={step} value={value} onChange={(e) => onChange(Number(e.target.value))} {...common} />;
  }
  if (type === 'color') return <input type="color" value={String(value).slice(0, 7)} onChange={(e) => onChange(e.target.value)} {...common} />;
  if (type === 'dropdown') {
    return (
      <select className="select" value={options.findIndex((o) => o.value === value)} onChange={(e) => onChange(options[e.target.value].value)} {...common}>
        {options.map((o, i) => (
          <option key={o.label} value={i}>
            {o.label}
          </option>
        ))}
      </select>
    );
  }
  return <input className="text" type="text" value={value} onChange={(e) => onChange(e.target.value)} {...common} />;
}

/** The wallpaper's own settings. Changes show right away, on the desktop too if it is playing there. */
export function Customize({ wallpaper, values, onChange, onReset, onClose }) {
  return (
    <aside className="customize" aria-label="Customize">
      <header>
        <h2>Customize</h2>
        <button className="btn btn--small" onClick={onReset}>
          Reset
        </button>
        <button className="icon-btn" onClick={onClose} aria-label="Close customize">
          <LuX size={16} />
        </button>
      </header>
      <div className="customize__list">
        {wallpaper.settings.map((setting) => (
          <div key={setting.name} className="customize__item" data-type={setting.type}>
            <span>{setting.label}</span>
            <Control setting={setting} value={values[setting.name]} onChange={(value) => onChange({ [setting.name]: value })} />
          </div>
        ))}
      </div>
    </aside>
  );
}
