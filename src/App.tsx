import React, { lazy, useEffect } from 'react'
import { STORAGE_KEYS, removeFromStorage } from './api/services/storageHelper'
import { attachSelectiveStaticPersistence, hydrateVerifiedStaticCache, purgePersistedStaticCache, shouldPurgeSessionCache } from './api/queryPersistence'
import { useQueryClient } from '@tanstack/react-query'
import {
  createBrowserRouter,
  createRoutesFromElements,
  RouterProvider,
  Route,
  Navigate,
  useSearchParams,
} from 'react-router-dom'
import { useAuthStore } from './store/authStore'
import { useToastStore } from './store/toastStore'
import { ToastContainer, ToastSystemProvider } from './components/ui/ToastContainer'
import { NetworkStatusBanner } from './components/ui/NetworkStatusBanner'
import { NotFoundPage, RouteSuspenseFallback } from './components/ui/StateBlocks'
import { RouteErrorBoundary } from './components/ui/ErrorBoundaries'
import { useHoloSpotlight } from './hooks/useHoloSpotlight'
import { RoleCode } from './types/enums'
import {
  ProtectedRoute,
  PublicAuthRoute,
  ForcePasswordRoute,
} from './components/layout/ProtectedRoute'

// Auth Pages
const Login = lazy(() => import('./pages/(auth)/Login').then(module => ({ default: module.Login })))
const ForceChangePassword = lazy(() => import('./pages/(auth)/ForceChangePassword').then(module => ({ default: module.ForceChangePassword })))
const AcceptInvitation = lazy(() => import('./pages/(auth)/AcceptInvitation').then(module => ({ default: module.AcceptInvitation })))

const PMLayout = lazy(() => import('./pages/(pm)/PMLayout').then(module => ({ default: module.PMLayout })))
const SupLayout = lazy(() => import('./pages/(sup)/SupLayout').then(module => ({ default: module.SupLayout })))
// PM Pages
const PmDefects = lazy(() => import('./pages/(pm)/PmDefects'))
const SupervisorHistory = lazy(() => import('./pages/(sup)/SupervisorHistory'))
const SupervisorDefects = lazy(() => import('./pages/(sup)/SupervisorDefects'))
const OfficeMap = lazy(() => import('./pages/(pm)/OfficeMap'))
const PMDashboard = lazy(() => import('./pages/(pm)/PMDashboard').then(module => ({ default: module.PMDashboard })))
const OfficeDashboardRoute = lazy(() => import('./pages/(pm)/dashboard/OfficeCalendarPage').then(module => ({ default: module.OfficeDashboardRoute })))
const OfficeCalendarPage = lazy(() => import('./pages/(pm)/dashboard/OfficeCalendarPage').then(module => ({ default: module.default })))
const ProjectList = lazy(() => import('./pages/(pm)/ProjectList').then(module => ({ default: module.ProjectList })))
const ProjectOverview = lazy(() => import('./pages/(pm)/ProjectOverview').then(module => ({ default: module.ProjectOverview })))
const AlignmentSegments = lazy(() => import('./pages/(pm)/AlignmentSegments').then(module => ({ default: module.AlignmentSegments })))
const SurveyRequests = lazy(() => import('./pages/(pm)/SurveyRequests').then(module => ({ default: module.SurveyRequests })))
const CreateSurvey = lazy(() => import('./pages/(pm)/CreateSurvey').then(module => ({ default: module.CreateSurvey })))
const AIReviewInbox = lazy(() => import('./pages/(pm)/AIReviewInbox').then(module => ({ default: module.AIReviewInbox })))
const PublicationProgress = lazy(() => import('./pages/(pm)/PublicationProgress').then(module => ({ default: module.PublicationProgress })))

function lazyWithRetry<T extends React.ComponentType<any>>(factory: () => Promise<{ default: T }>) {
  return lazy(async () => {
    try {
      return await factory()
    } catch (firstError) {
      await new Promise((resolve) => setTimeout(resolve, 250))
      try {
        return await factory()
      } catch {
        throw firstError
      }
    }
  })
}

