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
