import React, { useEffect, useState } from 'react';
import { AccountMeta } from '../../main/types';
import { AlertCircle, Loader2 } from 'lucide-react';
import { useTheme } from './ThemeProvider';
import { isYandexUrl, YANDEX_ADBLOCK_CSS } from '../../shared/yandex';

// Cache Dark Reader source code (loaded once from main process)
let darkReaderSourceCache: string | null = null;
let darkReaderLoading: Promise<string | null> | null = null;

async function getDarkReaderSource(): Promise<string | null> {
  if (darkReaderSourceCache) return darkReaderSourceCache;
  if (darkReaderLoading) return darkReaderLoading;
  darkReaderLoading = (async () => {
    try {
      const source = await window.electronAPI?.app?.getDarkReaderSource?.();
      if (source) {
        darkReaderSourceCache = source;
        console.log(`📦 Dark Reader source cached (${(source.length / 1024).toFixed(0)} KB)`);
      }
      return source || null;
    } catch (err) {
      console.warn('Failed to get Dark Reader source:', err);
      return null;
    }
  })();
  return darkReaderLoading;
}

const applyDarkThemeToWebview = async (webview: Electron.WebviewTag, dark: boolean, active: boolean) => {
  try {
    const url = webview.getURL();

    if (isYandexUrl(url)) {
      await webview.insertCSS(YANDEX_ADBLOCK_CSS).catch((error) => {
        console.warn('Failed to inject Yandex ad-block stylesheet:', error);
      });
      webview.send?.('set-yandex-dark-mode', dark);
      return;
    }

    if (!isYandexUrl(url)) {
      if (dark && active) {
        const src = await getDarkReaderSource();
        if (!src) return;
        await webview.executeJavaScript(src).catch(() => {});
        await webview.executeJavaScript("if(typeof DarkReader!=='undefined')DarkReader.enable({brightness:100,contrast:90,sepia:10})").catch(() => {});
      } else {
        await webview.executeJavaScript("if(typeof DarkReader!=='undefined')DarkReader.disable()").catch(() => {});
      }
    }
  } catch (e) {
    console.warn('Failed to apply dark theme:', e);
  }
};

interface WebviewPaneProps {
  account: AccountMeta;
  isActive: boolean;
}