const DefectDetailVerify = lazyWithRetry(() => import('./pages/(pm)/DefectDetailVerify').then(module => ({ default: module.DefectDetailVerify })))
const AssignCrew = lazy(() => import('./pages/(pm)/AssignCrew').then(module => ({ default: module.AssignCrew })))
const DroneMissionAIReview = lazyWithRetry(() => import('./pages/(pm)/DroneMissionAIReview').then(module => ({ default: module.DroneMissionAIReview })))
const FieldTasks = lazy(() => import('./pages/(pm)/FieldTasks').then(module => ({ default: module.FieldTasks })))
const OfflineCoordination = lazy(() => import('./pages/(pm)/OfflineCoordination').then(module => ({ default: module.OfflineCoordination })))
const FastTrackDispatch = lazy(() => import('./pages/(pm)/FastTrackDispatch').then(module => ({ default: module.FastTrackDispatch })))
const RepairProposals = lazy(() => import('./pages/(pm)/RepairProposals').then(module => ({ default: module.RepairProposals })))
const NotificationsHandoffHub = lazy(() => import('./pages/(pm)/NotificationsHandoffHub').then(module => ({ default: module.NotificationsHandoffHub })))

// Supervisor Pages
const DispatchPage = lazy(() => import('./features/dispatch/DispatchGuard').then(module => ({ default: module.DispatchGuard })))
const SupDashboard = lazy(() => import('./pages/(sup)/SupDashboard').then(module => ({ default: module.SupDashboard })))
const DroneRegistry = lazy(() => import('./pages/(sup)/DroneRegistry').then(module => ({ default: module.DroneRegistry })))
const ProposalApprovalDetail = lazy(() => import('./pages/(sup)/ProposalApprovalDetail').then(module => ({ default: module.ProposalApprovalDetail })))
const EvidenceCloseoutDetail = lazy(() => import('./pages/(sup)/EvidenceCloseoutDetail').then(module => ({ default: module.EvidenceCloseoutDetail })))
const AcceptanceList = lazy(() => import('./pages/(sup)/AcceptanceList').then(module => ({ default: module.AcceptanceList })))
const RiskAnalytics = lazy(() => import('./pages/(sup)/RiskAnalytics').then(module => ({ default: module.RiskAnalytics })))
const ReportingMenu = lazy(() => import('./pages/(sup)/risk-analytics/ReportingMenu').then(module => ({ default: module.ReportingMenu })))
const ResearchValidation = lazy(() => import('./pages/(sup)/ResearchValidation').then(module => ({ default: module.ResearchValidation })))
const ResearchWorkspace = lazy(() => import('./pages/(sup)/research/ResearchWorkspace').then(module => ({ default: module.ResearchWorkspace })))
const AuditTrail = lazy(() => import('./pages/(sup)/AuditTrail').then(module => ({ default: module.AuditTrail })))
const SystemControl = lazy(() => import('./pages/(sup)/SystemControl').then(module => ({ default: module.SystemControl })))
const PersonnelManagement = lazy(() => import('./pages/(sup)/PersonnelManagement').then(module => ({ default: module.PersonnelManagement })))
const AdminAccountsPage = lazy(() => import('./features/admin-v2/AdminAccountsPage').then(module => ({ default: module.AdminAccountsPage })))
const ProfilePage = lazy(() => import('./pages/(pm)/ProfilePage').then(module => ({ default: module.ProfilePage })))

const SYSTEM_LAB_ENABLED = import.meta.env.DEV || import.meta.env.VITE_ENABLE_SYSTEM_LAB === 'true'
const SystemExperienceLab = SYSTEM_LAB_ENABLED
  ? lazy(() => import('./pages/(dev)/SystemExperienceLab').then(module => ({ default: module.SystemExperienceLab })))
  : null
const FormsControlsLab = SYSTEM_LAB_ENABLED
  ? lazy(() => import('./pages/(dev)/FormsControlsLab').then(module => ({ default: module.FormsControlsLab })))
  : null

function OfficeRedirect({ destination }: { destination: 'dashboard' | 'notifications' }) {
  const user = useAuthStore((s) => s.user)
  const isAuthenticated = useAuthStore((s) => s.isAuthenticated)
  const basePath = user?.role === RoleCode.SUPERVISOR ? '/sup' : '/pm'
  return <Navigate to={isAuthenticated ? `${basePath}/${destination}` : '/login'} replace />
}

