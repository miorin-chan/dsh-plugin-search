# Plugin search

[简体中文](README.zh.md)

Open **Plugins → Search** to find a plugin or component by name, package, ID or description.
Search works across translations. For example, `撤回消息` finds **Left Unsaid** in an English interface.
Use the arrow keys to move through results, Enter to open one and Escape to clear the query.

Use the switch beside a bundle or component to turn it on or off directly in the results.
The status dot and text show whether a component is running, waiting for dependencies, off or in another state.
If a bundle is off, turn it on first to manage its components.
Click the icon, name, description or empty space in a bundle or built-in settings row to open its details.
Selecting a component opens its bundle.
Expanding a list or using a switch keeps you on the Search tab.

Choose **Local** to see only bundles installed from a local directory or archive.
They carry a **Local** tag under the other filters too.
Turn a third-party bundle off to show a red trash button beside its switch.
Confirming it uninstalls the bundle from the current profile and keeps your query and filter.
Aggregate bundles can only be uninstalled as a whole.
Source files in a local directory stay in place.

## Screenshots

<picture> <source media="(prefers-color-scheme: dark)" srcset="docs/assets/screenshots/main-en-dark.png">
<img width="790" alt="Plugin search results for translate with highlighted matches"
src="docs/assets/screenshots/main-en-light.png"> </picture>

Choose **Enabled**, **Disabled** or **Not installed** with or without a query.
Clearing the query keeps the filter. **All** keeps your query and includes built-in settings.
**Not installed** lists packages available to install from the plugin manager.
Choose **Hidden** to browse the internal bundles DSH hides from the plugin manager.
You can search and expand their components. These results are read-only and have no detail pages.
Search runs locally and does not query the marketplace.

By default, **Search** comes first and keeps your default tab unchanged.
When available, **Modules** and **Dev** follow it before **Installed**.
Use **Plugin tab order** to change the order.
Results highlight the matching words in names and descriptions.
A note shows the alias, translation or ID that matched.
For example, `Unsaid` finds **Left Unsaid** in a Chinese interface and shows the English title below the result.
Matching packages show their versions when available.
Each package previews up to three matching components.
Expand the list to see the rest. A disabled component appears under **Disabled** even when its package is enabled.
Opening a package and going back restores the query and filter.
Built-in settings use the standard settings navigation and return to **Installed**.

Requires DeepSeek Harness `>=0.3.0-rc.4 <0.3.1-0`.
Enable **Plugin search** in **Plugin Modular Improvement Plan**.
For a standalone install, run `pnpm install --frozen-lockfile` in this checkout
and select it in **Plugins → Add plugin**.
Use only one installation per profile.

[Project documentation](docs/README.md)
