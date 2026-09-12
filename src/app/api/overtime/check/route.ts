import { NextRequest, NextResponse } from 'next/server';
import { checkOvertimeSessions } from '@/lib/overtime';

// Called periodically (e.g. every minute from client polling or a cron)
// Secured via a shared secret to prevent unauthorized triggers
export async function POST(request: NextRequest) {
  const secret = request.headers.get('x-cron-secret');
  if (process.env.CRON_SECRET && secret !== process.env.CRON_SECRET) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  try {
    const result = await checkOvertimeSessions();
    return NextResponse.json(result);
  } catch (err) {
    console.error('Overtime check error:', err);
    return NextResponse.json({ error: 'Internal error' }, { status: 500 });
  }
}
