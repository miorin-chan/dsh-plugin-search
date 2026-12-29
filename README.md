# Plugin search

[简体中文](README.zh.md)

Open **Plugins → Universe** to find a plugin or component by name, package, ID or purpose.
For standalone search, open the **Plugin search** bundle under **Plugins → Installed**.
Search works across translations. For example, `撤回消息` finds **Left Unsaid** in an English interface.
Use the arrow keys to move through results, Enter to open one and Escape to clear the query.

Universe groups search results into **Modular Improvement Plan**, **Official DSH plugins** and **Other plugins**.
Groups appear one below another.
Click a view button beside the search field to jump to its group without changing your filters.
Select an uninstalled feature in the series to preview it or an installed bundle to unfold its settings below the row.
Search pauses switches and uninstall actions while Universe runs maintenance.
Choose a status under **Filter** beside the search field, and combine it with a purpose if needed.
Clear the query and choose **All** to return to the list with your selections intact.
Universe retains basic search if you disable Plugin search.

Installed plugins in the Universe list have the same switch as in the results.
Use the switch beside a bundle or component to turn it on or off directly in the results.
The status dot and text show whether a component is running, waiting for dependencies, off or in another state.
If a bundle is off, turn it on first to manage its components.
In standalone search, click the icon, name, description or empty space in a bundle
or built-in settings row to open its details.
Selecting a component opens its bundle.
Expanding a list or using a switch keeps the results open.

Choose **Local** to see only bundles installed from a local directory or archive.
They carry a **Local** tag under the other filters too.
Turn a third-party bundle off to show a red trash button beside its switch.
Confirming it uninstalls the bundle from the current profile and keeps your query and filter.
A bundle with several components can only be uninstalled as a whole.
Source files in a local directory stay in place.

## Standalone search

<picture> <source media="(prefers-color-scheme: dark)" srcset="docs/assets/screenshots/main-en-dark.png">
<img width="790" alt="Plugin search results for translate with highlighted matches"
src="docs/assets/screenshots/main-en-light.png"> </picture>

Choose **Enabled**, **Disabled** or **Not installed** with or without a query.
Clearing the query keeps the filter. **All** keeps your query and includes built-in settings.
**Not installed** lists packages available to install from the plugin manager.
In Universe, it also lists uninstalled features in the series.
Choose **Hidden** to browse the internal bundles DSH hides from the plugin manager.
You can search and expand their components. These results are read-only and have no detail pages.
Search runs locally and does not query the marketplace.

Results highlight the matching words in names and descriptions.
A note shows the alias, translation or ID that matched.
For example, `Unsaid` finds **Left Unsaid** in a Chinese interface and shows the English title below the result.
Matching packages show their versions when available.
Each package previews up to three matching components.
Expand the list to see the rest. A disabled component appears under **Disabled** even when its package is enabled.
Universe and standalone search remember their queries and filters separately for the current page.
Opening a package from Universe lets you return directly.
Standalone search and built-in settings use native navigation.

To install from source, run `pnpm install --frozen-lockfile` in this checkout and select it in **Plugins → Add plugin**.

[Project documentation](docs/README.md)
