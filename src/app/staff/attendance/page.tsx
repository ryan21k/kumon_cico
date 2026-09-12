'use client';
import React, { useEffect, useState, useCallback } from 'react';
import { PageHeader } from '@/components/layout/PageHeader';
import { Card } from '@/components/ui/Card';
import { Badge } from '@/components/ui/Badge';
import { Table, TableHead, TableBody, Th, Td, Tr } from '@/components/ui/Table';
import { format, differenceInMinutes } from 'date-fns';

interface StaffAttRow {
  attendance_id: string;
  staff_id: string;
  check_in_time: string;
  check_out_time: string | null;
}

export default function StaffAttendancePage() {
  const [rows, setRows] = useState<StaffAttRow[]>([]);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    const res = await fetch('/api/attendance/staff');
    if (res.ok) setRows(await res.json());
    setLoading(false);
  }, []);

  useEffect(() => { load(); }, [load]);

  return (
    <div>
      <PageHeader title="My Attendance" subtitle="Your check-in / check-out history" />
      <div className="p-8">
        <Card padding={false}>
          <Table>
            <TableHead>
              <tr>
                <Th>Date</Th>
                <Th>Check In</Th>
                <Th>Check Out</Th>
                <Th>Duration</Th>
                <Th>Status</Th>
              </tr>
            </TableHead>
            <TableBody>
              {loading ? (
                <tr><Td colSpan={5} className="text-center py-8 text-gray-400">Loading…</Td></tr>
              ) : rows.length === 0 ? (
                <tr><Td colSpan={5} className="text-center py-8 text-gray-400">No attendance records</Td></tr>
              ) : rows.map((r) => {
                const dur = r.check_out_time
                  ? differenceInMinutes(new Date(r.check_out_time), new Date(r.check_in_time))
                  : null;
                return (
                  <Tr key={r.attendance_id}>
                    <Td>{format(new Date(r.check_in_time), 'MMM d, yyyy')}</Td>
                    <Td>{format(new Date(r.check_in_time), 'h:mm a')}</Td>
                    <Td>{r.check_out_time ? format(new Date(r.check_out_time), 'h:mm a') : <span className="text-gray-400">—</span>}</Td>
                    <Td>{dur != null ? `${Math.floor(dur / 60)}h ${dur % 60}m` : <span className="text-gray-400">Active</span>}</Td>
                    <Td>
                      <Badge variant={r.check_out_time ? 'gray' : 'green'}>
                        {r.check_out_time ? 'Complete' : 'Checked In'}
                      </Badge>
                    </Td>
                  </Tr>
                );
              })}
            </TableBody>
          </Table>
        </Card>
      </div>
    </div>
  );
}
