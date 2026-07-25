import { ipcRenderer, webFrame } from 'electron';
import {
  isYandexUrl,
  YANDEX_ADBLOCK_CSS,
  YANDEX_ADBLOCK_STYLE_ID,
  YANDEX_AD_MARKER_ATTRIBUTE,
  YANDEX_DARK_STYLE_ID,
  YANDEX_DARK_THEME_CSS,
} from '../shared/yandex';

if (typeof window !== 'undefined' && window.self === window.top) {
  runPreload();
}

function runPreload() {
  console.log('🔧 OWA webview preload script initialized');

let isTabActive = false;
let cpuStyleElement: HTMLStyleElement | null = null;
let yandexDarkMode = false;
let yandexUpdateFrame: number | null = null;
let yandexAdObserver: MutationObserver | null = null;
let yandexHtmlThemeObserver: MutationObserver | null = null;
let yandexBodyThemeObserver: MutationObserver | null = null;

const YANDEX_HTML_DARK_CLASSES = [
  'theme_dark',
  'theme-general-darkflow',
  'with-dark-page',
  'with-dark-aside',
  'with-dark-content',
] as const;

const YANDEX_BODY_DARK_CLASSES = [
  'theme_dark',
  'Orb-Theme_orb-dark',
  'Orb-Theme_theme_dark',
  'Theme_root_ps-superdark-transparent',
  'Theme_color_ps-superdark-transparent',
] as const;

const YANDEX_HTML_LIGHT_CLASSES = ['theme-general-default'] as const;
const YANDEX_BODY_LIGHT_CLASSES = [
  'Orb-Theme_orb-light',
  'Orb-Theme_theme_light',
  'Theme_root_ps-light-transparent',
  'Theme_color_ps-light-transparent',
] as const;

const YANDEX_THEME_CLASS_PAIRS = [
  ['Orb-Theme_orb-light', 'Orb-Theme_orb-dark'],
  ['Orb-Theme_theme_light', 'Orb-Theme_theme_dark'],
  ['Theme_root_ps-light', 'Theme_root_ps-superdark'],
  ['Theme_color_ps-light', 'Theme_color_ps-superdark'],
  ['Theme_root_ps-light-transparent', 'Theme_root_ps-superdark-transparent'],
  ['Theme_color_ps-light-transparent', 'Theme_color_ps-superdark-transparent'],
] as const;

function isYandexMailPage(): boolean {
  return isYandexUrl(window.location.href) && /^mail\.yandex\./i.test(window.location.hostname);
}

function setClassGroup(
  element: Element,
  classes: readonly string[],
  enabled: boolean,
): void {
  for (const className of classes) {
    element.classList.toggle(className, enabled);
  }
}

function syncYandexNestedTheme(): void {
  const selector = YANDEX_THEME_CLASS_PAIRS
    .flatMap(([lightClass, darkClass]) => [`.${lightClass}`, `.${darkClass}`])
    .join(',');

  for (const element of Array.from(document.querySelectorAll(selector))) {
    for (const [lightClass, darkClass] of YANDEX_THEME_CLASS_PAIRS) {
      const sourceClass = yandexDarkMode ? lightClass : darkClass;
      const targetClass = yandexDarkMode ? darkClass : lightClass;
      if (element.classList.contains(sourceClass)) {
        element.classList.replace(sourceClass, targetClass);
      }
    }
  }
}

function ensureYandexStyle(id: string, css: string): HTMLStyleElement | null {
  if (!document.documentElement) return null;

  let style = document.getElementById(id) as HTMLStyleElement | null;
  if (!style) {
    style = document.createElement('style');
    style.id = id;
    style.textContent = css;
    (document.head || document.documentElement).appendChild(style);
  } else if (style.textContent !== css) {
    style.textContent = css;
  }
  return style;
}

function markYandexAdContainers(): void {
  if (!isYandexMailPage()) return;

  const currentRightColumn = document.querySelector(
    '[data-testid="page-layout_right-column_container_v1"]',
  );
  currentRightColumn?.setAttribute(YANDEX_AD_MARKER_ATTRIBUTE, 'true');

  const currentHeaderPortal = document.querySelector(
    '#js-mail-layout-content-header-v1 > [class$="-portal"]',
  );
  currentHeaderPortal?.setAttribute(YANDEX_AD_MARKER_ATTRIBUTE, 'true');

  const disableAdsButton = Array.from(document.querySelectorAll('a, button')).find(
    (element) => (element.textContent || '').trim() === 'Отключить рекламу',
  );
  const fallbackRightColumn = disableAdsButton?.closest(
    '[data-testid="page-layout_right-column_container_v1"]',
  );
  fallbackRightColumn?.setAttribute(YANDEX_AD_MARKER_ATTRIBUTE, 'true');
}

function applyYandexTheme(): void {
  if (!isYandexMailPage() || !document.documentElement) return;

  const html = document.documentElement;
  const body = document.body;

  html.classList.add('theme-general');
  setClassGroup(html, YANDEX_HTML_DARK_CLASSES, yandexDarkMode);
  setClassGroup(html, YANDEX_HTML_LIGHT_CLASSES, !yandexDarkMode);

  if (body) {
    body.classList.add('Orb-Theme', 'Theme');
    setClassGroup(body, YANDEX_BODY_DARK_CLASSES, yandexDarkMode);
    setClassGroup(body, YANDEX_BODY_LIGHT_CLASSES, !yandexDarkMode);
  }

  syncYandexNestedTheme();

  if (yandexDarkMode) {
    ensureYandexStyle(YANDEX_DARK_STYLE_ID, YANDEX_DARK_THEME_CSS);
  } else {
    document.getElementById(YANDEX_DARK_STYLE_ID)?.remove();
  }
}

function applyYandexEnhancements(): void {
  if (!isYandexMailPage()) return;
  ensureYandexStyle(YANDEX_ADBLOCK_STYLE_ID, YANDEX_ADBLOCK_CSS);
  markYandexAdContainers();
  applyYandexTheme();
}

function scheduleYandexEnhancements(): void {
  if (!isYandexMailPage() || yandexUpdateFrame !== null) return;
  yandexUpdateFrame = window.requestAnimationFrame(() => {
    yandexUpdateFrame = null;
    applyYandexEnhancements();
  });
}

function observeYandexMail(): void {
  if (!isYandexMailPage() || yandexAdObserver || !document.documentElement) return;

  applyYandexEnhancements();

  yandexAdObserver = new MutationObserver((mutations) => {
    const hasAddedContent = mutations.some(
      (mutation) => mutation.type === 'childList' && mutation.addedNodes.length > 0,
    );
    if (hasAddedContent || !document.getElementById(YANDEX_ADBLOCK_STYLE_ID)) {
      scheduleYandexEnhancements();
    }
  });
  yandexAdObserver.observe(document.documentElement, { childList: true, subtree: true });

  yandexHtmlThemeObserver = new MutationObserver(scheduleYandexEnhancements);
  yandexHtmlThemeObserver.observe(document.documentElement, {
    attributes: true,
    attributeFilter: ['class'],
  });

  if (document.body) {
    yandexBodyThemeObserver = new MutationObserver(scheduleYandexEnhancements);
    yandexBodyThemeObserver.observe(document.body, {
      attributes: true,
      attributeFilter: ['class'],
    });
  }
}

function stopObservingYandexMail(): void {
  yandexAdObserver?.disconnect();
  yandexHtmlThemeObserver?.disconnect();
  yandexBodyThemeObserver?.disconnect();
  yandexAdObserver = null;
  yandexHtmlThemeObserver = null;
  yandexBodyThemeObserver = null;

  if (yandexUpdateFrame !== null) {
    window.cancelAnimationFrame(yandexUpdateFrame);
    yandexUpdateFrame = null;
  }
}

function applyCpuOptimization(active: boolean) {
  try {
    if (!active) {
      if (!cpuStyleElement && document.documentElement) {
        cpuStyleElement = document.createElement('style');
        cpuStyleElement.id = 'owa-cpu-optimization-style';
        cpuStyleElement.textContent = `
          *, *::before, *::after {
            animation: none !important;
            transition: none !important;
            animation-duration: 0s !important;
            transition-duration: 0s !important;
          }
        `;
        document.documentElement.appendChild(cpuStyleElement);
        console.log('💤 CPU optimization stylesheet injected (animations disabled)');
      }
    } else {
      if (cpuStyleElement) {
        cpuStyleElement.remove();
        cpuStyleElement = null;
        console.log('⚡ CPU optimization stylesheet removed (animations enabled)');
      }
    }
  } catch (err) {
    console.warn('Failed to apply CPU optimization style:', err);
  }
}

// Apply initially if document.documentElement is already available
if (typeof document !== 'undefined' && document.documentElement) {
  applyCpuOptimization(isTabActive);
}

// 1. Inject Main World Override Script via webFrame
// This runs in the guest page's main context, bypassing CSP and allowing us to override read-only visibilityState properties.
const mainWorldCode = `
  (function() {
    let isTabActive = false;

    // A. Dynamic Visibility API Override
    try {
      Object.defineProperty(document, 'hidden', {
        get: () => !isTabActive,
        configurable: true
      });
      Object.defineProperty(document, 'visibilityState', {
        get: () => isTabActive ? 'visible' : 'hidden',
        configurable: true
      });
      console.log('✅ Page Visibility API overridden in main world');
    } catch (e) {
      console.warn('❌ Failed to override Page Visibility API in main world:', e);
    }

    // B. WebSocket/EventSource close methods interception
    try {
      const _origWsClose = WebSocket.prototype.close;
      WebSocket.prototype.close = function(code, reason) {
        if (!isTabActive && (code === undefined || code === 1000)) {
          console.log('🔌 Blocked WebSocket.close() while tab is hidden — keeping push alive');
          return;
        }
        return _origWsClose.call(this, code, reason);
      };

      if (typeof EventSource !== 'undefined') {
        const _origEsClose = EventSource.prototype.close;
        EventSource.prototype.close = function() {
          if (!isTabActive) {
            console.log('🔌 Blocked EventSource.close() while tab is hidden — keeping push alive');
            return;
          }
          return _origEsClose.call(this);
        };
      }
      console.log('✅ WebSocket/EventSource close methods intercepted in main world');
    } catch (e) {
      console.warn('❌ Failed to intercept socket close in main world:', e);
    }

    // C. Listen to messages from isolated world to sync isTabActive
    window.addEventListener('message', (event) => {
      if (event.data && event.data.type === 'sync-active-state') {
        const active = event.data.active;
        if (isTabActive !== active) {
          isTabActive = active;
          console.log('👁️ Main world visibility updated:', active ? 'visible' : 'hidden');
          
          if (active) {
            flushRaf();
          }

          // Dispatch visibilitychange event
          const ev = new Event('visibilitychange', { bubbles: true });
          document.dispatchEvent(ev);
        }
      }
    });

    // D. requestAnimationFrame throttling to freeze custom background loops
    let activeRafCallbacks = new Map();
    let nextRafId = 1;
    const _origRaf = window.requestAnimationFrame;
    const _origCancelRaf = window.cancelAnimationFrame;

    window.requestAnimationFrame = function(callback) {
      if (!isTabActive) {
        const fakeId = nextRafId++;
        const timeoutId = setTimeout(() => {
          if (activeRafCallbacks.has(fakeId)) {
            activeRafCallbacks.delete(fakeId);
            try { callback(performance.now()); } catch (e) {}
          }
        }, 2000); // 0.5 FPS in background
        activeRafCallbacks.set(fakeId, { type: 'timeout', id: timeoutId, callback });
        return fakeId;
      }
      return _origRaf.call(window, callback);
    };

    window.cancelAnimationFrame = function(id) {
      if (activeRafCallbacks.has(id)) {
        const entry = activeRafCallbacks.get(id);
        if (entry.type === 'timeout') {
          clearTimeout(entry.id);
        }
        activeRafCallbacks.delete(id);
        return;
      }
      return _origCancelRaf.call(window, id);
    };

    function flushRaf() {
      const callbacks = Array.from(activeRafCallbacks.values());
      activeRafCallbacks.clear();
      callbacks.forEach(entry => {
        if (entry.type === 'timeout') {
          clearTimeout(entry.id);
        }
        try { _origRaf.call(window, entry.callback); } catch (e) {}
      });
    }

  })();
`;

try {
  webFrame.executeJavaScript(mainWorldCode);
  console.log('✅ Main world bridge injected via webFrame');
} catch (err) {
  console.warn('Failed to inject main world bridge:', err);
}

// IPC listener in isolated context that forwards active state changes to the main world
ipcRenderer.on('set-active', (_event, active: boolean) => {
  try {
    isTabActive = active;
    window.postMessage({ type: 'sync-active-state', active }, '*');
    applyCpuOptimization(active);
  } catch (err) {
    console.warn('Failed to send set-active message to main world:', err);
  }
});

ipcRenderer.on('set-yandex-dark-mode', (_event, dark: boolean) => {
  yandexDarkMode = Boolean(dark);
  scheduleYandexEnhancements();
});

// Receive accountId from host renderer and expose it for message posts
try {
  // Synchronously initialize OWA_ACCOUNT_ID from UserAgent or window.name (prevents race conditions and persists across navigations)
  const getAccountId = (): string | null => {
    if (typeof navigator !== 'undefined') {
      const match = navigator.userAgent.match(/OWA-Account-ID\/([a-zA-Z0-9-]+)/);
      if (match) return match[1];
    }
    if (typeof window !== 'undefined' && window.name) {
      return window.name;
    }
    return null;
  };
  
  const parsedId = getAccountId();
  if (parsedId) {
    (window as any).OWA_ACCOUNT_ID = parsedId;
    console.log('✅ Account ID synchronously initialized in preload:', parsedId);
  }

  ipcRenderer.on('set-account-id', (_event, accountId: string) => {
    try {
      (window as any).OWA_ACCOUNT_ID = accountId;
      console.log('✅ Account ID received in preload via IPC:', accountId);
    } catch {}
  });
} catch {}

// Auto-fill password function
function autoFillPassword(): void {
  try {
    // Look for password fields
    const passwordFields = document.querySelectorAll('input[type="password"]');
    
    if (passwordFields.length > 0) {
      console.log('🔑 Found password field, attempting auto-fill');
      
      // Get account info from parent window
      if (typeof window !== 'undefined' && window.parent && window.parent !== window) {
        window.parent.postMessage({
          type: 'webview-message',
          channel: 'get-account-info',
          data: { action: 'get-password' }
        }, '*');
      }
    }
  } catch (error) {
    console.warn('Failed to auto-fill password:', error);
  }
}

// Function to fill password when received
function fillPassword(password: string): void {
  try {
    const passwordFields = document.querySelectorAll('input[type="password"]');
    
    passwordFields.forEach(field => {
      if (field instanceof HTMLInputElement) {
        field.value = password;
        field.dispatchEvent(new Event('input', { bubbles: true }));
        field.dispatchEvent(new Event('change', { bubbles: true }));
        console.log('✅ Password auto-filled successfully');
      }
    });
  } catch (error) {
    console.warn('Failed to fill password:', error);
  }
}

// Listen for password from parent
window.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'password-fill') {
    fillPassword(event.data.password);
  }
});

