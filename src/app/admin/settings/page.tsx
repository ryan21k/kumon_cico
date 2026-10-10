'use client';
import React, { useEffect, useState, useCallback } from 'react';
import { PageHeader } from '@/components/layout/PageHeader';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Card } from '@/components/ui/Card';
import { Alert } from '@/components/ui/Alert';
import { SystemSetting } from '@/types';

const settingLabels: Record<string, { label: string; hint: string }> = {
  center_name: { label: 'Center Name', hint: 'Shown in SMS notifications' },
  overtime_threshold_minutes: { label: 'Overtime Threshold (minutes)', hint: 'Alert fires this many minutes after allocated time' },
  default_minutes_1_subject: { label: 'Default Time — 1 Subject (minutes)', hint: 'Auto-applied when adding a 1-subject student' },
  default_minutes_2_subjects: { label: 'Default Time — 2 Subjects (minutes)', hint: 'Auto-applied when adding a 2-subject student' },
  sms_enabled: { label: 'SMS Enabled', hint: 'Set to "true" or "false"' },
};

export default function SettingsPage() {
  const [settings, setSettings] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    const res = await fetch('/api/settings');
    if (res.ok) {
      const data: SystemSetting[] = await res.json();
      const map: Record<string, string> = {};
      data.forEach((s) => { map[s.key] = s.value; });
      setSettings(map);
    }
    setLoading(false);
  }, []);

  useEffect(() => { load(); }, [load]);

  async function handleSave() {
    setSaving(true); setError(''); setSaved(false);
    const res = await fetch('/api/settings', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(settings),
    });
    if (res.ok) { setSaved(true); setTimeout(() => setSaved(false), 3000); }
    else setError('Failed to save settings.');
    setSaving(false);
  }

  if (loading) return <div className="p-8 text-gray-400">Loading…</div>;

  const displayKeys = Object.keys(settingLabels);

  return (
    <div>
      <PageHeader title="Settings" subtitle="System configuration" />
      <div className="p-8 max-w-2xl space-y-6">
        {saved && <Alert variant="success">Settings saved.</Alert>}
        {error && <Alert variant="error">{error}</Alert>}

        <Card>
          <div className="space-y-5">
            {displayKeys.map((key) => (
              <Input
                key={key}
                label={settingLabels[key]?.label ?? key}
                hint={settingLabels[key]?.hint}
                value={settings[key] ?? ''}
                onChange={(e) => setSettings({ ...settings, [key]: e.target.value })}
              />
            ))}
          </div>
        </Card>

        <div className="flex justify-end">
          <Button onClick={handleSave} loading={saving}>Save Settings</Button>
        </div>

        {/* Audit Log section */}
        <AuditLogSection />
        {/* Guest Users section */}
        <GuestUsersSection />
      </div>
    </div>
  );
}

function AuditLogSection() {
  const [logs, setLogs] = useState<Array<{ log_id: string; action: string; entity_type: string; created_at: string; metadata: Record<string, unknown> | null }>>([]);
  const [loading, setLoading] = useState(false);
  const [loaded, setLoaded] = useState(false);

  async function load() {
    setLoading(true);
    const res = await fetch('/api/audit?limit=50');
    if (res.ok) setLogs(await res.json());
    setLoaded(true); setLoading(false);
  }

  return (
    <div>
      <div className="flex items-center justify-between mb-3">
        <h2 className="text-sm font-semibold text-gray-900">Audit Log</h2>
        <Button size="sm" variant="secondary" onClick={load} loading={loading}>View Recent</Button>
      </div>
      {loaded && (
        <Card padding={false}>
          <div className="divide-y divide-gray-100">
            {logs.length === 0 ? (
              <p className="px-4 py-6 text-sm text-gray-400 text-center">No audit events</p>
            ) : logs.map((log) => (
              <div key={log.log_id} className="px-4 py-3 flex items-start justify-between gap-4">
                <div>
                  <p className="text-sm font-medium text-gray-800">{log.action.replace(/_/g, ' ')}</p>
                  <p className="text-xs text-gray-400">{log.entity_type}</p>
                </div>
                <span className="text-xs text-gray-400 whitespace-nowrap">
                  {new Date(log.created_at).toLocaleString()}
                </span>
              </div>
            ))}
          </div>
        </Card>
      )}
    </div>
  );
}

function GuestUsersSection() {
  const [users, setUsers] = useState<Array<{ user_id: string; email: string; role: string; created_at: string }>>([]);
  const [loading, setLoading] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  async function loadUsers() {
    setLoading(true);
    const res = await fetch('/api/users');
    if (res.ok) setUsers((await res.json()).filter((u: { role: string }) => u.role === 'guest'));
    setLoaded(true); setLoading(false);
  }

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    setError(''); setSuccess(''); setSaving(true);
    const res = await fetch('/api/users', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password, role: 'guest' }),
    });
    const data = await res.json();
    if (!res.ok) { setError(data.error ?? 'Failed to create guest.'); }
    else { setSuccess(`Guest account created for ${email}.`); setEmail(''); setPassword(''); loadUsers(); }
    setSaving(false);
  }

  return (
    <div>
      <div className="flex items-center justify-between mb-3">
        <h2 className="text-sm font-semibold text-gray-900">Guest Accounts</h2>
        {!loaded && <Button size="sm" variant="secondary" onClick={loadUsers} loading={loading}>View</Button>}
      </div>

      {/* Create form */}
      <Card>
        <p className="text-xs text-gray-500 mb-4">
          Guest accounts can view the dashboard and open the kiosk. They cannot access student records, reports, or any admin functionality.
        </p>
        {error && <Alert variant="error" className="mb-3">{error}</Alert>}
        {success && <Alert variant="success" className="mb-3">{success}</Alert>}
        <form onSubmit={handleCreate} className="flex gap-3 items-end">
          <Input
            label="Email"
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            required
            className="flex-1"
          />
          <Input
            label="Password"
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            required
            hint="Min 8 chars"
            className="flex-1"
          />
          <Button type="submit" loading={saving} className="mb-0 self-end">
            Add Guest
          </Button>
        </form>
      </Card>

      {/* Existing guests */}
      {loaded && users.length > 0 && (
        <Card padding={false} className="mt-3">
          <div className="divide-y divide-gray-100">
            {users.map((u) => (
              <div key={u.user_id} className="px-4 py-3 flex items-center justify-between">
                <span className="text-sm text-gray-800">{u.email}</span>
                <span className="text-xs text-gray-400">
                  Added {new Date(u.created_at).toLocaleDateString()}
                </span>
              </div>
            ))}
          </div>
        </Card>
      )}
      {loaded && users.length === 0 && (
        <p className="text-sm text-gray-400 mt-2">No guest accounts yet.</p>
      )}
    </div>
  );
}
