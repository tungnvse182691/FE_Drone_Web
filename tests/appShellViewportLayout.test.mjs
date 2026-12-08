import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'

const read = (rel) => readFile(new URL(`../${rel}`, import.meta.url), 'utf8')

test('OfficeLayout locks desktop App Shell to viewport height and isolates vertical scroll to #main-content', async () => {
  const layout = await read('src/components/layout/OfficeLayout.tsx')
  assert.match(layout, /rg-office-layout min-h-dvh md:h-dvh md:overflow-hidden/)
  assert.match(layout, /md:h-full md:min-h-0 md:overflow-hidden/)
  assert.match(layout, /id="main-content"\s+className="flex-1 min-h-0 min-w-0 w-full md:overflow-y-auto md:overscroll-contain"/)
  assert.match(layout, /id="rg-main-stage"[\s\S]*?max-w-\[1640px\]/)
  assert.match(layout, /scrollMainTo\(0,\s*'auto'\)/)
})

test('Sidebar and SidebarInset preserve full viewport height and min-h-0 flex constraint on desktop', async () => {
  const sidebar = await read('src/components/ui/sidebar.tsx')
  assert.match(sidebar, /fixed inset-y-0 z-10 hidden h-dvh/)
  assert.match(sidebar, /relative flex min-h-0 min-w-0 w-full flex-1 flex-col bg-transparent/)
})

test('Dialog and OverlayKit keep modal header fixed, body scrollable, and footer sticky within viewport', async () => {
  const dialogCss = await read('src/components/arc/dialog/dialog.module.css')
  const overlayKit = await read('src/components/ui/OverlayKit.tsx')
  assert.match(dialogCss, /\.content\s*\{[^}]*display:\s*flex;\s*flex-direction:\s*column;[^}]*overflow:\s*hidden;/)
  assert.match(dialogCss, /\.body\s*\{[^}]*min-height:\s*0;\s*overflow-y:\s*auto;/)
  assert.match(overlayKit, /sticky bottom-0 z-10/)
})
