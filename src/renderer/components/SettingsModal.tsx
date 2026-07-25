import React from 'react';
import { X, Check } from 'lucide-react';
import { useTheme, themes } from './ThemeProvider';
import { useLanguage } from './LanguageProvider';

interface SettingsModalProps { onClose: () => void; }

const SettingsModal: React.FC<SettingsModalProps> = ({ onClose }) => {
  const { theme, setTheme, isDark } = useTheme();
  const { language, setLanguage } = useLanguage();
  return <div className="mac-overlay">
    <section className={`mac-sheet ${isDark ? 'mac-dark' : ''}`}>
      <header><h2>{language === 'ru' ? 'Настройки' : 'Settings'}</h2><button onClick={onClose}><X size={15} /></button></header>
      <div className="mac-settings-section">
        <label>{language === 'ru' ? 'Язык' : 'Language'}</label>
        <div className="mac-segmented">
          <button className={language === 'ru' ? 'active' : ''} onClick={() => setLanguage('ru')}>Русский</button>
          <button className={language === 'en' ? 'active' : ''} onClick={() => setLanguage('en')}>English</button>
        </div>
      </div>
      <div className="mac-settings-section vertical">
        <label>{language === 'ru' ? 'Оформление' : 'Appearance'}</label>
        <div className="mac-theme-list">
          {themes.filter(item => ['system', 'classic-light', 'classic-dark'].includes(item.id)).map(item => <button key={item.id} onClick={() => setTheme(item.id)} className={theme.id === item.id ? 'active' : ''}>
            <span className={`mac-theme-swatch ${item.isDark ? 'dark' : ''}`} />
            <span>{language === 'ru' ? item.name : item.nameEn}</span>
            {theme.id === item.id && <Check size={14} />}
          </button>)}
        </div>
      </div>
      <footer><button className="mac-button primary" onClick={onClose}>{language === 'ru' ? 'Готово' : 'Done'}</button></footer>
    </section>
  </div>;
};

export default SettingsModal;
