'use strict';

const lazy = /** @type {LazyFxaAPI} */ ({});
ChromeUtils.defineESModuleGetters(lazy, {
  Weave: 'resource://services-sync/main.sys.mjs',
  PlacesUtils: 'resource://gre/modules/PlacesUtils.sys.mjs',
});
ChromeUtils.defineLazyGetter(
  lazy,
  'fxAccounts',
  () =>
    /** @type {{ getFxAccountsSingleton(): FxAccountsAPI }} */ (
      ChromeUtils.importESModule('resource://gre/modules/FxAccounts.sys.mjs')
    ).getFxAccountsSingleton(),
);
ChromeUtils.defineLazyGetter(
  lazy,
  'weaveXPCService',
  () =>
    /** @type {WeaveXPCService} */ (
      Cc['@mozilla.org/weave/service;1'].getService(Ci.nsISupports)
        .wrappedJSObject
    ),
);

async function ensureDeviceList() {
  let list = lazy.fxAccounts.device.recentDeviceList;
  if (!list || !list.length) {
    await lazy.fxAccounts.device.refreshDeviceList({ ignoreCached: true });
    list = lazy.fxAccounts.device.recentDeviceList;
  }
  return list || [];
}

/** @param {string | undefined} icon */
function safeIcon(icon) {
  // moz-extension:// pages can't load page-icon: or moz-remote-image://. Only
  // pass through icons we know browsers can render directly.
  if (!icon) return '';
  return /^(https?:|data:)/i.test(icon) ? icon : '';
}

/** @param {string} clientId */
function fxaDeviceForSyncClient(clientId) {
  try {
    const fxaId =
      lazy.Weave.Service.clientsEngine.getClientFxaDeviceId(clientId);
    if (!fxaId) return null;
    return (
      lazy.fxAccounts.device.recentDeviceList?.find((d) => d.id === fxaId) ||
      null
    );
  } catch {
    return null;
  }
}

/** @type {{ fxa?: typeof ExtensionAPI }} */ (
  /** @type {unknown} */ (this)
).fxa = class extends ExtensionAPI {
  /** @override */
  getAPI() {
    return {
      experiments: {
        fxa: {
          async getLocalDevice() {
            const devices = await ensureDeviceList();
            const me = devices.find((d) => d.isCurrentDevice);
            if (!me) return null;
            return {
              id: me.id,
              name: me.name,
              type: me.type || 'desktop',
            };
          },

          async getRemoteDevices() {
            await ensureDeviceList();
            if (!lazy.weaveXPCService.ready) return [];
            const engine = lazy.Weave.Service.engineManager.get('tabs');
            if (!engine) return [];
            const clients = await engine.getAllClients();
            /** @type {FxaRemoteDevice[]} */
            const out = [];
            for (const client of clients) {
              if (
                !lazy.Weave.Service.clientsEngine.remoteClientExists(client.id)
              ) {
                continue;
              }
              const fxaDevice = fxaDeviceForSyncClient(client.id);
              if (!fxaDevice || fxaDevice.isCurrentDevice) continue;
              /** @type {FxaRemoteTab[]} */
              const tabs = [];
              for (const t of client.tabs) {
                const url = t.urlHistory && t.urlHistory[0];
                if (!url) continue;
                tabs.push({
                  title: t.title || url,
                  url,
                  icon: safeIcon(t.icon),
                  // sync stores lastUsed in seconds; ms for parity with browser.tabs.
                  lastUsed: (t.lastUsed || 0) * 1000,
                  inactive: !!t.inactive,
                });
              }
              out.push({
                id: fxaDevice.id,
                name: fxaDevice.name,
                type: fxaDevice.type || 'desktop',
                canCloseTab:
                  lazy.fxAccounts.commands.closeTab.isDeviceCompatible(
                    fxaDevice,
                  ),
                tabs,
              });
            }
            return out;
          },

          /** @param {string[]} urls */
          async getFaviconDataUrls(urls) {
            const entries = await Promise.all(
              urls.map(async (url) => {
                try {
                  const uri = Services.io.newURI(url);
                  const fav =
                    await lazy.PlacesUtils.favicons.getFaviconForPage(uri);
                  return /** @type {[string, string | null]} */ ([
                    url,
                    fav?.dataURI?.spec || null,
                  ]);
                } catch {
                  return /** @type {[string, string | null]} */ ([url, null]);
                }
              }),
            );
            return Object.fromEntries(entries);
          },

          /**
           * @param {string} deviceId
           * @param {string} url
           */
          async closeTab(deviceId, url) {
            const devices = await ensureDeviceList();
            const target = devices.find((d) => d.id === deviceId);
            if (!target) {
              throw new ExtensionError(`Unknown device: ${deviceId}`);
            }
            if (target.isCurrentDevice) {
              throw new ExtensionError(
                'closeTab targets a remote device; close local tabs via browser.tabs.remove',
              );
            }
            if (!lazy.fxAccounts.commands.closeTab.isDeviceCompatible(target)) {
              throw new ExtensionError(
                `Device ${target.name} does not support remote close-tab`,
              );
            }
            const flowID = lazy.fxAccounts.telemetry.generateFlowID();
            const ok =
              await lazy.fxAccounts.commands.closeTab.sendCloseTabsCommand(
                target,
                [url],
                flowID,
              );
            if (!ok) {
              throw new ExtensionError('sendCloseTabsCommand failed');
            }
          },
        },
      },
    };
  }
};
