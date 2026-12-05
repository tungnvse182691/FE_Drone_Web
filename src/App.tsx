import React, { lazy, useEffect, useState } from 'react'
import { STORAGE_KEYS, removeFromStorage } from './api/services/storageHelper'
import { useQueryClient } from '@tanstack/react-query'
import { createBrowserRouter, createRoutesFromElements, RouterProvider, Route, Navigate } from 'react-router-dom'
import { useAuthStore } from './store/authStore'
import { ToastContainer } from './components/ui/ToastContainer'
import { RoleCode } from './types/enums'
import {
  ProtectedRoute,
  PublicAuthRoute,
  ForcePasswordRoute,
} from './components/layout/ProtectedRoute'

// Auth Pages
import { Login } from './pages/(auth)/Login'

import { PMLayout } from './pages/(pm)/PMLayout'
import { SupLayout } from './pages/(sup)/SupLayout'
import { registerOfficeMenu, registerOfficeProjectDetail, resetOfficeWarmup } from './api/officeWarmup'

const loadForceChangePassword = () => import('./pages/(auth)/ForceChangePassword').then(module => ({ Component: module.ForceChangePassword }))
const loadAcceptInvitation = () => import('./pages/(auth)/AcceptInvitation').then(module => ({ Component: module.AcceptInvitation }))

function officePage<T extends object, Props>(
  paths: string[],
  load: () => Promise<T>,
  component: (module: T) => React.ComponentType<Props>,
) {
  let readyPage: React.ComponentType<Props> | undefined
  const preload = async () => {
    const module = await load()
    readyPage = component(module)
    return module
  }
  registerOfficeMenu(paths, preload as () => Promise<{ warmOfficeMenu?: (signal: AbortSignal) => Promise<unknown> }>)
  const LazyPage = lazy(() => preload().then(module => ({ default: component(module) })))
  return function OfficePage(props: Props & React.JSX.IntrinsicAttributes) {
    const [Page] = useState(() => readyPage ?? LazyPage)
    return <Page {...props} />
  }
}

// PM Pages
const PMDashboard = lazy(() => import('./pages/(pm)/PMDashboard').then(module => ({ default: module.PMDashboard })))
const ProjectList = officePage(['/pm/projects', '/sup/projects'], () => import('./pages/(pm)/ProjectList'), module => module.ProjectList)
const loadProjectOverview = () => import('./pages/(pm)/ProjectOverview')
registerOfficeProjectDetail(loadProjectOverview)
const ProjectOverview = lazy(() => loadProjectOverview().then(module => ({ default: module.ProjectOverview })))
const AlignmentSegments = lazy(() => import('./pages/(pm)/AlignmentSegments').then(module => ({ default: module.AlignmentSegments })))
const SurveyRequests = officePage(['/pm/surveys', '/sup/surveys'], () => import('./pages/(pm)/SurveyRequests'), module => module.SurveyRequests)
const CreateSurvey = lazy(() => import('./pages/(pm)/CreateSurvey').then(module => ({ default: module.CreateSurvey })))
const AIReviewInbox = officePage(['/pm/ai-inbox', '/sup/cases'], () => import('./pages/(pm)/AIReviewInbox'), module => module.AIReviewInbox)
const DefectDetailVerify = lazy(() => import('./pages/(pm)/DefectDetailVerify').then(module => ({ default: module.DefectDetailVerify })))
const AssignCrew = lazy(() => import('./pages/(pm)/AssignCrew').then(module => ({ default: module.AssignCrew })))
const DroneMissionAIReview = lazy(() => import('./pages/(pm)/DroneMissionAIReview').then(module => ({ default: module.DroneMissionAIReview })))
const FieldTasks = officePage(['/pm/field-tasks', '/sup/field-tasks'], () => import('./pages/(pm)/FieldTasks'), module => module.FieldTasks)
const OfflineCoordination = officePage(['/pm/offline', '/sup/offline'], () => import('./pages/(pm)/OfflineCoordination'), module => module.OfflineCoordination)
const FastTrackDispatch = officePage(['/pm/fast-track', '/sup/fast-track'], () => import('./pages/(pm)/FastTrackDispatch'), module => module.FastTrackDispatch)
const RepairProposals = officePage(['/pm/proposals', '/sup/proposals'], () => import('./pages/(pm)/RepairProposals'), module => module.RepairProposals)
const NotificationsHandoffHub = officePage(['/pm/notifications', '/sup/notifications'], () => import('./pages/(pm)/NotificationsHandoffHub'), module => module.NotificationsHandoffHub)

