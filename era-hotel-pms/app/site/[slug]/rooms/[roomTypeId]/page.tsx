'use client';

import { useParams } from 'next/navigation';
import HotelPublicSite from '@/components/hotel-site/HotelPublicSite';

export default function HotelSiteRoomPage() {
  const params = useParams<{ roomTypeId: string }>();
  return <HotelPublicSite roomTypeId={params?.roomTypeId} />;
}
