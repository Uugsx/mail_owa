const YANDEX_HOST_PATTERN = /(^|\.)yandex\.(ru|com|by|kz|uz)$/i;

export const YANDEX_ADBLOCK_STYLE_ID = 'owa-yandex-adblock-style';
export const YANDEX_DARK_STYLE_ID = 'owa-yandex-dark-theme-style';
export const YANDEX_AD_MARKER_ATTRIBUTE = 'data-owa-yandex-ad';

export const YANDEX_ADBLOCK_CSS = `
/* Current Yandex Mail layout (2026). */
[data-testid="page-layout_right-column_container_v1"],
#js-mail-layout-content-header-v1 > [class$="-portal"],
[${YANDEX_AD_MARKER_ATTRIBUTE}="true"],
/* Compatibility with older Yandex Mail layouts. */
.mail-Layout-Aside,
.mail-Layout-Aside-content,
.mail-Layout-RightColumn,
.mail-Layout-Main_right,
.mail-RightColumn,
.ns-view-right-column,
.ns-view-right-box,
.mail-Ads,
.mail-Direct,
.js-mail-ads,
[data-key="box-direct"],
[data-key="box-right-column"],
[data-key="right-column"],
[data-key="view=right-box"],
[data-key="view=promo"],
iframe[src*="an.yandex.ru"],
iframe[src*="yabs.yandex"],
.mail-PromoBlock,
.mail-PromoLine,
.mail-DirectPromo,
.mail-DirectPromo-Item,
.mail-MessagesList-Item_promo,
.mail-MessagesList-Item_direct,
.mail-MessagesList-Item_advertising {
  display: none !important;
  width: 0 !important;
  min-width: 0 !important;
  max-width: 0 !important;
  height: 0 !important;
  min-height: 0 !important;
  max-height: 0 !important;
  margin: 0 !important;
  padding: 0 !important;
  border: 0 !important;
  visibility: hidden !important;
  overflow: hidden !important;
  pointer-events: none !important;
}

[data-testid="page-layout_body_container"] {
  grid-template-columns: minmax(0, 1fr) !important;
  padding-right: 0 !important;
}

.mail-Layout-Main,
.mail-Layout-Content,
.mail-NestedLayout-Content,
.mail-Layout-Main_left {
  width: 100% !important;
  max-width: 100% !important;
  margin-right: 0 !important;
}
`;

export const YANDEX_DARK_THEME_CSS = `
:root,
.mail-Page {
  --bg-color: 48, 48, 53 !important;
  --accent-color: 247, 247, 255, 0.92 !important;
  --accent-color-hover: 250, 250, 255, 0.92 !important;
  --accent-color-active: 255, 255, 255, 0.92 !important;
  --direct-line-bg: 30, 30, 33 !important;
  color-scheme: dark !important;
}

.theme-general body,
.theme-general .mail-Page {
  --liza-theme-bg-color: rgb(48, 48, 53) !important;
  --liza-theme-accent-color: rgb(247, 247, 255, 0.92) !important;
  --liza-theme-accent-color-hover: rgb(250, 250, 255, 0.92) !important;
  --liza-theme-accent-color-active: rgb(255, 255, 255, 0.92) !important;
  --liza-theme-direct-line-bg: rgb(30, 30, 33) !important;
}

.mail-Layout-Content {
  --bg-color: 30, 30, 33 !important;
}
`;

export function isYandexUrl(value: string): boolean {
  try {
    return YANDEX_HOST_PATTERN.test(new URL(value).hostname);
  } catch {
    return false;
  }
}
