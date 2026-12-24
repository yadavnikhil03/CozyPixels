import { useLayoutEffect, useRef } from 'react';
import {
  LuDownload, LuFolder, LuFolderPlus, LuHeart, LuImages, LuClapperboard, LuSettings2, LuSparkles, LuSquare, LuX,
} from 'react-icons/lu';
import { folderName, titleOf } from '../lib/catalog.js';
import { livelyFor } from '../lib/lively.js';
import { Mark } from './Brand.jsx';
import { DoomMark, IronMark, Spider, SpiderMark } from './ThemeMarks.jsx';

const MARKS = { doomsday: DoomMark, spiderman: SpiderMark, ironman: IronMark };

function Item({ icon: Icon, label, count, active, onSelect, onRemove }) {
  return (
    <div className="nav__row">
      <button className="nav__item" aria-current={active ? 'page' : undefined} onClick={onSelect}>
        {Icon && <Icon size={17} />}
        <span className="nav__label">{label}</span>
        <span className="nav__count">{count}</span>
      </button>
      {onRemove && (
        <button className="nav__remove" onClick={onRemove} aria-label={`Remove ${label} from the library`} title="Remove from library">
          <LuX size={14} />
        </button>
      )}
    </div>
  );
}

export function Sidebar({ theme, view, onView, counts, categories, folders, onAddFolder, onRemoveFolder, live, onStopLive, onSettings, updateVersion, onUpdate }) {
  const item = (id, label, icon) => (
    <Item key={id} icon={icon} label={label} count={counts[id] ?? 0} active={view === id} onSelect={() => onView(id)} />
  );
  const ThemeMark = MARKS[theme];
  const nav = useRef(null);
  const marker = useRef(null);
  useLayoutEffect(() => {
    const selected = nav.current.querySelector('[aria-current]');
    if (marker.current && selected) marker.current.style.translate = `0 ${selected.parentElement.offsetTop}px`;
  }, [view, theme, folders, categories]);

  return (
    <aside className="sidebar">
      <div className="brand">
        {ThemeMark ? <ThemeMark /> : <Mark size={30} />}
        <span>CozyPixels</span>
      </div>

      <nav className="nav" aria-label="Library" ref={nav}>
        {ThemeMark && (
          <span className="nav__marker" ref={marker}>
            {theme === 'spiderman' && <Spider />}
          </span>
        )}
        {item('all', 'All wallpapers', LuImages)}
        {item('favorites', 'Favorites', LuHeart)}
        {item('live', 'Live', LuClapperboard)}
        {item('lively', 'Lively community', LuSparkles)}

        <h2 className="nav__heading">On this PC</h2>
        {folders.map((folder) => (
          <Item
            key={folder}
            icon={LuFolder}
            label={folderName(folder)}
            count={counts[`folder:${folder}`] ?? 0}
            active={view === `folder:${folder}`}
            onSelect={() => onView(`folder:${folder}`)}
            onRemove={() => onRemoveFolder(folder)}
          />
        ))}
        <button className="nav__item nav__item--quiet" onClick={onAddFolder}>
          <LuFolderPlus size={17} />
          <span className="nav__label">Add folder</span>
        </button>

        <h2 className="nav__heading">Collections</h2>
        {categories.map((name) => item(`category:${name}`, name))}
      </nav>

      <div className="sidebar__footer">
        {live && (
          <div className="now">
            <span className="now__dot" />
            <span className="now__text">
              <strong>Live wallpaper on</strong>
              <span>{livelyFor(live)?.title ?? titleOf({ name: decodeURIComponent(live.split(/[\\/]/).pop()), category: 'Live' })}</span>
            </span>
            <button className="icon-btn" onClick={onStopLive} aria-label="Stop live wallpaper" title="Stop live wallpaper">
              <LuSquare size={14} fill="currentColor" />
            </button>
          </div>
        )}
        {updateVersion && (
          <button className="update-pill" onClick={onUpdate}>
            <LuDownload size={16} />
            <span>
              <strong>Update ready</strong>
              Version {updateVersion}
            </span>
          </button>
        )}
        <button className="nav__item" onClick={onSettings}>
          <LuSettings2 size={17} />
          <span className="nav__label">Settings</span>
        </button>
      </div>
    </aside>
  );
}
