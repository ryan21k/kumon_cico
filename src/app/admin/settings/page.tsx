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
