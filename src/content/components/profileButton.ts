import {createApp} from 'vue'
import ProfileButton from './ProfileButton.vue'
import {screenNameFromPath} from '../lib/format'
import {detectPlatform} from '../lib/platform'

const CLASS = '__ms_profile_btn__'
const roots: Array<{container: HTMLElement; app: ReturnType<typeof createApp>}> = []
let debounce: ReturnType<typeof setTimeout> | undefined
let columnObserver: MutationObserver | undefined
let bodyObserver: MutationObserver | undefined

function columnSelector(): string {
  const platform = detectPlatform().id
  if (platform === 'instagram') return 'header'
  if (platform === 'linkedin') return 'main'
  if (platform === 'facebook') return '[role="main"]'
  return '[data-testid="primaryColumn"]'
}

/** Vue app injected into the profile header's action row. */
export function installProfileButtons(): void {
  observeColumn()
}

function observeColumn(): void {
  const column = document.querySelector(columnSelector())
  if (column) {
    columnObserver?.disconnect()
    columnObserver = new MutationObserver(schedule)
    columnObserver.observe(column, {childList: true, subtree: true})
    update()
    return
  }
  if (!bodyObserver && document.body) {
    bodyObserver = new MutationObserver(() => {
      if (document.querySelector(columnSelector())) {
        bodyObserver?.disconnect()
        bodyObserver = undefined
        observeColumn()
      }
    })
    bodyObserver.observe(document.body, {childList: true, subtree: true})
  }
}

function schedule(): void {
  if (debounce) clearTimeout(debounce)
  debounce = setTimeout(update, 120)
}

function teardown(container: HTMLElement): void {
  const index = roots.findIndex((entry) => entry.container === container)
  if (index !== -1) {
    roots[index].app.unmount()
    roots.splice(index, 1)
  }
  container.remove()
}

function update(): void {
  const handle = screenNameFromPath()
  if (!handle) {
    roots.slice().forEach((entry) => teardown(entry.container))
    return
  }
  const column = document.querySelector(columnSelector())
  if (!column) return

  const existing = column.querySelector(`.${CLASS}`) as HTMLElement | null
  if (existing && existing.dataset.handle?.toLowerCase() === handle.toLowerCase()) return
  if (existing) teardown(existing)

  const anchor = findActionRow(column)
  if (!anchor) return

  const container = document.createElement('div')
  container.className = CLASS
  container.dataset.handle = handle
  container.style.display = 'inline-flex'
  container.style.alignItems = 'center'
  container.style.marginRight = '8px'
  container.style.marginBottom = anchor.inActionRow ? '12px' : '8px'
  if (anchor.before && anchor.before.parentNode === anchor.parent) anchor.parent.insertBefore(container, anchor.before)
  else anchor.parent.appendChild(container)

  const app = createApp(ProfileButton, {handle})
  app.mount(container)
  roots.push({container, app})
}

function findActionRow(column: Element): {parent: Element; before?: Element; inActionRow: boolean} | undefined {
  if (detectPlatform().id === 'facebook') {
    const buttons = Array.from(column.querySelectorAll('button,[role="button"]'))
    const action = buttons.find((b) => {
      const text = (b.textContent || '').trim()
      const aria = b.getAttribute('aria-label') || ''
      return /^(Follow|Message|Like)$/i.test(text) || /^(Follow|Message) /.test(aria)
    })
    if (action?.parentElement) return {parent: action.parentElement, before: action, inActionRow: true}
    return {parent: column, before: column.firstElementChild || undefined, inActionRow: false}
  }
  if (detectPlatform().id === 'linkedin') {
    // The top card's action row groups Message + Follow/Connect buttons.
    const buttons = Array.from(column.querySelectorAll('button'))
    const action = buttons.find((b) => {
      const text = (b.textContent || '').trim()
      const aria = b.getAttribute('aria-label') || ''
      return /^(Follow|Connect|Message|Pending)$/i.test(text) || /^(Follow|Connect) /.test(aria)
    })
    if (action) {
      let row: Element | null = action.parentElement
      while (row && row !== column && row.querySelectorAll('button').length < 2) row = row.parentElement
      if (row && row !== column && row.querySelectorAll('button').length >= 2 && row.parentElement) {
        return {parent: row.parentElement, before: row, inActionRow: true}
      }
      if (action.parentElement) return {parent: action.parentElement, before: action, inActionRow: true}
    }
    // Own profile has no Follow/Message buttons: place the button just before
    // the first feed card, i.e. directly below the profile header.
    const firstCard = column.querySelector('[componentkey]')
    if (firstCard?.parentElement) return {parent: firstCard.parentElement, before: firstCard, inActionRow: false}
    return {parent: column, before: column.firstElementChild || undefined, inActionRow: false}
  }
  if (detectPlatform().id === 'instagram') {
    const buttons = Array.from(column.querySelectorAll('button'))
    const action = buttons.find((b) => /follow|following|message|followed/i.test((b.textContent || '').trim())) || buttons[0]
    if (action?.parentElement) return {parent: action.parentElement, before: action, inActionRow: true}
    return {parent: column, inActionRow: false}
  }
  const header = column.querySelector('[data-testid="ProfileHeader"]') || column
  const row = header.querySelector('[data-testid="profileHeaderActions"]')
    || header.querySelector('[role="group"]')
    || Array.from(header.querySelectorAll('div')).find((element) => {
      const buttons = element.querySelectorAll('button')
      return buttons.length >= 2 && buttons.length <= 6 && Array.from(buttons).some((button) => /following|follow/i.test(button.textContent || ''))
    })
  if (row?.parentElement) {
    return {parent: row.parentElement, before: row, inActionRow: true}
  }
  const tweet = column.querySelector('[data-testid="primaryColumn"] [data-testid="tweet"]')
    || column.querySelector('[data-testid="cellInnerDiv"]')
  if (tweet?.parentElement) return {parent: tweet.parentElement, before: tweet, inActionRow: false}
  return {parent: column, inActionRow: false}
}

export function destroyProfileButtons(): void {
  if (debounce) clearTimeout(debounce)
  columnObserver?.disconnect()
  bodyObserver?.disconnect()
  roots.slice().forEach((entry) => teardown(entry.container))
}
