import { useState } from 'react';
import { LuPause, LuPlay } from 'react-icons/lu';
import { originals } from '../lib/site.js';
import { Focus } from './Focus.jsx';
import { useInView } from './useInView.js';

const scenes = originals.filter((w) => w.id !== 'cozy-pixel-town');
const FIRST = scenes.findIndex((w) => w.id === 'cozy-aurora');
const NOTES = {
  'cozy-aurora': 'The lights sway over a lake, and lean toward your cursor.',
  'cozy-contours': 'A map that redraws itself. Your cursor raises a hill.',
  'cozy-fireflies': 'Hold still and they come closer.',
  'cozy-hearth': 'Every flame is worked out as you watch. Nothing repeats.',
  'cozy-lagoon': 'Move across the water and the fish scatter.',
  'cozy-nebula': 'Slow clouds of gas with stars at three depths.',
  'cozy-ocean': 'Set how high the sun sits, and how rough the sea is.',
  'cozy-rain': 'Drops run, join and clear the glass so the street shows through.',
  'cozy-silk': 'Three colors of your choice, folding into each other.',
  'cozy-snowfall': 'Someone is home, and the stove is lit.',
  'cozy-synthwave': 'A road that never arrives.',
};

export default function LiveStage() {
  const [index, setIndex] = useState(FIRST);
  const [ready, setReady] = useState(null);
  const [paused, setPaused] = useState(false);
  const [focus, setFocus] = useState(false);
  const [view, inView] = useInView();
  const scene = scenes[index];

  return (
    <section className="stage" id="live" ref={view}>
      <img className="stage__scene" src={`/live/${scene.id}.webp`} alt="" />
      {inView && !paused && !focus && (
        <iframe key={scene.id} className="stage__scene" data-ready={ready === scene.id || undefined} src={`/live/${scene.id}.html`} title={`${scene.title}, a live wallpaper`} tabIndex={-1} onLoad={() => setReady(scene.id)} />
      )}
      <div className="stage__top">
        <h2>Try them right here</h2>
        <p>These are the actual wallpapers, running in your browser. With a mouse, they follow you.</p>
      </div>
      <div className="stage__bottom">
        <div className="stage__name" aria-live="polite">
          <h3>{scene.title}</h3>
          <p>{NOTES[scene.id]}</p>
          <button className="button button--quiet button--small" onClick={() => setFocus(true)}>
            Focus for 25 minutes
          </button>
          <button className="button button--quiet button--small" onClick={() => setPaused(!paused)}>
            {paused ? <LuPlay size={14} /> : <LuPause size={14} />} {paused ? 'Play' : 'Pause'}
          </button>
        </div>
        <div className="stage__strip" role="group" aria-label="Scenes">
          {scenes.map((w, i) => (
            <button key={w.id} aria-pressed={i === index} onClick={() => setIndex(i)} aria-label={w.title} title={w.title}>
              <img src={`/live/${w.id}.webp`} alt="" loading="lazy" width="480" height="300" />
            </button>
          ))}
        </div>
      </div>
      {focus && <Focus scene={`/live/${scene.id}.html`} title={scene.title} onClose={() => setFocus(false)} />}
    </section>
  );
}
