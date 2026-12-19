// Shared source distributed by tools/dsh-plugin-ts/sync-template.mts.
// Alternate ways to describe an action when the plugin has a figurative title or uses a different term.
const featureTerms = new Map<string, string>([
  ['@miorin/dsh-workspace-switcher', '搜索会话 切换项目 查找对话 最近会话 搜索旧标题 Mod+K Mod+Shift+K Ctrl+Tab'],
  ['@miorin/dsh-preview-file-navigation', '文件管理器 文件树 打开文件 查找文件 file explorer'],
  ['@miorin/dsh-workspace-title-badge', '工作区徽标 工作区标记 标题栏 项目名'],
  ['@miorin/dsh-workspace-default-preset', '默认模式 默认智能体'],
  ['@miorin/dsh-workspace-after-archive', '归档后新建 留在当前工作区 归档会话 archive new session'],
  ['@miorin/dsh-next-actions', '后续操作 推荐问题 快捷回复 follow-up'],
  ['@miorin/dsh-session-caesura', '私人笔记 会话备注 结束语 总结 closing notes'],
  ['@miorin/dsh-agent-preset-switch', '切换预设 切换智能体 智能体预设'],
  ['@miorin/dsh-session-sounds', '提示音 通知音 响铃 音效 完成通知 审批通知 notification chime'],
  ['@miorin/dsh-session-title-history', '旧标题 恢复标题 改名 重命名 rename restore'],
  ['@miorin/dsh-session-rewind', '撤回消息 撤销 回滚 对话 重发 重新编辑 undo rollback unsend'],
  ['@miorin/dsh-message-translate', '译文 翻译对话 翻译回复 translate chat'],
  ['@miorin/dsh-composer-queue-indicator', '消息队列 排队提示 排队图标'],
  ['@miorin/dsh-auto-pin-session', '自动置顶 新建会话 新对话 auto pin new chat'],
  ['@miorin/dsh-session-list-toggle', '列表筛选 折叠 未读消息 待办'],
  ['@miorin/dsh-session-draft', '草稿标记 未发消息'],
  ['@miorin/dsh-session-workspace-label', '会话列表 工作区名称 时间戳'],
  ['@miorin/dsh-watched-sessions', '收藏会话 固定会话 关注会话 favorites bookmarks'],
  ['@miorin/dsh-activity-hub', '中控台 侧栏中控台 活动中心 审批 后台任务 activity hub control hub'],
  ['@miorin/dsh-approval-inbox', '审批收件箱 跨会话审批 审批队列 工具审批 pending approvals'],
  ['@miorin/dsh-background-jobs-sidebar', '后台进程 后台命令 background tasks'],
  ['@miorin/dsh-collapsed-sidebar-status', '折叠侧栏 收起侧栏 数量 角标'],
  ['@miorin/dsh-repo-atelier', '版本控制 版本管理 代码仓库 查看改动 分支管理 VCS jj'],
  ['@miorin/dsh-sideby-note', '便签 便利贴 笔记 备忘录 随手记 sticky notes memo'],
  ['@miorin/dsh-resonance', '共读 文档批注 论文阅读 annotation'],
  ['@miorin/dsh-claudelike-ui', '主题 配色 字体 换肤 theme'],
  ['@miorin/dsh-sidebar-brand', '标志 图标 logo'],
  ['@miorin/dsh-aggressive-sidebar', '放大右侧栏 最大化 全屏'],
  ['@miorin/dsh-subtle-sidebar', '折叠侧栏 隐藏左侧栏 自动收起'],
  ['@miorin/dsh-sidebar-shortcut-swap', '对调快捷键 互换快捷键 左右侧栏 swap hotkeys'],
  ['@miorin/dsh-peak-clock', '峰谷时间 优惠时段 降价 折扣 价格 pricing off-peak'],
  ['@miorin/dsh-hide-signed-in-card', '账户卡片 用户信息 隐藏账号'],
  ['@miorin/dsh-quiet-context-menu', '右键复制 禁用右键 弹出菜单'],
  ['@miorin/dsh-plugin-panel-toggle', '打开插件页 插件热键 Ctrl+Shift+, Cmd+Shift+,'],
  ['@miorin/dsh-plugin-entry', '默认页签 默认标签页 插件首页 default tab'],
  ['@miorin/dsh-plugin-tab-order', '拖拽 页签顺序 标签页排序 reorder tabs'],
  ['@miorin/dsh-plugin-search', '查找子插件 搜索插件 筛选插件 插件检索'],
  ['@miorin/dsh-local-plugin-reload', '重新加载 本地链接 重装插件 reinstall'],
  ['@miorin/dsh-plugin-security-audit', '安全检查 更新风险 security review'],
  ['@miorin/dsh-swipe-back', '右滑返回 返回手势'],
  ['@miorin/dsh-ios-top-clearance', '刘海 状态栏 安全区 safe area'],
  ['@miorin/dsh-mobile-composer-focus', '禁止自动聚焦 取消自动聚焦 弹出键盘 软键盘 手机键盘 mobile keyboard autofocus'],
  ['@miorin/dsh-byo-service-hosts', '托管服务 终端 herdr wezterm tmux pm2'],
  ['@miorin/dsh-acp-agents', '外部智能体 子代理 外部代理 多轮会话'],
])

