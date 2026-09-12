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
import { Plus, Pencil, UserX, UserCheck } from 'lucide-react';

type FormData = {
  first_name: string; last_name: string; barcode_id: string;
  email: string; password: string; active: boolean;
  perm_view_students: boolean; perm_view_student_history: boolean;
  perm_manage_students: boolean; perm_view_reports: boolean;
  perm_view_overtime: boolean; perm_view_parent_info: boolean;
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

export default function StaffPage() {
  const [staff, setStaff] = useState<StaffMember[]>([]);
  const [loading, setLoading] = useState(true);
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<StaffMember | null>(null);
  const [form, setForm] = useState<FormData>(emptyForm);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    const res = await fetch('/api/staff');
    if (res.ok) setStaff(await res.json());
    setLoading(false);
  }, []);

  useEffect(() => { load(); }, [load]);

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
      if (!editing) {
        body.email = form.email;
        body.password = form.password;
      }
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
                    <Td>
                      <span className="text-sm text-gray-600">{permCount} / 6 enabled</span>
                    </Td>
                    <Td><Badge variant={s.active ? 'green' : 'gray'}>{s.active ? 'Active' : 'Inactive'}</Badge></Td>
                    <Td className="text-right">
                      <div className="flex gap-2 justify-end">
                        <Button size="sm" variant="ghost" onClick={() => openEdit(s)}><Pencil size={14} /></Button>
                        <Button size="sm" variant="ghost" onClick={() => toggleActive(s)}>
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
                  <input
                    type="checkbox"
                    className="mt-0.5 rounded"
                    checked={form[key] as boolean}
                    onChange={(e) => setPermission(key, e.target.checked)}
                  />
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
    </div>
  );
}
