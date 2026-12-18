const en = {
  tab: 'Search', placeholder: 'Search plugins and components', clear: 'Clear search',
  count: 'Results · {count}', empty: 'No matching plugins. Try a different name or ID.',
  denied: 'You don’t have permission to view the plugin list.',
  enter: 'Enter opens the first result', members: 'Matching components · {count}',
  enabled: 'Enabled', more: 'Show {count} more',
}

export const LABELS = {
  en,
  zh: {
    tab: '搜索', placeholder: '搜索插件或包内成员', clear: '清空搜索',
    count: '共 {count} 项', empty: '没有找到匹配的插件，试试其他名称或标识。',
    denied: '当前无权查看插件列表。',
    enter: '按回车打开第一项', members: '匹配到 {count} 个成员',
    enabled: '已启用', more: '再显示 {count} 个成员',
  },
  ja: {
    tab: '検索', placeholder: 'プラグインやコンポーネントを検索', clear: '検索をクリア',
    count: '{count} 件', empty: '一致するプラグインがありません。別の名前や ID をお試しください。',
    denied: 'プラグイン一覧を表示する権限がありません。',
    enter: 'Enter で先頭の結果を開く', members: '一致するコンポーネント · {count} 件',
    enabled: '有効', more: 'さらに {count} 件表示',
  },
  de: {
    tab: 'Suche', placeholder: 'Plugins und Komponenten suchen', clear: 'Suche löschen',
    count: 'Ergebnisse · {count}', empty: 'Keine Treffer. Versuchen Sie einen anderen Namen oder eine andere ID.',
    denied: 'Sie haben keine Berechtigung, die Plugin-Liste anzuzeigen.',
    enter: 'Eingabe öffnet den ersten Treffer', members: 'Passende Komponenten · {count}',
    enabled: 'Aktiviert', more: '{count} weitere anzeigen',
  },
  es: {
    tab: 'Buscar', placeholder: 'Buscar complementos y componentes', clear: 'Borrar búsqueda',
    count: 'Resultados · {count}', empty: 'Sin coincidencias. Prueba con otro nombre o ID.',
    denied: 'No tienes permiso para ver la lista de complementos.',
    enter: 'Intro abre el primer resultado', members: 'Componentes coincidentes · {count}',
    enabled: 'Activado', more: 'Mostrar {count} más',
  },
  fr: {
    tab: 'Recherche', placeholder: 'Rechercher des plugins et composants', clear: 'Effacer la recherche',
    count: 'Résultats · {count}', empty: 'Aucun résultat. Essayez un autre nom ou identifiant.',
    denied: 'Vous n’avez pas accès à la liste des plugins.',
    enter: 'Entrée ouvre le premier résultat', members: 'Composants correspondants · {count}',
    enabled: 'Activé', more: 'Afficher {count} de plus',
  },
  pt: {
    tab: 'Pesquisar', placeholder: 'Pesquisar plug-ins e componentes', clear: 'Limpar pesquisa',
    count: 'Resultados · {count}', empty: 'Nenhum resultado. Tente outro nome ou ID.',
    denied: 'Você não tem permissão para ver a lista de plug-ins.',
    enter: 'Enter abre o primeiro resultado', members: 'Componentes correspondentes · {count}',
    enabled: 'Ativado', more: 'Mostrar mais {count}',
  },
  ru: {
    tab: 'Поиск', placeholder: 'Поиск плагинов и компонентов', clear: 'Очистить поиск',
    count: 'Результаты · {count}', empty: 'Ничего не найдено. Попробуйте другое название или идентификатор.',
    denied: 'У вас нет доступа к списку плагинов.',
    enter: 'Enter открывает первый результат', members: 'Найденные компоненты · {count}',
    enabled: 'Включено', more: 'Показать ещё {count}',
  },
} satisfies Record<string, typeof en>
