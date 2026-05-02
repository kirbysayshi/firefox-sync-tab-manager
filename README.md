# KSH Tab Manager

Local Firefox add-on for managing Firefox Sync Tabs: copy/paste the url, easily close them, see the favicon for each, etc. Most of this is provided or possible within Firefox, but...

- Sync Sidebar doesn't feature the "close" button
- Hamburger menu (click burger -> click [account name] -> scroll tabs) is several clicks and a modal. Not ideal for cleaning up hundreds of tabs.

## Install into local Firefox Developer Edition

1. about:config -> `xpinstall.signatures.required = false` (only works on Firefox Developer Editition / Nightly)
2. `pnpm run package`
3. Drag [./web-ext-artifacts/ksh_tab_manager-x.x.x.xpi]() to Firefox to install.

## Dev using existing Firefox

1. `about:config` -> `extensions.experiments.enabled = true` (only works on Developer Edition / Nightly).
2. Open `about:debugging#/runtime/this-firefox`,
3. **Load Temporary Add-on…** -> open [`./src/manifest.json`]()
4. Click the toolbar icon -> manager tab opens.

After source edits, **Reload** on `about:debugging` page. Or cmd+R works too for non-manifest changes.

## Alternative Dev: fresh-profile dev loop

```sh
pnpm install
pnpm dev
```

## Notes

- [`./reference/`]() — Firefox source snippets used to understand the API, not used.
- This uses priviledged/experimental APIs. Therefore it will not be accepted by Mozilla for signing.