const FastTrackPolicy = lazy(() => import('./pages/(pm)/policy/FastTrackPolicy'))

function PMFieldTasksRoute() {
  const [params] = useSearchParams()
  return params.get('view') === 'policy' ? <FastTrackPolicy /> : <FieldTasks />
}

const router = createBrowserRouter(createRoutesFromElements(
  <>
    {/* Auth routes guarded against already logged in users */}
    <Route element={<PublicAuthRoute />}>
      <Route path="/login" element={<React.Suspense fallback={<RouteSuspenseFallback variant="dashboard" />}><Login /></React.Suspense>} />
      <Route path="/accept-invitation" element={<React.Suspense fallback={<RouteSuspenseFallback variant="dashboard" />}><AcceptInvitation /></React.Suspense>} />
      <Route path="/invite/:token" element={<React.Suspense fallback={<RouteSuspenseFallback variant="dashboard" />}><AcceptInvitation /></React.Suspense>} />
      <Route path="/auth/setup-password" element={<React.Suspense fallback={<RouteSuspenseFallback variant="dashboard" />}><AcceptInvitation /></React.Suspense>} />
      <Route path="/setup-password" element={<React.Suspense fallback={<RouteSuspenseFallback variant="dashboard" />}><AcceptInvitation /></React.Suspense>} />
    </Route>

    {/* Force password change route */}
    <Route element={<ForcePasswordRoute />}>
      <Route path="/force-change-password" element={<React.Suspense fallback={<RouteSuspenseFallback variant="dashboard" />}><ForceChangePassword /></React.Suspense>} />
    </Route>

    {/* Project Manager routes */}
    <Route element={<ProtectedRoute allowedRole={RoleCode.PROJECT_MANAGER} />}>
      <Route path="/pm" element={<React.Suspense fallback={<RouteSuspenseFallback variant="dashboard" />}><PMLayout /></React.Suspense>}>
        <Route index element={<Navigate to="/pm/dashboard" replace />} />
        <Route path="dashboard" element={<OfficeDashboardRoute role="pm"><PMDashboard /></OfficeDashboardRoute>} />
        <Route path="calendar" element={<OfficeCalendarPage role="pm" />} />
        <Route path="projects" element={<ProjectList />} />
        <Route path="projects/:id" element={<ProjectOverview />} />
        <Route path="projects/:id/alignment" element={<AlignmentSegments />} />
        <Route path="map" element={<OfficeMap />} />
        <Route path="alignment" element={<AlignmentSegments />} />
        <Route path="surveys" element={<SurveyRequests />} />
        <Route path="surveys/create" element={<CreateSurvey />} />
        <Route path="surveys/:id" element={<DroneMissionAIReview />} />
        <Route path="surveys/:id/review" element={<DroneMissionAIReview />} />
        <Route path="drone-mission" element={<DroneMissionAIReview />} />
        <Route path="drone-mission/:id" element={<DroneMissionAIReview />} />
        <Route path="ai-inbox" element={<AIReviewInbox />} />
        <Route path="defects" element={<PmDefects />} />
        <Route path="defects/:id/verify" element={<DefectDetailVerify />} />
        <Route path="defects/:id/verify-a" element={<DefectDetailVerify />} />
        <Route path="defects/:id/verify-b" element={<DefectDetailVerify />} />
        <Route path="repair-batches/create" element={<Navigate to="/pm/proposals" replace />} />
        <Route path="repair-batches/:id/submit" element={<Navigate to="/pm/proposals" replace />} />
        <Route path="repair-batches/assign" element={<AssignCrew />} />
        <Route path="field-tasks" element={<PMFieldTasksRoute />} />
        <Route path="offline" element={<OfflineCoordination />} />
        <Route path="conflicts" element={<Navigate to="/pm/offline" replace />} />
        <Route path="conflict-center" element={<OfflineCoordination key="pm-offline-results" initialSync />} />
        <Route path="fast-track" element={<FastTrackDispatch />} />
        <Route path="dispatch" element={<FastTrackDispatch />} />
        <Route path="proposals" element={<RepairProposals />} />
        <Route path="proposals/:id" element={<ProposalApprovalDetail />} />
        <Route path="work-packages" element={<RepairProposals />} />
        <Route path="work-packages/:id" element={<ProposalApprovalDetail />} />
        <Route path="repair-batches" element={<RepairProposals />} />
        <Route path="repair-batches/:id" element={<ProposalApprovalDetail />} />
        <Route path="work-orders/confirm" element={<EvidenceCloseoutDetail />} />
        <Route path="work-orders/:id/confirm" element={<EvidenceCloseoutDetail />} />
        <Route path="evidence-closeout" element={<EvidenceCloseoutDetail />} />
        <Route path="evidence-closeout/:id" element={<EvidenceCloseoutDetail />} />
        <Route path="acceptance" element={<AcceptanceList />} />
        <Route path="publication" element={<PublicationProgress />} />
        <Route path="acceptance/:batchId" element={<EvidenceCloseoutDetail />} />
        <Route path="research-validation" element={<ResearchWorkspace />} />
        <Route path="rpt-09" element={<ResearchValidation />} />
        <Route path="audit-trail" element={<AuditTrail />} />
        <Route path="rpt-10" element={<AuditTrail />} />
        <Route path="reports" element={<ReportingMenu />} />
        <Route path="risk-analytics" element={<RiskAnalytics />} />
        <Route path="retention" element={<SystemControl />} />
        <Route path="system-control" element={<SystemControl />} />
        <Route path="wf-12" element={<SystemControl />} />
        <Route path="legal-hold" element={<SystemControl />} />
        <Route path="personnel" element={<PersonnelManagement />} />
        <Route path="team" element={<PersonnelManagement />} />
        <Route path="profile" element={<ProfilePage />} />
        <Route path="notifications" element={<NotificationsHandoffHub />} />
      </Route>
    </Route>

    {/* Supervisor routes */}
    <Route element={<ProtectedRoute allowedRole={RoleCode.SUPERVISOR} />}>
      <Route path="/sup" element={<React.Suspense fallback={<RouteSuspenseFallback variant="dashboard" />}><SupLayout /></React.Suspense>}>
        <Route path="cases" element={<DispatchPage />} />
        <Route path="cases/:caseId?" element={<DispatchPage />} />
        <Route path="ai-inbox" element={<DispatchPage />} />
        <Route index element={<Navigate to="/sup/dashboard" replace />} />
        <Route path="dashboard" element={<OfficeDashboardRoute role="sup"><SupDashboard /></OfficeDashboardRoute>} />
        <Route path="calendar" element={<OfficeCalendarPage role="sup" />} />
        <Route path="drones" element={<DroneRegistry />} />
        <Route path="projects" element={<ProjectList />} />
        <Route path="projects/:id" element={<ProjectOverview />} />
        <Route path="projects/:id/alignment" element={<AlignmentSegments />} />
        <Route path="map" element={<OfficeMap />} />
        <Route path="defects" element={<SupervisorDefects />} />
        <Route path="alignment" element={<AlignmentSegments />} />
        <Route path="surveys" element={<SurveyRequests />} />
        <Route path="surveys/:id" element={<DroneMissionAIReview />} />
        <Route path="surveys/:id/review" element={<DroneMissionAIReview />} />
        <Route path="drone-mission" element={<DroneMissionAIReview />} />
        <Route path="drone-mission/:id" element={<DroneMissionAIReview />} />
        <Route path="history" element={<SupervisorHistory />} />
        <Route path="fast-track" element={<FastTrackDispatch />} />
        <Route path="dispatch" element={<FastTrackDispatch />} />
        <Route path="field-tasks" element={<FieldTasks />} />
        <Route path="offline" element={<OfflineCoordination />} />
        <Route path="conflicts" element={<Navigate to="/sup/offline" replace />} />
        <Route path="conflict-center" element={<OfflineCoordination key="sup-offline-results" initialSync />} />
        <Route path="proposals" element={<RepairProposals />} />
        <Route path="proposals/:id" element={<ProposalApprovalDetail />} />
        <Route path="work-packages" element={<RepairProposals />} />
        <Route path="work-packages/:id" element={<ProposalApprovalDetail />} />
        <Route path="repair-batches" element={<RepairProposals />} />
        <Route path="approvals" element={<Navigate to="/sup/proposals" replace />} />
        <Route path="approvals/:id" element={<ProposalApprovalDetail />} />
        <Route path="approvals/:id/reject" element={<Navigate to="/sup/proposals" replace />} />
        <Route path="acceptance" element={<AcceptanceList />} />
        <Route path="closed" element={<AcceptanceList />} />
        <Route path="acceptance/:batchId" element={<EvidenceCloseoutDetail />} />
        <Route path="field-acceptance" element={<Navigate to="/sup/acceptance" replace />} />
        <Route path="research-validation" element={<ResearchWorkspace />} />
        <Route path="rpt-09" element={<ResearchValidation />} />
        <Route path="audit-trail" element={<AuditTrail />} />
        <Route path="rpt-10" element={<AuditTrail />} />
        <Route path="evidence-closeout" element={<EvidenceCloseoutDetail />} />
        <Route path="evidence-closeout/:id" element={<EvidenceCloseoutDetail />} />
        <Route path="reports" element={<RiskAnalytics />} />
        <Route path="exports" element={<ReportingMenu />} />
        <Route path="risk-analytics" element={<ReportingMenu />} />
        <Route path="system-control" element={<SystemControl />} />
        <Route path="admin" element={<SystemControl />} />
        <Route path="retention" element={<SystemControl />} />
        <Route path="wf-12" element={<SystemControl />} />
        <Route path="legal-hold" element={<SystemControl />} />
        <Route path="personnel" element={<AdminAccountsPage />} />
        <Route path="team" element={<PersonnelManagement />} />
        <Route path="profile" element={<ProfilePage />} />
        <Route path="signoff" element={<Navigate to="/sup/acceptance" replace />} />
        <Route path="notifications" element={<NotificationsHandoffHub />} />
      </Route>
    </Route>

    {/* Default route */}
    <Route path="/" element={<OfficeRedirect destination="dashboard" />} />

    {/* Top-level Notifications route */}
    <Route path="/notifications" element={<OfficeRedirect destination="notifications" />} />

    {/* Dev/Preview System Experience Lab (excluded from normal production builds) */}
    {SYSTEM_LAB_ENABLED && SystemExperienceLab && FormsControlsLab && (
      <>
        <Route
          path="/system-lab"
          element={
            <React.Suspense fallback={<RouteSuspenseFallback variant="dashboard" />}>
              <RouteErrorBoundary>
                <SystemExperienceLab />
              </RouteErrorBoundary>
            </React.Suspense>
          }
        />
        <Route
          path="/component-lab"
          element={
            <React.Suspense fallback={<RouteSuspenseFallback variant="dashboard" />}>
              <RouteErrorBoundary>
                <FormsControlsLab />
              </RouteErrorBoundary>
            </React.Suspense>
          }
        />
      </>
    )}

    {/* Catch-all 404 */}
    <Route path="*" element={<NotFoundPage />} />
  </>
))

