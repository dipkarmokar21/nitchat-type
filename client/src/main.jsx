import React from 'react';
import ReactDOM from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import App from './App';
import FriendRoomSession from './components/layout/FriendRoomSession';
import useGameStore from './stores/gameStore';
import './styles/global.css';
import './styles/nitchat-theme.css';

const PROFILE_KEY = 'nitchat_type_player';

function loadPlayerProfile() {
  try {
    const raw = localStorage.getItem(PROFILE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed?.id) return parsed;
    }
  } catch {
    // Storage is optional.
  }
  const profile = {
    id: crypto.randomUUID ? crypto.randomUUID() : `guest_${Date.now()}`,
    username: 'Player_' + Math.random().toString(36).slice(2, 6).toUpperCase(),
    avatarId: 12,
  };
  try {
    localStorage.setItem(PROFILE_KEY, JSON.stringify(profile));
  } catch {
    // Ignore storage quota/privacy mode errors.
  }
  return profile;
}

useGameStore.getState().setAccount(loadPlayerProfile());

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <BrowserRouter>
      <App />
      <FriendRoomSession />
    </BrowserRouter>
  </React.StrictMode>
);
