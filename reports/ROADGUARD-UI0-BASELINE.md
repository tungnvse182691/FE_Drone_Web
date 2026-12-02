# ROADGUARD UI-0 baseline

- Checkout: feature/roadguard-ui-performance
- Base HEAD: b54979962708cf6603b757d20d49e3aa6c1a9115
- Upstream source: origin/perf/pm-sup-loading
- Vite profile: --mode ubuntu, localhost HTTPS port 3000
- Proxy target: https://roadguardsystem.tail79aea8.ts.net
- Existing WIP: artifacts/ and docs/superpowers/
- Inventory: reports/ROADGUARD-UI-INVENTORY.json

## Verification

- TypeScript noEmit: PASS
- Production build mode ubuntu: PASS
- Node tests: 31 passed, 0 failed
- git diff --check: PASS
- Build warning: several chunks exceed 500 kB. This is recorded for the performance track and is not changed in UI-0.

## Runtime baseline limits

The browser session available during UI-0 opened the login route. No authenticated PM/Supervisor session was available for screenshots or role-specific runtime samples. Protected-route screenshots and role-specific Functional Ready measurements remain BLOCKED_ENV until a valid session is available. The route and sidebar inventory is recorded from source.