// Match the base Latin letters accepted by the plugin manager's multilingual index.
const latinBase: Record<string, string> = { ø: 'o', ł: 'l', đ: 'd', ð: 'd', ı: 'i', ħ: 'h', ŧ: 't' }

export function normalize(text: string): string {
  return text.normalize('NFKD').toLowerCase().replace(/(\p{Script=Latin})\p{M}+/gu, '$1').normalize('NFC')
    .replace(/[øłđðıħŧ]/gu, char => latinBase[char]).replace(/[\s_-]+/gu, '').replaceAll('侧边栏', '侧栏')
}

type SourceKind = 'title' | 'description' | 'alias' | 'identifier'
export type Source = { kind: SourceKind; language?: string; text: string; key: string }
export type Match = { sources: readonly Source[]; terms: readonly string[] }

export function fields(kind: SourceKind, value?: string | Readonly<Record<string, string>>): Source[] {
  if (!value) return []
  if (typeof value === 'string') return [{ kind, text: value, key: normalize(value) }]
  return Object.entries(value).map(([language, text]) => ({ kind, language, text, key: normalize(text) }))
}

export function aliasesFor(moduleName: string): Source[] {
  return featureTerms.get(moduleName)?.split(' ').flatMap(alias => fields('alias', alias)) ?? []
}

export function searchTerms(query: string): string[] {
  return [...new Set(query.trim().split(/\s+/u).map(normalize).filter(Boolean))]
}

export function combine(sources: readonly Source[]): string {
  return sources.map(source => source.key).join('\0')
}

export function canSplit(term: string): boolean {
  return /^\p{Script=Han}{4,20}$/u.test(term)
}

// Chinese search phrases often join words separated in the description, e.g. 自动…置顶.
// Require each part to contain at least two characters and bound the work on pasted text.
export function matchParts(text: string, term: string): string[] | undefined {
  if (text.includes(term)) return [term]
  if (!canSplit(term)) return
  const ends = new Map<number, string[]>([[0, []]])
  for (const [start, previous] of ends) {
    for (let end = start + 2; end <= term.length; end++) {
      const part = term.slice(start, end)
      if (!text.includes(part)) break
      if (end === term.length) return [...previous, part]
      if (!ends.has(end)) ends.set(end, [...previous, part])
    }
  }
}

export type TextRange = { start: number; end: number }

