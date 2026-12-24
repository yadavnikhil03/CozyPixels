import { useEffect, useRef, useState } from 'react';
import { LuCloudRain, LuCloudOff, LuPause, LuPlay, LuRotateCcw, LuX } from 'react-icons/lu';

const SESSION = 25 * 60;
const shown = (seconds) => `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;

/** Soft rain, made on the spot: brown noise with the harsh top taken off. */
function startRain() {
  const audio = new AudioContext();
  const buffer = audio.createBuffer(1, audio.sampleRate * 6, audio.sampleRate);
  const data = buffer.getChannelData(0);
  let last = 0;
  for (let i = 0; i < data.length; i++) {
    const white = Math.random() * 2 - 1;
    last = (last + 0.03 * white) / 1.03;
    data[i] = last * 2.6 + white * 0.035;
  }
  const source = Object.assign(audio.createBufferSource(), { buffer, loop: true });
  const soft = Object.assign(audio.createBiquadFilter(), { type: 'lowpass' });
  soft.frequency.value = 2400;
  const volume = audio.createGain();
  volume.gain.setValueAtTime(0, audio.currentTime);
  volume.gain.linearRampToValueAtTime(0.35, audio.currentTime + 1.5);
  source.connect(soft).connect(volume).connect(audio.destination);
  source.start();
  return () => audio.close();
}

/** A full-screen timer over a wallpaper, still or live. */
export function Focus({ image, scene, title, onClose }) {
  const dialog = useRef(null);
  const [left, setLeft] = useState(SESSION);
  const [running, setRunning] = useState(true);
  const [rain, setRain] = useState(false);

  useEffect(() => {
    const node = dialog.current;
    node.showModal();
    document.documentElement.requestFullscreen?.().catch(() => {});
    return () => {
      node.close();
      if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
    };
  }, []);

  useEffect(() => {
    if (!running) return undefined;
    // Counted from the clock, because browsers slow timers down in background tabs.
    const end = Date.now() + left * 1000;
    const timer = setInterval(() => {
      const now = Math.max(0, Math.round((end - Date.now()) / 1000));
      setLeft(now);
      if (!now) setRunning(false);
    }, 250);
    return () => clearInterval(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `left` is only the starting point
  }, [running]);

  useEffect(() => (rain ? startRain() : undefined), [rain]);

  return (
    <dialog className="focus" ref={dialog} onCancel={onClose} aria-label={`Focus timer over ${title}`}>
      {scene ? <iframe src={scene} title={title} tabIndex={-1} /> : <img src={image} alt="" />}
      <button className="round focus__close" onClick={onClose} aria-label="Leave focus mode">
        <LuX size={20} />
      </button>
      <div className="focus__timer">
        <time role="timer">{left ? shown(left) : 'Time for a break'}</time>
        <div>
          <button className="round" onClick={() => setRunning(!running)} disabled={!left} aria-label={running ? 'Pause' : 'Start'}>
            {running ? <LuPause size={20} /> : <LuPlay size={20} />}
          </button>
          <button className="round" onClick={() => { setRunning(false); setLeft(SESSION); }} aria-label="Start over">
            <LuRotateCcw size={20} />
          </button>
          <button className="round" onClick={() => setRain(!rain)} aria-pressed={rain} aria-label="Rain sound">
            {rain ? <LuCloudRain size={20} /> : <LuCloudOff size={20} />}
          </button>
        </div>
      </div>
    </dialog>
  );
}
