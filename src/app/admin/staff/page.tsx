'use client';
import React, { useEffect, useState, useCallback } from 'react';
import { PageHeader } from '@/components/layout/PageHeader';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Badge } from '@/components/ui/Badge';
import { Table, TableHead, TableBody, Th, Td, Tr } from '@/components/ui/Table';
import { Card } from '@/components/ui/Card';
import { Modal } from '@/components/ui/Modal';
import { Alert } from '@/components/ui/Alert';
import { StaffMember } from '@/types';
import { Plus, Pencil, UserX, UserCheck, Clock, Trash2 } from 'lucide-react';
import { format, differenceInMinutes, parseISO } from 'date-fns';

// ─── Types ───────────────────────────────────────────────────────────────────

type FormData = {
  first_name: string; last_name: string; barcode_id: string;
  email: string; password: string; active: boolean;
  perm_view_students: boolean; perm_view_student_history: boolean;
  perm_manage_students: boolean; perm_view_reports: boolean;
  perm_view_overtime: boolean; perm_view_parent_info: boolean;
};

type AttendanceRow = {
  attendance_id: string;
  staff_id: string;
  check_in_time: string;
  check_out_time: string | null;
};

const emptyForm: FormData = {
  first_name: '', last_name: '', barcode_id: '', email: '', password: '', active: true,
  perm_view_students: true, perm_view_student_history: false, perm_manage_students: false,
  perm_view_reports: false, perm_view_overtime: false, perm_view_parent_info: false,
};

const permLabels: Array<{ key: keyof FormData; label: string; desc: string }> = [
  { key: 'perm_view_students', label: 'View Students', desc: 'See checked-in students' },
  { key: 'perm_view_student_history', label: 'View Student History', desc: 'Full attendance history' },
  { key: 'perm_manage_students', label: 'Manage Students', desc: 'Add/edit student records' },
  { key: 'perm_view_reports', label: 'View Reports', desc: 'Access attendance reports' },
  { key: 'perm_view_overtime', label: 'View Overtime Alerts', desc: 'See overtime notifications' },
  { key: 'perm_view_parent_info', label: 'View Parent Info', desc: 'Access parent phone numbers' },
];

// ─── Helper ───────────────────────────────────────────────────────────────────

