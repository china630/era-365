'use client';

import { useRef, useState, type FormEvent } from 'react';
import { useTranslations } from 'next-intl';
import {
  CatalogField,
  Field,
  FORM_STACK_CLASS,
  MODAL_FIELD_LABEL_CLASS,
  showApiError,
  showSuccess,
  showWarning,
} from '@era/satellite-kit/ui';
import { EraModal, EraModalFooter } from '@/components/EraModal';
import {
  createBookerGuest,
  createSubmitLock,
  splitQueryName,
  type BookerGuestDraft,
  type BookerGuestOption,
} from '@/lib/booker-guest-quick-create';

const EMPTY_DRAFT: BookerGuestDraft = { firstName: '', lastName: '', phone: '', email: '' };
const FORM_ID = 'booker-guest-create-form';

export function BookerGuestField({
  label,
  hint,
  required,
  value,
  onChange,
  options,
  onOptionsChange,
  disabled,
}: {
  label: string;
  hint?: string;
  required?: boolean;
  value: string;
  onChange: (guestId: string) => void;
  options: BookerGuestOption[];
  onOptionsChange: (next: BookerGuestOption[]) => void;
  disabled?: boolean;
}) {
  const t = useTranslations('groupBooking');
  const tf = useTranslations('guestCard.fields');
  const tg = useTranslations('guestsPage');
  const tc = useTranslations('common');
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState<BookerGuestDraft>(EMPTY_DRAFT);
  const [busy, setBusy] = useState(false);
  const lock = useRef(createSubmitLock());

  function openCreate(query: string) {
    const parts = splitQueryName(query);
    setDraft({ ...EMPTY_DRAFT, firstName: parts.firstName, lastName: parts.lastName });
    setOpen(true);
  }

  function closeCreate() {
    if (busy) return;
    setOpen(false);
    setDraft(EMPTY_DRAFT);
  }

  async function submit(event?: FormEvent) {
    event?.preventDefault();
    const outcome = await lock.current(async () => {
      setBusy(true);
      try {
        return await createBookerGuest({ draft, options });
      } finally {
        setBusy(false);
      }
    });
    if (outcome === 'locked') return;
    if (!outcome.ok) {
      if (outcome.field === 'email') {
        showApiError({ error: t('personEmailInvalid') }, tc('failed'));
        return;
      }
      if (outcome.field) {
        showApiError({ error: t('personNameRequired') }, tc('failed'));
        return;
      }
      showApiError(outcome.error ?? { error: tc('failed') }, tc('failed'));
      return;
    }
    onOptionsChange(outcome.options);
    onChange(outcome.guest.id);
    setOpen(false);
    setDraft(EMPTY_DRAFT);
    if (outcome.duplicate) showWarning(t('personExists'));
    else showSuccess(t('personCreated'));
  }

  return (
    <div className="min-w-0">
      <label className={MODAL_FIELD_LABEL_CLASS} htmlFor="booker-guest">
        {label}
        {required ? <span className="text-[#E74C3C]"> *</span> : null}
      </label>
      <div className="flex min-w-0 items-end gap-1">
        <div className="min-w-0 flex-1">
          <CatalogField
            id="booker-guest"
            kind="ENTITY_REF"
            label={label}
            hideLabel
            value={value}
            onChange={(next) => onChange(Array.isArray(next) ? (next[0] ?? '') : next)}
            options={options.map((guest) => ({ value: guest.id, label: guest.label }))}
            required={required}
            emptyLabel={null}
            disabled={disabled || busy}
            onNoMatchCreate={openCreate}
            noMatchCreateLabel={(query) =>
              query ? t('addPersonNamed', { name: query }) : t('addPerson')
            }
          />
        </div>
        <button
          type="button"
          data-testid="booker-guest-add"
          className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-[#D5DADF] bg-white text-[#34495E] shadow-sm hover:bg-[#F4F6F7] disabled:opacity-40"
          aria-label={t('addPerson')}
          title={t('addPerson')}
          disabled={disabled || busy}
          onClick={() => openCreate('')}
        >
          <span className="inline-flex h-4 w-4 items-center justify-center text-base leading-none" aria-hidden>
            +
          </span>
        </button>
      </div>
      {hint ? <p className="mt-0.5 text-[0.6875rem] text-[#7F8C8D]">{hint}</p> : null}

      <EraModal
        open={open}
        title={t('addPersonTitle')}
        onClose={closeCreate}
        maxWidthClass="max-w-md w-full"
        overlayZClass="z-[260]"
        titleId="booker-guest-create-title"
        footer={
          <EraModalFooter
            formId={FORM_ID}
            onCancel={closeCreate}
            busy={busy}
            submitLabel={tc('save')}
          />
        }
      >
        <form id={FORM_ID} className={FORM_STACK_CLASS} onSubmit={(event) => void submit(event)}>
          <Field
            id="booker-guest-first-name"
            label={tf('firstName')}
            preset="shortText"
            className="min-w-0"
            value={draft.firstName}
            required
            disabled={busy}
            onChange={(event) => setDraft((prev) => ({ ...prev, firstName: event.target.value }))}
          />
          <Field
            id="booker-guest-last-name"
            label={tf('lastName')}
            preset="shortText"
            className="min-w-0"
            value={draft.lastName}
            required
            disabled={busy}
            onChange={(event) => setDraft((prev) => ({ ...prev, lastName: event.target.value }))}
          />
          <Field
            id="booker-guest-phone"
            label={tg('phone')}
            preset="phone"
            className="min-w-0"
            value={draft.phone}
            disabled={busy}
            onChange={(event) => setDraft((prev) => ({ ...prev, phone: event.target.value }))}
          />
          <Field
            id="booker-guest-email"
            label={tg('email')}
            preset="shortText"
            className="min-w-0"
            value={draft.email}
            disabled={busy}
            onChange={(event) => setDraft((prev) => ({ ...prev, email: event.target.value }))}
          />
        </form>
      </EraModal>
    </div>
  );
}
