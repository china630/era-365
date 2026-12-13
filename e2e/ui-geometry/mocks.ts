import type { Page, Route } from '@playwright/test';

const ORG = '00000000-0000-4000-8000-000000000001';

function share(refer: number, perform: number) {
  return { refer, perform };
}

function rateTable() {
  const cell = share(10, 5);
  return {
    consult: cell,
    physio: cell,
    massage: cell,
    lab: cell,
    func: cell,
    lfk: cell,
    cosmo: cell,
    other: share(0, 0),
  };
}

function bonusReport() {
  const line = {
    practitionerId: 'p-1',
    name: 'Doctor One',
    coefficient: 100,
    turnoverByCategory: {
      consult: 12,
      physio: 0,
      massage: 0,
      lab: 0,
      func: 0,
      lfk: 0,
      cosmo: 0,
      other: 0,
    },
    turnover: 12,
    bonus: 1,
  };
  return {
    schedule: {
      vatPercent: 18,
      profitTaxPercent: 20,
      fundPercent: 5,
      labPractitionerId: null,
      usPractitionerId: null,
      coefficients: { 'p-1': 100 },
      memberIds: ['p-1'],
      blocks: [
        {
          id: 'legacy-doctors',
          name: '',
          nameKey: 'doctors',
          performCategory: null,
          memberIds: ['p-1'],
        },
      ],
      walkIn: rateTable(),
      inHouse: rateTable(),
    },
    people: [{ id: 'p-1', fullName: 'Doctor One', staffKind: 'DOCTOR' }],
    month: {
      lines: [line],
      completedTurnover: 12,
      procedureCompletedExtraAzN: 12,
      bonusProcedureTurnover: 12,
      fundTurnover: 0,
      fundBonus: 0,
      total: 1,
    },
  };
}

function num(index: number): string {
  return String(index).padStart(3, '0');
}

function guestRows(count = 60) {
  return Array.from({ length: count }, (_, index) => {
    const n = num(index + 1);
    return {
      id: `guest-${n}`,
      fullName: `Guest ${n}`,
      firstName: 'Guest',
      lastName: n,
      nationality: 'AZ',
      sex: null,
      refCode: `P${n}`,
      phone: null,
      email: null,
    };
  });
}

function reservationRows(count = 60) {
  return guestRows(count).map((guest) => ({
    id: `stay-${guest.lastName}`,
    status: 'IN_HOUSE',
    checkInDate: '2026-12-01T12:00:00.000Z',
    checkOutDate: '2026-12-20T10:00:00.000Z',
    guest: { fullName: guest.fullName, id: guest.id },
    guestId: guest.id,
    room: { roomNumber: guest.lastName },
    paxGuests: [
      {
        id: `pax-${guest.lastName}`,
        firstName: 'Guest',
        lastName: guest.lastName,
        guestId: guest.id,
        guest: { fullName: guest.fullName, id: guest.id },
        isPrimary: true,
      },
    ],
  }));
}

function roomRows(count = 60) {
  return Array.from({ length: count }, (_, index) => {
    const n = num(index + 1);
    return {
      id: `room-${n}`,
      roomNumber: n,
      floor: 1,
      status: 'DIRTY',
      hkCondition: 'DIRTY',
      inventoryStatus: 'IN_SERVICE',
      active: true,
      roomType: { code: 'STD', id: 'rt-std' },
      roomTypeId: 'rt-std',
      reservations: [],
    };
  });
}

function me() {
  return {
    id: 'geometry-user',
    login: 'geometry',
    fullName: 'Geometry Operator',
    role: 'BUSINESS_OWNER',
    permissions: ['screen:lab_orders'],
    organizationName: 'Geometry Org',
    organizationId: ORG,
    isOwner: true,
    isPlatformSuperAdmin: false,
    canViewClinicAdmin: true,
    canRunElektrawebImport: false,
    onlineCheckInEnabled: false,
    hotelWebsiteBuilderEnabled: false,
    enabledPresets: ['outpatient', 'inpatient_day', 'sanatorium_clinical', 'wellness'],
    checkInMode: 'MANUAL',
    staffKind: 'NONE',
    edition: 'mvp',
  };
}

function groupReservationFixture() {
  const reservations = Array.from({ length: 20 }, (_, index) => {
    const n = String(index + 1).padStart(2, '0');
    return {
      id: index === 0 ? 'stay-g01' : `stay-g${n}`,
      status: index === 0 ? 'IN_HOUSE' : 'CONFIRMED',
      checkInDate: '2026-12-01T10:00:00.000Z',
      checkOutDate: '2026-12-20T08:00:00.000Z',
      booker: 'Booker One',
      bookerGuest: { id: 'guest-booker', fullName: 'Booker One' },
      bookerGuestId: 'guest-booker',
      guest: { id: `guest-abv-${n}`, fullName: `ABV ${n}` },
      room: { id: `room-${n}`, roomNumber: n },
      roomType: { code: 'STD' },
      paxGuests: [],
      ratePlan: { code: 'BAR' },
      company: { id: 'co-1', code: 'ACME', name: 'Acme Travel' },
      companyId: 'co-1',
      balance: 10,
    };
  });
  return {
    id: 'grp-20',
    code: 'GRP-20',
    name: 'Spring conference',
    notes: 'Arrive together',
    agencyId: 'ag-1',
    checkInDate: '2026-12-01T10:00:00.000Z',
    checkOutDate: '2026-12-20T08:00:00.000Z',
    agency: { id: 'ag-1', code: 'AG', name: 'Atlas Agency' },
    groupBalance: 200,
    groupTotal: 400,
    reservations,
  };
}

