'use client';
import React, { useEffect, useState, useCallback } from 'react';
import { PageHeader } from '@/components/layout/PageHeader';
import { Badge } from '@/components/ui/Badge';
import { Table, TableHead, TableBody, Th, Td, Tr } from '@/components/ui/Table';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Notification } from '@/types';
import { format } from 'date-fns';
import { RefreshCw } from 'lucide-react';

const typeLabels: Record<string, string> = {
  check_in: 'Check-In',
  check_out: 'Check-Out',
  overtime_alert: 'Overtime Alert',
};

export default function NotificationsPage() {
  const [notifications, setNotifications] = useState<Notification[]>([]);
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState<'all' | 'sent' | 'failed'>('all');

  const load = useCallback(async () => {
    setLoading(true);
    const params = new URLSearchParams({ limit: '200' });
    if (statusFilter !== 'all') params.set('status', statusFilter);
    const res = await fetch(`/api/notifications?${params}`);
    if (res.ok) setNotifications(await res.json());
    setLoading(false);
  }, [statusFilter]);

  useEffect(() => { load(); }, [load]);

  const failed = notifications.filter((n) => n.status === 'failed').length;

  return (
    <div>
      <PageHeader
        title="Notifications"
        subtitle="SMS notification history and delivery status"
        actions={
          <Button variant="secondary" size="sm" onClick={load}>
            <RefreshCw size={14} /> Refresh
          </Button>
        }
      />
      <div className="p-8 space-y-4">
        {failed > 0 && (
          <div className="bg-red-50 border border-red-200 rounded-md px-4 py-3 text-sm text-red-700">
            <strong>{failed}</strong> notification{failed > 1 ? 's' : ''} failed to deliver.
          </div>
        )}

        <div className="flex gap-2">
          {(['all', 'sent', 'failed'] as const).map((s) => (
            <button
              key={s}
              onClick={() => setStatusFilter(s)}
              className={`px-4 py-2 text-sm rounded-md font-medium transition-colors ${
                statusFilter === s ? 'bg-blue-600 text-white' : 'bg-white border border-gray-300 text-gray-600 hover:bg-gray-50'
              }`}
            >
              {s.charAt(0).toUpperCase() + s.slice(1)}
            </button>
          ))}
        </div>

        <Card padding={false}>
          <Table>
            <TableHead>
              <tr>
                <Th>Type</Th>
                <Th>Recipient</Th>
                <Th>Status</Th>
                <Th>Sent At</Th>
                <Th>Error</Th>
              </tr>
            </TableHead>
            <TableBody>
              {loading ? (
                <tr><Td colSpan={5} className="text-center py-8 text-gray-400">Loading…</Td></tr>
              ) : notifications.length === 0 ? (
                <tr><Td colSpan={5} className="text-center py-8 text-gray-400">No notifications found</Td></tr>
              ) : notifications.map((n) => (
                <Tr key={n.notification_id}>
                  <Td>
                    <Badge variant={n.notification_type === 'overtime_alert' ? 'orange' : n.notification_type === 'check_in' ? 'green' : 'gray'}>
                      {typeLabels[n.notification_type] ?? n.notification_type}
                    </Badge>
                  </Td>
                  <Td className="font-mono text-xs">{n.recipient}</Td>
                  <Td>
                    <Badge variant={n.status === 'sent' ? 'green' : n.status === 'failed' ? 'red' : 'yellow'}>
                      {n.status}
                    </Badge>
                  </Td>
                  <Td className="text-gray-500">
                    {n.sent_at ? format(new Date(n.sent_at), 'MMM d, h:mm a') : '—'}
                  </Td>
                  <Td className="text-red-600 text-xs max-w-xs truncate">
                    {n.error_message ?? '—'}
                  </Td>
                </Tr>
              ))}
            </TableBody>
          </Table>
        </Card>
      </div>
    </div>
  );
}
