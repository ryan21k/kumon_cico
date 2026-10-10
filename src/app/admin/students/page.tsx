'use client';
import React, { useEffect, useState, useCallback } from 'react';
import { PageHeader } from '@/components/layout/PageHeader';
import { Button } from '@/components/ui/Button';
import { Input, Select } from '@/components/ui/Input';
import { Badge } from '@/components/ui/Badge';
import { Table, TableHead, TableBody, Th, Td, Tr } from '@/components/ui/Table';
import { Card } from '@/components/ui/Card';
import { Modal } from '@/components/ui/Modal';
import { Alert } from '@/components/ui/Alert';
import { Student } from '@/types';
import { Plus, Search, Pencil, UserX, UserCheck } from 'lucide-react';

type ParentForm = {
  first_name: string;
  last_name: string;
  phone: string;
  notification_enabled: boolean;
};

type FormData = {
  first_name: string;
  last_name: string;
  barcode_id: string;
  subjects: number;
  allocated_minutes: number;
  active: boolean;
  parent: ParentForm;
  parent2: ParentForm;
};

const emptyParent: ParentForm = {
  first_name: '', last_name: '', phone: '', notification_enabled: true,
};

const emptyForm: FormData = {
  first_name: '', last_name: '', barcode_id: '', subjects: 1,
  allocated_minutes: 30, active: true,
  parent: { ...emptyParent },
  parent2: { ...emptyParent },
};