// Simple unread count detection for OWA
function detectUnreadCount(): void {
  try {
    console.log('🔍 Checking for unread count...');
    let unreadCount = 0;
    let hasValidSource = false;

    // 1. Try checking the tab/document title first (fastest, most generic & 0% CPU impact)
    const title = document.title || '';
    const titleMatch = title.match(/\((\d{1,3})\)/);
    if (titleMatch) {
      const num = parseInt(titleMatch[1], 10);
      if (!isNaN(num) && num >= 0) {
        console.log(`Found count from document title: ${num}`);
        unreadCount = num;
        hasValidSource = true;
      }
    }

  // 2. Prioritized badge selectors — run BEFORE DOM search.
  //    These target ONLY unread-count badges and will never pick up total message counts.
  if (!hasValidSource) {
    const badgeSelectors = [
      '.mail-NestedList-Item-Info-Badge',        // Yandex unread badge
      '[data-testid="unread-count"]',
      '.unread-count',
      '.bsU',                                     // Gmail Inbox unread badge
      '[href="#inbox"] .mail-NestedList-Item-Info-Badge',
      '[data-key="box=inbox"] .mail-NestedList-Item-Info-Badge',
      '[data-title="Входящие"] .mail-NestedList-Item-Info-Badge',
    ];

    for (const selector of badgeSelectors) {
      try {
        const el = document.querySelector(selector) as HTMLElement | null;
        if (!el || el.offsetParent === null) continue;
        const badgeText = (el.textContent || el.getAttribute('aria-label') || '').trim();
        // Skip badges whose text contains total-count keywords (e.g. "216 писем")
        if (/писем|messages|total|всего|letters/i.test(badgeText)) continue;
        const num = parseInt(badgeText.replace(/\D/g, ''), 10);
        if (!isNaN(num) && num >= 0) {
          console.log(`Found count from badge selector "${selector}": ${num}`);
          unreadCount = num;
          hasValidSource = true;
          break;
        }
      } catch {}
    }
  }

  // 3. Strict Inbox-only DOM search — finds the EXACT "Входящие"/"Inbox" folder,
  //    extracts its unread badge, and stops. Never aggregates across subfolders.
  if (!hasValidSource) {
    try {
      const candidates = document.querySelectorAll('[role="treeitem"], span, a, div, li');
      for (let i = 0; i < candidates.length; i++) {
        const el = candidates[i] as HTMLElement;
        if (!el || (el.offsetParent === null && el.clientHeight === 0 && el.clientWidth === 0)) continue;

        const text = (el.textContent || '').trim();
        const aria = el.getAttribute('aria-label') || '';
        const elTitle = el.getAttribute('title') || '';

        // Strict match — text starts with "Входящие"/"Inbox" (handles Yandex "Входящие | 216 писем")
        const isInboxFolder =
          text === 'Входящие' || text === 'Inbox' ||
          text.startsWith('Входящие ') || text.startsWith('Inbox ') ||
          aria === 'Входящие' || aria === 'Inbox' ||
          elTitle === 'Входящие' || elTitle === 'Inbox';

        if (!isInboxFolder) continue;

        console.log('📬 Found Inbox folder:', el.tagName, text || aria);
        let inboxCount: number | null = null;

        // (a) Element's own aria-label with "непрочитанных"/"unread" — most reliable
        const ariaCount = aria.match(/(?:непрочитанных?|unread)[^0-9]*(\d+)/i);
        if (ariaCount) {
          inboxCount = parseInt(ariaCount[1], 10);
        }

        // (b) Check next siblings for a standalone number badge (not "216 писем")
        if (inboxCount === null) {
          let sibling = el.nextElementSibling;
          while (sibling) {
            const sibText = (sibling.textContent || '').trim();
            if (/^\d{1,3}$/.test(sibText) && !/писем|messages|total|всего|letters/i.test(sibText)) {
              // Guard: if next sibling after number says "писем", this is total count — skip
              const afterSib = sibling.nextElementSibling;
              const afterText = afterSib ? (afterSib.textContent || '').trim() : '';
              if (!/писем|messages|total|всего|letters/i.test(afterText)) {
                inboxCount = parseInt(sibText, 10);
              }
              break;
            }
            sibling = sibling.nextElementSibling;
          }
        }

        // (c) Check parent row children for a number badge
        if (inboxCount === null) {
          const parent = el.parentElement;
          if (parent) {
            const parentAria = parent.getAttribute('aria-label') || '';
            const parentAriaCount = parentAria.match(/(?:непрочитанных?|unread)[^0-9]*(\d+)/i);
            if (parentAriaCount) {
              inboxCount = parseInt(parentAriaCount[1], 10);
            } else {
              const siblings = Array.from(parent.children);
              for (let j = 0; j < siblings.length; j++) {
                const child = siblings[j];
                if (child === el || child.contains(el)) continue;
                const childText = (child.textContent || '').trim();
                if (/^\d{1,3}$/.test(childText) && !/писем|messages|total|всего|letters/i.test(childText)) {
                  // Guard: if next child says "писем", this is total count — skip
                  const nextChild = siblings[j + 1];
                  const nextText = nextChild ? (nextChild.textContent || '').trim() : '';
                  if (!/писем|messages|total|всего|letters/i.test(nextText)) {
                    inboxCount = parseInt(childText, 10);
                  }
                  break;
                }
              }
            }
          }
        }

        if (inboxCount !== null) {
          unreadCount = Math.max(0, inboxCount);
        } else {
          unreadCount = 0;
        }
        hasValidSource = true;
        break; // Stop after first Inbox match — never scan other folders
      }
    } catch (e) {
      console.warn('DOM unread search failed:', e);
    }
  }

  // 4. Last-resort fallback — generic selectors with total-count guard
  if (!hasValidSource) {
    const genericSelectors = [
      '[href="#inbox"] .badge',
      '[data-key="box=inbox"] .badge',
    ];

    for (const selector of genericSelectors) {
      try {
        const el = document.querySelector(selector) as HTMLElement | null;
        if (!el || el.offsetParent === null) continue;
        const raw = (el.textContent || el.getAttribute('aria-label') || '').trim();
        if (/писем|messages|total|всего|letters/i.test(raw)) continue;
        const num = parseInt(raw.replace(/\D/g, ''), 10);
        if (!isNaN(num) && num >= 0) {
          unreadCount = num;
          hasValidSource = true;
          break;
        }
      } catch {}
    }
  }

    if (!hasValidSource) {
      console.log('⚠️ Skipping unread count update: Inbox element not found and title did not have a count');
      return;
    }

    console.log(`📤 Final unread count (Inbox only): ${unreadCount}`);
    
    const accountId = (window as any).OWA_ACCOUNT_ID || (typeof window !== 'undefined' && window.name);
    try {
      if (accountId) {
        ipcRenderer.send('webview:unread-count', accountId, unreadCount);
      }
    } catch {}
  } catch (error) {
    console.warn('Failed to detect unread count:', error);
  }
}