// Map normalized offsets back to the original UTF-16 text used by React and DOM Range.
function ranges(text: string, parts: ReadonlySet<string>, subsequences: readonly string[] = []): TextRange[] {
  const key = normalize(text)
  const positions: TextRange[] = []
  for (const part of parts) {
    if (!part) continue
    for (let i = key.indexOf(part); i >= 0; i = key.indexOf(part, i + 1)) {
      positions.push({ start: i, end: i + part.length })
    }
  }
  // For a confirmed fuzzy name hit, mark one ordered occurrence, not every copy of each letter.
  for (const term of subsequences) {
    const found: TextRange[] = []
    let at = 0
    for (const letter of term) {
      const start = key.indexOf(letter, at)
      if (start < 0) break
      at = start + letter.length
      found.push({ start, end: at })
    }
    if (found.length === Array.from(term).length) positions.push(...found)
  }
  if (!positions.length) return []
  const offsets: TextRange[] = []
  for (const { 0: char, index } of text.matchAll(/\P{M}\p{M}*|\p{M}+/gu)) {
    for (let i = normalize(char).length; i > 0; i--) offsets.push({ start: index, end: index + char.length })
  }
  // Normalization also contracts 侧边栏 after stripping whitespace and separators.
  if (offsets.length > key.length && text.includes('边')) {
    const expanded = offsets.map(({ start }) => text[start]).join('')
    for (const { index } of [...expanded.matchAll(/侧边栏/g)].reverse()) offsets.splice(index + 1, 1)
  }
  const merged: TextRange[] = []
  for (const position of positions.sort((a, b) => a.start - b.start)) {
    const start = offsets[position.start]?.start
    const end = offsets[position.end - 1]?.end
    if (start === undefined || end === undefined) continue
    const last = merged.at(-1)
    if (last && last.end >= start) last.end = Math.max(last.end, end)
    else merged.push({ start, end })
  }
  return merged
}

export type MatchReason = Pick<Source, 'kind' | 'language' | 'text'> & { ranges: TextRange[] }

// Prefer visible text. Show one piece of evidence per remaining term, so a word shared by
// several translations doesn't produce a list of near-identical explanations.
export function describeMatch(
  { sources, terms }: Match, title: string, description = '',
  fuzzySource?: (sources: readonly Source[], term: string) => Source | undefined,
) {
  if (!terms.length) return { title: [], description: [], reasons: [] }
  const visible = `${normalize(title)}\0${normalize(description)}`
  const parts = new Set<string>()
  const indexed = combine(sources)
  const evidence = new Map<Source, Set<string>>()
  const fuzzy = new Map<string, string[]>()
  for (const term of terms) {
    const local = matchParts(visible, term)
    for (const part of local ?? []) parts.add(part)
    if (local?.length === 1) continue
    const matches = matchParts(indexed, term)
    if (!matches && fuzzySource) {
      const source = fuzzySource(sources, term)
      if (source) {
        if (!fuzzy.has(source.text)) fuzzy.set(source.text, [])
        fuzzy.get(source.text)!.push(term)
        if (source.text !== title && !evidence.has(source)) evidence.set(source, new Set())
      }
    }
    for (const part of matches ?? []) {
      if (visible.includes(part)) {
        parts.add(part)
        continue
      }
      const candidates = sources.filter(source => source.key.includes(part))
      const source = candidates.find(source => source.key === part)
        ?? candidates.find(source => source.language === 'en') ?? candidates[0]
      if (!source) continue
      if (!evidence.has(source)) evidence.set(source, new Set())
      evidence.get(source)!.add(part)
    }
  }
  const reasons: MatchReason[] = []
  for (const [{ kind, language, text }, words] of evidence) {
    const spans = ranges(text, words, fuzzy.get(text))
    // Trim long translations around the evidence, without cutting through surrogate pairs.
    const start = spans[0]?.start ?? 0
    const end = spans.at(-1)?.end ?? text.length
    const before = Array.from(text.slice(0, start)), after = Array.from(text.slice(end))
    const excerpt = (before.length > 28 ? '…' : '') + before.slice(-28).join('') + text.slice(start, end)
      + after.slice(0, 36).join('') + (after.length > 36 ? '…' : '')
    reasons.push({ kind, language, text: excerpt, ranges: ranges(excerpt, words, fuzzy.get(text)) })
  }
  return { title: ranges(title, parts, fuzzy.get(title)), description: ranges(description, parts), reasons }
}
