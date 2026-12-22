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
import { getThemeVariant } from './lib/themes';

import HomeView from './views/HomeView';
import GamesView from './views/GamesView';
import MusicView from './views/MusicView';
import MoviesView from './views/MoviesView';
import AiView from './views/AiView';
import ChatView from './views/ChatView';
import VmsView from './views/VmsView';
import SettingsView from './views/SettingsView';
import OwnerPanelView from './views/OwnerPanelView';

function Shell() {
  const { view, navMode, theme, themeVariant } = useApp();
  const isLight = theme === 'light';
  const preset = getThemeVariant(themeVariant);
  const aurora = preset.aurora || {};
  const auroraStops = isLight ? preset.lightStops : preset.darkStops;
  // Smooth full-page gradient for the themed variants (default keeps its plain surface).
  const themeStops = auroraStops && auroraStops.length >= 2 ? auroraStops : null;
  const gradientBg = preset.id !== 'default' && themeStops
    ? `radial-gradient(135% 105% at 50% 116%, ${themeStops[themeStops.length - 1]} 0%, ${themeStops[themeStops.length - 2]} 26%, ${themeStops[Math.max(themeStops.length - 3, 1)]} 52%, ${themeStops[0]} 100%)`
    : null;

  const renderView = () => {
    switch (view) {
      case 'games': return <GamesView />;
      case 'music': return <MusicView />;
      case 'movies': return <MoviesView />;
      case 'ai': return <AiView />;
      case 'chat': return <ChatView />;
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