let hasRequestedCredentials = false;
let savedCredentials: { username?: string, password?: string } | null = null;
let hasSubmittedUsername = false;
let hasSubmittedPassword = false;
let fillIntervalId: any = null;

// Helper to submit via selector lists or text matching
function attemptSubmit(type: 'username' | 'password'): boolean {
  const submitButtons = [
    '#passp\\:sign-in', 
    '#identifierNext', 
    '#passwordNext',
    '#signinbutton',
    '.signinbutton',
    '.signinButton',
    '#submitButton',
    '.submitButton',
    'button[data-test-id="next-button"]',
    'button[data-test-id="submit-button"]',
    'button[type="submit"]',
    'input[type="submit"]',
    '.passp-sign-in-button',
    '.login-btn',
    '#login-btn'
  ];
  
  // Try specific selectors first
  for (const selector of submitButtons) {
    const btn = document.querySelector(selector) as HTMLElement;
    if (btn && btn.offsetParent !== null) {
      btn.click();
      console.log(`✅ Auto-submitted ${type} step via selector: ${selector}`);
      return true;
    }
  }
  
  // Fallback: search for buttons or spans by common text labels
  const allBtns = document.querySelectorAll('button, [role="button"], input[type="button"], span');
  for (let i = 0; i < allBtns.length; i++) {
    const btn = allBtns[i] as HTMLElement;
    const text = (btn.textContent || '').trim().toLowerCase();
    const val = (btn as any).value ? String((btn as any).value).toLowerCase() : '';
    if (text === 'войти' || text === 'далее' || text === 'sign in' || text === 'log in' || text === 'next' || text === 'submit' ||
        val === 'войти' || val === 'далее' || val === 'sign in' || val === 'log in' || val === 'next') {
      if (btn.offsetParent !== null) {
        btn.click();
        console.log(`✅ Auto-submitted ${type} step via text match: ${text || val}`);
        return true;
      }
    }
  }
  return false;
}

