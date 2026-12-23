import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { ProtectedLayout, AuthLayout } from './layouts/RouteGuards';
import { ErrorBoundary } from './components/ui/ErrorBoundary';
import { AppNotifications } from './components/ui/AppNotifications';

// Auth pages
import LoginPage from './pages/auth/LoginPage';
import RegisterPage from './pages/auth/RegisterPage';
import ForgotPasswordPage from './pages/auth/ForgotPasswordPage';

// App pages
import DashboardPage from './pages/dashboard/DashboardPage';
import ProjectsPage from './pages/projects/ProjectsPage';
import ProjectDetailPage from './pages/projects/ProjectDetailPage';
import PeoplePage from './pages/employees/PeoplePage';
import EmployeeProfilePage from './pages/employees/EmployeeProfilePage';
import TeamsPage from './pages/teams/TeamsPage';
import DepartmentsPage from './pages/departments/DepartmentsPage';
import DepartmentDetailsPage from './pages/departments/DepartmentDetailsPage';
import MyWorkPage from './pages/mywork/MyWorkPage';
import SettingsPage from './pages/settings/SettingsPage';
import AccessRolesPage from './pages/admin/AccessRolesPage';
import AnalyticsPage from './pages/analytics/AnalyticsPage';
import BugsPage from './pages/bugs/BugsPage';
import BugDetailsPage from './pages/bugs/BugDetailsPage';

import PerformanceDashboardPage from './pages/performance/PerformanceDashboardPage';
import OrganizationDashboardPage from './pages/performance/OrganizationDashboardPage';
import GoalManagementPage from './pages/performance/GoalManagementPage';
import ReviewCyclesPage from './pages/performance/ReviewCyclesPage';
import EmployeeSelfReviewPage from './pages/performance/EmployeeSelfReviewPage';
import EmployeeManagerReviewPage from './pages/performance/EmployeeManagerReviewPage';
import EmployeeAcknowledgementPage from './pages/performance/EmployeeAcknowledgementPage';
import ManagerProactiveDashboardPage from './pages/performance/ManagerProactiveDashboardPage';
import PerformanceLayout from './pages/performance/PerformanceLayout';

import GlobalCalendarPage from './pages/calendar/GlobalCalendarPage';
import AttendancePage from './pages/attendance/AttendancePage';
import InternLearningTrackerPage from './pages/learning/InternLearningTrackerPage';
import AssistantPage from './pages/assistant/AssistantPage';

// Project Manager pages
import AllTasksPage from './pages/projectManager/AllTasksPage';
import PendingTodayPage from './pages/projectManager/PendingTodayPage';
import ResourceUtilizationPage from './pages/projectManager/ResourceUtilizationPage';
import DeliveryRisksPage from './pages/projectManager/DeliveryRisksPage';
import MilestonesPage from './pages/projectManager/MilestonesPage';
import EmployeeEvaluationPage from './pages/projectManager/EmployeeEvaluationPage';
import TeamsRepliesPage from './pages/projectManager/TeamsRepliesPage';
import ReminderHistoryPage from './pages/projectManager/ReminderHistoryPage';
import ExecutiveSummaryPage from './pages/projectManager/ExecutiveSummaryPage';
import ActivityLogPage from './pages/projectManager/ActivityLogPage';
import TeamsTokenPage from './pages/projectManager/TeamsTokenPage';
import PMLayout from './pages/projectManager/PMLayout';


const queryClient = new QueryClient({
  defaultOptions: {
    queries: { staleTime: 30_000, retry: 1 },
  },
});

export default function App() {
  return (
    <ErrorBoundary>
      <QueryClientProvider client={queryClient}>
        <BrowserRouter>
          <AppNotifications />
          <Routes>
            {/* Auth routes — redirect to / if already logged in */}
            <Route element={<AuthLayout />}>
              <Route path="/login" element={<LoginPage />} />
              <Route path="/register" element={<RegisterPage />} />
              <Route path="/forgot-password" element={<ForgotPasswordPage />} />
            </Route>

            {/* Protected app routes */}
            <Route element={<ProtectedLayout />}>
              <Route path="/" element={<DashboardPage />} />
              <Route path="/analytics" element={<AnalyticsPage />} />
              <Route path="/projects" element={<ProjectsPage />} />
              <Route path="/projects/:id" element={<ProjectDetailPage />} />

              <Route path="/people" element={<PeoplePage />} />
              <Route path="/people/:id" element={<EmployeeProfilePage />} />
              <Route path="/bugs" element={<BugsPage />} />
              <Route path="/bugs/:id" element={<BugDetailsPage />} />
              <Route path="/teams" element={<TeamsPage />} />
              <Route path="/departments" element={<DepartmentsPage />} />
              <Route path="/departments/:id" element={<DepartmentDetailsPage />} />
              <Route path="/my-work" element={<MyWorkPage />} />
              <Route path="/calendar" element={<GlobalCalendarPage />} />
              <Route path="/attendance" element={<AttendancePage />} />
              <Route path="/settings" element={<SettingsPage />} />
              <Route path="/access-roles" element={<AccessRolesPage />} />
              <Route path="/profile" element={<Navigate to="/settings" replace />} />
              <Route path="/people/me" element={<Navigate to="/settings" replace />} />
              <Route path="/performance" element={<PerformanceLayout />}>
                <Route index element={<Navigate to="/performance/me" replace />} />
                <Route path="me" element={<PerformanceDashboardPage />} />
                <Route path="goals" element={<GoalManagementPage />} />
                <Route path="organization" element={<OrganizationDashboardPage />} />
                <Route path="manager/proactive" element={<ManagerProactiveDashboardPage />} />
                <Route path="review-cycles" element={<ReviewCyclesPage />} />
                <Route path="reviews/:reviewId/self-review" element={<EmployeeSelfReviewPage />} />
                <Route path="reviews/:reviewId/manager-review" element={<EmployeeManagerReviewPage />} />
                <Route path="reviews/:reviewId/acknowledgement" element={<EmployeeAcknowledgementPage />} />
              </Route>
              <Route path="/learning-tracker" element={<Navigate to="/interns" replace />} />
              <Route path="/interns" element={<InternLearningTrackerPage />} />
              <Route path="/assistant" element={<AssistantPage />} />

              {/* Redirect legacy PM my-work route to unified hub */}
              <Route path="/project-manager/my-work" element={<Navigate to="/my-work" replace />} />


              {/* Project Manager module routes */}
              <Route path="/project-manager" element={<PMLayout />}>
                <Route index element={<Navigate to="/project-manager/all-tasks" replace />} />

                <Route path="all-tasks" element={<AllTasksPage />} />
                <Route path="pending-today" element={<PendingTodayPage />} />
                <Route path="resource-utilization" element={<ResourceUtilizationPage />} />
                <Route path="delivery-risks" element={<DeliveryRisksPage />} />
                <Route path="milestones" element={<MilestonesPage />} />
                <Route path="employee-evaluation" element={<EmployeeEvaluationPage />} />
                <Route path="teams-replies" element={<TeamsRepliesPage />} />
                <Route path="reminder-history" element={<ReminderHistoryPage />} />
                <Route path="executive-summary" element={<ExecutiveSummaryPage />} />
                <Route path="activity-log" element={<ActivityLogPage />} />
                <Route path="teams-token" element={<TeamsTokenPage />} />

              </Route>
            </Route>

            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </BrowserRouter>
      </QueryClientProvider>
    </ErrorBoundary>
  );
}

