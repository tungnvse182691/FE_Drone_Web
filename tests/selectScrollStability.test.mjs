import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'

test('SEL-REGRESSION-01: shared arc Select omits ScrollUpButton/ScrollDownButton to prevent viewport resize oscillation & hover auto-scroll flicker', async () => {
  const selectTsx = await readFile(new URL('../src/components/arc/select/select.tsx', import.meta.url), 'utf8')
  assert.ok(!selectTsx.includes('ScrollUpButton'), 'Select must not render ScrollUpButton (causes layout shift & auto-scroll loop)')
  assert.ok(!selectTsx.includes('ScrollDownButton'), 'Select must not render ScrollDownButton (causes viewport resize oscillation at bottom)')
  assert.ok(selectTsx.includes('SelectPrimitive.Viewport'), 'Select must keep SelectPrimitive.Viewport for native scroll & keyboard navigation')
  assert.ok(selectTsx.includes('position="popper"'), 'Select must preserve popper positioning & collision detection')
})

test('SEL-REGRESSION-02: shared arc Select CSS keeps stable scrollable viewport, overscroll containment, and multiline item layout', async () => {
  const selectCss = await readFile(new URL('../src/components/arc/select/select.module.css', import.meta.url), 'utf8')
  assert.ok(!selectCss.includes('.scrollButton'), 'dead .scrollButton CSS must not remain in select.module.css')
  assert.ok(selectCss.includes('overflow-y: auto'), '.viewport must allow native vertical scroll')
  assert.ok(selectCss.includes('overscroll-behavior: contain'), '.viewport must prevent outer page scroll bleed')
  assert.ok(selectCss.includes('.viewport[data-radix-select-viewport]'), '.viewport must override Radix injected scrollbar-width:none with higher specificity')
  assert.ok(selectCss.includes('scrollbar-width: thin'), '.viewport must show clean native thin scrollbar')
  assert.ok(selectCss.includes('min-height: 0'), '.viewport must remain flex-shrinkable inside .content')
  assert.ok(selectCss.includes('max-height: min(360px, var(--radix-select-content-available-height))'), '.content must clamp height to viewport space')
  assert.ok(selectCss.includes('white-space: normal') && selectCss.includes('min-height: 40px'), '.item must support multiline labels without overlap')
})