// Enhanced password auto-fill for CAS, Yandex, Google, Mail.ru and Outlook login pages
function enhancedPasswordFill(): void {
  try {
    const isLoginPage = 
      (window.location.href.includes('cas.smartds.ru') ||
       window.location.href.includes('/cas/') ||
       window.location.href.includes('login') ||
       window.location.href.includes('auth') ||
       window.location.href.includes('signin') ||
       window.location.href.includes('passport') ||
       window.location.href.includes('accounts.google')) &&
      !window.location.href.includes('/mail/') &&
      !window.location.href.includes('mail.yandex.ru/lite') &&
      !window.location.href.includes('/u/0/') &&
      !window.location.href.includes('mail.google.com/mail');

    if (isLoginPage) {
      // 1. Request credentials once from host
      if (!hasRequestedCredentials) {
        hasRequestedCredentials = true;
        try {
          ipcRenderer.sendToHost('get-account-info');
        } catch {}
      }

      // 2. Periodic check for input fields or account choosers (since SPAs render dynamically)
      if (fillIntervalId) clearInterval(fillIntervalId);
      fillIntervalId = setInterval(() => {
        // Check for login errors to prevent infinite submission loops
        const currentBodyText = document.body ? document.body.textContent || '' : '';
        const hasLoginError = 
          currentBodyText.includes('Введено неправильное имя') ||
          currentBodyText.includes('неправильный пароль') ||
          currentBodyText.includes('неверный пароль') ||
          currentBodyText.includes('неверные данные') ||
          currentBodyText.includes('Incorrect username or password') ||
          currentBodyText.includes('The username or password you entered is incorrect') ||
          document.querySelector('#lnkLgErr') !== null ||
          document.querySelector('#signInError') !== null ||
          document.querySelector('.signInError') !== null ||
          document.querySelector('.error-message') !== null ||
          document.querySelector('[role="alert"]') !== null;

        if (!savedCredentials) return; // Wait until credentials are received

        const { password, username } = savedCredentials;
        const usernameLocal = username ? username.split('@')[0].toLowerCase() : '';

        let didChangeVal = false;

        // 0. Click account chooser item if visible
        const pageText = document.body.textContent || '';
        const isChooserPage = pageText.includes('Выберите аккаунт') || pageText.includes('Войти в другой аккаунт') || document.querySelector('.passp-account-list, [data-t="accounts-list"]');
        if (isChooserPage && usernameLocal) {
          const elements = Array.from(document.querySelectorAll('span, div, a, button, p'));
          for (const el of elements) {
            const text = (el.textContent || '').trim().toLowerCase();
            if (text === usernameLocal || text === `${usernameLocal}@yandex.ru` || text === `${usernameLocal}@yandex.com` || text === `${usernameLocal}@gmail.com`) {
              // Found the exact text element! Now find its closest clickable card/button or click it directly
              const clickable = el.closest('a, button, [role="button"], .passp-account-item, [class*="account-item"], [data-t="account-item"]') || el;
              if (clickable instanceof HTMLElement && clickable.offsetParent !== null) {
                if ((clickable as any).__hasBeenClicked) continue;
                (clickable as any).__hasBeenClicked = true;

                (clickable as HTMLElement).click();
                console.log('✅ Clicked account chooser via exact text match:', usernameLocal);
                if (fillIntervalId) {
                  clearInterval(fillIntervalId);
                  fillIntervalId = null;
                }
                return;
              }
            }
          }
        }

        // 1. Fill username
        if (username) {
          const usernameFields = document.querySelectorAll('input[type="email"], input[name*="user"], input[name*="login"], input[placeholder*="login"], input[id*="login"], #passp-field-login, #identifierId');
          usernameFields.forEach(field => {
            if (field instanceof HTMLInputElement && field.offsetParent !== null) { // visible
              const currentVal = field.value || '';
              // If the field is empty or contains an incorrect/old username, overwrite it
              if (!currentVal || (currentVal.toLowerCase() !== username.toLowerCase() && currentVal.toLowerCase() !== usernameLocal)) {
                // Ignore OTP/verification code fields
                const name = (field.name || '').toLowerCase();
                const id = (field.id || '').toLowerCase();
                const placeholder = (field.getAttribute('placeholder') || '').toLowerCase();
                const autocomplete = (field.getAttribute('autocomplete') || '').toLowerCase();
                
                const isOTP = 
                  name.includes('code') || name.includes('pin') || name.includes('otp') || name.includes('sms') || name.includes('token') || name.includes('confirm') ||
                  id.includes('code') || id.includes('pin') || id.includes('otp') || id.includes('sms') || id.includes('token') || id.includes('confirm') ||
                  placeholder.includes('код') || placeholder.includes('code') || placeholder.includes('pin') || placeholder.includes('confirm') ||
                  autocomplete.includes('one-time-code') ||
                  field.maxLength === 4 || field.maxLength === 6 || field.maxLength === 5 ||
                  field.className.toLowerCase().includes('code') || field.className.toLowerCase().includes('pin');
                  
                if (isOTP) return;

                field.value = username;
                field.dispatchEvent(new Event('input', { bubbles: true }));
                field.dispatchEvent(new Event('change', { bubbles: true }));
                console.log('✅ Username auto-filled:', username);
                didChangeVal = true;
              }
            }
          });
        }

        // 2. Fill password
        if (password) {
          const passwordFields = document.querySelectorAll('input[type="password"]');
          passwordFields.forEach(field => {
            if (field instanceof HTMLInputElement && field.offsetParent !== null) { // visible
              if (!field.value || field.value !== password) {
                field.value = password;
                field.dispatchEvent(new Event('input', { bubbles: true }));
                field.dispatchEvent(new Event('change', { bubbles: true }));
                console.log('✅ Password auto-filled');
                didChangeVal = true;
              }
            }
          });
        }

        // Stop auto-submit if error exists and we didn't just change the values
        if (hasLoginError && !didChangeVal) {
          console.log('⚠️ Login error with current credentials. Stopping auto-submit loop.');
          if (fillIntervalId) {
            clearInterval(fillIntervalId);
            fillIntervalId = null;
          }
          return;
        }

        // 3. Auto-submit username
        if (username) {
          const usernameFields = document.querySelectorAll('input[type="email"], input[name*="user"], input[name*="login"], input[placeholder*="login"], input[id*="login"], #passp-field-login, #identifierId');
          usernameFields.forEach(field => {
            if (field instanceof HTMLInputElement && field.offsetParent !== null) {
              if (field.value && field.value.toLowerCase().includes(usernameLocal)) {
                if (hasSubmittedUsername) return;
                hasSubmittedUsername = true;

                setTimeout(() => {
                  attemptSubmit('username');
                }, 800);
              }
            }
          });
        }

        // 4. Auto-submit password
        if (password) {
          const passwordFields = document.querySelectorAll('input[type="password"]');
          passwordFields.forEach(field => {
            if (field instanceof HTMLInputElement && field.offsetParent !== null) {
              if (field.value) {
                if (hasSubmittedPassword) return;
                hasSubmittedPassword = true;

                setTimeout(() => {
                  attemptSubmit('password');
                }, 800);
              }
            }
          });
        }
      }, 1000);

      // Stop interval after 45 seconds to save CPU
      setTimeout(() => {
        if (fillIntervalId) {
          clearInterval(fillIntervalId);
          fillIntervalId = null;
        }
      }, 45000);
    }
  } catch (error) {
    console.warn('Enhanced password fill failed:', error);
  }
}