function reservationFull(id: string) {
  const n = (id.match(/(\d{3})$/)?.[1] ?? '001');
  const row = reservationRows().find((item) => item.id === id) ?? reservationRows(1)[0];
  return {
    ...row,
    id,
    guest: { id: `guest-${n}`, fullName: `Guest ${n}`, sex: null },
    guestId: `guest-${n}`,
    room: { id: `room-${n}`, roomNumber: n, status: 'OCCUPIED', hkCondition: 'DIRTY' },
    roomId: `room-${n}`,
    adults: 1,
    children11_6: 0,
    children5_2: 0,
    children1_0: 0,
    folios: [],
    dailyRates: [],
    attachments: [],
    paxGuests: [
      {
        id: `pax-${n}`,
        firstName: 'Guest',
        lastName: n,
        isPrimary: true,
        guestId: `guest-${n}`,
        guest: { id: `guest-${n}`, fullName: `Guest ${n}` },
      },
    ],
  };
}

function guestFull(id: string) {
  const n = id.match(/(\d{3})$/)?.[1] ?? '001';
  return {
    guest: {
      id,
      fullName: `Guest ${n}`,
      firstName: 'Guest',
      lastName: n,
      nationality: 'AZ',
      sex: '',
      phone: '',
      email: '',
    },
    stats: {},
    mdmProfile: null,
  };
}

function patient(id: string) {
  const n = id.match(/(\d{3})$/)?.[1] ?? '001';
  return {
    id,
    firstName: 'Guest',
    lastName: n,
    fullName: `Guest ${n}`,
    refCode: `P${n}`,
    sex: 'UNKNOWN',
    bloodGroup: 'UNKNOWN',
    nationality: '',
    phone: '',
  };
}

function episodes(count = 60) {
  return guestRows(count).map((guest) => ({
    roomNumber: guest.lastName,
    patientOrigin: 'HOTEL',
    patientRef: { refCode: guest.refCode, fullName: guest.fullName },
  }));
}

function visitServices(count = 60) {
  return Array.from({ length: count }, (_, index) => {
    const n = num(index + 1);
    return { code: `SVC${n}`, name: `Service ${n}`, durationMin: 30 };
  });
}

