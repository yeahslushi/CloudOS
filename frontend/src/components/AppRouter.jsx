import React, { lazy, Suspense } from 'react';

const TerminalApp   = lazy(() => import('../apps/TerminalApp'));
const BrowserApp    = lazy(() => import('../apps/BrowserApp'));
const FilesApp      = lazy(() => import('../apps/FilesApp'));
const EditorApp     = lazy(() => import('../apps/EditorApp'));
const CalculatorApp = lazy(() => import('../apps/CalculatorApp'));
const SettingsApp   = lazy(() => import('../apps/SettingsApp'));
const AppStoreApp   = lazy(() => import('../apps/AppStoreApp'));
const ChirpApp      = lazy(() => import('../apps/ChirpApp'));
const AdminApp      = lazy(() => import('../apps/AdminApp'));
const ContainerApp  = lazy(() => import('../apps/ContainerApp'));
const NotesApp      = lazy(() => import('../apps/NotesApp'));
const SystemMonitorApp = lazy(() => import('../apps/SystemMonitorApp'));
const CodeApp       = lazy(() => import('../apps/CodeApp'));
const NetworkApp    = lazy(() => import('../apps/NetworkApp'));
const UpdateCenterApp = lazy(() => import('../apps/UpdateCenterApp'));
const PackageCenterApp = lazy(() => import('../apps/PackageCenterApp'));
const OxideGamesApp = lazy(() => import('../apps/OxideGamesApp'));
const PackageInstallerApp = lazy(() => import('../apps/PackageInstallerApp'));
const ControlCenterApp = lazy(() => import('../apps/ControlCenterApp'));
const ProcessManagerApp = lazy(() => import('../apps/ProcessManagerApp'));
const TrashApp = lazy(() => import('../apps/TrashApp'));
const DownloadManagerApp = lazy(() => import('../apps/DownloadManagerApp'));
const ProfileApp = lazy(() => import('../apps/ProfileApp'));
const ActivityTimelineApp = lazy(() => import('../apps/ActivityTimelineApp'));
const SecurityCenterApp = lazy(() => import('../apps/SecurityCenterApp'));
const HealthCenterApp = lazy(() => import('../apps/HealthCenterApp'));
const ProxyInspectorApp = lazy(() => import('../apps/ProxyInspectorApp'));
const WeatherApp = lazy(() => import('../apps/WeatherApp'));
const EdgeNodeDashboardApp = lazy(() => import('../apps/EdgeNodeDashboardApp'));
const DiskUtilityApp = lazy(() => import('../apps/DiskUtilityApp'));
const ClipboardApp = lazy(() => import('../apps/ClipboardApp'));
const WorkspaceDoctorApp = lazy(() => import('../apps/WorkspaceDoctorApp'));
const PreviewApp = lazy(() => import('../apps/PreviewApp'));

const Loading = () => (
  <div style={{
    flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center',
    flexDirection: 'column', gap: 12, color: 'var(--text-muted)',
  }}>
    <div style={{
      width: 28, height: 28, border: '3px solid var(--border)',
      borderTopColor: 'var(--accent)', borderRadius: '50%',
      animation: 'spin 0.7s linear infinite',
    }} />
    <span style={{ fontSize: 12 }}>Loading…</span>
  </div>
);

const appMap = {
  terminal:   TerminalApp,
  browser:    BrowserApp,
  files:      FilesApp,
  editor:     EditorApp,
  calculator: CalculatorApp,
  settings:   SettingsApp,
  appstore:   AppStoreApp,
  chirp:      ChirpApp,
  admin:      AdminApp,
  container:  ContainerApp,
  notes:      NotesApp,
  monitor:    SystemMonitorApp,
  code:       CodeApp,
  network:    NetworkApp,
  updates:    UpdateCenterApp,
  packages:   PackageCenterApp,
  games:      OxideGamesApp,
  'package-installer': PackageInstallerApp,
  control:    ControlCenterApp,
  processes:  ProcessManagerApp,
  trash:      TrashApp,
  downloads:  DownloadManagerApp,
  profile:    ProfileApp,
  activity:   ActivityTimelineApp,
  security:   SecurityCenterApp,
  health:     HealthCenterApp,
  proxy:      ProxyInspectorApp,
  weather:    WeatherApp,
  edge:       EdgeNodeDashboardApp,
  disk:       DiskUtilityApp,
  clipboard:  ClipboardApp,
  doctor:     WorkspaceDoctorApp,
  preview:    PreviewApp,
};

export default function AppRouter({ appType, props, winId, isActive }) {
  const Component = appMap[appType];
  if (!Component) {
    // Iframe app
    if (props?.url) {
      return <iframe src={props.url} style={{ flex: 1, border: 'none', width: '100%', height: '100%' }} title={appType} />;
    }
    return (
      <div style={{ padding: 24, color: 'var(--text-muted)', fontSize: 14 }}>
        Unknown app: <code style={{ background: 'var(--bg-hover)', padding: '2px 6px', borderRadius: 4 }}>{appType}</code>
      </div>
    );
  }
  return (
    <Suspense fallback={<Loading />}>
      <Component {...props} winId={winId} isActive={isActive} />
    </Suspense>
  );
}
