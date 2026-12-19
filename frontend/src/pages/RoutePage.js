import DashboardPage from './DashboardPage';
import WorkspacePage from './WorkspacePage';

export function RouteDashboard({ path }) {
  return <DashboardPage path={path} />;
}

export function RouteWorkspace({ path, mode = 'standard' }) {
  return <WorkspacePage path={path} mode={mode} />;
}
