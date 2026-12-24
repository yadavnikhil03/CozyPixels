import { useEffect, useState, useSyncExternalStore } from 'react';
import { LuMoon, LuSun } from 'react-icons/lu';
import { DOWNLOAD } from '../lib/site.js';
import { Town } from './Town.jsx';
import { wantsStill } from './useInView.js';

const EVENING = 19.4;
const clock = (hour) => {
  const minutes = Math.round((hour % 24) * 60) % 1440;
  return new Date(2026, 0, 1, 0, minutes).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
};
const isDay = (hour) => hour % 24 > 6.4 && hour % 24 < 17.6;

const never = () => () => {};
function systemName() {
  const agent = navigator.userAgent;
  if (/Android|iPhone|iPad/.test(agent)) return null;
  if (/Mac/.test(agent)) return 'macOS';
  return /Linux|X11/.test(agent) ? 'Linux' : 'Windows';
}

export default function Hero({ stills, lives }) {
  // From five in the morning to five the next, so the night is one piece.
  const [hour, setHour] = useState(EVENING);
  const [touched, setTouched] = useState(false);
  const day = isDay(hour);

  useEffect(() => {
    document.documentElement.dataset.sky = day ? 'day' : 'night';
  }, [day]);

  const system = useSyncExternalStore(never, systemName, () => 'Windows');

  return (
    <section className="hero">
      <Town hour={hour} from={typeof window !== 'undefined' && wantsStill() ? EVENING : 17.4} />
      <div className="hero__words">
        <h1>Your desktop is a window. Give it a view.</h1>
        <p>
          {stills} free wallpapers, and {lives} live ones that move, follow your mouse and keep the time.
        </p>
        <div className="hero__actions">
          <a className="button" href={DOWNLOAD}>
            {system ? `Download for ${system}` : 'Get the desktop app'}
          </a>
          <a className="button button--quiet" href="#collection">
            Browse wallpapers
          </a>
        </div>
      </div>
      <div className="dial" style={{ '--at': (hour - 5) / 24 }}>
        <LuSun size={18} aria-hidden="true" />
        <div className="dial__track">
          <output>{touched ? clock(hour) : 'Drag to change the time'}</output>
          <input
            type="range"
            min="5"
            max="29"
            step="0.1"
            value={hour}
            aria-label="Time of day in the town"
            aria-valuetext={clock(hour)}
            onChange={(e) => {
              setHour(Number(e.target.value));
              setTouched(true);
            }}
          />
        </div>
        <LuMoon size={18} aria-hidden="true" />
      </div>
    </section>
  );
}