// Supervisor Pages
const SupDashboard = lazy(() => import('./pages/(sup)/SupDashboard').then(module => ({ default: module.SupDashboard })))
const DroneRegistry = officePage(['/sup/drones'], () => import('./pages/(sup)/DroneRegistry'), module => module.DroneRegistry)
const ProposalApprovalDetail = lazy(() => import('./pages/(sup)/ProposalApprovalDetail').then(module => ({ default: module.ProposalApprovalDetail })))
const EvidenceCloseoutDetail = lazy(() => import('./pages/(sup)/EvidenceCloseoutDetail').then(module => ({ default: module.EvidenceCloseoutDetail })))
const AcceptanceList = officePage(['/pm/acceptance', '/sup/acceptance'], () => import('./pages/(sup)/AcceptanceList'), module => module.AcceptanceList)
const RiskAnalytics = lazy(() => import('./pages/(sup)/RiskAnalytics').then(module => ({ default: module.RiskAnalytics })))
const ReportingMenu = officePage(['/pm/reports', '/sup/risk-analytics'], () => import('./pages/(sup)/risk-analytics/ReportingMenu'), module => module.ReportingMenu)
const ResearchValidation = lazy(() => import('./pages/(sup)/ResearchValidation').then(module => ({ default: module.ResearchValidation })))
const ResearchWorkspace = officePage(['/pm/research-validation', '/sup/research-validation'], () => import('./pages/(sup)/research/ResearchWorkspace'), module => module.ResearchWorkspace)
const AuditTrail = officePage(['/pm/audit-trail', '/sup/audit-trail'], () => import('./pages/(sup)/AuditTrail'), module => module.AuditTrail)
const SystemControl = officePage(['/pm/retention', '/sup/system-control'], () => import('./pages/(sup)/SystemControl'), module => module.SystemControl)
const PersonnelManagement = officePage(['/pm/personnel', '/sup/personnel'], () => import('./pages/(sup)/PersonnelManagement'), module => module.PersonnelManagement)
const ProfilePage = officePage(['/pm/profile', '/sup/profile'], () => import('./pages/(pm)/ProfilePage'), module => module.ProfilePage)

function OfficeRedirect({ destination }: { destination: 'dashboard' | 'notifications' }) {
  const { user, isAuthenticated } = useAuthStore()
  const basePath = user?.role === RoleCode.SUPERVISOR ? '/sup' : '/pm'
  return <Navigate to={isAuthenticated ? `${basePath}/${destination}` : '/login'} replace />
}

