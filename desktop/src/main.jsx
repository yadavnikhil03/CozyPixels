import React from 'react';
import ReactDOM from 'react-dom/client';
import '@fontsource-variable/instrument-sans';
import '@fontsource-variable/grenze-gotisch';
import './styles/base.css';
import App from './App.jsx';
import ErrorBoundary from './components/ErrorBoundary.jsx';
import { LivePlayer } from './components/LivePlayer.jsx';
import { windowLabel } from './lib/tauri.js';

// The same bundle runs in two windows: the gallery, and the player pinned to the desktop.
const isPlayer = windowLabel() === 'live-wallpaper';

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <ErrorBoundary>{isPlayer ? <LivePlayer /> : <App />}</ErrorBoundary>
  </React.StrictMode>,
);
