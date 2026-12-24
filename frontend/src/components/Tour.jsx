import { useState } from 'react';

const STOPS = [
  { id: 'library', title: 'One place for all of them', text: 'Every wallpaper here, plus your own folders of pictures, GIFs and videos. Search, keep favorites, or let it change on a timer.' },
  { id: 'lively', title: 'Live ones, with nothing to set up', text: 'Press a button and it plays behind your icons, on every monitor. It pauses while a game or a film fills the screen.' },
  { id: 'customize', title: 'Make each one yours', text: 'Live wallpapers have their own settings, such as colors, speed and weather. Your desktop follows as you drag.' },
];

export default function Tour() {
  const [at, setAt] = useState(0);
  return (
    <div className="tour">
      <div className="tour__stops" role="tablist" aria-label="What the app does" aria-orientation="vertical">
        {STOPS.map((stop, i) => (
          <button
            key={stop.id}
            id={`tour-${stop.id}`}
            role="tab"
            aria-selected={i === at}
            aria-controls="tour-picture"
            tabIndex={i === at ? 0 : -1}
            onClick={() => setAt(i)}
            onKeyDown={(e) => {
              const by = { ArrowDown: 1, ArrowRight: 1, ArrowUp: -1, ArrowLeft: -1 }[e.key];
              if (!by) return;
              e.preventDefault();
              const next = (i + by + STOPS.length) % STOPS.length;
              setAt(next);
              e.currentTarget.parentElement.children[next].focus();
            }}
          >
            <strong>{stop.title}</strong>
            <span>{stop.text}</span>
          </button>
        ))}
      </div>
      <div className="tour__picture" id="tour-picture" role="tabpanel" aria-labelledby={`tour-${STOPS[at].id}`}>
        {STOPS.map((stop, i) => (
          <img key={stop.id} src={`/shots/${stop.id}.webp`} alt={i === at ? `The CozyPixels app: ${stop.title.toLowerCase()}` : ''} data-shown={i === at || undefined} loading="lazy" width="1600" height="1000" />
        ))}
      </div>
    </div>
  );
}
