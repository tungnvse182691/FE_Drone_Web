# ROADGUARD BLOCKERS

## ENV-UI0-001

- Group: UI-0 runtime baseline
- Role: PM and Supervisor
- Route: protected PM/Sup routes
- Severity: medium
- Classification: BLOCKED_ENV
- Evidence: available browser page is https://localhost:3000/login and reports an expired Web session. Source inventory and static checks are available.
- Impact: authenticated screenshots, role-specific action matrix and live Functional Ready samples cannot be marked complete.
- Required next input: a valid Web PM and Supervisor session in the browser, or permission to use the supplied demo accounts for login checks.
- FE work completed: source inventory, baseline build/typecheck/tests and presentation audit.
- Status: open

## ENV-UI0-001 update

- UI-0 static inventory and UI-1 source checks are complete.
- The blocker remains only for authenticated runtime screenshots, role-specific action checks and live performance measurements.
- UI-1 commits 545c59c and 04f68a3 were pushed on feature/roadguard-ui-performance.