export const App: React.FC = () => {
  const queryClient = useQueryClient()
  useHoloSpotlight()
  useEffect(() => {
    const detachPersistence = attachSelectiveStaticPersistence(queryClient, () => useAuthStore.getState())
    const unsubscribe = useAuthStore.subscribe((state, previous) => {
      const identityChanged = shouldPurgeSessionCache(state, previous)
      if (identityChanged) {
        queryClient.clear()
        useToastStore.getState().clearAll()
        Object.values(STORAGE_KEYS).forEach(removeFromStorage)
        void purgePersistedStaticCache()
      }
      if (
        state.status === 'authenticated' &&
        state.isAuthenticated &&
        !state.mustChangePassword &&
        state.user?.id &&
        (previous.status !== 'authenticated' || identityChanged)
      ) {
        void hydrateVerifiedStaticCache(queryClient, state)
      }
    })
    const unsubscribeRouter = router.subscribe(() => {
      useToastStore.getState().clearRouteScoped()
    })
    void useAuthStore.getState().checkSession()
    return () => {
      detachPersistence()
      unsubscribe()
      unsubscribeRouter()
    }
  }, [queryClient])

  return (
    <ToastSystemProvider>
      <ToastContainer />
      <NetworkStatusBanner />
      <RouterProvider router={router} />
    </ToastSystemProvider>
  )
}

export default App
