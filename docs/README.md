# 项目文档

- [产品设计](../DESIGN.md)记录目标体验与成功标准。
- [项目约定](../AGENTS.local.md)记录开发与验证规则。

## 实现

`plugins.tab` 提供搜索入口。DSH `0.3.0-rc.4` 把「已安装」固定在所有扩展页签之前。
`shell.overlay` 仅在插件面板打开时提供局部样式，匹配原生滑块、「已安装」与「搜索」相邻的页签栏。
适配器调整这两项的显示顺序与滑块位置，仅在该栏同步处理左右方向键与 Home、End。
它保留原生节点、页签 ID 和默认选择，结构不匹配时沿用宿主顺序。
离开面板或停用插件时释放资源。

打开页签、清单变动、重连或重试时读取 `pluginManager.listBundles`。
有权限时并行调用 `pluginManager.listPlugins`，按 `entryId` 关联成员状态。
读取失败时省略未知状态。`plugins.item` 提供内置配置项的当前标题和 ID，只为已注册的配置项补充同 ID 的内置元数据。
插件包按宿主的可见性规则筛选，包括「更多」中的官方插件。
命中包或成员时调用页签的 `openPackage`，命中内置项时调用 `pluginNavigation.openItem`。

输入框沿用「开发模块化改良计划」集合编辑器使用的原生 `Input` 和放大镜图标。
搜索用 DSH 的 `TextSearchIndex` 在浏览器内建立索引。
包名、标题、模块名与行 ID 参与模糊匹配，描述按子串匹配。
各语言的元数据均参与搜索，按命中顺序合并指向同一详情的结果。
`@miorin/dsh-aggregate/controller` 的 `buildMemberOutlineItems` 提供成员标题、图标、说明与状态。
包和成员共用 `Summary`，标出当前语言中的字面匹配，需要时显示命中的模块名或行 ID。
每个结果对应一次原生导航。前三个匹配成员直接可见，更多成员通过单独的按钮展开。
依赖与许可证见[第三方声明](../THIRD-PARTY-NOTICES.md)。

## 验证

在本仓运行 `pnpm install --frozen-lockfile`、`npm test`、`npm run check` 和 `npm pack --dry-run --json`。
在工作区根目录执行 `node tools/new-dsh-plugin/cli.mts --check plugins/dsh-plugin-search`。
用一次性 Web profile 分别检查独立包和聚合包，覆盖跨语言成员搜索、详情返回、空结果、窄屏和停用清理。
升级 DSH 后，重新检查页签文字是否可见、滑块与按键顺序、默认页签和停用后的原生顺序。

2026-12-18 在 DSH `0.3.0-rc.4` 上通过 15 项自动化测试，覆盖多语言匹配、重名成员、
输入法确认、权限变更、失败重试、连接重置与卸载清理。
一次性 Web profile 覆盖空配置、独立安装、聚合安装和本地快照。
在桌面浅色、深色和 390 像素宽的模拟触屏下核对了页签、命中高亮、成员展开、详情返回和清空操作。
