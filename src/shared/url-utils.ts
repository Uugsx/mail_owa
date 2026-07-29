/**
 * Utility functions for link handling and URL parsing in OWA webviews.
 */

/**
 * Unwraps OWA redir.aspx links to reveal the actual target URL.
 * Example: https://mail.domain.com/owa/redir.aspx?URL=https%3a%2f%2fjira.dpd.ru%2fbrowse%2fCCI-3288
 * -> https://jira.dpd.ru/browse/CCI-3288
 */
export function unwrapOwaRedirUrl(urlStr: string): string {
  if (!urlStr) return urlStr;

  try {
    const parsed = new URL(urlStr);
    const pathname = parsed.pathname.toLowerCase();

    if (pathname.includes('redir.aspx') || pathname.includes('redir')) {
      const target =
        parsed.searchParams.get('URL') ||
        parsed.searchParams.get('url') ||
        parsed.searchParams.get('u');

      if (target) {
        const decoded = decodeURIComponent(target);
        return unwrapOwaRedirUrl(decoded);
      }
    }
  } catch {}

  return urlStr;
}

function getRegisteredDomain(host: string): string {
  const parts = host.split('.');
  if (parts.length >= 2) {
    return parts.slice(-2).join('.');
  }
  return host;
}

function isKnownMailOrIdpHost(host: string): boolean {
  const h = host.toLowerCase();

  // Yandex domains: *.yandex.*, ya.ru, yastatic.net, yamoney.ru, dzen.ru
  if (
    h === 'ya.ru' ||
    h.endsWith('.ya.ru') ||
    h === 'yastatic.net' ||
    h.endsWith('.yastatic.net') ||
    h === 'yamoney.ru' ||
    h.endsWith('.yamoney.ru') ||
    h === 'dzen.ru' ||
    h.endsWith('.dzen.ru') ||
    /(^|\.)yandex\.[a-z]{2,3}(\.[a-z]{2})?$/.test(h)
  ) {
    return true;
  }

  // Google domains: *.google.*, gmail.com, gstatic.com, googleusercontent.com
  if (
    h === 'gmail.com' ||
    h.endsWith('.gmail.com') ||
    h === 'gstatic.com' ||
    h.endsWith('.gstatic.com') ||
    h === 'googleusercontent.com' ||
    h.endsWith('.googleusercontent.com') ||
    /(^|\.)google\.[a-z]{2,3}(\.[a-z]{2})?$/.test(h)
  ) {
    return true;
  }

  // Microsoft domains: *.microsoft.com, *.microsoftonline.com, *.live.com, *.office.com, *.office365.com, *.outlook.com
  if (
    h === 'microsoft.com' ||
    h.endsWith('.microsoft.com') ||
    h === 'microsoftonline.com' ||
    h.endsWith('.microsoftonline.com') ||
    h === 'live.com' ||
    h.endsWith('.live.com') ||
    h === 'office.com' ||
    h.endsWith('.office.com') ||
    h === 'office365.com' ||
    h.endsWith('.office365.com') ||
    h === 'outlook.com' ||
    h.endsWith('.outlook.com')
  ) {
    return true;
  }

  // SmartDS / CAS domains
  if (h === 'smartds.ru' || h.endsWith('.smartds.ru')) {
    return true;
  }

  return false;
}

/**
 * Determines whether a target URL is an external link (should open in system browser)
 * or an internal navigation route (should stay in the webview).
 */
export function isExternalUrl(
  targetUrlStr: string,
  currentUrlStr?: string,
  accountLoginUrlStr?: string
): boolean {
  if (!targetUrlStr) return false;

  try {
    const targetUrl = new URL(targetUrlStr);

    // Mailto links are external
    if (targetUrl.protocol === 'mailto:') {
      return true;
    }

    // Only process http and https protocols
    if (targetUrl.protocol !== 'http:' && targetUrl.protocol !== 'https:') {
      return false;
    }

    const targetHost = targetUrl.hostname.toLowerCase();
    const targetPath = targetUrl.pathname.toLowerCase();

    // Check CAS or SSO authentication paths
    if (targetHost.includes('cas.smartds.ru') || targetPath.startsWith('/cas/')) {
      return false;
    }

    // All known mail provider hosts and SSO IDP domains stay in webview
    if (isKnownMailOrIdpHost(targetHost)) {
      return false;
    }

    // List of subdomain prefixes that are definitely separate external tools (e.g. Jira, Confluence, Gitlab)
    const externalAppPrefixes = ['jira.', 'confluence.', 'gitlab.', 'redmine.', 'bitbucket.', 'wiki.', 'helpdesk.', 'support.', 'crm.'];

    // Check against account login URL if available
    if (accountLoginUrlStr) {
      try {
        const accountUrl = new URL(accountLoginUrlStr);
        const accountHost = accountUrl.hostname.toLowerCase();

        if (targetHost === accountHost) return false;

        const accountDomain = getRegisteredDomain(accountHost);
        const targetDomain = getRegisteredDomain(targetHost);

        if (accountDomain === targetDomain) {
          if (externalAppPrefixes.some(prefix => targetHost.startsWith(prefix))) {
            return true;
          }
          return false;
        }
      } catch {}
    }

    // Check against current webview host
    if (currentUrlStr && currentUrlStr !== 'about:blank' && !currentUrlStr.startsWith('data:')) {
      try {
        const currentUrl = new URL(currentUrlStr);
        const currentHost = currentUrl.hostname.toLowerCase();

        if (targetHost === currentHost) return false;

        const currentDomain = getRegisteredDomain(currentHost);
        const targetDomain = getRegisteredDomain(targetHost);

        if (currentDomain === targetDomain) {
          if (externalAppPrefixes.some(prefix => targetHost.startsWith(prefix))) {
            return true;
          }
          return false;
        }
      } catch {}
    }

    return true;
  } catch {
    return false;
  }
}