export default function StudentsPage() {
  const [students, setStudents] = useState<Student[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [showInactive, setShowInactive] = useState(false);
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Student | null>(null);
  const [form, setForm] = useState<FormData>(emptyForm);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    const params = new URLSearchParams();
    if (search) params.set('search', search);
    if (showInactive) params.set('active', 'false');
    const res = await fetch(`/api/students?${params}`);
    if (res.ok) setStudents(await res.json());
    setLoading(false);
  }, [search, showInactive]);

  useEffect(() => { load(); }, [load]);

  function openCreate() {
    setEditing(null);
    setForm(emptyForm);
    setError('');
    setModalOpen(true);
  }

  function openEdit(s: Student) {
    setEditing(s);
    setForm({
      first_name: s.first_name,
      last_name: s.last_name,
      barcode_id: s.barcode_id ?? '',
      subjects: s.subjects,
      allocated_minutes: s.allocated_minutes,
      active: s.active,
      parent: {
        first_name: s.parent?.first_name ?? '',
        last_name: s.parent?.last_name ?? '',
        phone: s.parent?.phone_number ?? '',
        notification_enabled: s.parent?.notification_enabled ?? true,
      },
      parent2: {
        first_name: s.parent2?.first_name ?? '',
        last_name: s.parent2?.last_name ?? '',
        phone: s.parent2?.phone_number ?? '',
        notification_enabled: s.parent2?.notification_enabled ?? true,
      },
    });
    setError('');
    setModalOpen(true);
  }

  function handleSubjectsChange(val: number) {
    setForm((f) => ({
      ...f, subjects: val,
      allocated_minutes: val >= 2 ? 60 : 30,
    }));
  }

  function setParent(which: 'parent' | 'parent2', field: keyof ParentForm, value: string | boolean) {
    setForm((f) => ({ ...f, [which]: { ...f[which], [field]: value } }));
  }

  /** Build the parent payload for the API — only send if any field is non-empty. */
  function buildParentPayload(pf: ParentForm, existingId?: string) {
    const hasData = pf.first_name || pf.last_name || pf.phone;
    if (!hasData) return undefined;
    return {
      parent_id: existingId,
      first_name: pf.first_name,
      last_name: pf.last_name,
      phone_number: pf.phone,
      notification_enabled: pf.notification_enabled,
    };
  }

  async function handleSave() {
    setError('');
    setSaving(true);
    try {
      const body: Record<string, unknown> = {
        first_name: form.first_name,
        last_name: form.last_name,
        barcode_id: form.barcode_id || undefined,
        subjects: form.subjects,
        allocated_minutes: form.allocated_minutes,
        active: form.active,
      };

      const p1 = buildParentPayload(form.parent, editing?.parent?.parent_id);
      const p2 = buildParentPayload(form.parent2, editing?.parent2?.parent_id);
      if (p1) body.parent = p1;
      if (p2) body.parent2 = p2;

      const url = editing ? `/api/students/${editing.student_id}` : '/api/students';
      const method = editing ? 'PATCH' : 'POST';
      const res = await fetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
      const data = await res.json();
      if (!res.ok) { setError(data.error ?? 'Failed to save.'); return; }
      setModalOpen(false);
      load();
    } finally {
      setSaving(false);
    }
  }

  async function toggleActive(s: Student) {
    await fetch(`/api/students/${s.student_id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ active: !s.active }),
    });
    load();
  }

  return (
    <div>
      <PageHeader
        title="Students"
        subtitle="Manage student records and barcode assignments"
        actions={<Button onClick={openCreate}><Plus size={16} />Add Student</Button>}
      />

      <div className="p-8 space-y-4">
        {/* Filters */}
        <div className="flex gap-3 items-center">
          <div className="relative w-72">
            <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
            <input
              className="w-full pl-9 pr-3 py-2 text-sm border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
              placeholder="Search by name or barcode…"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
          <label className="flex items-center gap-2 text-sm text-gray-600 cursor-pointer">
            <input type="checkbox" checked={showInactive} onChange={(e) => setShowInactive(e.target.checked)} className="rounded" />
            Show inactive
          </label>
        </div>

        <Card padding={false}>
          <Table>
            <TableHead>
              <tr>
                <Th>Name</Th>
                <Th>Barcode</Th>
                <Th>Subjects</Th>
                <Th>Allotted Time</Th>
                <Th>Parent 1</Th>
                <Th>Parent 2</Th>
                <Th>Status</Th>
                <Th className="text-right">Actions</Th>
              </tr>
            </TableHead>
            <TableBody>
              {loading ? (
                <tr><Td colSpan={8} className="text-center py-8 text-gray-400">Loading…</Td></tr>
              ) : students.length === 0 ? (
                <tr><Td colSpan={8} className="text-center py-8 text-gray-400">No students found</Td></tr>
              ) : students.map((s) => (
                <Tr key={s.student_id}>
                  <Td className="font-medium text-gray-900">{s.last_name}, {s.first_name}</Td>
                  <Td className="font-mono text-xs">{s.barcode_id ?? <span className="text-gray-400">—</span>}</Td>
                  <Td>{s.subjects}</Td>
                  <Td>{s.allocated_minutes} min</Td>
                  <Td>
                    {s.parent
                      ? `${s.parent.first_name} ${s.parent.last_name}`
                      : <span className="text-gray-400">—</span>}
                  </Td>
                  <Td>
                    {s.parent2
                      ? `${s.parent2.first_name} ${s.parent2.last_name}`
                      : <span className="text-gray-400">—</span>}
                  </Td>
                  <Td>
                    <Badge variant={s.active ? 'green' : 'gray'}>
                      {s.active ? 'Active' : 'Inactive'}
                    </Badge>
                  </Td>
                  <Td className="text-right">
                    <div className="flex gap-2 justify-end">
                      <Button size="sm" variant="ghost" onClick={() => openEdit(s)}>
                        <Pencil size={14} />
                      </Button>
                      <Button size="sm" variant="ghost" onClick={() => toggleActive(s)}>
                        {s.active ? <UserX size={14} /> : <UserCheck size={14} />}
                      </Button>
                    </div>
                  </Td>
                </Tr>
              ))}
            </TableBody>
          </Table>
        </Card>
      </div>

      {/* Add/Edit Modal */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? 'Edit Student' : 'Add Student'}
        size="lg"
      >
        <div className="space-y-5">
          {error && <Alert variant="error">{error}</Alert>}

          {/* Name */}
          <div className="grid grid-cols-2 gap-4">
            <Input label="First Name" value={form.first_name} onChange={(e) => setForm({ ...form, first_name: e.target.value })} required />
            <Input label="Last Name" value={form.last_name} onChange={(e) => setForm({ ...form, last_name: e.target.value })} required />
          </div>

          {/* Barcode */}
          <Input
            label="Barcode ID"
            value={form.barcode_id}
            onChange={(e) => setForm({ ...form, barcode_id: e.target.value })}
            hint="Scan or enter the barcode value"
          />

          {/* Subjects + allotted time */}
          <div className="grid grid-cols-2 gap-4">
            <Select
              label="Subjects"
              value={form.subjects}
              onChange={(e) => handleSubjectsChange(Number(e.target.value))}
            >
              <option value={1}>1</option>
              <option value={2}>2</option>
            </Select>
            <Input
              label="Allotted Time (minutes)"
              type="number"
              min={1}
              max={480}
              value={form.allocated_minutes}
              onChange={(e) => setForm({ ...form, allocated_minutes: Number(e.target.value) })}
              hint="Default: 30m (1 subject) / 60m (2 subjects)"
            />
          </div>

          {/* Parent 1 */}
          <ParentFields
            label="Parent / Guardian 1"
            value={form.parent}
            onChange={(f) => setForm((prev) => ({ ...prev, parent: f }))}
          />

          {/* Parent 2 */}
          <ParentFields
            label="Parent / Guardian 2"
            value={form.parent2}
            onChange={(f) => setForm((prev) => ({ ...prev, parent2: f }))}
          />

          {/* Active toggle (edit only) */}
          {editing && (
            <div className="border-t pt-4">
              <label className="flex items-center gap-2 text-sm text-gray-600 cursor-pointer">
                <input
                  type="checkbox"
                  checked={form.active}
                  onChange={(e) => setForm({ ...form, active: e.target.checked })}
                  className="rounded"
                />
                Active student
              </label>
            </div>
          )}

          <div className="flex justify-end gap-3 pt-2">
            <Button variant="secondary" onClick={() => setModalOpen(false)}>Cancel</Button>
            <Button onClick={handleSave} loading={saving}>
              {editing ? 'Save Changes' : 'Add Student'}
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  );
}

/** Reusable parent section inside the modal. */
function ParentFields({
  label,
  value,
  onChange,
}: {
  label: string;
  value: ParentForm;
  onChange: (v: ParentForm) => void;
}) {
  function set(field: keyof ParentForm, v: string | boolean) {
    onChange({ ...value, [field]: v });
  }

  return (
    <div className="border-t pt-4">
      <p className="text-sm font-semibold text-gray-700 mb-3">{label}</p>
      <div className="grid grid-cols-2 gap-4">
        <Input
          label="First Name"
          value={value.first_name}
          onChange={(e) => set('first_name', e.target.value)}
        />
        <Input
          label="Last Name"
          value={value.last_name}
          onChange={(e) => set('last_name', e.target.value)}
        />
      </div>
      <div className="mt-3">
        <Input
          label="Phone Number"
          type="tel"
          value={value.phone}
          onChange={(e) => set('phone', e.target.value)}
          hint="Used for SMS notifications (e.g. 5551234567)"
        />
      </div>
      <label className="flex items-center gap-2 mt-3 text-sm text-gray-600 cursor-pointer">
        <input
          type="checkbox"
          checked={value.notification_enabled}
          onChange={(e) => set('notification_enabled', e.target.checked)}
          className="rounded"
        />
        Send SMS notifications
      </label>
    </div>
  );
}
