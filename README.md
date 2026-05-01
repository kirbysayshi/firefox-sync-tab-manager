# KSH Tab Manager

Local Firefox add-on. Full-page UI for managing synced tabs across devices, including remote close (works against Firefox iOS via the FxA `close-uri` command).

## Install into your running Firefox (recommended)

1. In your Firefox profile, open `about:config` and set `extensions.experiments.enabled` to `true`. Required because this add-on uses a WebExtension Experiment to call into FxA. Honored only on Developer Edition / Nightly.
2. Open `about:debugging#/runtime/this-firefox`.
3. **Load Temporary Add-on…** → pick `src/manifest.json` from this repo.
4. Click the toolbar icon → manager tab opens.

After source edits, click **Reload** next to the entry on the same `about:debugging` page.

The temp-load goes away when Firefox restarts; reload it when needed.

## Alternative: fresh-profile dev loop

```sh
pnpm install
pnpm dev
```

Launches Developer Edition with a throwaway profile and the add-on auto-reloading on file changes. You'll need to sign into Firefox Sync inside that profile to see remote devices, so this is mostly useful for code iteration, not daily use.

## Files

- `src/manifest.json` — MV2 manifest, registers the experiment + toolbar action.
- `src/background.js` — toolbar click → opens/focuses the manager tab.
- `src/experiments/fxa.{json,js}` — privileged API: `getLocalDevice`, `getRemoteDevices`, `closeTab`. Wraps `SyncedTabs.getTabClients()` and `fxAccounts.commands.closeTab.sendCloseTabsCommand()`.
- `src/manager/` — full-page UI.
- `reference/` — Firefox source snippets used to pin the experiment API; not part of the add-on.
