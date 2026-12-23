import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter, Route, Routes } from 'react-router-dom';
import { Layout } from './components/Layout';
import { Loading } from './components/ui';
import { useSession, SessionProvider } from './lib/session';
import { LeadsPage } from './pages/LeadsPage';
import { ListingsPage } from './pages/ListingsPage';
import { LoginPage } from './pages/LoginPage';
import { MembersPage } from './pages/MembersPage';
import { ModerationQueuePage } from './pages/ModerationQueuePage';
import { ModerationReviewPage } from './pages/ModerationReviewPage';
import { OverviewPage } from './pages/OverviewPage';
import { NotFoundPage, PlannedPage } from './pages/PlannedPage';
import { RolesPage } from './pages/RolesPage';
import './styles.css';

const MIGRATION = 'Cần migration mới (bảng dữ liệu chưa có) — đang chờ chủ dự án phê duyệt trước khi áp dụng lên Supabase.';

function App() {
  const { state } = useSession();
  if (state.kind === 'loading') return <Loading label="Đang khôi phục phiên đăng nhập…" />;
  if (state.kind === 'anonymous') return <LoginPage />;
  if (state.kind === 'forbidden') return <LoginPage forbiddenName={state.user.displayName} />;
  return (
    <Routes>
      <Route element={<Layout />}>
        <Route index element={<OverviewPage />} />
        <Route path="kiem-duyet" element={<ModerationQueuePage />} />
        <Route path="kiem-duyet/:revisionId" element={<ModerationReviewPage />} />
        <Route path="tin-dang" element={<ListingsPage />} />
        <Route path="thanh-vien" element={<MembersPage />} />
        <Route path="lead" element={<LeadsPage />} />
        <Route path="lich-hen" element={<PlannedPage title="Lịch hẹn" needs={`Lịch hẹn xem nhà gắn với Lead. ${MIGRATION}`} />} />
        <Route path="giao-dich" element={<PlannedPage title="Giao dịch" needs={`Ghi nhận giao dịch đơn giản (đặt cọc, hoàn tất). ${MIGRATION}`} />} />
        <Route path="nhan-su" element={<RolesPage />} />
        <Route path="noi-dung" element={<PlannedPage title="Nội dung" needs="Tin tức / banner hiện nằm trong dữ liệu tĩnh của website (dist/news-data.js); chưa có API quản lý." />} />
        <Route path="bao-cao-vi-pham" element={<PlannedPage title="Báo cáo vi phạm" needs={`Người xem báo cáo tin vi phạm. ${MIGRATION}`} />} />
        <Route path="thong-bao" element={<PlannedPage title="Thông báo" needs={`Thông báo trong ứng dụng cho thành viên. ${MIGRATION}`} />} />
        <Route path="cai-dat" element={<PlannedPage title="Cài đặt" needs="Cấu hình hệ thống hiện đặt qua biến môi trường của API (ví dụ DEMO_MODE); chưa có API chỉnh sửa." />} />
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
