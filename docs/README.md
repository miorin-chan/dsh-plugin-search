# 项目文档

- [产品设计](../DESIGN.md)记录目标体验与成功标准。
- [项目约定](../AGENTS.local.md)记录开发与验证规则。

## 实现

`plugins.tab` 提供搜索入口。DSH `0.3.0-rc.4` 把「已安装」固定在所有扩展页签之前。
搜索、模块和开发插件独立打包[通用页签组件](../src/client/plugin-tab.tsx)和[排序实现](../src/client/tab-order.tsx)。
搜索传入已有的搜索框与结果面板，省略面板标题。
它们通过 `shell.overlay` 的同一 ID 和不同优先级注册，宿主每次只渲染一份，停用后由其余插件接替。
三者全部停用时恢复宿主布局。

打开插件面板时，适配器订阅 `plugins.tab` 并核对原生滑块与页签 ID 序列。
根据实际启用项将「搜索、模块、开发」移至「已安装」前，其余页签保持相对顺序。
同一份位置表决定网格列、原生滑块落点、左右键循环和 Home、End 的目标。
窄屏下减小水平间距，长标签可以横向滚动，选中项在显示范围外时会自动滚入视野。
原生节点、页签 ID、默认选择和内容区内的键盘操作均保留。
结构不匹配时沿用宿主顺序，离开插件页时释放订阅和按键监听。

打开页签、清单变动、重连或重试时读取 `pluginManager.listBundles`。
有权限时并行调用 `pluginManager.listPlugins`，按 `entryId` 关联成员状态。
读取失败时省略未知状态。`plugins.item` 提供内置配置项的当前标题和 ID，只为已注册的配置项补充同 ID 的内置元数据。
插件包按宿主的可见性规则筛选，包括「更多」中的官方插件。
命中包或成员时调用页签的 `openPackage`，命中内置项时调用 `pluginNavigation.openItem`。

输入框沿用「开发模块化改良计划」集合编辑器使用的原生 `Input` 和放大镜图标。
[搜索逻辑](../src/lib/client/search.ts)用 DSH 的 `TextSearchIndex` 在浏览器内建立索引。
包名、标题、模块名与行 ID 参与模糊匹配，描述与别称按子串匹配。
原生结果之后补充同一条记录中可分词命中的中文短语，保留原生排序。
各语言的元数据均参与搜索，按命中顺序合并指向同一详情的结果。
`@miorin/dsh-aggregate/controller` 的 `buildMemberOutlineItems` 提供成员标题、图标、说明与状态。
包、成员与内置设置共用 `Summary`。当前语言中没有直接命中的词，逐词显示对应的别称、译文或标识。
模糊匹配用同一个索引算法定位命中的名称或标识，按原文顺序标出字符。
[别称与高亮范围](../src/lib/search-match.ts)和[匹配说明](../src/client/search-evidence.tsx)与「模块」页共用，
由工作区的 TypeScript 基座同步，各自构建时内联。
每个结果对应一次原生导航。前三个匹配成员直接可见，更多成员通过单独的按钮展开。
依赖与许可证见[第三方声明](../THIRD-PARTY-NOTICES.md)。

## 验证

在本仓运行 `pnpm install --frozen-lockfile`、`npm test`、`npm run check` 和 `npm pack --dry-run --json`。
在工作区根目录执行 `node tools/new-dsh-plugin/cli.mts --check plugins/dsh-plugin-search`。
与模块、开发、插件页入口管理和本地插件重载一同构建后，运行 `node tools/dsh-web-drive/verify-plugin-tabs.mts` 验证联动。
用一次性 Web profile 分别检查独立包和聚合包，覆盖跨语言成员搜索、详情返回、空结果、窄屏和停用清理。
升级 DSH 后，重新检查页签文字是否可见、滑块与按键顺序、默认页签和停用后的原生顺序。

2026-12-18 在 DSH `0.3.0-rc.4` 上通过 15 项自动化测试，覆盖多语言匹配、重名成员、
输入法确认、权限变更、失败重试、连接重置与卸载清理。
一次性 Web profile 覆盖空配置、独立安装、聚合安装和本地快照。
在桌面浅色、深色和 390 像素宽的模拟触屏下核对了页签、命中高亮、成员展开、详情返回和清空操作。

在同版本的一次性 Web 配置中，检验了「自动置顶」的别称和分词高亮、`Unsaid` 的英语名称、`DRAFT` 的英语说明，
并在浅色与深色界面复测方向键、回车打开、返回、成员展开、清空及 390 和 320 像素触屏布局。