ipcRenderer.on('password-fill-enhanced', (_event, data) => {
  savedCredentials = data || {};
  console.log('🔑 Credentials received/updated from host:', savedCredentials?.username);
  
  // If we receive new credentials, reset the submission flags to attempt logging in again
  hasSubmittedUsername = false;
  hasSubmittedPassword = false;
  
  // Clear any existing interval before starting a new one
  if (fillIntervalId) {
    clearInterval(fillIntervalId);
    fillIntervalId = null;
  }
  
  // Restart autofill with new credentials
  enhancedPasswordFill();
});

// Suppress SSL error console messages (they still happen but don't spam the console)
const originalConsoleError = console.error;
console.error = function(...args) {
  // Filter out SSL handshake errors
  const message = args.join(' ');
  if (message.includes('ssl_client_socket_impl.cc') ||
      message.includes('handshake failed') ||
      message.includes('net_error -101')) {
    return; // Suppress SSL errors
  }
  // Pass through all other errors
  originalConsoleError.apply(console, args);
};

// Listen for webview messages from the renderer
window.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'webview-message') {
    // Forward the message to the parent window
    if (typeof window !== 'undefined' && window.parent && window.parent !== window) {
      window.parent.postMessage(event.data, '*');
    }
  }
});

// Set up minimal monitoring
document.addEventListener('DOMContentLoaded', () => {
  console.log('✅ OWA DOM loaded');

  // Apply CPU optimization initially if active is false
  applyCpuOptimization(isTabActive);

  observeYandexMail();

  // Auto-fill password if available
  autoFillPassword();

  // Enhanced password fill for CAS pages
  enhancedPasswordFill();

  // --- Instant title-based unread detection via MutationObserver ---
  // OWA/Gmail/Yandex update the page title to "(N) Outlook" when new mail arrives.
  // Observing <title> is essentially free (fires only on actual changes).
  try {
    const titleEl = document.querySelector('title');
    if (titleEl) {
      const titleObserver = new MutationObserver(() => {
        const title = document.title || '';
        const m = title.match(/\((\d{1,3})\)/);
        if (m) {
          const count = parseInt(m[1], 10);
          if (!isNaN(count) && count >= 0) {
            const accountId = (window as any).OWA_ACCOUNT_ID || (typeof window !== 'undefined' && window.name);
            try { if (accountId) ipcRenderer.send('webview:unread-count', accountId, count); } catch {}
            console.log(`⚡ Title observer detected unread count: ${count}`);
          }
        }
      });
      titleObserver.observe(titleEl, { childList: true, characterData: true, subtree: true });
      console.log('✅ Title MutationObserver installed for instant unread detection');
    }
  } catch (e) {
    console.warn('Failed to install title observer:', e);
  }

  // Fallback DOM-based check every 30s (in case title doesn't reflect unread count)
  setInterval(detectUnreadCount, 30000);

  // Initial check after 5 seconds
  setTimeout(detectUnreadCount, 5000);
});

