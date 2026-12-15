import { NextResponse } from 'next/server';
import { getSession } from '@/lib/auth';
import { getMediaLibrary } from '@/lib/data';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

/**
 * Lists the media library for the picker. Browsing the library is what makes
 * an uploaded asset reusable, so this is the one read every CMS module shares.
 */
export async function GET(request: Request) {
  const session = await getSession();
  if (!session) {
    return NextResponse.json({ error: 'Not authorised.' }, { status: 401 });
  }

  const params = new URL(request.url).searchParams;
  const page = Math.max(1, Number.parseInt(params.get('page') ?? '1', 10) || 1);
  const limit = Math.min(60, Math.max(1, Number.parseInt(params.get('limit') ?? '24', 10) || 24));

  try {
    const result = await getMediaLibrary({
      search: params.get('q') ?? '',
      purpose: params.get('purpose') ?? '',
      page,
      limit,
    });

    return NextResponse.json(result);
  } catch (error) {
    console.error('Could not list media:', error);
    return NextResponse.json({ error: 'Could not load the media library.' }, { status: 500 });
  }
}
