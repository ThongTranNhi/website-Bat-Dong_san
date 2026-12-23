import type { LeadStatus } from '../leads/lead.schemas.js';

/**
 * Chuyển trạng thái Lead hợp lệ khi nhân viên đổi trạng thái thủ công (Kanban / danh sách).
 * - NEW → ASSIGNED chỉ qua phân công (không đổi tay).
 * - Mọi trạng thái đang mở → LOST (cần lý do).
 * - WON là kết thúc; LOST mở lại được về CONTACTED (quản lý / người phụ trách).
 */
const TRANSITIONS: Record<LeadStatus, readonly LeadStatus[]> = {
  NEW: ['LOST'],
  ASSIGNED: ['CONTACTED', 'LOST'],
  CONTACTED: ['QUALIFIED', 'VIEWING_SCHEDULED', 'LOST'],
  QUALIFIED: ['VIEWING_SCHEDULED', 'NEGOTIATING', 'LOST'],
  VIEWING_SCHEDULED: ['QUALIFIED', 'NEGOTIATING', 'LOST'],
  NEGOTIATING: ['VIEWING_SCHEDULED', 'WON', 'LOST'],
  WON: [],
  LOST: ['CONTACTED'],
};

export const OPEN_STATUSES: readonly LeadStatus[] = ['NEW', 'ASSIGNED', 'CONTACTED', 'QUALIFIED', 'VIEWING_SCHEDULED', 'NEGOTIATING'];

export function allowedTransitions(from: LeadStatus): readonly LeadStatus[] {
  return TRANSITIONS[from];
}

export function canTransition(from: LeadStatus, to: LeadStatus): boolean {
  return TRANSITIONS[from].includes(to);
}

export function isClosed(status: LeadStatus): boolean {
  return status === 'WON' || status === 'LOST';
}

/**
 * Trạng thái tự chuyển khi có sự kiện, chỉ khi Lead còn ở giai đoạn sớm hơn (không lùi trạng thái).
 * Trả null nếu giữ nguyên.
 */
export function autoAdvance(current: LeadStatus, event: 'CONTACTED' | 'APPOINTMENT' | 'DEAL' | 'DEAL_COMPLETED'): LeadStatus | null {
  const order: LeadStatus[] = ['NEW', 'ASSIGNED', 'CONTACTED', 'QUALIFIED', 'VIEWING_SCHEDULED', 'NEGOTIATING', 'WON'];
  if (isClosed(current)) return null;
  const target: LeadStatus =
    event === 'CONTACTED' ? 'CONTACTED' : event === 'APPOINTMENT' ? 'VIEWING_SCHEDULED' : event === 'DEAL' ? 'NEGOTIATING' : 'WON';
  return order.indexOf(target) > order.indexOf(current) ? target : null;
}
