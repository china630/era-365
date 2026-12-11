import {
  MemoryGmsStore,
  confirmGmsOtp,
  createGmsSecretBox,
  createMockGmsPortal,
  pollGmsRegistration,
  requestGmsOtp,
  resendGmsRegistration,
  submitGmsRegistration,
  type GmsDeps,
  type GmsMailer,
} from '@/lib/compliance/gms-otp';

const ORG = 'org-gms-test';
const BOX_KEY = 'gms-test-box-key';

function harness(opts?: { registerAfterMs?: number; failIds?: string[] }) {
  const store = new MemoryGmsStore();
  const sent: Array<{ to: string; code: string }> = [];
  const mailer: GmsMailer = {
    async send(to, code) {
      sent.push({ to, code });
    },
  };
  let now = 1_700_000_000_000;
  const portal = createMockGmsPortal({
    now: () => now,
    registerAfterMs: opts?.registerAfterMs ?? 0,
    failRegistrationIds: new Set(opts?.failIds ?? []),
  });
  const deps: GmsDeps = {
    store,
    mailer,
    box: createGmsSecretBox(BOX_KEY),
    portal,
    now: () => now,
    codeFactory: () => 'otp-fixture-ok',
    ids: (() => {
      let n = 0;
      return () => `id-${++n}`;
    })(),
  };
  store.registrations.set('reg-1', {
    id: 'reg-1',
    organizationId: ORG,
    phase: null,
    externalRef: null,
    history: [],
  });
  return {
    deps,
    sent,
    store,
    advance(ms: number) {
      now += ms;
    },
  };
}

describe('GMS email OTP flow', () => {
  it('requests a code, confirms it, submits, then polls to registered', async () => {
    const h = harness({ registerAfterMs: 60_000 });
    const requested = await requestGmsOtp(h.deps, {
      organizationId: ORG,
      email: 'Desk@Example.test',
    });
    expect(requested.challengeId).toBeTruthy();
    expect(JSON.stringify(requested)).not.toContain(h.sent[0]!.code);
    expect(requested.emailMasked).toBe('d***@example.test');
    expect(h.sent).toEqual([{ to: 'desk@example.test', code: h.sent[0]!.code }]);

    const session = await confirmGmsOtp(h.deps, {
      organizationId: ORG,
      challengeId: requested.challengeId,
      code: h.sent[0]!.code,
    });
    expect(session.active).toBe(true);
    expect(JSON.stringify(session)).not.toContain(h.sent[0]!.code);
    expect(JSON.stringify(h.store.sessions[0])).not.toContain(h.sent[0]!.code);
    expect(h.store.sessions[0]!.tokenSeal.split('.').length).toBe(3);

    const submitted = await submitGmsRegistration(h.deps, {
      organizationId: ORG,
      registrationId: 'reg-1',
    });
    expect(submitted.phase).toBe('SENT');
    expect(submitted.history.map((row) => row.phase)).toEqual(['AWAITING', 'SENT']);

    const waiting = await pollGmsRegistration(h.deps, {
      organizationId: ORG,
      registrationId: 'reg-1',
    });
    expect(waiting.phase).toBe('SENT');

    h.advance(60_000);
    const done = await pollGmsRegistration(h.deps, {
      organizationId: ORG,
      registrationId: 'reg-1',
    });
    expect(done.phase).toBe('REGISTERED');
    expect(done.history.map((row) => row.phase)).toEqual(['AWAITING', 'SENT', 'REGISTERED']);
  });

  it('rejects a bad code and expires the session', async () => {
    const h = harness();
    const requested = await requestGmsOtp(h.deps, {
      organizationId: ORG,
      email: 'desk@example.test',
    });
    await expect(
      confirmGmsOtp(h.deps, {
        organizationId: ORG,
        challengeId: requested.challengeId,
        code: 'otp-fixture-bad',
      }),
    ).rejects.toMatchObject({ code: 'GMS_OTP_INVALID' });

    await confirmGmsOtp(h.deps, {
      organizationId: ORG,
      challengeId: requested.challengeId,
      code: h.sent[0]!.code,
    });
    h.advance(8 * 60 * 60 * 1000 + 1);
    await expect(
      submitGmsRegistration(h.deps, { organizationId: ORG, registrationId: 'reg-1' }),
    ).rejects.toMatchObject({ code: 'GMS_SESSION_EXPIRED', status: 409 });
  });

  it('expires the one-time code and resends after a portal error', async () => {
    const h = harness({ failIds: ['reg-1'] });
    const requested = await requestGmsOtp(h.deps, {
      organizationId: ORG,
      email: 'desk@example.test',
    });
    h.advance(10 * 60 * 1000 + 1);
    await expect(
      confirmGmsOtp(h.deps, {
        organizationId: ORG,
        challengeId: requested.challengeId,
        code: h.sent[0]!.code,
      }),
    ).rejects.toMatchObject({ code: 'GMS_OTP_EXPIRED' });

    const fresh = await requestGmsOtp(h.deps, {
      organizationId: ORG,
      email: 'desk@example.test',
    });
    await confirmGmsOtp(h.deps, {
      organizationId: ORG,
      challengeId: fresh.challengeId,
      code: h.sent[1]!.code,
    });
    const failed = await submitGmsRegistration(h.deps, {
      organizationId: ORG,
      registrationId: 'reg-1',
    });
    expect(failed.phase).toBe('SENT');
    const polled = await pollGmsRegistration(h.deps, {
      organizationId: ORG,
      registrationId: 'reg-1',
    });
    expect(polled.phase).toBe('ERROR');
    const again = await resendGmsRegistration(h.deps, {
      organizationId: ORG,
      registrationId: 'reg-1',
    });
    expect(again.phase).toBe('SENT');
    expect(again.externalRef).not.toBe(failed.externalRef);
  });
});
