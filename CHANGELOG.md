# Changelog

## 0.1.6 — 2026-12-30

- Respect Universe visibility when showing grouped search results for native plugins.

## 0.1.5 — 2026-12-29

- Split official and other plugins into three Universe search columns.

## 0.1.4 — 2026-12-29

- Update `@miorin/dsh-plugin-manager-ui` to `0.1.2` so retired activity collector names
  and aliases match `@miorin/dsh-activity-hub` and its built-in `/background-jobs`, `/approval`,
  and `/question` subpaths.

## 0.1.3 — 2026-12-28

- Show workflow notices and platform icons in Atlas Universe search results.
- Search by translated package tags and show each matching tag once beside the title.

## 0.1.2 — 2026-12-26

- Support the DSH 0.4.0 release line (colon separator for remote service key).

## 0.1.1 — 2026-12-22

- Search in Universe or on the Plugin search detail page.
  Remove the Search tab and its tab ordering logic.
- Include uninstalled series features and catalog keywords in Universe and group other DSH results separately.
- Filter by **Local** to list bundles installed from a local directory or archive, and tag them in every result list.
  This replaces the Plugins → Local tab of `@miorin/dsh-local-plugin-reload`.
- Uninstall a disabled third-party bundle from its search result after confirming.
- Unfold the settings of an installed bundle beneath its search result in Universe.
- Provide the embedded search engine and unfolded row settings for Atlas Universe, unify third-party notices,
  shorten the detail page, and align localized copy.

## 0.1.0 — 2026-12-19

- Add a Plugins → Search tab to find installed bundles, bundle members, and hidden DSH bundles by localized title,
  description, alias, or identifier.
- Toggle bundles and individual component rows directly from search results with native feedback,
  and browse hidden DSH bundles in read-only mode.
- Target DSH `>=0.3.0-rc.4 <0.3.1-0` with localized UI and metadata in eight languages.