// Forward keyboard shortcuts Cmd+Q and Cmd+W from webview to main process
const handleKeyEvent = (event: KeyboardEvent) => {
  const isMac = navigator.platform.toUpperCase().indexOf('MAC') >= 0;
  const isCmdOrCtrl = isMac ? event.metaKey : event.ctrlKey;
  
  if (isCmdOrCtrl && event.key.toLowerCase() === 'q') {
    event.preventDefault();
    ipcRenderer.send('app:quit-request');
  }
  
  if (isCmdOrCtrl && event.key.toLowerCase() === 'w') {
    event.preventDefault();
    ipcRenderer.send('app:close-request');
  }
};

// Register on main window
window.addEventListener('keydown', handleKeyEvent);

// Recursively register on OWA iframes (e.g. email content document)
const registerOnIframe = (iframe: HTMLIFrameElement) => {
  try {
    const doc = iframe.contentDocument || iframe.contentWindow?.document;
    if (doc) {
      // Remove first to prevent duplicate listeners
      doc.removeEventListener('keydown', handleKeyEvent);
      doc.addEventListener('keydown', handleKeyEvent);
    }
  } catch (e) {
    // Suppress cross-origin frame access errors if any (unlikely inside same-domain OWA)
  }
};

// Register on newly spawned iframes dynamically when they load (saves CPU compared to polling)
window.addEventListener('load', (event) => {
  if (event.target && (event.target as HTMLElement).tagName === 'IFRAME') {
    registerOnIframe(event.target as HTMLIFrameElement);
  }
}, true);

window.addEventListener('pagehide', stopObservingYandexMail, { once: true });

console.log('✅ Minimal preload script ready');
}
