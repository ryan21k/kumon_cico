'use client';
import React, { useEffect, useState, useCallback } from 'react';
import { PageHeader } from '@/components/layout/PageHeader';
import { Button } from '@/components/ui/Button';
import { Badge } from '@/components/ui/Badge';
import { Table, TableHead, TableBody, Th, Td, Tr } from '@/components/ui/Table';
import { Card } from '@/components/ui/Card';
import { Modal } from '@/components/ui/Modal';
import { Alert } from '@/components/ui/Alert';
import { Input } from '@/components/ui/Input';
import { format, differenceInMinutes } from 'date-fns';
import { Pencil } from 'lucide-react';

type AttendanceRow = {
  attendance_id: string;
  student_id: string;
  check_in_time: string;
  check_out_time: string | null;
  allocated_minutes: number;
  overtime_alert_sent: boolean;
  student: { first_name: string; last_name: string } | null;
};

export default function AttendancePage() {
  const [rows, setRows] = useState<AttendanceRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState<'today' | 'all'>('today');
  const [editRow, setEditRow] = useState<AttendanceRow | null>(null);
  const [editIn, setEditIn] = useState('');
  const [editOut, setEditOut] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    const today = new Date().toISOString().split('T')[0];
    const params = new URLSearchParams();
    if (tab === 'today') { params.set('start', today); params.set('end', today); }
    const res = await fetch(`/api/attendance/students?${params}`);
    if (res.ok) setRows(await res.json());
    setLoading(false);
  }, [tab]);

  useEffect(() => { load(); }, [load]);

  function openEdit(r: AttendanceRow) {
    setEditRow(r);
    setEditIn(r.check_in_time ? format(new Date(r.check_in_time), "yyyy-MM-dd'T'HH:mm") : '');
    setEditOut(r.check_out_time ? format(new Date(r.check_out_time), "yyyy-MM-dd'T'HH:mm") : '');
    setError('');
  }

  async function handleSave() {
    if (!editRow) return;
    setSaving(true); setError('');
    try {
      const body: Record<string, string | null> = {};
      if (editIn) body.check_in_time = new Date(editIn).toISOString();
      if (editOut) body.check_out_time = new Date(editOut).toISOString();
      else body.check_out_time = null;

      const res = await fetch(`/api/attendance/students/${editRow.attendance_id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
      const data = await res.json();
      if (!res.ok) { setError(data.error ?? 'Failed to save'); return; }
      setEditRow(null); load();
    } finally { setSaving(false); }
  }

  return (
    <div>
      <PageHeader title="Attendance" subtitle="View and correct student attendance records" />
      <div className="p-8 space-y-4">
        {/* Tabs */}
        <div className="flex gap-2">
          {(['today', 'all'] as const).map((t) => (
            <button
              key={t}
              onClick={() => setTab(t)}
              className={`px-4 py-2 text-sm rounded-md font-medium transition-colors ${
                tab === t ? 'bg-blue-600 text-white' : 'bg-white border border-gray-300 text-gray-600 hover:bg-gray-50'
              }`}
            >
              {t === 'today' ? "Today" : 'All Records'}
            </button>
          ))}
        </div>

        <Card padding={false}>
          <Table>
            <TableHead>
              <tr>
                <Th>Student</Th>
                <Th>Date</Th>
                <Th>Check In</Th>
                <Th>Check Out</Th>
                <Th>Duration</Th>
                <Th>Allotted</Th>
                <Th>Status</Th>
                <Th>Edit</Th>
              </tr>
            </TableHead>
            <TableBody>
              {loading ? (
                <tr><Td colSpan={8} className="text-center py-8 text-gray-400">Loading…</Td></tr>
              ) : rows.length === 0 ? (
                <tr><Td colSpan={8} className="text-center py-8 text-gray-400">No records found</Td></tr>
              ) : rows.map((r) => {
                const dur = r.check_out_time
                  ? differenceInMinutes(new Date(r.check_out_time), new Date(r.check_in_time))
                  : null;
                const isOpen = !r.check_out_time;
                const isOT = r.overtime_alert_sent;
                return (
                  <Tr key={r.attendance_id}>
                    <Td className="font-medium text-gray-900">
                      {r.student ? `${r.student.last_name}, ${r.student.first_name}` : '—'}
                    </Td>
                    <Td>{format(new Date(r.check_in_time), 'MMM d, yyyy')}</Td>
                    <Td>{format(new Date(r.check_in_time), 'h:mm a')}</Td>
                    <Td>{r.check_out_time ? format(new Date(r.check_out_time), 'h:mm a') : <span className="text-gray-400">—</span>}</Td>
                    <Td>{dur != null ? `${dur}m` : <span className="text-gray-400">Active</span>}</Td>
                    <Td>{r.allocated_minutes}m</Td>
                    <Td>
                      {isOpen ? (
                        <Badge variant={isOT ? 'red' : 'green'}>{isOT ? 'Overtime' : 'Active'}</Badge>
                      ) : (
                        <Badge variant="gray">Done</Badge>
                      )}
                    </Td>
                    <Td>
                      <Button size="sm" variant="ghost" onClick={() => openEdit(r)}><Pencil size={14} /></Button>
                    </Td>
                  </Tr>
                );
              })}
            </TableBody>
          </Table>
        </Card>
      </div>

      {/* Edit Modal */}
      <Modal open={!!editRow} onClose={() => setEditRow(null)} title="Correct Attendance Record" size="sm">
        <div className="space-y-4">
          {error && <Alert variant="error">{error}</Alert>}
          <Alert variant="warning">Manually modifying attendance records is logged for audit purposes.</Alert>
          <Input
            label="Check-In Time"
            type="datetime-local"
            value={editIn}
            onChange={(e) => setEditIn(e.target.value)}
          />
          <Input
            label="Check-Out Time"
            type="datetime-local"
            value={editOut}
            onChange={(e) => setEditOut(e.target.value)}
            hint="Leave blank if still checked in"
          />
          <div className="flex justify-end gap-3 pt-2">
            <Button variant="secondary" onClick={() => setEditRow(null)}>Cancel</Button>
            <Button onClick={handleSave} loading={saving}>Save Correction</Button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
