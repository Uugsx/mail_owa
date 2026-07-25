import React, { useState } from 'react';
import { Plus, Search, Trash2, Pencil, Settings } from 'lucide-react';
import { AccountMeta } from '../../main/types';
import { useTheme } from './ThemeProvider';
import { useLanguage } from './LanguageProvider';

interface SidebarProps {
  accounts: AccountMeta[];
  activeAccountId: string | null;
  onSelectAccount: (id: string) => void;
  onAddAccount: () => void;
  onEditAccount: (account: AccountMeta) => void;
  onDeleteAccount: (id: string) => void;
  onOpenSettings: () => void;
}

const Sidebar: React.FC<SidebarProps> = ({ accounts, activeAccountId, onSelectAccount, onAddAccount, onEditAccount, onDeleteAccount, onOpenSettings }) => {
  const { isDark } = useTheme();
  const { t, language } = useLanguage();
  const [searchQuery, setSearchQuery] = useState('');
  const [deleteId, setDeleteId] = useState<string | null>(null);
  const filtered = accounts.filter(account => `${account.displayName} ${account.username || ''}`.toLowerCase().includes(searchQuery.toLowerCase()));

  return (
    <aside className={`mac-sidebar ${isDark ? 'mac-dark' : ''}`}>
      <header className="mac-sidebar-header drag-region">
        <div className="mac-sidebar-title-row">
          <h1>{t.accounts}</h1>
          <button className="mac-icon-button no-drag" onClick={onAddAccount} title={t.addAccount}><Plus size={16} strokeWidth={2} /></button>
        </div>
        <label className="mac-search no-drag">
          <Search size={13} />
          <input value={searchQuery} onChange={event => setSearchQuery(event.target.value)} placeholder={t.search} />
        </label>
      </header>

      <div className="mac-account-list sidebar-scroll">
        {filtered.length === 0 ? <p className="mac-empty-label">{searchQuery ? t.noMatches : t.noAccounts}</p> : filtered.map(account => {
          const selected = activeAccountId === account.id;
          return (
            <div key={account.id} className={`mac-account-row ${selected ? 'selected' : ''}`} onClick={() => onSelectAccount(account.id)}>
              <span className="mac-account-dot" style={account.color?.startsWith('#') ? { backgroundColor: account.color } : undefined} />
              <div className="mac-account-copy">
                <span className="mac-account-name">{account.displayName}</span>
                {account.username && <span className="mac-account-user">{account.username}</span>}
              </div>
              {Boolean(account.unreadCount) && <span className="mac-count">{account.unreadCount! > 999 ? '999+' : account.unreadCount}</span>}
              <div className="mac-row-actions">
                <button onClick={event => { event.stopPropagation(); onEditAccount(account); }} title={t.editAccount}><Pencil size={13} /></button>
                <button onClick={event => { event.stopPropagation(); setDeleteId(account.id); }} title={t.deleteAccount}><Trash2 size={13} /></button>
              </div>
            </div>
          );
        })}
      </div>

      <footer className="mac-sidebar-footer">
        <button onClick={onOpenSettings}><Settings size={15} /><span>{language === 'ru' ? 'Настройки' : 'Settings'}</span></button>
      </footer>

      {deleteId && <div className="mac-overlay">
        <section className="mac-alert" role="alertdialog">
          <h2>{t.deleteAccountConfirm}</h2>
          <p>{t.deleteAccountMessage}</p>
          <div className="mac-dialog-actions">
            <button className="mac-button" onClick={() => setDeleteId(null)}>{t.cancel}</button>
            <button className="mac-button destructive" onClick={() => { onDeleteAccount(deleteId); setDeleteId(null); }}>{t.delete}</button>
          </div>
        </section>
      </div>}
    </aside>
  );
};

export default Sidebar;
