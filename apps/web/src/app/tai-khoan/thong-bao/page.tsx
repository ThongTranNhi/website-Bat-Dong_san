import type { Metadata } from 'next';
import { NotificationsCenter } from '@/features/account/NotificationsCenter';

export const metadata: Metadata = { title: 'Thông báo — Asteria Property' };

export default function NotificationsPage() {
  return <NotificationsCenter />;
}
