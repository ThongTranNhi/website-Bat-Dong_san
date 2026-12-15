import type { Metadata } from 'next';
import { ProfileSettings } from '@/features/account/ProfileSettings';

export const metadata: Metadata = { title: 'Hồ sơ cá nhân — Asteria Property' };

export default function ProfilePage() {
  return <ProfileSettings />;
}