const router = createBrowserRouter(createRoutesFromElements(
      <>
        {/* Auth routes guarded against already logged in users */}
        <Route element={<PublicAuthRoute />}>
          <Route path="/login" element={<Login />} />
          <Route path="/accept-invitation" lazy={loadAcceptInvitation} />
          <Route path="/invite/:token" lazy={loadAcceptInvitation} />
          <Route path="/auth/setup-password" lazy={loadAcceptInvitation} />
          <Route path="/setup-password" lazy={loadAcceptInvitation} />
        </Route>

        {/* Force password change route */}
        <Route element={<ForcePasswordRoute />}>
          <Route path="/force-change-password" lazy={loadForceChangePassword} />
        </Route>

        {/* Project Manager routes */}
        <Route element={<ProtectedRoute allowedRole={RoleCode.PROJECT_MANAGER} />}>
          <Route path="/pm" element={<PMLayout />}>
            <Route index element={<Navigate to="/pm/dashboard" replace />} />
            <Route path="dashboard" element={<PMDashboard />} />
            <Route path="projects" element={<ProjectList />} />
            <Route path="projects/:id" element={<ProjectOverview />} />
            <Route path="projects/:id/alignment" element={<AlignmentSegments />} />
            <Route path="alignment" element={<AlignmentSegments />} />
            <Route path="surveys" element={<SurveyRequests />} />
            <Route path="surveys/create" element={<CreateSurvey />} />
            <Route path="surveys/:id" element={<DroneMissionAIReview />} />
            <Route path="surveys/:id/review" element={<DroneMissionAIReview />} />
            <Route path="drone-mission" element={<DroneMissionAIReview />} />
            <Route path="drone-mission/:id" element={<DroneMissionAIReview />} />
            <Route path="ai-inbox" element={<AIReviewInbox />} />
            <Route path="defects/:id/verify" element={<DefectDetailVerify />} />
            <Route path="defects/:id/verify-a" element={<DefectDetailVerify />} />
            <Route path="defects/:id/verify-b" element={<DefectDetailVerify />} />
            <Route path="repair-batches/create" element={<Navigate to="/pm/proposals" replace />} />
            <Route path="repair-batches/:id/submit" element={<Navigate to="/pm/proposals" replace />} />
            <Route path="repair-batches/assign" element={<AssignCrew />} />
            <Route path="field-tasks" element={<FieldTasks />} />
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
          <Route path="/sup" element={<SupLayout />}>
            <Route index element={<Navigate to="/sup/dashboard" replace />} />
            <Route path="dashboard" element={<SupDashboard />} />
            <Route path="drones" element={<DroneRegistry />} />
            <Route path="projects" element={<ProjectList />} />
            <Route path="projects/:id" element={<ProjectOverview />} />
            <Route path="projects/:id/alignment" element={<AlignmentSegments />} />
            <Route path="alignment" element={<AlignmentSegments />} />
            <Route path="surveys" element={<SurveyRequests />} />
            <Route path="surveys/:id" element={<DroneMissionAIReview />} />
            <Route path="surveys/:id/review" element={<DroneMissionAIReview />} />
            <Route path="drone-mission" element={<DroneMissionAIReview />} />
            <Route path="drone-mission/:id" element={<DroneMissionAIReview />} />
            <Route path="cases" element={<AIReviewInbox />} />
            <Route path="ai-inbox" element={<AIReviewInbox />} />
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
            <Route path="acceptance/:batchId" element={<EvidenceCloseoutDetail />} />
            <Route path="field-acceptance" element={<Navigate to="/sup/acceptance" replace />} />
            <Route path="research-validation" element={<ResearchWorkspace />} />
            <Route path="rpt-09" element={<ResearchValidation />} />
            <Route path="audit-trail" element={<AuditTrail />} />
            <Route path="rpt-10" element={<AuditTrail />} />
            <Route path="evidence-closeout" element={<EvidenceCloseoutDetail />} />
            <Route path="evidence-closeout/:id" element={<EvidenceCloseoutDetail />} />
            <Route path="reports" element={<RiskAnalytics />} />
            <Route path="risk-analytics" element={<ReportingMenu />} />
            <Route path="system-control" element={<SystemControl />} />
            <Route path="admin" element={<SystemControl />} />
            <Route path="retention" element={<SystemControl />} />
            <Route path="wf-12" element={<SystemControl />} />
            <Route path="legal-hold" element={<SystemControl />} />
            <Route path="personnel" element={<PersonnelManagement />} />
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

        {/* Catch-all */}
        <Route path="*" element={<Navigate to="/" replace />} />
      </>
))

export const App: React.FC = () => {
  const queryClient = useQueryClient()
  useEffect(() => {
    const unsubscribe = useAuthStore.subscribe((state, previous) => {
      if (state.authEpoch !== previous.authEpoch || state.user?.id !== previous.user?.id ||
        state.user?.role !== previous.user?.role || (previous.isAuthenticated && !state.isAuthenticated)) {
        resetOfficeWarmup()
        queryClient.clear()
        Object.values(STORAGE_KEYS).forEach(removeFromStorage)
      }
    })
    void useAuthStore.getState().checkSession()
    return unsubscribe
  }, [queryClient])

  return (
    <>
      <ToastContainer />
      <RouterProvider router={router} />
    </>
  )
}

export default App
