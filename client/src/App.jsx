import { useEffect, useState } from 'react';
import { AuthProvider } from './context/AuthContext';
import { AppProvider, useApp } from './context/AppContext';
import Header from './components/Header';
import CommandPalette from './components/CommandPalette';
import GamePlayerModal from './components/GamePlayerModal';
import MusicMiniDock from './components/MusicMiniDock';
import InstallPromptModal from './components/InstallPromptModal';
import Toast from './components/Toast';
import LiveBridge from './components/LiveBridge';
import Aurora from './components/Aurora';
import ThemeEffectOverlay from './components/ThemeEffectOverlay';
import { api } from './lib/api';
import { applyCustomThemePreset, getCommunityClientId, getCommunityUserName, getSavedCustomTheme } from './lib/community';
import { getThemeVariant } from './lib/themes';

import HomeView from './views/HomeView';
import GamesView from './views/GamesView';
import MusicView from './views/MusicView';
import MoviesView from './views/MoviesView';
import AiView from './views/AiView';
import ChatView from './views/ChatView';
import VmsView from './views/VmsView';
import SocialsView from './views/SocialsView';
import CommunityHubView from './views/CommunityHubView';
import SettingsView from './views/SettingsView';
import OwnerPanelView from './views/OwnerPanelView';

function Shell() {
  const { view, navMode, theme, themeVariant, navigate, showToast } = useApp();
  const [customTheme, setCustomTheme] = useState(getSavedCustomTheme);

  // Universal ?join=CODE deep-link router (Watch Party, Music Party, Game Room, Theme, Sync)
  useEffect(() => {
    try {
      const params = new URLSearchParams(window.location.search);
      const joinCode = params.get('join');
      if (!joinCode) return;
      params.delete('join');
      const nextUrl = `${window.location.pathname}${params.toString() ? `?${params.toString()}` : ''}${window.location.hash}`;
      window.history.replaceState(null, '', nextUrl);
      api(`/api/community/join/${encodeURIComponent(joinCode)}?clientId=${encodeURIComponent(getCommunityClientId())}&name=${encodeURIComponent(getCommunityUserName())}`)
        .then(res => {
          if (!res?.ok) return;
          if (res.kind === 'theme' && res.data?.theme) {
            applyCustomThemePreset({ name: res.data.name, ...res.data.theme });
            showToast(`Loaded shared theme "${res.data.name}"!`);
          } else if (res.kind === 'music') {
            navigate('music');
            showToast(`Joined Listening Party ${res.code}`);
          } else if (res.kind === 'watch') {
            navigate('movies');
            showToast(`Found Watch Party ${res.code}`);
          } else if (res.kind === 'game' || res.kind === 'queue' || res.kind === 'sync') {
            navigate('hub');
            showToast(`Opened code ${res.code} in Hub`);
          }
        })
        .catch(() => {});
    } catch {}
  }, [navigate, showToast]);

  useEffect(() => {
    const saved = getSavedCustomTheme();
    if (saved) applyCustomThemePreset(saved);
    const onCt = (e) => setCustomTheme(e.detail || null);
    window.addEventListener('async-custom-theme', onCt);
    return () => window.removeEventListener('async-custom-theme', onCt);
  }, []);

  useEffect(() => {
    const ping = () => {
      const labelMap = {
        home: 'Home',
        games: 'Browsing Games',
        music: 'Listening to Music',
        movies: 'Watching Movies & TV',
        ai: 'Using AI',
        chat: 'Chatting',
        hub: 'In Async Hub',
        vms: 'Using Browser VM',
        settings: 'Settings'
      };
      api('/api/community/presence', {
        method: 'POST',
        body: {
          clientId: getCommunityClientId(),
          name: getCommunityUserName(),
          view,
          activity: labelMap[view] || view
        }
      }).catch(() => {});
    };
    ping();
    const id = setInterval(ping, 20000);
    return () => clearInterval(id);
  }, [view]);

  const isLight = theme === 'light';
  const preset = getThemeVariant(themeVariant);
  const aurora = preset.aurora || {};
  const auroraStops = isLight ? preset.lightStops : preset.darkStops;
  // Smooth full-page gradient for the themed variants (default keeps its plain surface).
  const themeStops = auroraStops && auroraStops.length >= 2 ? auroraStops : null;
  const gradientBg = customTheme?.bgTop && customTheme?.bgBottom
    ? `linear-gradient(155deg, ${customTheme.bgTop} 0%, ${customTheme.bgBottom} 100%)`
    : (preset.id !== 'default' && themeStops
      ? `radial-gradient(135% 105% at 50% 116%, ${themeStops[themeStops.length - 1]} 0%, ${themeStops[themeStops.length - 2]} 26%, ${themeStops[Math.max(themeStops.length - 3, 1)]} 52%, ${themeStops[0]} 100%)`
      : null);

  const renderView = () => {
    switch (view) {
      case 'games': return <GamesView />;
      case 'music': return <MusicView />;
      case 'movies': return <MoviesView />;
      case 'ai': return <AiView />;
      case 'chat': return <ChatView />;
      case 'social':
      case 'hub': return <SocialsView />;
      case 'vms': return <VmsView />;
      case 'settings': return <SettingsView />;
      case 'admin':
      case 'owner': return <OwnerPanelView />;
      case 'home':
      default: return <HomeView />;
    }
  };

  return (
    <>
      <div className="bg-stage" aria-hidden="true">
        {gradientBg && <div className="bg-gradient" style={{ background: gradientBg }} />}
        {preset.showAurora !== false && (
          <Aurora
            colorStops={auroraStops}
            direction={aurora.direction || 'bottom'}
            amplitude={aurora.amplitude ?? 1.0}
            blend={aurora.blend ?? 0.55}
            speed={aurora.speed ?? 0.55}
            height={aurora.height ?? 0.5}
            glow={aurora.glow ?? 0.68}
            layers={aurora.layers ?? 2}
            brightness={isLight ? 0.72 : 0.96}
            opacity={isLight ? 0.42 : 0.92}
            lightMode={isLight}
            mouseInteraction={true}
          />
        )}
        <ThemeEffectOverlay effect={preset.effect || 'snow'} lightMode={isLight} />
      </div>
      <div className={navMode === 'sidebar' ? 'app-shell app-shell--sidebar' : 'app-shell'}>
        <Header />
        <main className="app-main">
          {renderView()}
        </main>
        <CommandPalette />
        <GamePlayerModal />
        <MusicMiniDock />
        <InstallPromptModal />
        <Toast />
        <LiveBridge />
      </div>
    </>
  );
}

export default function App() {
  return (
    <AuthProvider>
      <AppProvider>
        <Shell />
      </AppProvider>
    </AuthProvider>
  );
}
