import { NextRequest, NextResponse } from 'next/server';
import { processScan } from '@/lib/scan';
import { z } from 'zod';

const ScanSchema = z.object({
  barcode: z.string().min(1).max(200).trim(),
});

// Public endpoint — kiosk scans do not require authentication
// Security: service role used server-side only; no sensitive data returned (FR-006, FR-131)
export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const parsed = ScanSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        { success: false, error: 'Invalid barcode input.', code: 'system_error' },
        { status: 400 }
      );
    }

    const result = await processScan(parsed.data.barcode);
    return NextResponse.json(result);
  } catch (err) {
    console.error('Scan error:', err);
    return NextResponse.json(
      { success: false, error: 'A system error occurred. Please try again.', code: 'system_error' },
      { status: 500 }
    );
  }
}
