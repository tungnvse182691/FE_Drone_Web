# PM12 read API

Import from `@/api/pm12`. Use the operation IDs from Web `openapi.pm12.yaml` version `4.1.0-fe-handoff.4+pm12`, including the original casing and the W12/W40 names. Each operation has a typed input and returns its own wire DTO. Responses preserve fields such as `asOf`, reporting `availability`, and nullable source details.

## Screen queries

```tsx
import { useInfiniteQuery, useQuery } from '@tanstack/react-query'
import { useShallow } from 'zustand/react/shallow'
import { pm12InfiniteQueryOptions, pm12QueryOptions, selectPm12Session } from '@/api/pm12'
import { useAuthStore } from '@/store/authStore'

// Inside a component with the app's existing QueryClientProvider.
const session = useAuthStore(useShallow(selectPm12Session))
const crewTasks = useInfiniteQuery(pm12InfiniteQueryOptions(session, 'SearchOperationsTasks', {
  projectId,
  kind: 'MEASURE',
  search,
  limit: 25,
}))
const rows = crewTasks.data?.pages.flatMap(page => page.items ?? []) ?? []
// Call crewTasks.fetchNextPage() when hasNextPage is true and isFetchingNextPage is false.

const summary = useQuery(pm12QueryOptions(session, 'GetPortfolioOperationsSummary', {
  projectIds: [projectId],
}))
```

An infinite query starts at page one when its session, project, filters, sort, or page size changes. It uses TanStack Query's cancellation signal when the previous query loses its last observer. For previous/next controls that manage their own cursor, use `pm12QueryOptions` and clear the cursor whenever one of those inputs changes. Avoid retaining previous query data across scope changes.

Pass `projectIds` only when filtering to a specific portfolio. Omitting it requests all projects the caller may read. Keep the query disabled while a user-selected portfolio has no projects. If a selection becomes unavailable, use a disabled query with a null session or delay mounting the dependent component.

## Imperative reads

```ts
import { readPm12, type Pm12Input } from '@/api/pm12'

const filters: Pm12Input<'W40'> = { projectId, routeId, role: 'CREW', sort: 'name', limit: 25 }
const controller = new AbortController()
const page = await readPm12('W40', filters, controller.signal)
if (page.nextCursor != null) {
  const next = await readPm12('W40', { ...filters, cursor: page.nextCursor }, controller.signal)
  // Use next.items and next.nextCursor for the same session and filters.
}
```

Abort the controller on unmount or any project/filter change. Treat cursors as opaque strings and carry them forward only with the same filters, page size and session. Report queries use `pageSize`. Other paginated operations use `limit`. On a server-rejected cursor, discard the cursor and reload page one. Use the result counts from the portfolio summary for totals.

Use `ListOperationsProjectMembers` for the current Crew/Operator directory, `ListProjectMembers` for the membership read, `ListEligibleProjectMembers` to find candidates for project membership, and `W40` to find eligible assignees on a route. Use `membershipId` for a membership row and `userId` for the person to assign or add. W12 reads AI candidates while `searchProjectAiCandidates` supplies the operations search and its decision flags.

The shared cookie transport controls authentication and may recover a GET after a 401. The API cancels in-flight reads when the auth epoch, account, role or password-change eligibility changes. Handle Axios cancellation as an abandoned read. Server access and validation errors remain available through the original Axios problem response. Live backend permission checks and nested DTO validation belong to backend QA and the consuming workflow, respectively.
