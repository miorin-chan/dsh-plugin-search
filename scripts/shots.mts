import { addSiblingPlugin, clickControl, openPlugins, pluginTab, q, type Pilot } from '@miorin/dsh-plugin-shots'

const section = q('.dsh-plugin-search')
const inputSelector = '.dsh-plugin-search input[type="search"]'
const input = q(inputSelector)

const pilot: Pilot = {
  locales: ['zh', 'en'],
  async seed(fixture) {
    for (const name of ['dsh-message-translate', 'dsh-sideby-note', 'dsh-next-actions', 'dsh-session-caesura']) {
      await addSiblingPlugin(fixture, name)
    }
  },
  scenes: [{
    id: 'main',
    async capture(page, context) {
      const query = context.pick('翻译', 'translate')
      await openPlugins(page, context.locale)
      await clickControl(page, pluginTab('dsh-plugin-search'), 'Plugin search tab')
      await page.waitFor(`Boolean(${section}) && Boolean(${input})`, 20_000)
      await clickControl(page, input, 'Plugin search input')
      assertType(await page.typeInto(inputSelector, query))
      await page.waitFor(`Boolean(document.querySelector('[data-plugin-search-result]'))`, 20_000)
      await page.session.send('Input.dispatchKeyEvent', {
        type: 'keyDown', key: 'ArrowDown', code: 'ArrowDown', windowsVirtualKeyCode: 40,
      })
      await page.session.send('Input.dispatchKeyEvent', {
        type: 'keyUp', key: 'ArrowDown', code: 'ArrowDown', windowsVirtualKeyCode: 40,
      })
      const witness = await page.waitFor(`(() => {
        const box = ${section}
        const field = ${input}
        if (!box || !field) return false
        const results = [...box.querySelectorAll('.dps-result')].map(row => ({
          title: row.querySelector('.dps-title')?.innerText.trim(),
          description: row.querySelector('.dps-description')?.innerText.trim(),
          members: [...row.querySelectorAll('.dps-member .dps-title')].map(el => el.innerText.trim()),
        }))
        const active = document.activeElement?.closest('[data-plugin-search-result]')
        if (field.value !== ${JSON.stringify(query)} || results.length === 0 || !active) return false
        return {
          query: field.value,
          results,
          status: box.querySelector('.dps-meta [role="status"]')?.innerText.trim(),
          filters: [...box.querySelectorAll('[data-search-filter]')].map(button => ({
            id: button.dataset.searchFilter,
            pressed: button.getAttribute('aria-pressed'),
          })),
          focused: active.querySelector('.dps-title')?.innerText.trim(),
        }
      })()`, 20_000)
      await page.session.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: 5, y: 5 })
      return { finder: section, padding: 14, isolate: true, witness }
    },
  }],
}

function assertType(outcome: unknown) {
  if (outcome !== 'input') throw new Error(`Could not type into plugin search: ${String(outcome)}`)
}

export default pilot
