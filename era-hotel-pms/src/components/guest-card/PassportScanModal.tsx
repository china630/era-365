'use client';

import { useEffect, useRef, useState } from 'react';
import { useTranslations } from 'next-intl';
import { EraModal } from '@/components/EraModal';
import { bakuDateDisplay, todayBakuYmd } from '@era/satellite-kit/time';
import {
  MODAL_INPUT_CLASS,
  PRIMARY_BUTTON_CLASS,
  SECONDARY_BUTTON_CLASS,
  showApiError,
  showSuccess,
} from '@era/satellite-kit/ui';
import { parseMrzDetailed } from '@/lib/mrz/parse';
import {
  mrzDocumentExpired,
  mrzGuestPatch,
  mrzParseRank,
  mrzTravelDocumentBody,
  type MrzScanFields,
} from '@/lib/mrz/scan-payload';
import {
  isUsableCrop,
  MRZ_CROP_ANGLE_MAX,
  MRZ_CROP_ANGLE_MIN,
  withCropAngle,
  type CropRect,
} from '@/lib/mrz/crop-rect';
import { isPdfFile, isSupportedScanFile, rasterizePdfFirstPage } from '@/lib/mrz/pdf-page';
import { layoutToNaturalScale } from '@/lib/mrz/preview-geometry';
import { orientCropForOcr, sampleRotatedCrop, scaleCanvasForMrzOcr } from '@/lib/mrz/sample-rotated-crop';
import { PassportScanPreview } from '@/components/guest-card/PassportScanPreview';
import { bytesToBase64, compressBrowserScan } from '@/lib/identity/compress-browser';

type Parsed = {
  lastName: string;
  firstName: string;
  middleName: string;
  nameFieldRaw?: string;
  nationality: string;
  issuingCountry: string;
  documentNumber: string;
  personalNumber?: string;
  docType?: 'ID_CARD' | 'PASSPORT';
  birthDate: string;
  expiryDate: string;
  sex: string;
  checksOk: boolean;
};

type Hit = {
  id: string;
  firstName: string | null;
  lastName: string | null;
  birthDate: string | null;
  passportNo: string | null;
  expiresAt: string | null;
};

type Match =
  | { kind: 'none' }
  | { kind: 'mrz'; guest: Hit }
  | { kind: 'fin'; guest: Hit }
  | { kind: 'passport'; guest: Hit; nameClash: boolean }
  | { kind: 'identity'; guests: Hit[]; expiry: 'newer' | 'older' | 'unknown' }
  | { kind: 'similar'; guests: Hit[]; reason: 'typo' | 'metaphone' | 'translit' }
  | { kind: 'list'; guests: Hit[] };

export type PassportScanDone = {
  id: string;
  firstName: string;
  lastName: string;
  birthDate?: string;
};

