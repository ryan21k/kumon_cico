'use client';
import React, { useState, useCallback } from 'react';
import { PageHeader } from '@/components/layout/PageHeader';
import { Button } from '@/components/ui/Button';
import { Input, Select } from '@/components/ui/Input';
import { Badge } from '@/components/ui/Badge';
import { Table, TableHead, TableBody, Th, Td, Tr } from '@/components/ui/Table';
import { Card } from '@/components/ui/Card';
import { format } from 'date-fns';
import { Download } from 'lucide-react';

type ReportRow = {
  attendance_id: string;
  type: 'student' | 'staff';
  name: string;
  date: string;
  check_in_time: string;
  check_out_time: string | null;
  duration_minutes: number | null;
  allocated_minutes?: number;
};

type FilterMode = 'date' | 'range' | 'month' | 'year';

export default function ReportsPage() {
  const [rows, setRows] = useState<ReportRow[]>([]);
  const [loading, setLoading] = useState(false);
  const [filterMode, setFilterMode] = useState<FilterMode>('date');
  const [typeFilter, setTypeFilter] = useState<'all' | 'students' | 'staff'>('all');
  const [dateValue, setDateValue] = useState(new Date().toISOString().split('T')[0]);
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [monthValue, setMonthValue] = useState(new Date().toISOString().slice(0, 7));
  const [yearValue, setYearValue] = useState(String(new Date().getFullYear()));
  const [searched, setSearched] = useState(false);

  const buildParams = useCallback(() => {
    const p = new URLSearchParams({ type: typeFilter });
    if (filterMode === 'date') p.set('date', dateValue);
    else if (filterMode === 'range') { p.set('start', startDate); p.set('end', endDate); }
    else if (filterMode === 'month') p.set('month', monthValue);
    else if (filterMode === 'year') p.set('year', yearValue);
    return p;
  }, [filterMode, typeFilter, dateValue, startDate, endDate, monthValue, yearValue]);

  const run = useCallback(async () => {
    setLoading(true); setSearched(true);
    const res = await fetch(`/api/reports?${buildParams()}`);
    if (res.ok) setRows(await res.json());
    setLoading(false);
  }, [buildParams]);

  const downloadCSV = useCallback(async () => {
    const p = buildParams();
    p.set('format', 'csv');
    const res = await fetch(`/api/reports?${p}`);
    if (!res.ok) return;
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url; a.download = 'attendance-report.csv'; a.click();
    URL.revokeObjectURL(url);
  }, [buildParams]);

  return (
    <div>
      <PageHeader title="Reports" subtitle="Filter and export attendance records" />
      <div className="p-8 space-y-6">

        {/* Filter controls */}
        <Card>
          <div className="space-y-4">
            <div className="flex flex-wrap gap-4 items-end">
              <Select label="Record type" value={typeFilter} onChange={(e) => setTypeFilter(e.target.value as typeof typeFilter)} className="w-36">
                <option value="all">All</option>
                <option value="students">Students only</option>
                <option value="staff">Staff only</option>
              </Select>

              <Select label="Filter by" value={filterMode} onChange={(e) => setFilterMode(e.target.value as FilterMode)} className="w-40">
                <option value="date">Single date</option>
                <option value="range">Date range</option>
                <option value="month">Month</option>
                <option value="year">Year</option>
              </Select>

              {filterMode === 'date' && (
                <Input label="Date" type="date" value={dateValue} onChange={(e) => setDateValue(e.target.value)} />
              )}
              {filterMode === 'range' && (
                <>
                  <Input label="From" type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} />
                  <Input label="To" type="date" value={endDate} onChange={(e) => setEndDate(e.target.value)} />
                </>
              )}
              {filterMode === 'month' && (
                <Input label="Month" type="month" value={monthValue} onChange={(e) => setMonthValue(e.target.value)} />
              )}
              {filterMode === 'year' && (
                <Select label="Year" value={yearValue} onChange={(e) => setYearValue(e.target.value)} className="w-28">
                  {Array.from({ length: 4 }, (_, i) => String(new Date().getFullYear() - i)).map((y) => (
                    <option key={y} value={y}>{y}</option>
                  ))}
                </Select>
              )}

              <div className="flex gap-2 self-end">
                <Button onClick={run} loading={loading}>Run Report</Button>
                {rows.length > 0 && (
                  <Button variant="secondary" onClick={downloadCSV}>
                    <Download size={15} /> Export CSV
                  </Button>
                )}
              </div>
            </div>
          </div>
        </Card>

        {/* Results */}
        {searched && (
          <Card padding={false}>
            <div className="px-6 py-3 border-b border-gray-100 flex items-center justify-between">
              <span className="text-sm font-medium text-gray-700">{rows.length} record{rows.length !== 1 ? 's' : ''}</span>
            </div>
            <Table>
              <TableHead>
                <tr>
                  <Th>Type</Th>
                  <Th>Name</Th>
                  <Th>Date</Th>
                  <Th>Check In</Th>
                  <Th>Check Out</Th>
                  <Th>Duration</Th>
                  <Th>Allotted</Th>
                </tr>
              </TableHead>
              <TableBody>
                {loading ? (
                  <tr><Td colSpan={7} className="text-center py-8 text-gray-400">Loading…</Td></tr>
                ) : rows.length === 0 ? (
                  <tr><Td colSpan={7} className="text-center py-8 text-gray-400">No records for this period</Td></tr>
                ) : rows.map((r) => (
                  <Tr key={r.attendance_id}>
                    <Td><Badge variant={r.type === 'student' ? 'blue' : 'gray'}>{r.type}</Badge></Td>
                    <Td className="font-medium text-gray-900">{r.name}</Td>
                    <Td>{r.date}</Td>
                    <Td>{format(new Date(r.check_in_time), 'h:mm a')}</Td>
                    <Td>{r.check_out_time ? format(new Date(r.check_out_time), 'h:mm a') : <span className="text-gray-400">—</span>}</Td>
                    <Td>{r.duration_minutes != null ? `${r.duration_minutes}m` : <span className="text-gray-400">Active</span>}</Td>
                    <Td>{r.allocated_minutes != null ? `${r.allocated_minutes}m` : '—'}</Td>
                  </Tr>
                ))}
              </TableBody>
            </Table>
          </Card>
        )}
      </div>
    </div>
  );
}
