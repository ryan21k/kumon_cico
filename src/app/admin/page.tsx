'use client';
import React, { useEffect, useState, useCallback } from 'react';
import { PageHeader } from '@/components/layout/PageHeader';
import { StatCard, Card } from '@/components/ui/Card';
import { Badge } from '@/components/ui/Badge';
import { Table, TableHead, TableBody, Th, Td, Tr } from '@/components/ui/Table';
import { Users, UserCheck, AlertTriangle, Activity } from 'lucide-react';
import { DashboardStats } from '@/types';
import { format } from 'date-fns';
import { subscribeDashboard } from '@/lib/dashboardChannel';

export default function AdminDashboard() {
  const [stats, setStats] = useState<DashboardStats | null>(null);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    const res = await fetch('/api/dashboard');
    if (res.ok) setStats(await res.json());
    setLoading(false);
  }, []);

  useEffect(() => {
    load();
    // Poll every 10 seconds as a reliable cross-device fallback
    const pollInterval = setInterval(load, 10000);
    // Also check overtime on the same cadence
    const overtimeInterval = setInterval(() => {
      fetch('/api/overtime/check', { method: 'POST' }).catch(() => {});
    }, 10000);
    // Immediately refresh when the kiosk scans (same browser, any tab)
    const unsubscribe = subscribeDashboard(load);
    return () => {
      clearInterval(pollInterval);
      clearInterval(overtimeInterval);
      unsubscribe();
    };
  }, [load]);

  const now = new Date();

  return (
    <div>
      <PageHeader
        title="Dashboard"
        subtitle={`Today — ${format(now, 'EEEE, MMMM d, yyyy')}`}
      />

      <div className="p-8 space-y-8">
        {/* Stats */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <StatCard
            label="Students Here Now"
            value={loading ? '—' : stats?.students_currently_in ?? 0}
            icon={<Users size={24} />}
            variant="success"
          />
          <StatCard
            label="Checked In Today"
            value={loading ? '—' : stats?.students_checked_in_today ?? 0}
            icon={<Activity size={24} />}
          />
          <StatCard
            label="Staff Here Now"
            value={loading ? '—' : stats?.staff_currently_in ?? 0}
            icon={<UserCheck size={24} />}
          />
          <StatCard
            label="Overtime Alerts"
            value={loading ? '—' : stats?.overtime_alerts ?? 0}
            icon={<AlertTriangle size={24} />}
            variant={stats && stats.overtime_alerts > 0 ? 'warning' : 'default'}
          />
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* Current Students */}
          <Card padding={false}>
            <div className="px-6 py-4 border-b border-gray-100">
              <h2 className="text-sm font-semibold text-gray-900 flex items-center gap-2">
                <Users size={16} className="text-blue-500" />
                Students Currently Here ({stats?.students_currently_in ?? 0})
              </h2>
            </div>
            {loading ? (
              <div className="px-6 py-8 text-center text-sm text-gray-400">Loading…</div>
            ) : !stats?.current_students.length ? (
              <div className="px-6 py-8 text-center text-sm text-gray-400">No students checked in</div>
            ) : (
              <Table>
                <TableHead>
                  <tr>
                    <Th>Name</Th>
                    <Th>Checked In</Th>
                    <Th>Elapsed</Th>
                    <Th>Status</Th>
                  </tr>
                </TableHead>
                <TableBody>
                  {stats.current_students.map((s) => (
                    <Tr key={s.attendance_id}>
                      <Td className="font-medium text-gray-900">{s.name}</Td>
                      <Td>{format(new Date(s.check_in_time), 'h:mm a')}</Td>
                      <Td>{s.elapsed_minutes}m</Td>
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

          {/* Recent Activity */}
          <Card padding={false}>
            <div className="px-6 py-4 border-b border-gray-100">
              <h2 className="text-sm font-semibold text-gray-900 flex items-center gap-2">
                <Activity size={16} className="text-blue-500" />
                Recent Activity
              </h2>
            </div>
            {loading ? (
              <div className="px-6 py-8 text-center text-sm text-gray-400">Loading…</div>
            ) : !stats?.recent_activity.length ? (
              <div className="px-6 py-8 text-center text-sm text-gray-400">No activity today</div>
            ) : (
              <div className="divide-y divide-gray-50">
                {stats.recent_activity.map((item) => (
                  <div key={item.id} className="flex items-center justify-between px-6 py-3">
                    <div className="flex items-center gap-3">
                      <div className={`w-2 h-2 rounded-full ${item.action === 'check_in' ? 'bg-green-500' : 'bg-gray-400'}`} />
                      <span className="text-sm font-medium text-gray-900">{item.name}</span>
                      <Badge variant={item.action === 'check_in' ? 'green' : 'gray'}>
                        {item.action === 'check_in' ? 'In' : 'Out'}
                      </Badge>
                    </div>
                    <span className="text-xs text-gray-400">{format(new Date(item.time), 'h:mm a')}</span>
                  </div>
                ))}
              </div>
            )}
          </Card>
        </div>

        {/* Staff Currently In */}
        {stats && stats.current_staff.length > 0 && (
          <Card padding={false}>
            <div className="px-6 py-4 border-b border-gray-100">
              <h2 className="text-sm font-semibold text-gray-900 flex items-center gap-2">
                <UserCheck size={16} className="text-blue-500" />
                Staff Currently Here ({stats.staff_currently_in})
              </h2>
            </div>
            <Table>
              <TableHead>
                <tr>
                  <Th>Name</Th>
                  <Th>Checked In</Th>
                  <Th>Duration</Th>
                </tr>
              </TableHead>
              <TableBody>
                {stats.current_staff.map((s) => {
                  const elapsed = Math.floor((now.getTime() - new Date(s.check_in_time).getTime()) / 60000);
                  return (
                    <Tr key={s.attendance_id}>
                      <Td className="font-medium text-gray-900">{s.name}</Td>
                      <Td>{format(new Date(s.check_in_time), 'h:mm a')}</Td>
                      <Td>{elapsed}m</Td>
                    </Tr>
                  );
                })}
              </TableBody>
            </Table>
          </Card>
        )}
      </div>
    </div>
  );
}
