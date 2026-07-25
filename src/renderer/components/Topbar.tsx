import React, { useState } from 'react';
import { RefreshCw, ChevronLeft, ChevronRight, Sun, Moon } from 'lucide-react';
import { AccountMeta } from '../../main/types';
import { useTheme } from './ThemeProvider';
import { useLanguage } from './LanguageProvider';

interface TopbarProps { activeAccount?: AccountMeta; onRefresh: () => void; }

const activeWebview = (id?: string) => document.querySelector(id ? `webview[data-account-id="${id}"]` : 'webview') as Electron.WebviewTag | null;

const Topbar: React.FC<TopbarProps> = ({ activeAccount, onRefresh }) => {
  const { toggleTheme, isDark } = useTheme();
  const { t, language, setLanguage } = useLanguage();
  const [refreshing, setRefreshing] = useState(false);
  const navigate = (direction: 'back' | 'forward') => {
    const view = activeWebview(activeAccount?.id);
    if (direction === 'back' && view?.canGoBack()) view.goBack();
    if (direction === 'forward' && view?.canGoForward()) view.goForward();
  };
  const refresh = () => {
    if (!activeAccount || refreshing) return;
    setRefreshing(true); onRefresh(); window.setTimeout(() => setRefreshing(false), 700);
  };

  return <header className={`mac-toolbar drag-region ${isDark ? 'mac-dark' : ''}`}>
    <div className="mac-toolbar-group no-drag">
      <button onClick={() => navigate('back')} disabled={!activeAccount} title={t.back}><ChevronLeft size={16} /></button>
      <button onClick={() => navigate('forward')} disabled={!activeAccount} title={t.forward}><ChevronRight size={16} /></button>
      <button onClick={refresh} disabled={!activeAccount || refreshing} title={t.refresh}><RefreshCw size={14} className={refreshing ? 'animate-spin' : ''} /></button>
    </div>
    <div className="mac-toolbar-title">
      <strong>{activeAccount?.displayName || 'OWA Accounts'}</strong>
      {Boolean(activeAccount?.unreadCount) && <span>{activeAccount?.unreadCount}</span>}
    </div>
    <div className="mac-toolbar-group no-drag">
      <button onClick={toggleTheme} title={isDark ? t.switchToLightMode : t.switchToDarkMode}>{isDark ? <Sun size={14} /> : <Moon size={14} />}</button>
      <button className="mac-language" onClick={() => setLanguage(language === 'ru' ? 'en' : 'ru')}>{language === 'ru' ? 'EN' : 'RU'}</button>
    </div>
  </header>;
};

export default Topbar;
