import { useState } from 'react';
import { LuFileArchive, LuFolderInput, LuPlus, LuSend } from 'react-icons/lu';
import { REACTS } from '../lib/lively.js';
import { Dialog } from './Dialog.jsx';

const SORTS = [
  ['picked', 'Our order'],
  ['name', 'Name'],
  ['author', 'Author'],
  ['small', 'Smallest download'],
];

/** The tools above the community gallery. */
export function CommunityBar({ kinds, filter, onFilter, onAdd, onSubmit }) {
  const set = (change) => onFilter({ ...filter, ...change });
  return (
    <div className="shelf">
      <div className="shelf__kinds" role="group" aria-label="Kind">
        {[null, ...kinds].map((k) => (
          <button key={k ?? 'all'} className="chip" aria-pressed={filter.kind === k} onClick={() => set({ kind: k })}>
            {k ?? 'Everything'}
          </button>
        ))}
      </div>
      <div className="shelf__tools">
        <select className="select" aria-label="Show" value={filter.only} onChange={(e) => set({ only: e.target.value })}>
          <option value="">All wallpapers</option>
          <option value="downloaded">On this PC</option>
          {Object.entries(REACTS).map(([feed, text]) => (
            <option key={feed} value={feed}>
              {text}
            </option>
          ))}
        </select>
        <select className="select" aria-label="Sort by" value={filter.sort} onChange={(e) => set({ sort: e.target.value })}>
          {SORTS.map(([value, text]) => (
            <option key={value} value={value}>
              {text}
            </option>
          ))}
        </select>
        <button className="btn btn--small" onClick={onSubmit} title="Suggest a wallpaper on GitHub">
          <LuSend size={14} /> Submit yours
        </button>
        <button className="btn btn--small btn--primary" onClick={onAdd}>
          <LuPlus size={15} /> Add wallpaper
        </button>
      </div>
    </div>
  );
}

export function AddWallpaperDialog({ onLink, onZip, onLibrary, onClose }) {
  const [link, setLink] = useState('');
  return (
    <Dialog title="Add a live wallpaper" onClose={onClose}>
      <form
        className="add"
        onSubmit={(e) => {
          e.preventDefault();
          if (link.trim()) onLink(link);
        }}
      >
        <label htmlFor="add-link">Link to a GitHub project or .zip file</label>
        <div className="add__row">
          <input id="add-link" className="text" data-autofocus value={link} onChange={(e) => setLink(e.target.value)} placeholder="github.com/author/wallpaper" spellCheck={false} />
          <button className="btn btn--primary" disabled={!link.trim()}>
            Add
          </button>
        </div>
      </form>
      <div className="add__more">
        <button className="btn" onClick={onZip}>
          <LuFileArchive size={15} /> Zip file
        </button>
        <button className="btn" onClick={onLibrary}>
          <LuFolderInput size={15} /> Lively library or folder
        </button>
      </div>
      <p>You can also drop a zip file or folder anywhere on this window. Wallpapers can't reach your files or the internet.</p>
    </Dialog>
  );
}
