import { z } from 'zod';
import { getCurrentUser } from '@/lib/auth';
import { checkOutStudents } from '@/lib/scan';

const checkout = z.object({ ids: z.array(z.string().uuid()).min(1) });

export async function POST(request: Request) {
  const user = await getCurrentUser();
  if (!user || (user.role !== 'admin' && user.role !== 'guest')) {
    return Response.json({ error: 'Unauthorized' }, { status: 403 });
  }

  const input = checkout.safeParse(await request.json().catch(() => null));
  if (!input.success) {
    return Response.json({ error: 'Invalid attendance selection' }, { status: 400 });
  }

  try {
    const count = await checkOutStudents([...new Set(input.data.ids)]);
    return Response.json({ count });
  } catch {
    return Response.json({ error: 'Checkout failed' }, { status: 500 });
  }
}
