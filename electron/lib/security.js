// 1.7.12: окно программы не уходит на чужие страницы, не открывает новых окон, а все запросы разрешений отклоняются.
'use strict';

function sameDocument(a, b) {
  const strip = u => String(u || '').replace(/[?#].*$/, '');
  return strip(a) === strip(b);
}

function attach(rt) {
  rt.hardenWebContents = function hardenWebContents(contents) {
    contents.on('will-navigate', (event, url) => { if (!sameDocument(url, contents.getURL())) event.preventDefault(); });
    contents.on('will-redirect', (event, url) => { if (!sameDocument(url, contents.getURL())) event.preventDefault(); });
    contents.on('will-attach-webview', event => event.preventDefault());
    contents.setWindowOpenHandler(() => ({ action: 'deny' }));
  };
  rt.hardenSession = function hardenSession() {
    const ses = rt.session?.defaultSession;
    if (!ses) return;
    ses.setPermissionRequestHandler((_wc, _permission, callback) => callback(false));
    ses.setPermissionCheckHandler(() => false);
  };
}

module.exports = { attach };