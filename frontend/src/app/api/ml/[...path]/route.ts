/**
 * Browser -> Next.js -> Flask proxy.
 * /api/ml/sensors/latest  ->  <ML_BACKEND_URL>/api/sensors/latest
 * Keeps the Flask URL private and avoids CORS problems.
 */
import { NextRequest, NextResponse } from 'next/server';
import { mlFetch } from '@/lib/ml-backend';

export const dynamic = 'force-dynamic';

async function forward(req: NextRequest, ctx: { params: Promise<{ path: string[] }> }) {
  const { path } = await ctx.params;
  const target = `/api/${path.join('/')}${req.nextUrl.search}`;
  try {
    const hasBody = req.method !== 'GET' && req.method !== 'HEAD';
    const upstream = await mlFetch(target, {
      method: req.method,
      headers: { 'Content-Type': req.headers.get('content-type') || 'application/json' },
      body: hasBody ? await req.text() : undefined,
    });
    return new NextResponse(await upstream.text(), {
      status: upstream.status,
      headers: { 'Content-Type': upstream.headers.get('content-type') || 'application/json' },
    });
  } catch {
    return NextResponse.json(
      { status: 'error', message: 'ML backend is not reachable. Start it with: cd ml-backend && python app.py' },
      { status: 503 }
    );
  }
}

export { forward as GET, forward as POST };