export function PassportScanModal({
  open,
  currentGuestId,
  onClose,
  onDone,
}: {
  open: boolean;
  currentGuestId?: string | null;
  onClose: () => void;
  onDone: (guest: PassportScanDone) => void;
}) {
  const t = useTranslations('guestCard');
  const tc = useTranslations('common');
  const imgRef = useRef<HTMLImageElement | null>(null);
  const srcRef = useRef<string | null>(null);
  const pagesRef = useRef<Blob[]>([]);
  const [pdfNote, setPdfNote] = useState<string | null>(null);
  const [pageCount, setPageCount] = useState(0);
  const [src, setSrc] = useState<string | null>(null);
  const [imageReady, setImageReady] = useState(false);
  const [drag, setDrag] = useState<CropRect | null>(null);
  const [parsed, setParsed] = useState<Parsed | null>(null);
  const [match, setMatch] = useState<Match | null>(null);
  const [currentSnap, setCurrentSnap] = useState<Hit | null>(null);
  const [busy, setBusy] = useState(false);
  const [acceptBadCheck, setAcceptBadCheck] = useState(false);

  function revokeSrc() {
    if (srcRef.current) {
      URL.revokeObjectURL(srcRef.current);
      srcRef.current = null;
    }
  }

  function replaceSrc(next: string | null) {
    revokeSrc();
    srcRef.current = next;
    setSrc(next);
    setImageReady(false);
    setDrag(null);
  }

  function reset() {
    revokeSrc();
    pagesRef.current = [];
    setPageCount(0);
    setPdfNote(null);
    setSrc(null);
    setImageReady(false);
    setDrag(null);
    setParsed(null);
    setMatch(null);
    setCurrentSnap(null);
    setAcceptBadCheck(false);
  }

  async function persistScanBlobs(guestId: string, blobs: Blob[]) {
    if (!blobs.length) return;
    const pages = [];
    for (let index = 0; index < blobs.length; index += 1) {
      const jpeg = await compressBrowserScan(blobs[index]!);
      const bytes = new Uint8Array(await jpeg.arrayBuffer());
      pages.push({
        contentType: 'image/jpeg',
        base64: bytesToBase64(bytes),
        pageIndex: index,
        role: 'PAGE' as const,
      });
    }
    const res = await fetch('/api/identity-scans', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ guestId, pages }),
    });
    const json = await res.json().catch(() => ({}));
    if (!res.ok) {
      showApiError(json, t('mrzScanFailed'));
      return;
    }
    showSuccess(t('mrzScanSaved'));
  }

  useEffect(() => {
    if (!open) reset();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- reset only when the modal closes
  }, [open]);

  useEffect(() => () => {
    revokeSrc();
  }, []);

  async function loadCurrentSnap(guestId: string | null | undefined) {
    if (!guestId) {
      setCurrentSnap(null);
      return;
    }
    try {
      const [fullRes, docsRes] = await Promise.all([
        fetch(`/api/guests/${guestId}/full`),
        fetch(`/api/guests/${guestId}/documents`),
      ]);
      const fullJson = await fullRes.json().catch(() => ({}));
      const docsJson = await docsRes.json().catch(() => ([]));
      if (!fullRes.ok) {
        setCurrentSnap(null);
        return;
      }
      const guest = fullJson.guest ?? fullJson;
      const docs = Array.isArray(docsJson)
        ? docsJson
        : Array.isArray(docsJson.items)
          ? docsJson.items
          : Array.isArray(docsJson.data)
            ? docsJson.data
            : [];
      const pass = docs.find(
        (row: { docType?: string; docNumber?: string }) =>
          String(row.docType ?? '').toUpperCase() === 'PASSPORT' && row.docNumber,
      );
      setCurrentSnap({
        id: guestId,
        firstName: guest.firstName ?? null,
        lastName: guest.lastName ?? null,
        birthDate: guest.birthDate ? String(guest.birthDate).slice(0, 10) : null,
        passportNo: pass?.docNumber ?? null,
        expiresAt: pass?.expiresAt ? String(pass.expiresAt).slice(0, 10) : null,
      });
    } catch {
      setCurrentSnap(null);
    }
  }

  function close() {
    reset();
    onClose();
  }

  async function loadScanFile(file: File) {
    setParsed(null);
    setMatch(null);
    if (!isSupportedScanFile(file)) {
      showApiError({ error: t('mrzFileFail') });
      replaceSrc(null);
      return;
    }
    setBusy(true);
    try {
      let blob: Blob = file;
      if (isPdfFile(file)) {
        blob = await rasterizePdfFirstPage(file);
        setPdfNote(t('mrzPdfPortal'));
      } else {
        setPdfNote(null);
      }
      pagesRef.current = [...pagesRef.current, blob];
      setPageCount(pagesRef.current.length);
      replaceSrc(URL.createObjectURL(blob));
      if (currentGuestId) {
        await persistScanBlobs(currentGuestId, [blob]);
      }
    } catch {
      showApiError({ error: isPdfFile(file) ? t('mrzPdfFail') : t('mrzFileFail') });
      replaceSrc(null);
    } finally {
      setBusy(false);
    }
  }

  async function readCrop() {
    const image = imgRef.current;
    const box = image?.getBoundingClientRect();
    if (!image || !imageReady || !image.naturalWidth || !box?.width || !box.height || !isUsableCrop(drag)) return;
    setBusy(true);
    try {
      const { scaleX, scaleY } = layoutToNaturalScale(
        { width: image.naturalWidth, height: image.naturalHeight },
        { width: box.width, height: box.height },
      );
      const sample = scaleCanvasForMrzOcr(sampleRotatedCrop(image, drag, scaleX, scaleY));
      const canvases = orientCropForOcr(sample, drag);
      let winner: { text: string; rank: number } | null = null;
      const { createWorker, PSM } = await import('tesseract.js');
      const worker = await createWorker('eng');
      await worker.setParameters({
        tessedit_char_whitelist: 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789<',
        tessedit_pageseg_mode: PSM.SINGLE_BLOCK,
        load_system_dawg: '0',
        load_freq_dawg: '0',
        user_defined_dpi: '300',
      });
      for (const canvas of canvases) {
        const { data } = await worker.recognize(canvas);
        const text = data.text.toUpperCase().replace(/[‹«〈]/g, '<');
        const detailed = parseMrzDetailed(text);
        if (!detailed) continue;
        const rank = mrzParseRank(detailed.doc.checksOk, detailed.score);
        if (!winner || rank > winner.rank) winner = { text, rank };
      }
      await worker.terminate();
      if (!winner) {
        showApiError({ error: t('mrzNone') });
        return;
      }
      const res = await fetch('/api/guests/mrz-match', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text: winner.text, currentGuestId: currentGuestId ?? null }),
      });
      const json = await res.json();
      if (!res.ok) {
        if (json?.code === 'MRZ_MODULE_INACTIVE') showApiError({ error: t('mrzModuleOff') });
        else if (json?.code === 'MRZ_SETTING_OFF') showApiError({ error: t('mrzSettingOff') });
        else showApiError(json);
        return;
      }
      const next = json.parsed as Parsed | null;
      setMatch(json.match as Match);
      setAcceptBadCheck(false);
      setParsed(next);
      if (next) await loadCurrentSnap(currentGuestId);
      else showApiError({ error: t('mrzNone') });
    } catch (err) {
      showApiError({ error: err instanceof Error ? err.message : t('mrzNone') });
    } finally {
      setBusy(false);
    }
  }

  function badCheckBlocksSave(): boolean {
    if (!parsed || parsed.checksOk || acceptBadCheck) return false;
    showApiError({ error: t('mrzConfirmBadCheck') });
    return true;
  }

  async function postDocument(id: string, body: Record<string, string | boolean>): Promise<boolean> {
    const res = await fetch(`/api/guests/${id}/documents`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
    const json = await res.json().catch(() => ({}));
    if (!res.ok) {
      showApiError(json?.error ? json : { error: t('mrzDocFail') });
      return false;
    }
    return true;
  }

  async function saveScannedDocument(id: string, isPrimary: boolean): Promise<boolean> {
    if (!parsed) return false;
    const body = mrzTravelDocumentBody(parsed as MrzScanFields, isPrimary);
    if (!body) {
      showApiError({ error: t('mrzCountry') });
      return false;
    }
    return postDocument(id, body);
  }

  async function writeGuest(mode: 'create' | 'replace', guestId?: string) {
    if (!parsed) return;
    if (badCheckBlocksSave()) return;
    const body = mrzGuestPatch(parsed as MrzScanFields);
    if (!body) {
      showApiError({ error: t('mrzCountry') });
      return;
    }
    setBusy(true);
    try {
      const url = mode === 'create' ? '/api/guests' : `/api/guests/${guestId}/full`;
      const res = await fetch(url, {
        method: mode === 'create' ? 'POST' : 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
      const json = await res.json();
      if (!res.ok) {
        showApiError(json);
        return;
      }
      const id = mode === 'create' ? String(json.id) : guestId!;
      const older = match?.kind === 'identity' && match.expiry === 'older';
      const saved = await saveScannedDocument(id, !older);
      if (!saved) return;
      if (!currentGuestId && pagesRef.current.length) {
        await persistScanBlobs(id, pagesRef.current);
      }
      showSuccess(t('mrzSaved'));
      onDone({
        id,
        firstName: parsed.firstName,
        lastName: parsed.lastName,
        birthDate: parsed.birthDate || undefined,
      });
      close();
    } finally {
      setBusy(false);
    }
  }

  async function confirmMatchedGuest(guestId: string) {
    if (!parsed) return;
    if (badCheckBlocksSave()) return;
    const older = match?.kind === 'identity' && match.expiry === 'older';
    setBusy(true);
    try {
      const fin = mrzGuestPatch(parsed as MrzScanFields)?.nationalIdFin;
      if (fin) {
        const res = await fetch(`/api/guests/${guestId}/full`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ nationalIdFin: fin }),
        });
        const json = await res.json().catch(() => ({}));
        if (!res.ok) {
          showApiError(json);
          return;
        }
      }
      const saved = await saveScannedDocument(guestId, !older);
      if (!saved) return;
      showSuccess(t('mrzSaved'));
      const guest =
        match && 'guest' in match
          ? match.guest
          : match && 'guests' in match
            ? match.guests[0]
            : null;
      onDone({
        id: guestId,
        firstName: guest?.firstName ?? parsed.firstName,
        lastName: guest?.lastName ?? parsed.lastName,
        birthDate: (guest?.birthDate ?? parsed.birthDate) || undefined,
      });
      close();
    } finally {
      setBusy(false);
    }
  }

  function setField(key: keyof Parsed, value: string) {
    setParsed((row) => (row ? { ...row, [key]: value } : row));
  }

  const fields = parsed ? (
    <div className="grid gap-2 text-[0.8125rem]">
      {parsed.checksOk ? null : (
        <div className="space-y-1">
          <p className="m-0 text-red-700">{t('mrzBadCheck')}</p>
          <label className="flex items-start gap-2 text-[0.8125rem]">
            <input
              type="checkbox"
              className="mt-1"
              checked={acceptBadCheck}
              onChange={(e) => setAcceptBadCheck(e.target.checked)}
            />
            <span>{t('mrzAcceptBadCheck')}</span>
          </label>
        </div>
      )}
      <label className="flex flex-col gap-1">{t('mrzLast')}
        <input className={MODAL_INPUT_CLASS} value={parsed.lastName} onChange={(e) => setField('lastName', e.target.value)} />
      </label>
      <label className="flex flex-col gap-1">{t('mrzFirst')}
        <input className={MODAL_INPUT_CLASS} value={parsed.firstName} onChange={(e) => setField('firstName', e.target.value)} />
      </label>
      <label className="flex flex-col gap-1">{t('mrzMiddle')}
        <input className={MODAL_INPUT_CLASS} value={parsed.middleName} onChange={(e) => setField('middleName', e.target.value)} />
      </label>
      <label className="flex flex-col gap-1">{t('mrzBirth')}
        <input className={MODAL_INPUT_CLASS} value={parsed.birthDate} onChange={(e) => setField('birthDate', e.target.value)} />
      </label>
      <label className="flex flex-col gap-1">{t('mrzSex')}
        <input className={MODAL_INPUT_CLASS} value={parsed.sex} onChange={(e) => setField('sex', e.target.value)} />
      </label>
      <label className="flex flex-col gap-1">{t('mrzCitizenship')}
        <input className={MODAL_INPUT_CLASS} value={parsed.nationality} onChange={(e) => setField('nationality', e.target.value)} />
      </label>
      <label className="flex flex-col gap-1">{t('mrzIssuingCountry')}
        <input className={MODAL_INPUT_CLASS} value={parsed.issuingCountry} onChange={(e) => setField('issuingCountry', e.target.value)} />
      </label>
      <label className="flex flex-col gap-1">{t('mrzDocType')}
        <select
          className={MODAL_INPUT_CLASS}
          value={parsed.docType ?? 'PASSPORT'}
          onChange={(e) => setField('docType', e.target.value)}
        >
          <option value="PASSPORT">{t('mrzDocTypePassport')}</option>
          <option value="ID_CARD">{t('mrzDocTypeIdCard')}</option>
        </select>
      </label>
      <label className="flex flex-col gap-1">{t('mrzNumber')}
        <input className={MODAL_INPUT_CLASS} value={parsed.documentNumber} onChange={(e) => setField('documentNumber', e.target.value)} />
      </label>
      <label className="flex flex-col gap-1">{t('mrzExpiry')}
        <input className={MODAL_INPUT_CLASS} type="date" value={parsed.expiryDate} onChange={(e) => setField('expiryDate', e.target.value)} />
      </label>
      {mrzDocumentExpired(parsed.expiryDate, todayBakuYmd()) ? (
        <p className="m-0 text-red-700">{t('mrzExpired')}</p>
      ) : null}
      <label className="flex flex-col gap-1">{t('mrzFin')}
        <input className={MODAL_INPUT_CLASS} value={parsed.personalNumber ?? ''} onChange={(e) => setField('personalNumber', e.target.value)} />
      </label>
    </div>
  ) : null;

  return (
    <EraModal open={open} title={t('mrzTitle')} onClose={close} maxWidthClass="max-w-3xl">
      {!parsed ? (
        <div className="space-y-3">
          <input
            type="file"
            multiple
            accept="image/jpeg,image/png,image/webp,application/pdf,.pdf"
            disabled={busy}
            onChange={(e) => {
              const files = [...(e.target.files ?? [])];
              e.target.value = '';
              for (const file of files) void loadScanFile(file);
            }}
          />
          {src ? (
            <PassportScanPreview
              src={src}
              busy={busy}
              drag={drag}
              onDrag={setDrag}
              onReady={setImageReady}
              imgRef={imgRef}
              onError={() => {
                setImageReady(false);
                showApiError({ error: t('mrzFileFail') });
                replaceSrc(null);
              }}
            />
          ) : null}
          <p className="text-[0.8125rem] text-[#7F8C8D]">{t('mrzHint')}</p>
          {pdfNote ? <p className="text-[0.8125rem] text-[#B9770E]">{pdfNote}</p> : null}
          {pageCount > 1 ? (
            <p className="text-[0.8125rem] text-[#7F8C8D]">{t('mrzPages', { count: pageCount })}</p>
          ) : null}
          {isUsableCrop(drag) ? (
            <label className="flex flex-col gap-1 text-[0.8125rem] text-[#2C3E50]">
              {t('mrzAngle', { deg: drag.angleDeg })}
              <input
                type="range"
                min={MRZ_CROP_ANGLE_MIN}
                max={MRZ_CROP_ANGLE_MAX}
                step={1}
                value={drag.angleDeg}
                disabled={busy}
                onChange={(e) => setDrag(withCropAngle(drag, Number(e.target.value)))}
              />
            </label>
          ) : null}
          {!isUsableCrop(drag) && drag ? (
            <p className="text-[0.8125rem] text-[#B9770E]">{t('mrzCropSmall')}</p>
          ) : null}
          <button
            type="button"
            className={PRIMARY_BUTTON_CLASS}
            disabled={busy || !imageReady || !isUsableCrop(drag)}
            onClick={() => void readCrop()}
          >
            {t('mrzRead')}
          </button>
        </div>
      ) : (
        <div className="space-y-3">
          {currentSnap ? (
            <div className="grid gap-2 rounded border border-[#ECEFF1] p-3 text-[0.8125rem] md:grid-cols-2">
              <div>
                <p className="m-0 font-semibold text-[#7F8C8D]">{t('mrzAsWas')}</p>
                <p className="m-0">
                  {currentSnap.lastName} {currentSnap.firstName}
                </p>
                <p className="m-0">
                  {currentSnap.passportNo ?? '—'} ·{' '}
                  {currentSnap.birthDate ? bakuDateDisplay(currentSnap.birthDate) : '—'}
                </p>
              </div>
              <div>
                <p className="m-0 font-semibold text-[#7F8C8D]">{t('mrzFromScan')}</p>
              </div>
            </div>
          ) : null}
          {fields}
          {match?.kind === 'passport' && match.nameClash ? (
            <p className="text-[0.8125rem] text-red-700">{t('mrzNameClash')}</p>
          ) : null}
          {match?.kind === 'mrz' ? (
            <p className="text-[0.8125rem]">
              {t('mrzExists')} {match.guest.lastName} {match.guest.firstName} · {t('mrzRawHit')}
            </p>
          ) : null}
          {match?.kind === 'fin' ? (
            <p className="text-[0.8125rem]">
              {t('mrzExists')} {match.guest.lastName} {match.guest.firstName} · {t('mrzFinHit')}
            </p>
          ) : null}
          {match?.kind === 'passport' ? (
            <p className="text-[0.8125rem]">
              {t('mrzExists')} {match.guest.lastName} {match.guest.firstName} · {match.guest.passportNo}
            </p>
          ) : null}
          {match?.kind === 'identity' ? (
            <p className="text-[0.8125rem]">
              {t('mrzExists')} {match.guests[0]?.lastName} {match.guests[0]?.firstName}
              {match.expiry === 'older' ? ` · ${t('mrzOlderBook')}` : ` · ${t('mrzNewBook')}`}
            </p>
          ) : null}
          {match?.kind === 'similar' ? (
            <p className="text-[0.8125rem] text-[#B9770E]">
              {t('mrzSimilar')} ({t(`mrzSimilarReason.${match.reason}`)})
            </p>
          ) : null}
          {match?.kind === 'list' || match?.kind === 'similar'
            ? match.guests.map((guest) => (
                <button
                  key={guest.id}
                  type="button"
                  className={SECONDARY_BUTTON_CLASS}
                  onClick={() => {
                    onDone({
                      id: guest.id,
                      firstName: guest.firstName ?? '',
                      lastName: guest.lastName ?? '',
                      birthDate: guest.birthDate ?? undefined,
                    });
                    close();
                  }}
                >
                  {guest.lastName} {guest.firstName}
                </button>
              ))
            : null}
          <div className="flex flex-wrap gap-2">
            {match?.kind === 'passport' || match?.kind === 'identity' || match?.kind === 'mrz' || match?.kind === 'fin' ? (
              <button
                type="button"
                className={PRIMARY_BUTTON_CLASS}
                disabled={busy || (!parsed.checksOk && !acceptBadCheck)}
                onClick={() => {
                  const guest =
                    match.kind === 'passport' || match.kind === 'mrz' || match.kind === 'fin'
                      ? match.guest
                      : match.guests[0]!;
                  void confirmMatchedGuest(guest.id);
                }}
              >
                {t('mrzConfirm')}
              </button>
            ) : null}
            {match?.kind === 'none' || match?.kind === 'similar' || !parsed.checksOk ? (
              <button type="button" className={PRIMARY_BUTTON_CLASS} disabled={busy || (!parsed.checksOk && !acceptBadCheck)} onClick={() => void writeGuest(currentGuestId ? 'replace' : 'create', currentGuestId ?? undefined)}>
                {currentGuestId ? t('mrzReplace') : t('mrzCreate')}
              </button>
            ) : null}
            <button type="button" className={SECONDARY_BUTTON_CLASS} onClick={() => setParsed(null)}>
              {tc('back')}
            </button>
          </div>
        </div>
      )}
    </EraModal>
  );
}
