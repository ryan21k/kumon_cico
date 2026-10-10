'use client';
import React, { useEffect, useState, useCallback } from 'react';
import { PageHeader } from '@/components/layout/PageHeader';
import { Card } from '@/components/ui/Card';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Table, TableHead, TableBody, Th, Td, Tr } from '@/components/ui/Table';
import { format } from 'date-fns';
import { Users, ExternalLink } from 'lucide-react';
import { subscribeDashboard } from '@/lib/dashboardChannel';

interface DashboardData {
  students_currently_in: number;
  current_students: Array<{
    attendance_id: string;
    name: string;
    check_in_time: string;
    allocated_minutes: number;
    is_overtime: boolean;
    elapsed_minutes: number;
  }>;
}

export default function GuestDashboard() {
  const [data, setData] = useState<DashboardData | null>(null);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    const res = await fetch('/api/dashboard');
    if (res.ok) setData(await res.json());
    setLoading(false);
  }, []);

  useEffect(() => {
    load();
    const pollInterval = setInterval(load, 10000);
    const unsubscribe = subscribeDashboard(load);
    return () => {
      clearInterval(pollInterval);
      unsubscribe();
    };
  }, [load]);

  return (
    <div>
      <PageHeader
        title="Dashboard"
        subtitle={format(new Date(), 'EEEE, MMMM d, yyyy')}
        actions={
          <Button
            variant="secondary"
            size="sm"
            onClick={() => window.open('/kiosk', '_blank')}
          >
            <ExternalLink size={14} />
            Open Kiosk
          </Button>
        }
      />

      <div className="p-8">
        <Card padding={false}>
          <div className="px-6 py-4 border-b border-gray-100">
            <h2 className="text-sm font-semibold text-gray-900 flex items-center gap-2">
              <Users size={16} className="text-blue-500" />
              Students Currently Here ({data?.students_currently_in ?? 0})
            </h2>
          </div>

          {loading ? (
            <div className="px-6 py-8 text-center text-sm text-gray-400">Loading…</div>
          ) : !data?.current_students.length ? (
            <div className="px-6 py-8 text-center text-sm text-gray-400">No students checked in</div>
          ) : (
            <Table>
              <TableHead>
                <tr>
                  <Th>Name</Th>
                  <Th>Checked In</Th>
                  <Th>Time Here</Th>
                  <Th>Allotted</Th>
                  <Th>Status</Th>
                </tr>
              </TableHead>
              <TableBody>
                {data.current_students.map((s) => (
                  <Tr key={s.attendance_id}>
                    <Td className="font-medium text-gray-900">{s.name}</Td>
                    <Td>{format(new Date(s.check_in_time), 'h:mm a')}</Td>
                    <Td>{s.elapsed_minutes}m</Td>
                    <Td>{s.allocated_minutes}m</Td>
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
      </div>
    </div>
  );
}
