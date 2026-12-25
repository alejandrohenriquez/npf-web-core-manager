import { Routes, Route, useParams, Navigate, useMatch } from 'react-router-dom';
import { Header } from './components/layout/Header';
import { ProjectDashboardView } from './modules/projects/ProjectDashboardView';
import { ProjectWizardView } from './modules/projects/ProjectWizardView';
import { ProjectOperationsDashboard } from './modules/projects/ProjectOperationsDashboard';
import { RepositoriesMapView } from './modules/projects/RepositoriesMapView';
import { RepositoryDetailView } from './modules/projects/RepositoryDetailView';
import { ConstitutionView } from './modules/constitution/ConstitutionView';
import { BoardView } from './modules/board/BoardView';
import { StoryDetailView } from './modules/stories/StoryDetailView';
import { ChangesCatalogView } from './modules/changes/ChangesCatalogView';
import { ChangeInspectView } from './modules/changes/ChangeInspectView';
import { QuestionsInboxView } from './modules/questions/QuestionsInboxView';
import { RequireAuth } from './modules/auth/RequireAuth';
import { RedirectIfAuthenticated } from './modules/auth/RedirectIfAuthenticated';
import { LoginView } from './modules/auth/LoginView';
import { ForcePasswordChangeView } from './modules/auth/ForcePasswordChangeView';
import { ProfileView } from './modules/profile/ProfileView';
import { ProjectSettingsView } from './modules/settings/ProjectSettingsView';
import { UsersAdminView } from './modules/users/UsersAdminView';
import { NotificationsView } from './modules/notifications/NotificationsView';
import { RealtimeEventsProvider } from './modules/realtime/RealtimeEventsContext';

// ==========================================
// 1. Project Route Wrappers
// ==========================================
function BoardRouteView() {
  const { projectKey } = useParams<{ projectKey: string }>();
  return <BoardView projectKey={projectKey!} />;
}

function StoryDetailRouteView() {
  const { projectKey, storyRef } = useParams<{ projectKey: string; storyRef: string }>();
  return <StoryDetailView projectKey={projectKey!} storyRef={storyRef!} />;
}

function ChangesCatalogRouteView() {
  const { projectKey } = useParams<{ projectKey: string }>();
  return <ChangesCatalogView projectKey={projectKey!} />;
}

function ChangeInspectRouteView() {
  const { projectKey, ref } = useParams<{ projectKey: string; ref: string }>();
  return <ChangeInspectView projectKey={projectKey!} changeRef={ref!} />;
}

function ProjectOperationsDashboardView() {
  const { projectKey } = useParams<{ projectKey: string }>();
  return <ProjectOperationsDashboard projectKey={projectKey!} />;
}

function NotificationsRouteView() {
  const { projectKey } = useParams<{ projectKey: string }>();
  return <NotificationsView projectKey={projectKey!} />;
}

function RepositoriesMapRouteView() {
  const { projectKey } = useParams<{ projectKey: string }>();
  return <RepositoriesMapView projectKey={projectKey!} />;
}

function RepositoryDetailRouteView() {
  const { projectKey, repoRef } = useParams<{ projectKey: string; repoRef: string }>();
  return <RepositoryDetailView projectKey={projectKey!} repoRef={repoRef!} />;
}

function ConstitutionRouteView() {
  const { projectKey } = useParams<{ projectKey: string }>();
  return <ConstitutionView projectKey={projectKey!} />;
}

function ProjectDashboardRedirect() {
  const { projectKey } = useParams<{ projectKey: string }>();
  return <Navigate to={`/projects/${projectKey}`} replace />;
}

// ==========================================
// Main App Component with Routing
// ==========================================
export default function App() {
  const isCockpitRoute = Boolean(useMatch('/projects/:projectKey'));
  const isLoginRoute = Boolean(useMatch('/login'));
  const isChangePasswordRoute = Boolean(useMatch('/change-password'));
  const isCenteredAuthRoute = isLoginRoute || isChangePasswordRoute;

  return (
    <RealtimeEventsProvider>
      <div data-container="app-shell" className="min-h-screen bg-slate-50 flex flex-col font-sans">
        <Header minimal={isLoginRoute} forcePasswordChange={isChangePasswordRoute} />
        <main
          data-container="app-main"
          className={
            isCenteredAuthRoute
              ? 'flex-1 w-full flex items-center justify-center px-4 sm:px-6 py-12'
              : `flex-1 max-w-[1600px] w-full mx-auto px-4 sm:px-6 ${
                  isCockpitRoute ? 'py-4' : 'py-8'
                }`
          }
        >
          <Routes>
            <Route element={<RedirectIfAuthenticated />}>
              <Route path="/login" element={<LoginView />} />
            </Route>
            <Route element={<RequireAuth allowPasswordChange />}>
              <Route path="/change-password" element={<ForcePasswordChangeView />} />
            </Route>
            <Route element={<RequireAuth />}>
              <Route path="/" element={<ProjectDashboardView />} />
              <Route path="/questions" element={<QuestionsInboxView />} />
              <Route path="/profile" element={<ProfileView />} />
              <Route path="/admin/users" element={<UsersAdminView />} />
              <Route path="/projects/new" element={<ProjectWizardView />} />
              <Route path="/projects/:projectKey" element={<ProjectOperationsDashboardView />} />
              <Route path="/projects/:projectKey/kanban" element={<BoardRouteView />} />
              <Route
                path="/projects/:projectKey/stories/:storyRef"
                element={<StoryDetailRouteView />}
              />
              <Route path="/projects/:projectKey/dashboard" element={<ProjectDashboardRedirect />} />
              <Route path="/projects/:projectKey/changes" element={<ChangesCatalogRouteView />} />
              <Route
                path="/projects/:projectKey/changes/:ref"
                element={<ChangeInspectRouteView />}
              />
              <Route
                path="/projects/:projectKey/repositories"
                element={<RepositoriesMapRouteView />}
              />
              <Route
                path="/projects/:projectKey/repositories/:repoRef"
                element={<RepositoryDetailRouteView />}
              />
              <Route
                path="/projects/:projectKey/constitution"
                element={<ConstitutionRouteView />}
              />
              <Route
                path="/projects/:projectKey/notifications"
                element={<NotificationsRouteView />}
              />
              <Route path="/projects/:projectKey/settings" element={<ProjectSettingsView />} />
            </Route>
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </main>
      </div>
    </RealtimeEventsProvider>
  );
}
