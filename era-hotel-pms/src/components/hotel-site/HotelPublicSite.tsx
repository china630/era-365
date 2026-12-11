'use client';

import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { useLocale, useTranslations } from 'next-intl';
import LanguageSwitcher from '@/components/LanguageSwitcher';
import type { WebsiteBlockId } from '@/lib/hotel-website-content';

type BuildingCard = {
  id: string;
  code: string;
  name: string;
  description: string | null;
  floorsCount: number | null;
  photoUrl: string | null;
  serviceStatus: string;
  bookable: boolean;
};

type RoomCard = {
  id: string;
  code: string;
  name: string;
  description: string;
  amenities: string[];
  photos: string[];
  adultCapacity: number;
  childCapacity: number;
  buildingName: string | null;
};

type SitePayload = {
  slug: string;
  hotelName: string;
  currency: string;
  document: {
    theme: { primaryColor: string; accentColor: string; font: string; phone: string; email: string; address: string; logoUrl: string };
    hero: { title: string; subtitle: string; photoUrl: string; ctaLabel: string };
    blocks: Array<{ id: WebsiteBlockId; enabled: boolean }>;
    restaurant: { name: string; cuisine: string; hours: string; description: string; photoUrl: string; menuUrl: string; dishes: string[] };
    ota: { mode: 'internal' | 'external'; bookingUrl: string };
  };
  buildings: BuildingCard[];
  roomTypes: RoomCard[];
};

type Offer = {
  roomTypeId: string;
  roomTypeName: string;
  description: string;
  amenities: string[];
  photos: string[];
  buildingName: string | null;
  adultCapacity: number;
  ratePlanId: string;
  ratePlanName: string;
  available: number;
  totalAmount: number;
  currency: string;
};

