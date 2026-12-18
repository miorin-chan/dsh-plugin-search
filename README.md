# Plugin search

[简体中文](README.zh.md)

Open **Plugins → Search** to find a plugin or component by name, package, ID or description.
Search works across translations. For example, `重装` can find the local reload plugin in an English interface.
Use the arrow keys to move through results, Enter to open one and Escape to clear the search.

By default, **Search** comes first and keeps your default tab unchanged.
When available, **Modules** and **Dev** follow it before **Installed**.
Use **Plugin tab order** to change the order.
Results highlight the matching words in names and descriptions.
A note shows the alias, translation or ID that matched.
For example, `Unsaid` finds **Left Unsaid** in a Chinese interface and shows the English title below the result.
Results also show package versions and available switch states.
Each package previews up to three matching components.
Expand the list to see the rest. Opening a package and going back restores the search.
Built-in settings use the standard settings navigation and return to **Installed**.
Search runs locally over the plugin manager's lists and does not query the marketplace.

Requires DeepSeek Harness `>=0.3.0-rc.4 <0.3.1-0`.
Enable **Plugin search** in **Plugin Modular Improvement Plan**.
For a standalone install, run `pnpm install --frozen-lockfile` in this checkout
and select it in **Plugins → Add plugin**.
Use only one installation per profile.

[Project documentation](docs/README.md)
