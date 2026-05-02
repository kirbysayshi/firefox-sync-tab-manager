declare global {
  // ---- browser global (re-export of webextension-polyfill default) ----

  const browser: typeof import('webextension-polyfill');

  // ---- browser.experiments.fxa (defined by experiments/fxa.json + fxa.js) ----

  type FxaLocalDevice = {
    id: string;
    name: string;
    type: string;
  };

  type FxaRemoteTab = {
    title: string;
    url: string;
    icon: string;
    lastUsed: number;
    inactive: boolean;
  };

  type FxaRemoteDevice = {
    id: string;
    name: string;
    type: string;
    canCloseTab: boolean;
    tabs: FxaRemoteTab[];
  };

  // ---- Firefox privileged-script types (used by experiments/fxa.js) ----

  type FxaDevice = {
    id: string;
    name: string;
    type?: string;
    isCurrentDevice: boolean;
  };

  type SyncTabsClient = {
    id: string;
    tabs: Array<{
      title?: string;
      urlHistory?: string[];
      icon?: string;
      lastUsed?: number;
      inactive?: boolean;
    }>;
  };

  type SyncTabsEngine = {
    getAllClients(): Promise<SyncTabsClient[]>;
  };

  type WeaveSyncService = {
    Service: {
      clientsEngine: {
        getClientFxaDeviceId(clientId: string): string | null;
        remoteClientExists(clientId: string): boolean;
      };
      engineManager: {
        get(name: string): SyncTabsEngine | null;
      };
    };
  };

  type PlacesUtilsAPI = {
    favicons: {
      getFaviconForPage(
        uri: unknown,
      ): Promise<{ dataURI?: { spec?: string } } | null>;
    };
  };

  type FxAccountsAPI = {
    device: {
      recentDeviceList?: FxaDevice[];
      refreshDeviceList(opts: { ignoreCached: boolean }): Promise<void>;
    };
    commands: {
      closeTab: {
        isDeviceCompatible(device: FxaDevice): boolean;
        sendCloseTabsCommand(
          device: FxaDevice,
          urls: string[],
          flowID: string,
        ): Promise<boolean>;
      };
    };
    telemetry: {
      generateFlowID(): string;
    };
  };

  type WeaveXPCService = {
    ready: boolean;
  };

  type LazyFxaAPI = {
    Weave: WeaveSyncService;
    PlacesUtils: PlacesUtilsAPI;
    fxAccounts: FxAccountsAPI;
    weaveXPCService: WeaveXPCService;
  };

  // ---- Firefox privileged-script globals ----

  namespace ChromeUtils {
    function defineESModuleGetters(
      target: object,
      modules: Record<string, string>,
    ): void;
    function defineLazyGetter<T>(
      target: object,
      name: string,
      getter: () => T,
    ): void;
    function importESModule<T = unknown>(uri: string): T;
  }

  // The Cc registry is keyed by XPCOM contract IDs; each lookup returns a
  // service factory. Keys we actually use are declared explicitly so
  // noUncheckedIndexedAccess doesn't add `| undefined`.
  const Cc: {
    '@mozilla.org/weave/service;1': {
      getService(iface: unknown): { wrappedJSObject: unknown };
    };
  };

  const Ci: { nsISupports: unknown };

  const Services: {
    io: { newURI(spec: string): unknown };
  };

  class ExtensionAPI {
    getAPI(): unknown;
  }

  class ExtensionError extends Error {
    constructor(message: string);
  }

  // ---- manager.js local types ----

  type ManagerTab = {
    title: string;
    url: string;
    icon: string;
    lastUsed: number;
    localTabId?: number | undefined;
    windowId?: number | undefined;
    index?: number | undefined;
    inactive?: boolean | undefined;
  };

  type ManagerDevice = {
    id: string;
    name: string;
    type: string;
    isLocal: boolean;
    canCloseTab: boolean;
    tabs: ManagerTab[];
  };
}

declare module 'webextension-polyfill' {
  namespace Experiments {
    interface Static {
      fxa: {
        getLocalDevice(): Promise<FxaLocalDevice | null>;
        getRemoteDevices(): Promise<FxaRemoteDevice[]>;
        getFaviconDataUrls(
          urls: string[],
        ): Promise<Record<string, string | null>>;
        closeTab(deviceId: string, url: string): Promise<void>;
      };
    }
  }
}

export {};