const WebviewPane: React.FC<WebviewPaneProps> = ({ account, isActive }) => {
  const { isDark } = useTheme();
  const [webviewEl, setWebviewEl] = useState<Electron.WebviewTag | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [hasError, setHasError] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');
  const [isReady, setIsReady] = useState(false);

  // Generate partition name - isolate each account to its own partition
  const getPartitionName = (account: AccountMeta): string => {
    return `persist:owa-${account.id}`;
  };

  const partitionName = getPartitionName(account);
  const [preloadPath, setPreloadPath] = useState<string | undefined>(undefined);
  const lastAccountIdRef = React.useRef<string | null>(null);

  useEffect(() => {
    // Resolve absolute preload path once
    let mounted = true;
    (async () => {
      try {
        const path = await window.electronAPI?.app?.getWebviewPreloadPath?.();
        if (mounted) setPreloadPath(path);
      } catch {}
    })();
    return () => { mounted = false; };
  }, []);

  useEffect(() => {
    const webview = webviewEl;
    if (!webview) return;

    // Reset state only when the account ID actually changes
    if (lastAccountIdRef.current !== account.id) {
      lastAccountIdRef.current = account.id;
      setIsLoading(true);
      setHasError(false);
      setErrorMessage('');
      setIsReady(false);
    }

    // Event handlers
    const handleDOMReady = () => {
      console.log(`Webview DOM ready for account: ${account.displayName} with partition: ${partitionName}`);
      setIsLoading(false);
      setIsReady(true);
      try {
        // Inform preload about the account id explicitly via IPC in the guest
        webview.send?.('set-account-id', account.id);
        // Send active status immediately
        webview.send?.('set-active', isActive);
      } catch {}

      // Inject dark theme if active
      applyDarkThemeToWebview(webview, isDark, isActive);
      // Yandex ad blocking is independent from the selected application theme.
      if (isYandexUrl(account.loginUrl)) {
        webview.insertCSS(YANDEX_ADBLOCK_CSS).catch((error) => {
          console.warn('Failed to inject Yandex ad-block stylesheet on DOM ready:', error);
        });
        webview.send?.('set-yandex-dark-mode', isDark);
      }
            // Execute initialization script to set OWA-specific flags and pass accountId
      webview.executeJavaScript(`
        try {
          // Set OWA persistent login flags
          if (window.localStorage) {
            window.localStorage.setItem('PrivateComputer', 'true');
            window.localStorage.setItem('IsOptimizedMarker', 'true');
            console.log('✅ OWA localStorage flags set');
          }
          
          // Make accountId available to the page as fallback
          window.OWA_ACCOUNT_ID = ${JSON.stringify(account.id)};
          console.log('✅ Account ID available to page: ' + ${JSON.stringify(account.id)});
        } catch (e) {
          console.warn('OWA initialization script failed:', e);
        }
      `).catch((error) => {
        console.warn('Failed to execute OWA initialization script:', error);
      });
    };

    const handleDidStartLoading = () => {
      setIsLoading(true);
      setHasError(false);
    };

    const handleDidStopLoading = () => {
      setIsLoading(false);
    };

    const handleDidFailLoad = (event: any) => {
      console.error('Webview failed to load:', event);
      
      // Ignore certain errors that are not critical
      if (event.errorCode === -3 || // ERR_ABORTED
          event.errorCode === -102 || // ERR_CONNECTION_REFUSED (often recoverable)
          event.errorCode === -105) { // ERR_NAME_NOT_RESOLVED (temporary DNS issues)
        console.log('Ignoring non-critical error:', event.errorCode);
        return;
      }
      
      setIsLoading(false);
      setHasError(true);
      setErrorMessage(event.errorDescription || `Network error (${event.errorCode}). Please check your connection and try again.`);
    };

    const handleDidNavigate = (event: any) => {
      console.log(`Webview navigated to: ${event.url} for account: ${account.displayName}`);
      if (isYandexUrl(event.url)) {
        webview.insertCSS(YANDEX_ADBLOCK_CSS).catch((error) => {
          console.warn('Failed to inject Yandex ad-block stylesheet after navigation:', error);
        });
      }
    };

    // Fallback: derive unread from window title like "(3) Outlook"
    const handlePageTitleUpdated = (event: any) => {
      try {
        const title: string = event.title || '';
        const match = title.match(/\((\d+)\)/);
        const count = match ? parseInt(match[1], 10) : 0;
        if (!isNaN(count)) {
          if (window.parent) {
            window.parent.postMessage({
              type: 'webview-message',
              channel: 'unread-count',
              data: count,
              accountId: account.id
            }, '*');
          }
        }
      } catch (e) {
        console.warn('Title-based unread parse failed:', e);
      }
    };

    const handleNewWindow = (event: any) => {
      try {
        // Prevent opening new windows and open links in the same webview
        event.preventDefault();

        // If it's a CAS link, open it in the current webview
        if (event.url && (event.url.includes('cas.smartds.ru') || event.url.includes('/cas/'))) {
          console.log('🔗 CAS link detected, opening in current webview:', event.url);
          webview.src = event.url;
        } else {
          // For other links, open in external browser
          window.electronAPI?.app?.openExternal?.(event.url);
        }
      } catch (error) {
        console.error('Error handling new window event:', error);
      }
    };

    // Handle refresh event
    const handleRefresh = (event: CustomEvent) => {
      try {
        if (event.detail === account.id && webview) {
          webview.reload();
        }
      } catch (error) {
        console.error('Failed to refresh webview:', error);
      }
    };

    let ipcHandler: ((event: any) => void) | undefined;
    let consoleHandler: ((event: any) => void) | undefined;

    // Attach event listeners
    try {
      // Bridge unread via ipc-message from preload (sendToHost)
      ipcHandler = (e: any) => {
        try {
          if (e.channel === 'unread-count' && e.args && e.args[0]) {
            const payload = e.args[0] || {};
            const accountId = payload.accountId || account.id;
            const count = payload.count;
            if (window.parent && accountId) {
              window.parent.postMessage({
                type: 'webview-message',
                channel: 'unread-count',
                data: typeof count === 'number' ? count : parseInt(String(count) || '0', 10) || 0,
                accountId
              }, '*');
            }
          } else if (e.channel === 'get-account-info') {
            (async () => {
              try {
                const password = await window.electronAPI?.accounts?.getPassword?.(account.id);
                if (password) {
                  webview.send('password-fill-enhanced', {
                    username: account.username,
                    password
                  });
                }
              } catch {}
            })();
          }
        } catch (err) {
          console.warn('ipc-message bridge failed:', err);
        }
      };
      (webview as any).addEventListener('ipc-message', ipcHandler);

      consoleHandler = (e: any) => {
        console.log(`[Webview ${account.displayName}] Console:`, e.message);
      };
      webview.addEventListener('console-message', consoleHandler);

      webview.addEventListener('dom-ready', handleDOMReady);
      webview.addEventListener('did-start-loading', handleDidStartLoading);
      webview.addEventListener('did-stop-loading', handleDidStopLoading);
      webview.addEventListener('did-fail-load', handleDidFailLoad);
      webview.addEventListener('did-navigate', handleDidNavigate);
      webview.addEventListener('page-title-updated', handlePageTitleUpdated as any);
      webview.addEventListener('new-window', handleNewWindow);
      
      // Add refresh event listener
      window.addEventListener('refresh-webview', handleRefresh as EventListener);
    } catch (error) {
      console.error('Failed to attach event listeners:', error);
    }

    return () => {
      try {
        // Clear polling timer if exists
        if ((webview as any).__pollTimer) {
          clearInterval((webview as any).__pollTimer);
        }

        // Cleanup event listeners
        if (webview) {
          if (consoleHandler) try { webview.removeEventListener('console-message', consoleHandler); } catch {}
          if (ipcHandler) try { (webview as any).removeEventListener('ipc-message', ipcHandler); } catch {}
          webview.removeEventListener('dom-ready', handleDOMReady);
          webview.removeEventListener('did-start-loading', handleDidStartLoading);
          webview.removeEventListener('did-stop-loading', handleDidStopLoading);
          webview.removeEventListener('did-fail-load', handleDidFailLoad);
          webview.removeEventListener('did-navigate', handleDidNavigate);
          webview.removeEventListener('page-title-updated', handlePageTitleUpdated as any);
          webview.removeEventListener('new-window', handleNewWindow);
        }
        
        // Remove refresh event listener
        window.removeEventListener('refresh-webview', handleRefresh as EventListener);
      } catch (error) {
        console.error('Failed to remove event listeners:', error);
      }
    };
  }, [webviewEl, account.id, account.loginUrl, account.username, account.displayName, partitionName, preloadPath, isActive, isDark]);

  // Sync dark theme with the webview when theme or active state changes
  useEffect(() => {
    if (webviewEl && isReady) {
      applyDarkThemeToWebview(webviewEl, isDark, isActive);
      if (isYandexUrl(account.loginUrl)) {
        webviewEl.insertCSS(YANDEX_ADBLOCK_CSS).catch(() => {});
        webviewEl.send?.('set-yandex-dark-mode', isDark);
      }
    }
  }, [webviewEl, isReady, isDark, isActive, account.loginUrl]);

  // Sync active state with the webview guest
  useEffect(() => {
    if (webviewEl) {
      try {
        webviewEl.send('set-active', isActive);
        console.log(`📨 Sent set-active: ${isActive} to account: ${account.displayName}`);
      } catch (err) {
        console.warn('Failed to send set-active to webview:', err);
      }
    }
  }, [webviewEl, isActive, account.displayName]);

  // Sync credentials with the webview when they change
  useEffect(() => {
    if (webviewEl && isReady && account.username) {
      (async () => {
        try {
          const password = await window.electronAPI?.accounts?.getPassword?.(account.id);
          if (password) {
            webviewEl.send('password-fill-enhanced', {
              username: account.username,
              password
            });
          }
        } catch (err) {
          console.warn('Failed to sync credentials to webview:', err);
        }
      })();
    }
  }, [webviewEl, isReady, account.username, account.id, account.displayName]);

  const handleRetry = async () => {
    try {
      if (webviewEl) {
        setHasError(false);
        setErrorMessage('');
        setIsLoading(true);
        // Clear all storage, cookies, and cache for this account partition to resolve redirect loops
        await window.electronAPI?.app?.clearSessionStorage?.(account.id);
        webviewEl.reload();
      }
    } catch (error) {
      console.error('Failed to retry webview load:', error);
    }
  };

  const handleOpenInExternalBrowser = async () => {
    // Open the OWA URL in the default browser
    if (account.loginUrl) {
      try {
        await window.electronAPI?.app?.openExternal?.(account.loginUrl);
        await window.electronAPI?.app?.showNotification?.({
          body: `Opened ${account.displayName} in external browser`,
          accountId: account.id
        });
      } catch (error) {
        console.error('Failed to open external browser:', error);
      }
    }
  };

  if (hasError) {
    return (
      <div className="flex-1 flex items-center justify-center bg-gray-50">
        <div className="text-center max-w-md mx-4">
          <div className="w-16 h-16 bg-red-100 rounded-full flex items-center justify-center mx-auto mb-4">
            <AlertCircle className="w-8 h-8 text-red-600" />
          </div>
          <h2 className="text-xl font-semibold text-gray-800 mb-2">
            Failed to Load
          </h2>
          <p className="text-gray-600 mb-4">
            {errorMessage}
          </p>
          <div className="space-y-2">
            <button
              onClick={handleRetry}
              className="w-full px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors"
            >
              Try Again
            </button>
            <button
              onClick={handleOpenInExternalBrowser}
              className="w-full px-4 py-2 border border-gray-300 rounded-lg hover:bg-gray-50 transition-colors"
            >
              Open in Browser
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (!preloadPath) {
    return (
      <div className="absolute inset-0 bg-white/80 flex items-center justify-center z-10">
        <div className="text-center">
          <Loader2 className="w-8 h-8 animate-spin text-blue-600 mx-auto mb-2" />
          <p className="text-sm text-gray-600">Initializing {account.displayName}...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="w-full h-full flex flex-col">
      {/* Loading overlay */}
      {isLoading && (
        <div className="absolute inset-0 bg-white/80 flex items-center justify-center z-10">
          <div className="text-center">
            <Loader2 className="w-8 h-8 animate-spin text-blue-600 mx-auto mb-2" />
            <p className="text-sm text-gray-600">Loading {account.displayName}...</p>
          </div>
        </div>
      )}

      {/* Webview with proper partition and settings */}
      <webview
        ref={(element) => setWebviewEl(element as unknown as Electron.WebviewTag | null)}
        src={account.loginUrl}
        partition={partitionName}
        preload={preloadPath}
        autosize={false}
        nodeintegration={false}
        style={isActive ? {} : { position: 'absolute', width: '0px', height: '0px', opacity: 0, pointerEvents: 'none', visibility: 'hidden' }}
        webpreferences="contextIsolation=true,sandbox=true,allowRunningInsecureContent=false,backgroundThrottling=true"
        useragent={account.loginUrl.includes('google') || account.loginUrl.includes('gmail')
          ? `Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Safari/605.1.15 OWA-Account-ID/${account.id}`
          : `Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36 OWA-Account-ID/${account.id}`
        }
        className="w-full h-full flex-1"
        data-account-id={account.id} // Add data attribute for easier selection
      />
    </div>
  );
};

export default WebviewPane;
