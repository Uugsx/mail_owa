// Minimal service worker — required by Electron to activate content scripts
chrome.runtime.onInstalled.addListener(() => {
  console.log('Yandex Optimizer extension installed');
});