function bodyFor(pathname: string): unknown {
  if (pathname === '/api/auth/me') return me();
  if (pathname.includes('billing-status')) return { billingStatus: null };
  if (pathname.endsWith('/unread-count')) return { count: 0 };
  if (pathname.includes('/notifications')) return { items: [] };
  if (pathname === '/api/hotel/mrz-scan-status') return { enabled: true, moduleActive: true };
  if (pathname === '/api/transfers' || pathname.startsWith('/api/transfers/')) {
    return { orders: [], vehicles: [], transfers: [], tours: [], data: { transfers: [], tours: [] } };
  }
  if (pathname === '/api/reservations/stay-g01/full') {
    return {
      ...reservationFull('stay-g01'),
      id: 'stay-g01',
      status: 'IN_HOUSE',
      groupId: 'grp-20',
      group: { id: 'grp-20', code: 'GRP-20', name: 'Spring conference' },
      guest: { id: 'guest-abv-01', fullName: 'ABV 01', sex: null },
      room: { id: 'room-01', roomNumber: '01', status: 'OCCUPIED', hkCondition: 'DIRTY' },
    };
  }
  if (/^\/api\/reservations\/[^/]+\/full$/.test(pathname)) {
    return reservationFull(pathname.split('/')[3] ?? 'stay-001');
  }
  if (pathname === '/api/reservations') return reservationRows();
  if (pathname === '/api/reservation-groups') return [groupReservationFixture()];
  if (pathname === '/api/reservation-groups/grp-20') return groupReservationFixture();
  if (/^\/api\/guests\/[^/]+\/full$/.test(pathname)) return guestFull(pathname.split('/')[3] ?? 'guest-001');
  if (/^\/api\/guests\/[^/]+\/loyalty\/points$/.test(pathname)) return [];
  if (/^\/api\/guests\/[^/]+\/loyalty$/.test(pathname)) return { loyaltyTier: '', cards: [] };
  if (/^\/api\/guests\/[^/]+\/(documents|contacts|addresses|crm-badges)$/.test(pathname)) return [];
  if (pathname === '/api/guests') {
    const items = guestRows();
    return { items, total: items.length, page: 1, pageSize: 25 };
  }
  if (pathname === '/api/rooms' || pathname.startsWith('/api/rooms')) return roomRows();
  if (pathname.startsWith('/api/master/inventory-caps')) {
    return { houseOverbookAllowance: 0, changes: [] };
  }
  if (pathname.startsWith('/api/master/')) return [];
  if (pathname === '/api/appointments/calendar') {
    return {
      resources: [{ resourceId: 'doc-1', code: 'D1', name: 'Practitioner 001', slots: [] }],
      defaultAppointmentSlotMinutes: 30,
      visitServices: visitServices(),
    };
  }
  if (pathname === '/api/patients') {
    const items = guestRows().map((guest) => patient(guest.id));
    return { items, total: items.length, page: 1, pageSize: 25 };
  }
  if (/^\/api\/patients\/[^/]+\/episodes$/.test(pathname)) return { items: [] };
  if (/^\/api\/patients\/[^/]+$/.test(pathname)) return patient(pathname.split('/')[3] ?? 'guest-001');
  if (pathname.startsWith('/api/sanatorium/episodes')) return { items: episodes() };
  if (pathname.startsWith('/api/diagnostic-catalog')) {
    return { items: [], groups: [], favorites: { keys: [], mode: 'first' } };
  }
  if (pathname.startsWith('/api/admin/practitioners')) {
    return [{ code: 'D1', fullName: 'Practitioner 001' }];
  }
  if (pathname === '/api/admin/program-templates' || pathname.startsWith('/api/admin/program-templates/')) {
    return [
      {
        id: 'tpl-fixed',
        code: 'PKG-FIXED',
        name: 'Fixed package',
        durationDays: 10,
        minNights: 7,
        maxNights: 21,
        quotaMode: 'FIXED',
        countSunday: false,
        version: 1,
        isCurrent: true,
        effectiveFrom: '2026-01-01',
        procedures: [
          {
            procedureCode: 'NAFTALAN_BATH',
            procedureName: 'Bath block',
            quotaTotal: 8,
            kind: 'BATH',
            sortOrder: 0,
            memberCodes: [],
            assignMode: 'MANUAL',
            fulfillment: 'PROCEDURE_ORDER',
            fulfillmentExplicit: true,
            quotaBasis: 'PER_NIGHTS',
            requiresDoctor: false,
            showInProcedures: true,
            allowReplace: false,
            procedureOrder: 1,
          },
        ],
        quotaKnots: [
          { nights: 7, procedureCode: 'NAFTALAN_BATH', qty: 5 },
          { nights: 10, procedureCode: 'NAFTALAN_BATH', qty: 8 },
        ],
        openInstanceCount: 1,
        pinInstanceCount: 1,
      },
      {
        id: 'tpl-daily',
        code: 'PKG-DAILY',
        name: 'Dynamic package',
        durationDays: 10,
        minNights: 7,
        maxNights: 21,
        quotaMode: 'DAILY_RATE',
        countSunday: false,
        version: 2,
        isCurrent: true,
        effectiveFrom: '2026-01-01',
        procedures: [
          {
            procedureCode: 'PHYSIO_POOL',
            procedureName: 'Physio block',
            quotaTotal: 6,
            kind: 'PHYSIO',
            sortOrder: 0,
            memberCodes: [],
            assignMode: 'MANUAL',
            fulfillment: 'PROCEDURE_ORDER',
            fulfillmentExplicit: true,
            quotaBasis: 'PER_NIGHTS',
            requiresDoctor: false,
            blockQuotaMode: 'DAILY_RATE',
            quotaPerNight: 0.55,
            dailyUseCap: 1,
            showInProcedures: true,
            allowReplace: false,
            procedureOrder: 1,
          },
        ],
        quotaKnots: [],
        openInstanceCount: 0,
        pinInstanceCount: 0,
      },
    ];
  }
  if (pathname.startsWith('/api/queue/board')) return { tickets: [] };
  if (pathname.startsWith('/api/doctor/day')) {
    return { date: '2026-12-12', scopeMode: 'ALL', practitionerId: null, entries: [] };
  }
  if (pathname.startsWith('/api/reports/bonus')) return bonusReport();
  if (pathname.startsWith('/api/lis/')) return { items: [] };
  if (pathname.startsWith('/api/cashier/shifts/current')) return { shift: null, report: null };
  if (pathname.startsWith('/api/cashier/')) return { data: [], total: 0 };
  if (
    /^\/api\/(agencies|companies|admin\/buildings|admin\/contracts|fiscal\/devices|payment-methods)/.test(
      pathname,
    )
  ) {
    return [];
  }
  return { items: [], data: [], total: 0, ok: true };
}

export async function installGeometryMocks(page: Page): Promise<void> {
  await page.route('**/api/**', async (route: Route) => {
    const request = route.request();
    if (request.method() === 'OPTIONS') {
      await route.fulfill({ status: 204, body: '' });
      return;
    }
    let pathname = '/';
    try {
      pathname = new URL(request.url()).pathname;
    } catch {
      pathname = request.url();
    }
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify(bodyFor(pathname)),
    });
  });
}
