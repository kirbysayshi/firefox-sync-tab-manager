const MANAGER_URL = browser.runtime.getURL('manager/index.html');

browser.browserAction.onClicked.addListener(async () => {
  const existing = await browser.tabs.query({ url: MANAGER_URL });
  if (existing.length) {
    const tab = existing[0];
    await browser.tabs.update(tab.id, { active: true });
    await browser.windows.update(tab.windowId, { focused: true });
    return;
  }
  await browser.tabs.create({ url: MANAGER_URL });
});