function toLocalDatetimeValue(iso: string): string {
  // Convert UTC ISO string to local datetime-local input value
  const d = new Date(iso);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function localToISO(local: string): string {
  return new Date(local).toISOString();
}

function formatDuration(checkIn: string, checkOut: string | null): string {
  if (!checkOut) return 'Active';
  const mins = differenceInMinutes(parseISO(checkOut), parseISO(checkIn));
  if (mins < 0) return '—';
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  return h > 0 ? `${h}h ${m}m` : `${m}m`;
}

// ─── Main Component ───────────────────────────────────────────────────────────

export default function StaffPage() {
  const [staff, setStaff] = useState<StaffMember[]>([]);
  const [loading, setLoading] = useState(true);

  // Staff add/edit modal
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<StaffMember | null>(null);
  const [form, setForm] = useState<FormData>(emptyForm);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  // Hours modal
  const [hoursModalOpen, setHoursModalOpen] = useState(false);
  const [hoursStaff, setHoursStaff] = useState<StaffMember | null>(null);
  const [attendance, setAttendance] = useState<AttendanceRow[]>([]);
  const [hoursLoading, setHoursLoading] = useState(false);

  // Add/edit attendance record
  const [attModalOpen, setAttModalOpen] = useState(false);
  const [editingAtt, setEditingAtt] = useState<AttendanceRow | null>(null);
  const [attCheckIn, setAttCheckIn] = useState('');
  const [attCheckOut, setAttCheckOut] = useState('');
  const [attSaving, setAttSaving] = useState(false);
  const [attError, setAttError] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    const res = await fetch('/api/staff');
    if (res.ok) setStaff(await res.json());
    setLoading(false);
  }, []);

  useEffect(() => { load(); }, [load]);

  // ── Staff add/edit ──────────────────────────────────────────────────────────

  function openCreate() {
    setEditing(null); setForm(emptyForm); setError(''); setModalOpen(true);
  }

  function openEdit(s: StaffMember) {
    setEditing(s);
    setForm({
      first_name: s.first_name, last_name: s.last_name,
      barcode_id: s.barcode_id ?? '', email: '', password: '', active: s.active,
      perm_view_students: s.perm_view_students,
      perm_view_student_history: s.perm_view_student_history,
      perm_manage_students: s.perm_manage_students,
      perm_view_reports: s.perm_view_reports,
      perm_view_overtime: s.perm_view_overtime,
      perm_view_parent_info: s.perm_view_parent_info,
    });
    setError(''); setModalOpen(true);
  }

  function setPermission(key: keyof FormData, val: boolean) {
    setForm((f) => ({ ...f, [key]: val }));
  }

  async function handleSave() {
    setError(''); setSaving(true);
    try {
      const body: Record<string, unknown> = {
        first_name: form.first_name, last_name: form.last_name,
        barcode_id: form.barcode_id || undefined, active: form.active,
        perm_view_students: form.perm_view_students,
        perm_view_student_history: form.perm_view_student_history,
        perm_manage_students: form.perm_manage_students,
        perm_view_reports: form.perm_view_reports,
        perm_view_overtime: form.perm_view_overtime,
        perm_view_parent_info: form.perm_view_parent_info,
      };
      if (!editing) { body.email = form.email; body.password = form.password; }
      const url = editing ? `/api/staff/${editing.staff_id}` : '/api/staff';
      const method = editing ? 'PATCH' : 'POST';
      const res = await fetch(url, { method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
      const data = await res.json();
      if (!res.ok) { setError(data.error ?? 'Failed to save.'); return; }
      setModalOpen(false); load();
    } finally { setSaving(false); }
  }

  async function toggleActive(s: StaffMember) {
    await fetch(`/api/staff/${s.staff_id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ active: !s.active }),
    });
    load();
  }

  // ── Hours management ────────────────────────────────────────────────────────

  async function openHours(s: StaffMember) {
    setHoursStaff(s);
    setHoursLoading(true);
    setHoursModalOpen(true);
    const res = await fetch(`/api/attendance/staff?staff_id=${s.staff_id}`);
    if (res.ok) setAttendance(await res.json());
    setHoursLoading(false);
  }

  function openAddAtt() {
    setEditingAtt(null);
    // Default: today, 9 AM – 5 PM local
    const now = new Date();
    const start = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 9, 0);
    const end = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 17, 0);
    setAttCheckIn(toLocalDatetimeValue(start.toISOString()));
    setAttCheckOut(toLocalDatetimeValue(end.toISOString()));
    setAttError(''); setAttModalOpen(true);
  }

  function openEditAtt(row: AttendanceRow) {
    setEditingAtt(row);
    setAttCheckIn(toLocalDatetimeValue(row.check_in_time));
    setAttCheckOut(row.check_out_time ? toLocalDatetimeValue(row.check_out_time) : '');
    setAttError(''); setAttModalOpen(true);
  }

  async function handleSaveAtt() {
    if (!hoursStaff) return;
    if (!attCheckIn) { setAttError('Check-in time is required.'); return; }
    if (attCheckOut && new Date(attCheckOut) <= new Date(attCheckIn)) {
      setAttError('Check-out must be after check-in.'); return;
    }
    setAttError(''); setAttSaving(true);
    try {
      const body = {
        staff_id: hoursStaff.staff_id,
        check_in_time: localToISO(attCheckIn),
        check_out_time: attCheckOut ? localToISO(attCheckOut) : null,
      };

      let res: Response;
      if (editingAtt) {
        res = await fetch(`/api/attendance/staff/${editingAtt.attendance_id}`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ check_in_time: body.check_in_time, check_out_time: body.check_out_time }),
        });
      } else {
        res = await fetch('/api/attendance/staff', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(body),
        });
      }

      const data = await res.json();
      if (!res.ok) { setAttError(data.error ?? 'Failed to save.'); return; }
      setAttModalOpen(false);
      // Refresh hours list
      const refresh = await fetch(`/api/attendance/staff?staff_id=${hoursStaff.staff_id}`);
      if (refresh.ok) setAttendance(await refresh.json());
    } finally {
      setAttSaving(false);
    }
  }

  async function handleDeleteAtt(id: string) {
    if (!confirm('Delete this attendance record?')) return;
    await fetch(`/api/attendance/staff/${id}`, { method: 'DELETE' });
    setAttendance((prev) => prev.filter((r) => r.attendance_id !== id));
  }

  // ── Totals ──────────────────────────────────────────────────────────────────

  const totalMinutes = attendance.reduce((acc, r) => {
    if (!r.check_out_time) return acc;
    const mins = differenceInMinutes(parseISO(r.check_out_time), parseISO(r.check_in_time));
    return acc + (mins > 0 ? mins : 0);
  }, 0);
  const totalHours = Math.floor(totalMinutes / 60);
  const totalMins = totalMinutes % 60;

  // ─────────────────────────────────────────────────────────────────────────────

  return (
    <div>
      <PageHeader
        title="Staff"
        subtitle="Manage staff accounts, barcodes, and permissions"
        actions={<Button onClick={openCreate}><Plus size={16} />Add Staff</Button>}
      />

      <div className="p-8">
        <Card padding={false}>
          <Table>
            <TableHead>
              <tr>
                <Th>Name</Th>
                <Th>Barcode</Th>
                <Th>Permissions</Th>
                <Th>Status</Th>
                <Th className="text-right">Actions</Th>
              </tr>
            </TableHead>
            <TableBody>
              {loading ? (
                <tr><Td colSpan={5} className="text-center py-8 text-gray-400">Loading…</Td></tr>
              ) : staff.length === 0 ? (
                <tr><Td colSpan={5} className="text-center py-8 text-gray-400">No staff members found</Td></tr>
              ) : staff.map((s) => {
                const permCount = [
                  s.perm_view_students, s.perm_view_student_history, s.perm_manage_students,
                  s.perm_view_reports, s.perm_view_overtime, s.perm_view_parent_info,
                ].filter(Boolean).length;
                return (
                  <Tr key={s.staff_id}>
                    <Td className="font-medium text-gray-900">{s.last_name}, {s.first_name}</Td>
                    <Td className="font-mono text-xs">{s.barcode_id ?? <span className="text-gray-400">—</span>}</Td>
                    <Td><span className="text-sm text-gray-600">{permCount} / 6 enabled</span></Td>
                    <Td><Badge variant={s.active ? 'green' : 'gray'}>{s.active ? 'Active' : 'Inactive'}</Badge></Td>
                    <Td className="text-right">
                      <div className="flex gap-2 justify-end">
                        <Button size="sm" variant="ghost" onClick={() => openHours(s)} title="Manage hours">
                          <Clock size={14} />
                        </Button>
                        <Button size="sm" variant="ghost" onClick={() => openEdit(s)} title="Edit">
                          <Pencil size={14} />
                        </Button>
                        <Button size="sm" variant="ghost" onClick={() => toggleActive(s)} title={s.active ? 'Deactivate' : 'Activate'}>
                          {s.active ? <UserX size={14} /> : <UserCheck size={14} />}
                        </Button>
                      </div>
                    </Td>
                  </Tr>
                );
              })}
            </TableBody>
          </Table>
        </Card>
      </div>

      {/* ── Add/Edit Staff Modal ── */}
      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title={editing ? 'Edit Staff Member' : 'Add Staff Member'} size="lg">
        <div className="space-y-5">
          {error && <Alert variant="error">{error}</Alert>}
          <div className="grid grid-cols-2 gap-4">
            <Input label="First Name" value={form.first_name} onChange={(e) => setForm({ ...form, first_name: e.target.value })} required />
            <Input label="Last Name" value={form.last_name} onChange={(e) => setForm({ ...form, last_name: e.target.value })} required />
          </div>
          <Input label="Barcode ID" value={form.barcode_id} onChange={(e) => setForm({ ...form, barcode_id: e.target.value })} />
          {!editing && (
            <div className="grid grid-cols-2 gap-4">
              <Input label="Email" type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} required />
              <Input label="Password" type="password" value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} required hint="Min 8 characters" />
            </div>
          )}
          <div className="border-t pt-4">
            <p className="text-sm font-semibold text-gray-700 mb-3">Permissions</p>
            <div className="grid grid-cols-2 gap-y-3 gap-x-6">
              {permLabels.map(({ key, label, desc }) => (
                <label key={key} className="flex items-start gap-2 cursor-pointer">
                  <input type="checkbox" className="mt-0.5 rounded" checked={form[key] as boolean} onChange={(e) => setPermission(key, e.target.checked)} />
                  <div>
                    <p className="text-sm font-medium text-gray-700">{label}</p>
                    <p className="text-xs text-gray-400">{desc}</p>
                  </div>
                </label>
              ))}
            </div>
          </div>
          {editing && (
            <div className="border-t pt-4">
              <label className="flex items-center gap-2 text-sm text-gray-600 cursor-pointer">
                <input type="checkbox" checked={form.active} onChange={(e) => setForm({ ...form, active: e.target.checked })} className="rounded" />
                Active staff member
              </label>
            </div>
          )}
          <div className="flex justify-end gap-3 pt-2">
            <Button variant="secondary" onClick={() => setModalOpen(false)}>Cancel</Button>
            <Button onClick={handleSave} loading={saving}>{editing ? 'Save Changes' : 'Add Staff'}</Button>
          </div>
        </div>
      </Modal>

      {/* ── Manage Hours Modal ── */}
      <Modal
        open={hoursModalOpen}
        onClose={() => setHoursModalOpen(false)}
        title={hoursStaff ? `Hours — ${hoursStaff.first_name} ${hoursStaff.last_name}` : 'Manage Hours'}
        size="lg"
      >
        <div className="space-y-4">
          {/* Summary */}
          <div className="flex items-center justify-between">
            <p className="text-sm text-gray-500">
              {attendance.filter((r) => r.check_out_time).length} completed session{attendance.filter((r) => r.check_out_time).length !== 1 ? 's' : ''} ·{' '}
              <span className="font-medium text-gray-800">
                {totalHours}h {totalMins}m total
              </span>
            </p>
            <Button size="sm" onClick={openAddAtt}><Plus size={14} />Add Record</Button>
          </div>

          {/* Table */}
          {hoursLoading ? (
            <div className="py-8 text-center text-sm text-gray-400">Loading…</div>
          ) : attendance.length === 0 ? (
            <div className="py-8 text-center text-sm text-gray-400">No attendance records yet.</div>
          ) : (
            <div className="border border-gray-200 rounded-md overflow-hidden">
              <table className="min-w-full divide-y divide-gray-100 text-sm">
                <thead className="bg-gray-50">
                  <tr>
                    <th className="px-4 py-2.5 text-left text-xs font-semibold text-gray-500 uppercase">Date</th>
                    <th className="px-4 py-2.5 text-left text-xs font-semibold text-gray-500 uppercase">Check In</th>
                    <th className="px-4 py-2.5 text-left text-xs font-semibold text-gray-500 uppercase">Check Out</th>
                    <th className="px-4 py-2.5 text-left text-xs font-semibold text-gray-500 uppercase">Duration</th>
                    <th className="px-4 py-2.5 text-right text-xs font-semibold text-gray-500 uppercase">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-50 bg-white">
                  {attendance.map((r) => (
                    <tr key={r.attendance_id} className="hover:bg-gray-50">
                      <td className="px-4 py-2.5 text-gray-700">{format(parseISO(r.check_in_time), 'MMM d, yyyy')}</td>
                      <td className="px-4 py-2.5 text-gray-700">{format(parseISO(r.check_in_time), 'h:mm a')}</td>
                      <td className="px-4 py-2.5 text-gray-700">
                        {r.check_out_time
                          ? format(parseISO(r.check_out_time), 'h:mm a')
                          : <Badge variant="green">Active</Badge>}
                      </td>
                      <td className="px-4 py-2.5 text-gray-700">{formatDuration(r.check_in_time, r.check_out_time)}</td>
                      <td className="px-4 py-2.5 text-right">
                        <div className="flex gap-2 justify-end">
                          <Button size="sm" variant="ghost" onClick={() => openEditAtt(r)} title="Edit"><Pencil size={13} /></Button>
                          <Button size="sm" variant="ghost" onClick={() => handleDeleteAtt(r.attendance_id)} title="Delete"><Trash2 size={13} /></Button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </Modal>

      {/* ── Add/Edit Attendance Record Modal ── */}
      <Modal
        open={attModalOpen}
        onClose={() => setAttModalOpen(false)}
        title={editingAtt ? 'Edit Attendance Record' : 'Add Attendance Record'}
        size="sm"
      >
        <div className="space-y-4">
          {attError && <Alert variant="error">{attError}</Alert>}
          <Alert variant="info">
            Changes are saved to the database and preserved alongside scan-based records.
          </Alert>
          <Input
            label="Check-In Time"
            type="datetime-local"
            value={attCheckIn}
            onChange={(e) => setAttCheckIn(e.target.value)}
            required
          />
          <Input
            label="Check-Out Time"
            type="datetime-local"
            value={attCheckOut}
            onChange={(e) => setAttCheckOut(e.target.value)}
            hint="Leave blank if still checked in"
          />
          <div className="flex justify-end gap-3 pt-2">
            <Button variant="secondary" onClick={() => setAttModalOpen(false)}>Cancel</Button>
            <Button onClick={handleSaveAtt} loading={attSaving}>Save</Button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
