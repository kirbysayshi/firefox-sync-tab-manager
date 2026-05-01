const root = document.getElementById('root');
const deviceTpl = document.getElementById('device-template');
const tabTpl = document.getElementById('tab-template');
const SELF_URL = location.href;

document.getElementById('refresh').addEventListener('click', render);
render();

async function render() {
  root.replaceChildren(statusEl('Loading…'));
  let local, remote, localTabs;
  try {
    [local, remote, localTabs] = await Promise.all([
      browser.experiments.fxa.getLocalDevice(),
      browser.experiments.fxa.getRemoteDevices(),
      browser.tabs.query({}),
    ]);
  } catch (err) {
    root.replaceChildren(statusEl(`Failed to load: ${err.message}`));
    return;
  }

  const localDevice = local
    ? {
        ...local,
        isLocal: true,
        canCloseTab: false,
        tabs: localTabs
          .filter((t) => t.url && t.url !== SELF_URL)
          .map((t) => ({
            title: t.title || t.url,
            url: t.url,
            icon: t.favIconUrl || '',
            lastUsed: t.lastAccessed || 0,
            localTabId: t.id,
            windowId: t.windowId,
            index: t.index,
          })),
      }
    : null;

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
  let placesIcons = {};
  if (blankUrls.length) {
    try {
      placesIcons = await browser.experiments.fxa.getFaviconDataUrls(blankUrls);
    } catch (err) {
      // non-fatal; renderTab will fall through to the DDG fallback
    }
  }

  const frag = document.createDocumentFragment();
  for (const device of devices)
    frag.appendChild(renderDevice(device, placesIcons));
  root.replaceChildren(frag);
}

function renderDevice(device, placesIcons) {
  const node = deviceTpl.content.firstElementChild.cloneNode(true);
  node.querySelector('.device-name').textContent = device.name;
  node.querySelector('.device-type').textContent = device.isLocal
    ? '(this device)'
    : `(${device.type || 'device'})`;
  node.querySelector('.device-count').textContent = `${
    device.tabs.length
  } tab${device.tabs.length === 1 ? '' : 's'}`;

  const ul = node.querySelector('.tabs');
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

function renderTab(tab, device, placesIcons) {
  const node = tabTpl.content.firstElementChild.cloneNode(true);
  node.json = tab;
  const fav = node.querySelector('.favicon');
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
  node.querySelector('.title').textContent = tab.title || tab.url;
  node.querySelector('.title').title = tab.title || tab.url;
  node.querySelector('.url').textContent = tab.url;
  node.querySelector('.url').title = tab.url;
  node.querySelector('.url').href = tab.url;

  const status = node.querySelector('.row-status');
  const showStatus = (msg, ok = true) => {
    status.hidden = false;
    status.textContent = msg;
    status.className = `row-status ${ok ? 'ok' : 'err'}`;
    if (ok) setTimeout(() => (status.hidden = true), 1500);
  };

  node.querySelector('.copy').addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(`${tab.title}\n${tab.url}`);
      showStatus('Copied', true);
    } catch (err) {
      showStatus(`Copy failed: ${err.message}`, false);
    }
  });

  const closeBtn = node.querySelector('.close');
  if (!device.isLocal && !device.canCloseTab) {
    closeBtn.disabled = true;
    closeBtn.title = `${device.name} does not support remote close-tab`;
  }

  closeBtn.addEventListener('click', async () => {
    closeBtn.disabled = true;
    try {
      if (device.isLocal) {
        await browser.tabs.remove(tab.localTabId);
      } else {
        await browser.experiments.fxa.closeTab(device.id, tab.url);
      }
      node.remove();
    } catch (err) {
      closeBtn.disabled = false;
      showStatus(`Close failed: ${err.message}`, false);
    }
  });

  return node;
}

function fallbackFaviconUrl(pageUrl) {
  try {
    const host = new URL(pageUrl).host;
    return host ? `https://icons.duckduckgo.com/ip3/${host}.ico` : '';
  } catch {
    return '';
  }
}

function statusEl(text) {
  const p = document.createElement('p');
  p.className = 'status';
  p.textContent = text;
  return p;
}
