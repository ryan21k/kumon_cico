/**
 * Direct Supabase Auth Admin REST helpers.
 *
 * These bypass the supabase-js auth.admin sub-client and call the
 * GoTrue Admin API directly via fetch. This guarantees compatibility
 * with both the legacy eyJ JWT service-role key format and the newer
 * sb_secret_* key format.
 *
 * NEVER call these from client-side code. SERVER-SIDE ONLY.
 */

const supabaseUrl = () => process.env.NEXT_PUBLIC_SUPABASE_URL!;
const serviceKey = () => process.env.SUPABASE_SERVICE_ROLE_KEY!;

function authHeaders() {
  return {
    'Content-Type': 'application/json',
    'apikey': serviceKey(),
    'Authorization': `Bearer ${serviceKey()}`,
  };
}

export interface CreateAuthUserParams {
  email: string;
  password: string;
  email_confirm?: boolean;
}

export interface AuthUser {
  id: string;
  email: string;
  created_at: string;
}

/** Create a user in Supabase Auth via the Admin REST API. */
export async function createAuthUser(params: CreateAuthUserParams): Promise<AuthUser> {
  const res = await fetch(`${supabaseUrl()}/auth/v1/admin/users`, {
    method: 'POST',
    headers: authHeaders(),
    body: JSON.stringify({
      email: params.email,
      password: params.password,
      email_confirm: params.email_confirm ?? true,
    }),
  });

  const data = await res.json();

  if (!res.ok) {
    throw new Error(data.message ?? data.error_description ?? `Auth error: ${res.status}`);
  }

  return data as AuthUser;
}

/** Delete a user from Supabase Auth via the Admin REST API. */
export async function deleteAuthUser(userId: string): Promise<void> {
  const res = await fetch(`${supabaseUrl()}/auth/v1/admin/users/${userId}`, {
    method: 'DELETE',
    headers: authHeaders(),
  });

  if (!res.ok) {
    const data = await res.json().catch(() => ({}));
    throw new Error(data.message ?? `Failed to delete auth user: ${res.status}`);
  }
}
