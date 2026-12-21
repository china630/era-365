import { revalidateTag } from "next/cache";
import { NextResponse } from "next/server";

export async function POST(request: Request) {
  const secret = process.env.PSEO_REVALIDATE_SECRET?.trim();
  const header = request.headers.get("x-pseo-revalidate")?.trim();
  if (!secret || !header || header !== secret) {
    return NextResponse.json({ ok: false }, { status: 401 });
  }
  revalidateTag("site-pseo");
  return NextResponse.json({ ok: true });
}