export default function HotelPublicSite({ roomTypeId }: { roomTypeId?: string }) {
  const params = useParams<{ slug: string }>();
  const slug = params?.slug ?? '';
  const locale = useLocale();
  const t = useTranslations('hotelSite');
  const ta = useTranslations('amenities');
  const router = useRouter();
  const [site, setSite] = useState<SitePayload | null>(null);
  const [missing, setMissing] = useState(false);
  const [checkIn, setCheckIn] = useState('');
  const [checkOut, setCheckOut] = useState('');
  const [adults, setAdults] = useState(2);
  const [children, setChildren] = useState(0);
  const [buildingId, setBuildingId] = useState('');
  const [offers, setOffers] = useState<Offer[] | null>(null);
  const [buildingClosed, setBuildingClosed] = useState(false);
  const [guestName, setGuestName] = useState('');
  const [guestEmail, setGuestEmail] = useState('');
  const [guestPhone, setGuestPhone] = useState('');
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    const path = roomTypeId
      ? `/api/public/site/${encodeURIComponent(slug)}/rooms/${encodeURIComponent(roomTypeId)}?locale=${locale}`
      : `/api/public/site/${encodeURIComponent(slug)}?locale=${locale}`;
    const res = await fetch(path);
    if (!res.ok) {
      setMissing(true);
      return;
    }
    const data = await res.json();
    if (roomTypeId) {
      setSite({
        slug: data.slug,
        hotelName: data.hotelName,
        currency: data.currency,
        document: {
          theme: data.theme,
          hero: { title: data.roomType.name, subtitle: '', photoUrl: data.roomType.photos?.[0] ?? '', ctaLabel: '' },
          blocks: [{ id: 'rooms_showcase', enabled: true }],
          restaurant: { name: '', cuisine: '', hours: '', description: '', photoUrl: '', menuUrl: '', dishes: [] },
          ota: data.ota,
        },
        buildings: data.buildings,
        roomTypes: [data.roomType],
      });
    } else {
      setSite(data);
    }
  }, [locale, roomTypeId, slug]);

  useEffect(() => {
    void load();
  }, [load]);

  async function search(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setMessage('');
    try {
      const query = new URLSearchParams({
        checkIn,
        checkOut,
        adults: String(adults),
        children: String(children),
        locale,
      });
      if (buildingId) query.set('buildingId', buildingId);
      const res = await fetch(`/api/public/site/${encodeURIComponent(slug)}/search?${query}`);
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setMessage(t('searchFailed'));
        return;
      }
      setBuildingClosed(data.buildingClosed === true);
      setOffers(data.offers ?? []);
    } finally {
      setBusy(false);
    }
  }

  async function book(offer: Offer) {
    if (site?.document.ota.mode === 'external' && site.document.ota.bookingUrl) {
      const url = new URL(site.document.ota.bookingUrl);
      url.searchParams.set('checkIn', checkIn);
      url.searchParams.set('checkOut', checkOut);
      url.searchParams.set('adults', String(adults));
      url.searchParams.set('roomTypeId', offer.roomTypeId);
      window.location.href = url.toString();
      return;
    }
    if (guestName.trim().length < 2) {
      setMessage(t('nameRequired'));
      return;
    }
    setBusy(true);
    try {
      const res = await fetch(`/api/public/site/${encodeURIComponent(slug)}/book`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          roomTypeId: offer.roomTypeId,
          ratePlanId: offer.ratePlanId,
          checkIn,
          checkOut,
          adults,
          children,
          guestName: guestName.trim(),
          guestEmail: guestEmail.trim() || undefined,
          guestPhone: guestPhone.trim() || undefined,
          idempotencyKey: `web${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setMessage(data?.error || t('bookFailed'));
        return;
      }
      if (data.action === 'redirect' && data.url) {
        window.location.href = data.url;
        return;
      }
      setMessage(t('booked'));
    } finally {
      setBusy(false);
    }
  }

  if (missing) {
    return <main className="mx-auto max-w-lg p-6 text-[15px]">{t('notFound')}</main>;
  }
  if (!site) {
    return <main className="mx-auto max-w-lg p-6 text-[15px]">{t('loading')}</main>;
  }

  const theme = site.document.theme;
  const font = theme.font === 'serif' ? 'Georgia, serif' : theme.font === 'sans' ? 'Segoe UI, sans-serif' : 'inherit';
  const bookableBuildings = site.buildings.filter((building) => building.bookable);
  const enabled = new Set(site.document.blocks.filter((block) => block.enabled).map((block) => block.id));

  function amenityLabel(code: string) {
    return (STANDARD_SAFE.has(code) ? ta(code as 'safe') : code);
  }

  return (
    <main className="min-h-screen bg-white text-[#1C2833]" style={{ fontFamily: font, ['--site-primary' as string]: theme.primaryColor, ['--site-accent' as string]: theme.accentColor }}>
      <header className="flex items-center justify-between gap-3 border-b px-4 py-3 md:px-8">
        <a href={`/site/${site.slug}`} className="text-lg font-semibold" style={{ color: theme.primaryColor }}>
          {theme.logoUrl ? <img src={theme.logoUrl} alt="" className="h-8 w-auto" /> : site.hotelName}
        </a>
        <LanguageSwitcher />
      </header>
      {site.document.blocks.filter((block) => block.enabled).map((block) => {
        if (block.id === 'hero') {
          return (
            <section key={block.id} className="px-4 py-10 md:px-8" style={{ background: theme.primaryColor, color: '#fff' }}>
              <div className="mx-auto grid max-w-5xl gap-6 md:grid-cols-2">
                <div>
                  <h1 className="text-3xl font-semibold md:text-5xl">{site.document.hero.title}</h1>
                  {site.document.hero.subtitle ? <p className="mt-3 text-base md:text-lg">{site.document.hero.subtitle}</p> : null}
                </div>
                {site.document.hero.photoUrl ? (
                  <img src={site.document.hero.photoUrl} alt="" className="h-56 w-full rounded object-cover md:h-72" />
                ) : null}
              </div>
            </section>
          );
        }
        if (block.id === 'booking_search') {
          return (
            <section key={block.id} className="mx-auto max-w-5xl px-4 py-6 md:px-8">
              <form className="grid gap-3 rounded border p-4 md:grid-cols-5" onSubmit={(event) => void search(event)}>
                <label className="text-[13px]">{t('checkIn')}<input className="mt-1 w-full rounded border px-2 py-1" type="date" required value={checkIn} onChange={(e) => setCheckIn(e.target.value)} /></label>
                <label className="text-[13px]">{t('checkOut')}<input className="mt-1 w-full rounded border px-2 py-1" type="date" required value={checkOut} onChange={(e) => setCheckOut(e.target.value)} /></label>
                <label className="text-[13px]">{t('adults')}<input className="mt-1 w-full rounded border px-2 py-1" type="number" min={1} max={12} value={adults} onChange={(e) => setAdults(Number(e.target.value))} /></label>
                <label className="text-[13px]">{t('children')}<input className="mt-1 w-full rounded border px-2 py-1" type="number" min={0} max={12} value={children} onChange={(e) => setChildren(Number(e.target.value))} /></label>
                {bookableBuildings.length > 1 ? (
                  <label className="text-[13px]">{t('building')}
                    <select className="mt-1 w-full rounded border px-2 py-1" value={buildingId} onChange={(e) => setBuildingId(e.target.value)}>
                      <option value="">{t('anyBuilding')}</option>
                      {bookableBuildings.map((building) => (
                        <option key={building.id} value={building.id}>{building.name}</option>
                      ))}
                    </select>
                  </label>
                ) : <span />}
                <button type="submit" className="rounded px-3 py-2 text-white md:col-span-5" style={{ background: theme.accentColor }} disabled={busy}>
                  {t('search')}
                </button>
              </form>
              {buildingClosed ? <p className="mt-3 text-[14px]">{t('buildingClosed')}</p> : null}
              {offers && offers.length === 0 && !buildingClosed ? <p className="mt-3 text-[14px]">{t('noAvailability')}</p> : null}
              {message ? <p className="mt-3 text-[14px]">{message}</p> : null}
              <div className="mt-4 grid gap-3">
                {(roomTypeId ? offers?.filter((offer) => offer.roomTypeId === roomTypeId) : offers)?.map((offer) => (
                  <article key={`${offer.roomTypeId}-${offer.ratePlanId}`} className="rounded border p-4 md:flex md:items-start md:justify-between">
                    <div>
                      <h2 className="text-lg font-semibold">{offer.roomTypeName}</h2>
                      <p className="text-[13px] text-[#566573]">{offer.ratePlanName} · {t('sleeps', { count: offer.adultCapacity })}</p>
                      {offer.buildingName ? <p className="text-[13px]">{t('inBuilding', { name: offer.buildingName })}</p> : null}
                      <p className="mt-2 text-[14px]">{offer.description}</p>
                      <ul className="mt-2 flex flex-wrap gap-2 text-[12px]">
                        {offer.amenities.map((code) => (
                          <li key={code} className="rounded bg-[#F4F6F7] px-2 py-1">{amenityLabel(code)}</li>
                        ))}
                      </ul>
                    </div>
                    <div className="mt-3 md:mt-0 md:text-right">
                      <p className="text-xl font-semibold">{offer.totalAmount} {offer.currency}</p>
                      <p className="text-[12px] text-[#566573]">{t('available', { count: offer.available })}</p>
                      <button type="button" className="mt-2 rounded px-3 py-2 text-white" style={{ background: theme.primaryColor }} disabled={busy} onClick={() => void book(offer)}>
                        {t('book')}
                      </button>
                    </div>
                  </article>
                ))}
              </div>
              {offers && offers.length > 0 && site.document.ota.mode !== 'external' ? (
                <div className="mt-4 grid gap-2 md:grid-cols-3">
                  <label className="text-[13px]">{t('guestName')}<input className="mt-1 w-full rounded border px-2 py-1" value={guestName} onChange={(e) => setGuestName(e.target.value)} /></label>
                  <label className="text-[13px]">{t('guestEmail')}<input className="mt-1 w-full rounded border px-2 py-1" value={guestEmail} onChange={(e) => setGuestEmail(e.target.value)} /></label>
                  <label className="text-[13px]">{t('guestPhone')}<input className="mt-1 w-full rounded border px-2 py-1" value={guestPhone} onChange={(e) => setGuestPhone(e.target.value)} /></label>
                </div>
              ) : null}
            </section>
          );
        }
        if (block.id === 'buildings_overview') {
          return (
            <section key={block.id} className="mx-auto max-w-5xl px-4 py-6 md:px-8">
              <h2 className="text-2xl font-semibold">{t('buildings')}</h2>
              <div className="mt-3 grid gap-3 md:grid-cols-3">
                {site.buildings.map((building) => (
                  <article key={building.id} className="rounded border p-3">
                    {building.photoUrl ? <img src={building.photoUrl} alt="" className="mb-2 h-32 w-full rounded object-cover" /> : null}
                    <h3 className="font-semibold">{building.name}</h3>
                    <p className="text-[13px] text-[#566573]">{building.bookable ? t('open') : t(`closed_${building.serviceStatus}`)}</p>
                    {building.description ? <p className="mt-1 text-[14px]">{building.description}</p> : null}
                  </article>
                ))}
              </div>
            </section>
          );
        }
        if (block.id === 'rooms_showcase') {
          return (
            <section key={block.id} className="mx-auto max-w-5xl px-4 py-6 md:px-8">
              <h2 className="text-2xl font-semibold">{t('rooms')}</h2>
              <div className="mt-3 grid gap-3 md:grid-cols-2">
                {site.roomTypes.map((room) => (
                  <article key={room.id} className="rounded border p-3">
                    {room.photos[0] ? <img src={room.photos[0]} alt="" className="mb-2 h-40 w-full rounded object-cover" /> : null}
                    <h3 className="font-semibold">{room.name}</h3>
                    {room.buildingName ? <p className="text-[13px]">{t('inBuilding', { name: room.buildingName })}</p> : null}
                    <p className="mt-1 text-[14px]">{room.description}</p>
                    <ul className="mt-2 flex flex-wrap gap-2 text-[12px]">
                      {room.amenities.map((code) => (
                        <li key={code} className="rounded bg-[#F4F6F7] px-2 py-1">{amenityLabel(code)}</li>
                      ))}
                    </ul>
                    <p className="mt-2 text-[13px]">{t('sleeps', { count: room.adultCapacity })}</p>
                    {!roomTypeId ? (
                      <button type="button" className="mt-2 text-[13px] underline" onClick={() => router.push(`/site/${site.slug}/rooms/${room.id}`)}>
                        {t('details')}
                      </button>
                    ) : null}
                  </article>
                ))}
              </div>
            </section>
          );
        }
        if (block.id === 'restaurant_info' && site.document.restaurant.name) {
          const restaurant = site.document.restaurant;
          return (
            <section key={block.id} className="mx-auto max-w-5xl px-4 py-6 md:px-8">
              <h2 className="text-2xl font-semibold">{restaurant.name}</h2>
              <p className="text-[13px] text-[#566573]">{[restaurant.cuisine, restaurant.hours].filter(Boolean).join(' · ')}</p>
              {restaurant.photoUrl ? <img src={restaurant.photoUrl} alt="" className="mt-3 h-48 w-full rounded object-cover md:h-64" /> : null}
              <p className="mt-3 text-[15px]">{restaurant.description}</p>
              {restaurant.dishes.length ? (
                <ul className="mt-2 list-disc pl-5 text-[14px]">{restaurant.dishes.map((dish) => <li key={dish}>{dish}</li>)}</ul>
              ) : null}
              {restaurant.menuUrl ? <a className="mt-2 inline-block underline" href={restaurant.menuUrl}>{t('menu')}</a> : null}
            </section>
          );
        }
        if (block.id === 'amenities_highlights') {
          const codes = [...new Set(site.roomTypes.flatMap((room) => room.amenities))].slice(0, 12);
          if (!codes.length) return null;
          return (
            <section key={block.id} className="mx-auto max-w-5xl px-4 py-6 md:px-8">
              <h2 className="text-2xl font-semibold">{t('amenities')}</h2>
              <ul className="mt-3 flex flex-wrap gap-2">
                {codes.map((code) => (
                  <li key={code} className="rounded px-3 py-1 text-[13px] text-white" style={{ background: theme.primaryColor }}>{amenityLabel(code)}</li>
                ))}
              </ul>
            </section>
          );
        }
        if (block.id === 'gallery') {
          const photos = site.roomTypes.flatMap((room) => room.photos).slice(0, 8);
          if (!photos.length) return null;
          return (
            <section key={block.id} className="mx-auto grid max-w-5xl grid-cols-2 gap-2 px-4 py-6 md:grid-cols-4 md:px-8">
              {photos.map((photo) => (
                <img key={photo} src={photo} alt="" className="h-28 w-full rounded object-cover md:h-36" />
              ))}
            </section>
          );
        }
        if (block.id === 'contacts') {
          return (
            <section key={block.id} className="mx-auto max-w-5xl px-4 py-6 text-[15px] md:px-8">
              <h2 className="text-2xl font-semibold">{t('contacts')}</h2>
              {theme.address ? <p className="mt-2">{theme.address}</p> : null}
              {theme.phone ? <p>{theme.phone}</p> : null}
              {theme.email ? <p>{theme.email}</p> : null}
            </section>
          );
        }
        return null;
      })}
      {roomTypeId && enabled.has('booking_search') === false ? null : null}
    </main>
  );
}

const STANDARD_SAFE = new Set([
  'safe',
  'air_conditioning',
  'refrigerator',
  'minibar',
  'wifi',
  'tv',
  'balcony',
  'hairdryer',
  'bathtub',
  'shower',
  'workspace',
  'sea_view',
  'mountain_view',
  'kettle',
  'iron',
  'accessible',
]);
