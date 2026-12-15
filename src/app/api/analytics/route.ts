import { getCurrentUser } from '@/lib/auth';
import { createServiceClient } from '@/lib/supabase/server';
import { z } from 'zod';

const query = z.object({
  start: z.string().datetime(),
  end: z.string().datetime(),
  zone: z.string().min(1),
});

export async function GET(request: Request) {
  if ((await getCurrentUser())?.role !== 'admin') {
    return Response.json({ error: 'Unauthorized' }, { status: 403 });
  }

  const params = query.safeParse(Object.fromEntries(new URL(request.url).searchParams));
  if (!params.success) return new Response(null, { status: 400 });
  const { start, end, zone } = params.data;
  if (Date.parse(start) >= Date.parse(end)) return new Response(null, { status: 400 });

  let clock: Intl.DateTimeFormat;
  try {
    clock = new Intl.DateTimeFormat('sv-SE', {
      timeZone: zone, year: 'numeric', month: '2-digit', day: '2-digit',
      hour: '2-digit', hourCycle: 'h23',
    });
  } catch {
    return new Response(null, { status: 400 });
  }

  const db = createServiceClient();
  async function count(group: 'student' | 'staff') {
    const people = new Set<string>();
    const hours: Record<string, number> = {};
    let day = '';
    const seen = new Set<string>();
    const size = 1000;
    for (let offset = 0; ; offset += size) {
      const { data, error } = await db.from(`${group}_attendance`)
        .select(`person:${group}_id, check_in_time`)
        .gte('check_in_time', start).lt('check_in_time', end)
        .order('check_in_time').order('attendance_id')
        .range(offset, offset + size - 1);
      if (error) throw error;
      for (const row of data) {
        const parts = Object.fromEntries(clock.formatToParts(new Date(row.check_in_time))
          .map(({ type, value }) => [type, value]));
        const date = `${parts.year}-${parts.month}-${parts.day}`;
        if (date !== day) {
          day = date;
          seen.clear();
        }
        if (seen.has(row.person)) continue;
        seen.add(row.person);
        people.add(row.person);
        const key = `${day}T${parts.hour}`;
        hours[key] = (hours[key] ?? 0) + 1;
      }
      if (data.length < size) break;
    }
    return { unique: people.size, hours };
  }

  try {
    const [students, staff] = await Promise.all([count('student'), count('staff')]);
    return Response.json({ students, staff });
  } catch {
    return Response.json({ error: 'Unable to load attendance' }, { status: 500 });
  }
}
