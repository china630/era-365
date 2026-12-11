import {
  applyClinicCapacityAlarm,
  clinicCapacityBlockMessage,
  clinicOccupiedLoadPct,
} from '@/lib/integration/clinic-capacity-alarm';
import { DEFAULT_HOTEL_POLICY } from '@/lib/services/hotel-policy.service';
import type { ClinicCapacitySummary } from '@/lib/integration/clinic-capacity-client';

const summary: ClinicCapacitySummary = {
  bookingAllowed: false,
  riskLevel: 'critical',
  guestEquivalent: 40,
  remainingPct: 10,
  totalSlots: 100,
  occupiedSlots: 90,
  message: 'procedure rooms are full',
};

describe('clinic capacity alarm', () => {
  it('is off by default and stays silent', () => {
    expect(DEFAULT_HOTEL_POLICY.clinicCapacityAlarmEnabled).toBe(false);
    expect(DEFAULT_HOTEL_POLICY.clinicCapacityAlarmThresholdPct).toBe(85);
    expect(applyClinicCapacityAlarm(DEFAULT_HOTEL_POLICY, summary)).toBeNull();
    expect(clinicCapacityBlockMessage(DEFAULT_HOTEL_POLICY, summary)).toBeNull();
  });

  it('warns only after the occupied load crosses the hotel threshold', () => {
    const on = {
      clinicCapacityAlarmEnabled: true,
      clinicCapacityAlarmThresholdPct: 85,
    };
    expect(clinicOccupiedLoadPct(summary)).toBe(90);
    const visible = applyClinicCapacityAlarm(on, summary);
    expect(visible?.riskLevel).toBe('critical');
    expect(clinicCapacityBlockMessage(on, summary)).toBe('procedure rooms are full');

    const under = applyClinicCapacityAlarm(on, {
      ...summary,
      bookingAllowed: true,
      riskLevel: 'warning',
      occupiedSlots: 40,
      remainingPct: 60,
    });
    expect(under).toBeNull();
    expect(
      clinicCapacityBlockMessage(on, {
        ...summary,
        bookingAllowed: true,
        occupiedSlots: 90,
      }),
    ).toBeNull();
  });
});
