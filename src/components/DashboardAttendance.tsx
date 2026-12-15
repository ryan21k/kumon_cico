'use client';
import React, { useEffect, useState } from 'react';
import { Card } from '@/components/ui/Card';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Table, TableHead, TableBody, Th, Td, Tr } from '@/components/ui/Table';
import { format } from 'date-fns';
import { Users } from 'lucide-react';
import { notifyDashboard, subscribeDashboard } from '@/lib/dashboardChannel';

import type { DashboardStats, ScanResult } from '@/types';

export function formatTimeHere(minutes: number) {
  const hours = Math.floor(minutes / 60);
  return hours ? `${hours} hr, ${minutes % 60} min` : `${minutes} min`;
}

export function DashboardScanner() {
  const [message, setMessage] = useState('');
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let buffer = '';
    let lastKey = 0;
    let reset: ReturnType<typeof setTimeout> | undefined;
    let active = true;
    let queue = Promise.resolve();

    async function scan(barcode: string) {
      clearTimeout(reset);
      setFailed(false);
      setMessage('Scanning…');
      try {
        const response = await fetch('/api/scan', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ barcode }),
        });
        const result: ScanResult = await response.json();
        if (result.success) {
          notifyDashboard();
          setMessage(`${result.name} · ${result.action === 'check_in' ? 'Checked In' : 'Checked Out'}`);
        } else {
          setFailed(true);
          setMessage(result.error || 'Barcode not recognized');
        }
      } catch {
        setFailed(true);
        setMessage('Could not confirm scan. Check attendance before retrying.');
      }
      if (active) reset = setTimeout(() => setMessage(''), 5000);
    }

    function clearBuffer() {
      buffer = '';
    }

    function handleKey(event: KeyboardEvent) {
      if (event.ctrlKey || event.metaKey || event.altKey || event.isComposing ||
          (event.target instanceof HTMLElement &&
            (event.target.isContentEditable || event.target.closest('input:not([type=checkbox]), textarea, select')))) {
        clearBuffer();
        return;
      }
      if (event.key === 'Shift') return;
      if (event.timeStamp - lastKey > 200) clearBuffer();
      lastKey = event.timeStamp;
      if (event.key === 'Enter' && buffer) {
        event.preventDefault();
        const barcode = buffer.trim();
        clearBuffer();
        if (barcode) queue = queue.then(() => scan(barcode));
      } else if (event.key.length === 1) {
        buffer += event.key;
      } else {
        clearBuffer();
      }
    }

    window.addEventListener('keydown', handleKey);
    window.addEventListener('blur', clearBuffer);
    return () => {
      active = false;
      clearTimeout(reset);
      window.removeEventListener('keydown', handleKey);
      window.removeEventListener('blur', clearBuffer);
    };
  }, []);

  return (
    <div role="status" className={`mb-4 rounded-lg px-4 py-3 text-sm font-medium ${
      !message ? 'bg-blue-50 text-blue-800' : failed ? 'bg-red-50 text-red-800' : 'bg-green-50 text-green-800'
    }`}>
      {message || 'Ready to scan · Scan your barcode to check in or out'}
    </div>
  );
}

export function useDashboard() {
  const [stats, setStats] = useState<DashboardStats | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let latest = 0;
    async function load() {
      const request = ++latest;
      try {
        const res = await fetch('/api/dashboard');
        if (!res.ok) throw new Error('Dashboard unavailable');
        const dashboard = await res.json();
        if (request === latest) setStats(dashboard);
      } catch {
        if (request === latest) setStats(null);
      } finally {
        if (request === latest) setLoading(false);
      }
    }
    load();
    const pollInterval = setInterval(load, 10000);
    const unsubscribe = subscribeDashboard(load);
    return () => {
      latest++;
      clearInterval(pollInterval);
      unsubscribe();
    };
  }, []);

  return { stats, loading };
}

