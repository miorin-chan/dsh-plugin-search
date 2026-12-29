import { PLUGIN_SWITCH_CSS } from '@miorin/dsh-plugin-manager-ui/plugin-switches'
import { SEARCH_FILTER_CSS } from '@miorin/dsh-plugin-manager-ui/search-filters'
import { UNINSTALL_CSS } from './uninstall.js'

export const CSS = `
${PLUGIN_SWITCH_CSS}
${SEARCH_FILTER_CSS}
${UNINSTALL_CSS}
.dsh-plugin-search { min-width: 0; color: var(--dsw-alias-label-primary); }
.dsh-plugin-search .dps-field { position: relative; display: flex; min-width: 0; align-items: center; }
.dsh-plugin-search .dps-input { flex: 1; min-width: 0; padding-inline-end: 34px; }
.dsh-plugin-search .dps-input input::-webkit-search-cancel-button { display: none; }
.dsh-plugin-search .dps-clear {
  position: absolute; inset-inline-end: 3px; width: 28px; padding: 0; color: var(--dsw-alias-label-secondary);
}
.dsh-plugin-search .dps-meta {
  display: flex; align-items: center; flex-wrap: wrap; gap: 4px 12px;
  margin: 8px 0; font-size: 12px; line-height: 18px; font-variant-numeric: tabular-nums;
  color: var(--dsw-alias-label-secondary);
}
.dsh-plugin-search .dps-key { margin-inline-start: auto; }
.dsh-plugin-search:not(:has(.dps-input input:focus)) .dps-key { visibility: hidden; }
/* A package row works like the native list: the switch says it all until something is changing or wrong. */
.dsh-plugin-switches[data-plugin-toggle-bundle]:not([aria-busy=true]) > .dsh-plugin-phase:is([data-phase=done], [data-phase=idle]),
.dsh-plugin-search .dps-meta[data-quiet] {
  position: absolute; width: 1px; height: 1px; margin: 0; overflow: hidden; clip-path: inset(50%); white-space: nowrap;
}
.dsh-plugin-search .dps-list { display: grid; grid-template-columns: minmax(0, 1fr); gap: 2px; margin: 0; padding: 0; list-style: none; }
.dsh-plugin-search .dps-result { min-width: 0; }
.dsh-plugin-search .dps-parent, .dsh-plugin-search .dps-member {
  display: flex; align-items: center; justify-content: flex-end; flex-wrap: wrap; min-width: 0;
}
.dsh-plugin-search .dps-parent {
  position: relative; padding-block: 8px; gap: 8px 14px;
  border-radius: var(--dsw-radius-xl); scroll-margin-block: 8px;
}
.dsh-plugin-search .dps-parent:has(> .dps-open) { margin-inline: -8px; padding-inline: 8px; }
.dsh-plugin-search :is(.dps-open, .dps-static) {
  display: grid; grid-template-columns: auto minmax(0, 1fr); align-items: center; gap: 14px;
  flex: 1 1 240px; min-width: 0; padding: 0;
}
.dsh-plugin-search .dps-open {
  border: none; border-radius: inherit; background: transparent;
  text-align: start; font: inherit; color: inherit; cursor: pointer;
}
/* Stretch the detail button over just the card head. Its sibling controls keep their own hit targets. */
.dsh-plugin-search .dps-parent > .dps-open::after {
  content: ''; position: absolute; inset: 0; border-radius: inherit;
}
.dsh-plugin-search .dps-parent > .dsh-plugin-switches { position: relative; z-index: 1; }
.dsh-plugin-search .dps-parent > .dps-open:focus-visible { outline: none; }
.dsh-plugin-search .dps-parent > .dps-open:focus-visible::after,
.dsh-plugin-search .dps-member > .dps-open:focus-visible {
  outline: var(--dsw-focus-ring-width, 2px) solid var(--dsw-focus-ring-color, var(--dsw-alias-state-business-primary));
  outline-offset: 2px;
}
@media (hover: hover) {
  .dsh-plugin-search :is(.dps-parent:has(> .dps-open), .dps-member > .dps-open):hover { background: var(--dsw-alias-interactive-bg-hover); }
}
.dsh-plugin-search :is(.dps-parent:has(> .dps-open), .dps-member > .dps-open):active { background: var(--dsw-alias-interactive-bg-active); }
.dsh-plugin-search .dps-art {
  display: grid; place-items: center; box-sizing: content-box; width: 48px; height: 48px;
  border: .5px solid var(--dsw-alias-border-l3); border-radius: var(--dsw-radius-lg); overflow: hidden;
}
.dsh-plugin-search .dps-art img { object-fit: contain; }
.dsh-plugin-search .dps-copy { display: flex; flex-direction: column; gap: 4px; min-width: 0; }
.dsh-plugin-search .dps-heading { display: flex; align-items: center; flex-wrap: wrap; gap: 3px 8px; min-width: 0; }
.dsh-plugin-search .dps-title { font-size: 14px; font-weight: 500; line-height: 20px; overflow-wrap: anywhere; }
.dsh-plugin-search .dps-chevron { display: inline-flex; flex: none; color: var(--dsw-alias-label-tertiary); }
.dsh-plugin-search .dps-chevron .dps-lowered { transform: rotate(90deg); }
@media (prefers-reduced-motion: no-preference) {
  .dsh-plugin-search .dps-chevron svg { transition: transform .16s ease; }
}
/* Universe lays out what a row unfolds. It counts from the edge of the card. */
.dsh-plugin-search .dps-inside { margin-inline: -8px; }
.dsh-plugin-search .dps-heading [data-tone] { flex: none; box-sizing: border-box; max-width: 100%; }
.dsh-plugin-search .dps-heading [data-tone="outline"] { color: var(--dsw-alias-label-secondary); }
.dsh-plugin-search .dps-heading [data-tone="warning"] {
  color: color-mix(in srgb, var(--dsw-alias-state-warn-primary) 46%, var(--dsw-alias-label-primary));
}
.dsh-plugin-search .dps-description {
  color: var(--dsw-alias-label-secondary); font-size: 13px; line-height: 18px; overflow-wrap: anywhere; text-wrap: pretty;
  display: -webkit-box; -webkit-box-orient: vertical; -webkit-line-clamp: 2; overflow: hidden;
}
.dsh-plugin-search .dps-description:has(mark), .dsh-plugin-search .dps-static .dps-description { display: block; }
.dsh-plugin-search .dps-version, .dsh-plugin-search .dsh-search-reason, .dsh-plugin-search .dps-identifier {
  color: var(--dsw-alias-label-secondary); font-size: 12px; line-height: 17px; overflow-wrap: anywhere;
}
.dsh-plugin-search .dps-result mark {
  color: var(--dsw-alias-label-primary); font-weight: 600; border-radius: 3px;
  background: color-mix(in srgb, var(--dsw-alias-state-business-primary) 24%, transparent);
}
.dsh-plugin-search .dps-members {
  margin: 6px 0 8px 23px; padding-inline-start: 18px;
  border-inline-start: 1.5px solid var(--dsw-alias-border-l2);
}
.dsh-plugin-search .dps-match-count { font-size: 12px; line-height: 17px; color: var(--dsw-alias-label-secondary); }
.dsh-plugin-search .dps-member { gap: 4px 16px; }
.dsh-plugin-search .dps-member :is(.dps-open, .dps-static) {
  align-items: start; gap: 10px; padding: 8px 0; border-radius: var(--dsw-radius-lg);
}
.dsh-plugin-search .dps-member:has(.dsh-plugin-switches [aria-checked="false"]) .dps-title { color: var(--dsw-alias-label-secondary); }
.dsh-plugin-search .dps-member + .dps-member { border-top: .5px solid var(--dsw-alias-border-l1); }
.dsh-plugin-search .dps-member .dps-art { box-sizing: border-box; width: 26px; height: 26px; border-radius: var(--dsw-radius-sm); }
.dsh-plugin-search .dps-member .dps-copy { gap: 3px; }
.dsh-plugin-search .dps-member .dps-title { font-size: 13px; line-height: 19px; }
.dsh-plugin-search .dps-more { margin-inline-start: 40px; color: var(--dsw-alias-state-business-primary); }
/* Inside Universe the results stand in for its list, so package rows repeat the metrics of its cards. */
.dsh-plugin-search[data-mode=universe] { position: relative; }
.dsh-plugin-search[data-mode=universe] .dps-meta { margin: 0 0 12px; }
.dsh-plugin-search[data-mode=universe] .dps-group {
  display: flex; align-items: baseline; margin: 0 0 4px; font-size: 14px; line-height: 22px; font-weight: 500;
}
.dsh-plugin-search[data-mode=universe] .dps-groups { display: flex; flex-direction: column; gap: 20px; min-width: 0; }
.dsh-plugin-search[data-mode=universe] .dps-col { min-width: 0; }
.dsh-plugin-search[data-mode=universe] .dps-col-empty { margin: 0; padding: 8px 0; font-size: 13px; line-height: 20px; color: var(--dsw-alias-label-tertiary); }
.dsh-universe:not([data-wide-results]) .dsh-plugin-search[data-mode=universe] .dps-col[data-empty] { display: none; }
.dsh-universe[data-wide-results] .dsh-plugin-search[data-mode=universe] .dps-groups[data-columns="3"] {
  display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 20px 24px; align-items: start;
}
.dsh-plugin-search[data-mode=universe] .dps-count {
  margin-inline-start: 6px; font-weight: 400; color: var(--dsw-alias-label-tertiary); font-variant-numeric: tabular-nums;
}
/* The field is Universe's own. It says through this property whether Enter goes there. */
.dsh-plugin-search[data-mode=universe] .dps-key {
  visibility: var(--dsh-search-focus, hidden); font-size: 12px; font-weight: 400; color: var(--dsw-alias-label-tertiary);
}
.dsh-plugin-search[data-mode=universe] .dps-parent { flex-wrap: nowrap; gap: 12px; }
.dsh-plugin-search[data-mode=universe] .dps-parent > :is(.dps-open, .dps-static) { flex: 1 1 0; }
.dsh-plugin-search[data-mode=universe] .dps-parent .dps-art { box-sizing: border-box; width: 40px; height: 40px; }
.dsh-plugin-search[data-mode=universe] .dps-parent .dps-art > * { width: 30px; height: 30px; }
.dsh-plugin-search[data-mode=universe] .dps-parent .dps-copy { gap: 2px; }
.dsh-plugin-search[data-mode=universe] .dps-parent .dps-description { color: var(--dsw-alias-label-tertiary); -webkit-line-clamp: 1; }
.dsh-plugin-search[data-mode=universe] .dps-offer { position: relative; z-index: 1; flex: none; }
.dsh-plugin-search[data-mode=universe] .dps-workflow { position: relative; z-index: 1; flex: none; display: inline-flex; }
.dsh-plugin-search[data-mode=universe] .dps-parent:has(> .dps-workflow) { flex-wrap: wrap; gap: 4px 8px; }
.dsh-plugin-search[data-mode=universe] .dps-parent:has(> .dps-workflow) > .dps-open { flex-basis: 136px; }
.dsh-plugin-search[data-mode=universe] .dps-members { margin-inline-start: 19px; }
@media (max-width: 520px) {
  .dsh-plugin-search .dps-members { margin-inline: 8px 0; padding-inline-start: 12px; }
  .dsh-plugin-search .dps-member { row-gap: 0; padding-block-end: 8px; }
  .dsh-plugin-search :is(.dps-open, .dps-static) { flex-basis: 100%; }
  .dsh-plugin-search .dps-more { margin-inline-start: 20px; }
}
@media (pointer: coarse) {
  .dsh-plugin-search .dps-key { display: none; }
  .dsh-plugin-search .dps-clear { width: 36px; height: 36px; inset-inline-end: 0; }
  .dsh-plugin-search .dps-more { min-height: 40px; }
  .dsh-plugin-search .dps-input { height: 38px; padding-inline-end: 38px; }
}
`
