(function () {
  'use strict';

  var STYLE_ID = 'owa-yandex-extension-adblock';
  var AD_MARKER = 'data-owa-yandex-ad';
  var updateFrame = null;
  var observer = null;

  var CSS = [
    '[data-testid="page-layout_right-column_container_v1"]',
    '#js-mail-layout-content-header-v1 > [class$="-portal"]',
    '[' + AD_MARKER + '="true"]',
    '.mail-Layout-Aside',
    '.mail-Layout-Aside-content',
    '.mail-Layout-RightColumn',
    '.mail-Layout-Main_right',
    '.mail-RightColumn',
    '.ns-view-right-column',
    '.ns-view-right-box',
    '.mail-Ads',
    '.mail-Direct',
    '.js-mail-ads',
    '[data-key="box-direct"]',
    '[data-key="box-right-column"]',
    '[data-key="right-column"]',
    '[data-key="view=right-box"]',
    '[data-key="view=promo"]',
    'iframe[src*="an.yandex.ru"]',
    'iframe[src*="yabs.yandex"]',
    '.mail-PromoBlock',
    '.mail-PromoLine',
    '.mail-DirectPromo',
    '.mail-DirectPromo-Item',
    '.mail-MessagesList-Item_promo',
    '.mail-MessagesList-Item_direct',
    '.mail-MessagesList-Item_advertising',
  ].join(',') + [
    '{display:none!important;width:0!important;min-width:0!important;',
    'max-width:0!important;height:0!important;min-height:0!important;',
    'max-height:0!important;margin:0!important;padding:0!important;',
    'border:0!important;visibility:hidden!important;overflow:hidden!important;',
    'pointer-events:none!important}',
    '[data-testid="page-layout_body_container"]',
    '{grid-template-columns:minmax(0,1fr)!important;padding-right:0!important}',
  ].join('');

  function ensureStyle() {
    if (!document.documentElement) return;
    var style = document.getElementById(STYLE_ID);
    if (!style) {
      style = document.createElement('style');
      style.id = STYLE_ID;
      style.textContent = CSS;
      (document.head || document.documentElement).appendChild(style);
    }
  }

  function markAdContainers() {
    var rightColumn = document.querySelector(
      '[data-testid="page-layout_right-column_container_v1"]',
    );
    if (rightColumn) rightColumn.setAttribute(AD_MARKER, 'true');

    var headerPortal = document.querySelector(
      '#js-mail-layout-content-header-v1 > [class$="-portal"]',
    );
    if (headerPortal) headerPortal.setAttribute(AD_MARKER, 'true');
  }

  function applyAdBlock() {
    updateFrame = null;
    ensureStyle();
    markAdContainers();
  }

  function scheduleAdBlock() {
    if (updateFrame !== null) return;
    updateFrame = window.requestAnimationFrame(applyAdBlock);
  }

  function start() {
    if (observer || !document.documentElement) return;
    applyAdBlock();
    observer = new MutationObserver(function (mutations) {
      var hasAddedContent = mutations.some(function (mutation) {
        return mutation.type === 'childList' && mutation.addedNodes.length > 0;
      });
      if (hasAddedContent || !document.getElementById(STYLE_ID)) {
        scheduleAdBlock();
      }
    });
    observer.observe(document.documentElement, { childList: true, subtree: true });
  }

  function stop() {
    if (observer) observer.disconnect();
    observer = null;
    if (updateFrame !== null) {
      window.cancelAnimationFrame(updateFrame);
      updateFrame = null;
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', start, { once: true });
  } else {
    start();
  }
  window.addEventListener('pagehide', stop, { once: true });
})();
