import { StrictMode, type ReactNode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { type Access, canAccess, Layout } from './components/Layout';
import { Loading } from './components/ui';
import { useCurrentUser, useSession, SessionProvider } from './lib/session';
import { AbuseReportsPage } from './pages/AbuseReportsPage';
import { AppointmentsPage } from './pages/AppointmentsPage';
import { ArticleEditorPage, ArticlesPage } from './pages/ArticlesPage';
import { CrmStatsPage } from './pages/CrmStatsPage';
import { DealsPage } from './pages/DealsPage';
import { LeadDetailPage } from './pages/LeadDetailPage';
import { LeadsPage } from './pages/LeadsPage';
import { ListingsPage } from './pages/ListingsPage';
import { LoginPage } from './pages/LoginPage';
import { MembersPage } from './pages/MembersPage';
import { ModerationQueuePage } from './pages/ModerationQueuePage';
import { ModerationReviewPage } from './pages/ModerationReviewPage';
import { NoAccessPage, NotFoundPage } from './pages/NotFoundPage';
import { NotificationsPage } from './pages/NotificationsPage';
import { OverviewPage } from './pages/OverviewPage';
import { SettingsPage } from './pages/SettingsPage';
import { StaffPage } from './pages/StaffPage';
import './styles.css';

/** Ẩn trang không thuộc vai trò (API vẫn là nơi kiểm tra quyền). */
function Guard({ access, children }: { access: Access; children: ReactNode }) {
  const user = useCurrentUser();
  return canAccess(user, access) ? children : <NoAccessPage />;
}

function Home() {
  const user = useCurrentUser();
  return canAccess(user, 'admin') ? <OverviewPage /> : <Navigate to="/lead" replace />;
}

function App() {
  const { state } = useSession();
  if (state.kind === 'loading') return <Loading label="Đang khôi phục phiên đăng nhập…" />;
  if (state.kind === 'anonymous') return <LoginPage />;
  if (state.kind === 'forbidden') return <LoginPage forbiddenName={state.user.displayName} />;
  const admin = (element: ReactNode) => <Guard access="admin">{element}</Guard>;
  return (
    <Routes>
      <Route element={<Layout />}>
        <Route index element={<Home />} />
        <Route path="kiem-duyet" element={admin(<ModerationQueuePage />)} />
        <Route path="kiem-duyet/:revisionId" element={admin(<ModerationReviewPage />)} />
        <Route path="tin-dang" element={admin(<ListingsPage />)} />
        <Route path="thanh-vien" element={admin(<MembersPage />)} />
        <Route path="lead" element={<LeadsPage />} />
        <Route path="lead/:leadId" element={<LeadDetailPage />} />
        <Route path="lich-hen" element={<AppointmentsPage />} />
        <Route path="giao-dich" element={<DealsPage />} />
        <Route path="hieu-qua-crm" element={<Guard access="manager"><CrmStatsPage /></Guard>} />
        <Route path="nhan-su" element={admin(<StaffPage />)} />
        <Route path="noi-dung" element={admin(<ArticlesPage />)} />
        <Route path="noi-dung/:articleId" element={admin(<ArticleEditorPage />)} />
        <Route path="bao-cao-vi-pham" element={admin(<AbuseReportsPage />)} />
        <Route path="thong-bao" element={admin(<NotificationsPage />)} />
        <Route path="cai-dat" element={admin(<SettingsPage />)} />
        <Route path="*" element={<NotFoundPage />} />
      </Route>
    </Routes>
  );
}

createRoot(document.getElementById('root') as HTMLElement).render(
  <StrictMode>
    <BrowserRouter basename="/admin">
      <SessionProvider>
        <App />
      </SessionProvider>
    </BrowserRouter>
  </StrictMode>,
);
