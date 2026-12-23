import { allowedTransitions, autoAdvance, canTransition, isClosed } from './lead-state.js';

describe('lead-state', () => {
  it('không đổi tay NEW → ASSIGNED (phải qua phân công)', () => {
    expect(canTransition('NEW', 'ASSIGNED')).toBe(false);
    expect(canTransition('NEW', 'LOST')).toBe(true);
  });

  it('WON là trạng thái kết thúc; LOST mở lại về CONTACTED', () => {
    expect(allowedTransitions('WON')).toEqual([]);
    expect(canTransition('LOST', 'CONTACTED')).toBe(true);
    expect(canTransition('LOST', 'WON')).toBe(false);
  });

  it('mọi trạng thái đang mở đều chuyển được sang LOST', () => {
    for (const status of ['NEW', 'ASSIGNED', 'CONTACTED', 'QUALIFIED', 'VIEWING_SCHEDULED', 'NEGOTIATING'] as const) {
      expect(canTransition(status, 'LOST')).toBe(true);
    }
  });

  it('tự chuyển chỉ tiến, không lùi, không đụng Lead đã đóng', () => {
    expect(autoAdvance('ASSIGNED', 'CONTACTED')).toBe('CONTACTED');
    expect(autoAdvance('QUALIFIED', 'CONTACTED')).toBeNull();
    expect(autoAdvance('CONTACTED', 'APPOINTMENT')).toBe('VIEWING_SCHEDULED');
    expect(autoAdvance('NEGOTIATING', 'APPOINTMENT')).toBeNull();
    expect(autoAdvance('VIEWING_SCHEDULED', 'DEAL')).toBe('NEGOTIATING');
    expect(autoAdvance('NEGOTIATING', 'DEAL_COMPLETED')).toBe('WON');
    expect(autoAdvance('LOST', 'DEAL_COMPLETED')).toBeNull();
    expect(isClosed('WON')).toBe(true);
  });
});