export function CurrentStudents({ stats, loading, showAllotted = false }: {
  stats: DashboardStats | null;
  loading: boolean;
  showAllotted?: boolean;
}) {
  const [selected, setSelected] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');
  const ids = (stats?.current_students ?? [])
    .filter(student => selected.includes(student.attendance_id))
    .map(student => student.attendance_id);

  async function checkOut() {
    if (!ids.length || busy) return;
    setBusy(true);
    setNotice('');
    try {
      const res = await fetch('/api/attendance/students/checkout', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ids }),
      });
      if (!res.ok) throw new Error('Checkout failed');
      const { count } = await res.json();
      setSelected([]);
      setNotice(`Checked out ${count} ${count === 1 ? 'student' : 'students'}.` +
        (count < ids.length ? ' Other selected visits were no longer open.' : ''));
    } catch {
      setNotice('Could not confirm checkout. Check the list before trying again.');
    } finally {
      notifyDashboard();
      setBusy(false);
    }
  }

  return (
    <Card padding={false}>
      <div className="flex flex-wrap items-center justify-between gap-3 px-6 py-4 border-b border-gray-100">
        <h2 className="text-sm font-semibold text-gray-900 flex items-center gap-2">
          <Users size={16} className="text-blue-500" />
          Students Currently Here ({stats?.students_currently_in ?? 0})
        </h2>
        <Button size="sm" disabled={!ids.length} loading={busy} onClick={checkOut}>
          Check out {ids.length} {ids.length === 1 ? 'student' : 'students'}
        </Button>
      </div>

      <div role="status" className="px-6 text-sm text-gray-700">{notice}</div>
      {loading ? (
        <div className="px-6 py-8 text-center text-sm text-gray-400">Loading…</div>
      ) : !stats ? (
        <div className="px-6 py-8 text-center text-sm">Unable to load attendance. Retrying…</div>
      ) : !stats.current_students.length ? (
        <div className="px-6 py-8 text-center text-sm text-gray-400">No students checked in</div>
      ) : (
        <Table>
          <TableHead>
            <tr>
              <Th>
                <label className="flex items-center gap-3 cursor-pointer whitespace-nowrap">
                  <input
                    type="checkbox"
                    className="size-4 accent-blue-600"
                    aria-label="Select all students"
                    disabled={busy}
                    checked={ids.length === stats.current_students.length}
                    ref={input => {
                      if (input) input.indeterminate = ids.length > 0 && ids.length < stats.current_students.length;
                    }}
                    onChange={event => {
                      setNotice('');
                      setSelected(event.target.checked
                        ? stats.current_students.map(student => student.attendance_id)
                        : []);
                    }}
                  />
                  Select all
                </label>
              </Th>
              <Th>Checked In</Th>
              <Th>Time Here</Th>
              {showAllotted && <Th>Allotted</Th>}
              <Th>Status</Th>
            </tr>
          </TableHead>
          <TableBody>
            {stats.current_students.map((s) => (
              <Tr key={s.attendance_id}>
                <Td className="font-medium text-gray-900">
                  <label className="flex items-center gap-3 cursor-pointer">
                    <input
                      type="checkbox"
                      className="size-4 accent-blue-600"
                      aria-label={`Select ${s.name} for checkout`}
                      disabled={busy}
                      checked={selected.includes(s.attendance_id)}
                      onChange={event => {
                        setNotice('');
                        setSelected(event.target.checked
                          ? [...ids, s.attendance_id]
                          : ids.filter(id => id !== s.attendance_id));
                      }}
                    />
                    {s.name}
                  </label>
                </Td>
                <Td>{format(new Date(s.check_in_time), 'h:mm a')}</Td>
                <Td>{formatTimeHere(s.elapsed_minutes)}</Td>
                {showAllotted && <Td>{s.allocated_minutes}m</Td>}
                <Td>
                  {s.is_overtime ? (
                    <Badge variant="red">Overtime</Badge>
                  ) : s.elapsed_minutes >= s.allocated_minutes ? (
                    <Badge variant="yellow">Due</Badge>
                  ) : (
                    <Badge variant="green">Active</Badge>
                  )}
                </Td>
              </Tr>
            ))}
          </TableBody>
        </Table>
      )}
    </Card>
  );
}
