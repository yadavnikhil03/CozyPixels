import { useDeferredValue, useEffect, useMemo, useRef, useState } from 'react';
import { LuDownload, LuSearch, LuTimer, LuX } from 'react-icons/lu';
import { imageUrl, mixed, saveWallpaper, search, thumbUrl, titleOf, withoutDuplicates } from '../lib/wallpapers.js';
import { Focus } from './Focus.jsx';

const PAGE = 29;

function Tile({ wallpaper, onOpen }) {
  const [full, setFull] = useState(false);
  const title = titleOf(wallpaper);
  return (
    <li>
      <button className="tile" onClick={() => onOpen(wallpaper)}>
        <img src={full ? imageUrl(wallpaper) : thumbUrl(wallpaper)} alt={title} loading="lazy" decoding="async" onError={() => setFull(true)} />
        <span>{title}</span>
      </button>
    </li>
  );
}

function Viewer({ wallpaper, onClose, onFocus, onStep }) {
  const dialog = useRef(null);
  const [saving, setSaving] = useState('');
  const title = titleOf(wallpaper);

  useEffect(() => {
    const node = dialog.current;
    node.showModal();
    return () => node.close();
  }, []);

  const save = async () => {
    setSaving('Downloading');
    try {
      await saveWallpaper(wallpaper);
      setSaving('Downloaded');
    } catch (err) {
      console.error(err);
      setSaving("Couldn't download, try again");
    }
  };

  return (
    <dialog
      className="viewer"
      ref={dialog}
      aria-label={title}
      onCancel={onClose}
      onClick={(e) => e.target === dialog.current && onClose()}
      onKeyDown={(e) => {
        if (e.key === 'ArrowRight') onStep(1);
        if (e.key === 'ArrowLeft') onStep(-1);
      }}
    >
      <img key={wallpaper.path} src={imageUrl(wallpaper)} alt={title} />
      <button className="round viewer__close" onClick={onClose} aria-label="Close">
        <LuX size={20} />
      </button>
      <div className="viewer__bar">
        <p>
          <strong>{title}</strong> {wallpaper.category}
        </p>
        <button className="button button--quiet" onClick={onFocus}>
          <LuTimer size={16} /> Focus timer
        </button>
        <button className="button" onClick={save} disabled={saving === 'Downloading'} autoFocus>
          <LuDownload size={16} /> <span aria-live="polite">{saving || 'Download'}</span>
        </button>
      </div>
    </dialog>
  );
}

export default function Collection({ total }) {
  const [wallpapers, setWallpapers] = useState([]);
  const [status, setStatus] = useState('loading');
  const [attempt, setAttempt] = useState(0);
  const [category, setCategory] = useState(null);
  const [query, setQuery] = useState('');
  const [count, setCount] = useState(PAGE);
  const [open, setOpen] = useState(null);
  const [focus, setFocus] = useState(null);
  const wanted = useDeferredValue(query);

  useEffect(() => {
    let mounted = true;
    fetch('/wallpapers.json')
      .then((res) => (res.ok ? res.json() : Promise.reject(new Error(`HTTP ${res.status}`))))
      .then((list) => {
        if (!mounted) return;
        setWallpapers(list);
        setStatus('ready');
        // Search engines link here with ?q=, as declared in the page's structured data.
        const q = new URLSearchParams(location.search).get('q');
        if (q) {
          setQuery(q);
          document.getElementById('collection')?.scrollIntoView();
        }
      })
      .catch((err) => {
        console.error(err);
        if (mounted) setStatus('error');
      });
    return () => {
      mounted = false;
    };
  }, [attempt]);

  const categories = useMemo(() => {
    const counts = new Map();
    for (const w of wallpapers) counts.set(w.category, (counts.get(w.category) ?? 0) + 1);
    return [...counts].sort((a, b) => b[1] - a[1]).map(([name]) => name);
  }, [wallpapers]);

  const found = useMemo(() => {
    const list = category ? wallpapers.filter((w) => w.category === category) : mixed(withoutDuplicates(wallpapers));
    return search(withoutDuplicates(list), wanted);
  }, [wallpapers, category, wanted]);

  const pick = (next) => {
    setCategory(next);
    setCount(PAGE);
  };
  const step = (by) => {
    const next = found[found.indexOf(open) + by];
    if (next) setOpen(next);
  };

  return (
    <section className="wrap collection" id="collection">
      <div className="collection__top">
        <h2>{total} that hold still</h2>
        <label className="search">
          <LuSearch size={18} aria-hidden="true" />
          <input
            type="search"
            placeholder="Mountains, city, anime"
            aria-label="Search wallpapers"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setCount(PAGE);
            }}
          />
        </label>
      </div>
      <div className="chips" role="group" aria-label="Collections">
        {[null, ...categories].map((name) => (
          <button key={name ?? 'all'} aria-pressed={category === name} onClick={() => pick(name)}>
            {name ?? 'A bit of everything'}
          </button>
        ))}
      </div>
      {status === 'error' ? (
        <div className="collection__empty">
          <p>The collection didn't load. Check your connection.</p>
          <button className="button" onClick={() => { setStatus('loading'); setAttempt(attempt + 1); }}>
            Try again
          </button>
        </div>
      ) : status === 'ready' && !found.length ? (
        <div className="collection__empty">
          <p>Nothing matches "{wanted}". Try a color, a place or a theme such as Nord.</p>
          <button className="button button--quiet" onClick={() => { setQuery(''); pick(null); }}>
            Show everything
          </button>
        </div>
      ) : (
        <ul className="tiles" aria-busy={status === 'loading'}>
          {status === 'loading'
            ? Array.from({ length: 12 }, (_, i) => <li key={i} className="tile tile--waiting" />)
            : found.slice(0, count).map((w) => <Tile key={w.path} wallpaper={w} onOpen={setOpen} />)}
        </ul>
      )}
      {found.length > count && (
        <button className="button button--quiet collection__more" onClick={() => setCount(count + PAGE + 7)}>
          Show more
        </button>
      )}
      {open && !focus && <Viewer wallpaper={open} onClose={() => setOpen(null)} onFocus={() => setFocus(open)} onStep={step} />}
      {focus && <Focus image={imageUrl(focus)} title={titleOf(focus)} onClose={() => { setFocus(null); setOpen(null); }} />}
    </section>
  );
}
