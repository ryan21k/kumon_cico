import { createServiceClient } from '@/lib/supabase/server';

export async function logAuditEvent(
  userId: string | null,
  action: string,
  entityType: string,
  entityId?: string | null,
  metadata?: Record<string, unknown>
) {
  try {
    const supabase = createServiceClient();
    await supabase.from('audit_logs').insert({
      user_id: userId ?? null,
      action,
      entity_type: entityType,
      entity_id: entityId ?? null,
      metadata: metadata ?? null,
    });
  } catch (err) {
    // Audit failures must never disrupt the main operation
    console.error('[Audit]', err);
  }
}
