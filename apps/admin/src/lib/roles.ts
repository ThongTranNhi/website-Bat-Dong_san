import type { CurrentUser, RoleCode } from './types';

const RANK: RoleCode[] = ['MEMBER', 'EMPLOYEE', 'TEAM_LEAD', 'ADMIN', 'SUPER_ADMIN'];

export const roleRank = (role: RoleCode) => RANK.indexOf(role);
export const highestRank = (roles: RoleCode[]) => Math.max(...roles.map(roleRank), 0);

/** Trưởng nhóm trở lên: phân công Lead, tạo Lead, xem toàn bộ Lead và thống kê (theo permission đã seed). */
export const isManager = (user: CurrentUser) => roleRank(user.role) >= roleRank('TEAM_LEAD');
