const root = /** @type {HTMLElement} */ (document.getElementById('root'));
const deviceTpl = /** @type {HTMLTemplateElement} */ (
  document.getElementById('device-template')
);
const tabTpl = /** @type {HTMLTemplateElement} */ (
  document.getElementById('tab-template')
);
const SELF_URL = location.href;

/** @type {HTMLElement} */ (
  document.getElementById('refresh')
).addEventListener('click', render);
render();

async function render() {
  root.replaceChildren(statusEl('Loading…'));
  /** @type {FxaLocalDevice | null} */
  let local;
  /** @type {FxaRemoteDevice[]} */
  let remote;
  /** @type {import('webextension-polyfill').Tabs.Tab[]} */
  let localTabs;
  try {
    [local, remote, localTabs] = await Promise.all([
      browser.experiments.fxa.getLocalDevice(),
      browser.experiments.fxa.getRemoteDevices(),
      browser.tabs.query({}),
    ]);
  } catch (err) {
    root.replaceChildren(
      statusEl(
        `Failed to load: ${err instanceof Error ? err.message : String(err)}`,
      ),
    );
    return;
  }

  /** @type {ManagerDevice | null} */
  const localDevice = local
    ? {
        ...local,
        isLocal: true,
        canCloseTab: false,
        tabs: localTabs
          .filter((t) => t.url && t.url !== SELF_URL)
          .map((t) => ({
            title: t.title || t.url || '',
            url: t.url || '',
            icon: t.favIconUrl || '',
            lastUsed: t.lastAccessed || 0,
            localTabId: t.id,
            windowId: t.windowId,
            index: t.index,
          })),
      }
    : null;

  /** @type {ManagerDevice[]} */
  const devices = [];
  if (localDevice) devices.push(localDevice);
  for (const d of remote) devices.push({ ...d, isLocal: false });

  if (!devices.length) {
    root.replaceChildren(
      statusEl(
        'No devices. Sign in to Firefox Sync (and wait for first sync) and try Refresh.',
      ),
    );
    return;
  }

  const blankUrls = [];
  for (const d of devices) {
    for (const t of d.tabs) {
      if (!t.icon && t.url) blankUrls.push(t.url);
    }
  }
  /** @type {Record<string, string | null>} */
  let placesIcons = {};
  if (blankUrls.length) {
    try {
      placesIcons = await browser.experiments.fxa.getFaviconDataUrls(blankUrls);
    } catch {
      // non-fatal; renderTab will fall through to the DDG fallback
    }
  }

  const frag = document.createDocumentFragment();
  for (const device of devices)
    frag.appendChild(renderDevice(device, placesIcons));
  root.replaceChildren(frag);
}

/**
 * @param {ManagerDevice} device
 * @param {Record<string, string | null>} placesIcons
 */
function renderDevice(device, placesIcons) {
  const node = /** @type {HTMLElement} */ (
    deviceTpl.content.firstElementChild?.cloneNode(true)
  );
  /** @type {HTMLElement} */ (node.querySelector('.device-name')).textContent =
    device.name;
  /** @type {HTMLElement} */ (node.querySelector('.device-type')).textContent =
    device.isLocal ? '(this device)' : `(${device.type || 'device'})`;
  /** @type {HTMLElement} */ (node.querySelector('.device-count')).textContent =
    `${device.tabs.length} tab${device.tabs.length === 1 ? '' : 's'}`;

  const ul = /** @type {HTMLElement} */ (node.querySelector('.tabs'));
  // Local: sort by (windowId, index) to mirror the tab strip.
  // Remote: preserve sync's order, which mirrors the remote tab strip.
  const tabs = device.isLocal
    ? [...device.tabs].sort(
        (a, b) =>
          (a.windowId ?? 0) - (b.windowId ?? 0) ||
          (a.index ?? 0) - (b.index ?? 0),
      )
    : device.tabs;
  for (const tab of tabs) ul.appendChild(renderTab(tab, device, placesIcons));
  return node;
}

/**
 * @param {ManagerTab} tab
 * @param {ManagerDevice} device
 * @param {Record<string, string | null>} placesIcons
 */
function renderTab(tab, device, placesIcons) {
  const node = /** @type {HTMLElement} */ (
    tabTpl.content.firstElementChild?.cloneNode(true)
  );

  const fav = /** @type {HTMLImageElement} */ (node.querySelector('.favicon'));
  const iconSrc =
    tab.icon || placesIcons[tab.url] || fallbackFaviconUrl(tab.url);
  if (iconSrc) {
    fav.src = iconSrc;
    fav.onerror = () => {
      fav.style.visibility = 'hidden';
    };
  } else {
    fav.style.visibility = 'hidden';
  }
  const titleEl = /** @type {HTMLElement} */ (node.querySelector('.title'));
  titleEl.textContent = tab.title || tab.url;
  titleEl.title = tab.title || tab.url;

  const urlEl = /** @type {HTMLAnchorElement} */ (node.querySelector('.url'));
  urlEl.textContent = tab.url;
  urlEl.title = tab.url;
  urlEl.href = tab.url;

  const status = /** @type {HTMLElement} */ (node.querySelector('.row-status'));
  /**
   * @param {string} msg
   * @param {boolean} [ok]
   */
  const showStatus = (msg, ok = true) => {
    status.hidden = false;
    status.textContent = msg;
    status.className = `row-status ${ok ? 'ok' : 'err'}`;
    if (ok) setTimeout(() => (status.hidden = true), 1500);
  };

  /** @type {HTMLButtonElement} */ (
    node.querySelector('.copy')
  ).addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(`${tab.title}\n${tab.url}`);
      showStatus('Copied', true);
    } catch (err) {
      showStatus(
        `Copy failed: ${err instanceof Error ? err.message : String(err)}`,
        false,
      );
    }
  });

  const closeBtn = /** @type {HTMLButtonElement} */ (
    node.querySelector('.close')
  );
  if (!device.isLocal && !device.canCloseTab) {
    closeBtn.disabled = true;
    closeBtn.title = `${device.name} does not support remote close-tab`;
  }

  closeBtn.addEventListener('click', async () => {
    closeBtn.disabled = true;
    try {
      if (device.isLocal) {
        if (tab.localTabId !== undefined) {
          await browser.tabs.remove(tab.localTabId);
        }
      } else {
        await browser.experiments.fxa.closeTab(device.id, tab.url);
      }
      node.remove();
    } catch (err) {
      closeBtn.disabled = false;
      showStatus(
        `Close failed: ${err instanceof Error ? err.message : String(err)}`,
        false,
      );
    }
  });

  return node;
}

/** @param {string} pageUrl */
function fallbackFaviconUrl(pageUrl) {
  try {
    const host = new URL(pageUrl).host;
    return host ? `https://icons.duckduckgo.com/ip3/${host}.ico` : '';
  } catch {
    return '';
  }
}

/** @param {string} text */
function statusEl(text) {
  const p = document.createElement('p');
  p.className = 'status';
  p.textContent = text;
  return p;
}
