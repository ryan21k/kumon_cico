'use client';

import { useEffect, useState } from 'react';
import { addDays, eachDayOfInterval, format, lastDayOfMonth, parseISO } from 'date-fns';
import { Download, Users, UserCheck, CalendarDays } from 'lucide-react';
import { PageHeader } from '@/components/layout/PageHeader';
import { Button } from '@/components/ui/Button';
import { Input, Select } from '@/components/ui/Input';
import { Card, StatCard } from '@/components/ui/Card';

type Counts = { unique: number; hours: Record<string, number> };
type Results = { students: Counts; staff: Counts };
type Period = { start: string; end: string; zone: string };
type Row = { key: string; label: string; students: number; staff: number };

function rowsFor({ start, end }: Period, data: Results) {
  const days = eachDayOfInterval({ start: parseISO(start), end: parseISO(end) });
  const hourly = days.length === 1;
  const monthly = days.length > 62;
  const rows = new Map<string, Row>();
  for (const day of days) {
    const date = format(day, 'yyyy-MM-dd');
    for (let hour = 0; hour < 24; hour++) {
      const time = date + 'T' + String(hour).padStart(2, '0');
      const key = hourly ? time : monthly ? date.slice(0, 7) : date;
      if (!rows.has(key)) {
        const label = hourly ? (hour % 12 || 12) + (hour < 12 ? ' AM' : ' PM')
          : format(day, monthly ? 'MMM yyyy' : 'EEE, MMM d');
        rows.set(key, { key, label, students: 0, staff: 0 });
      }
      const row = rows.get(key)!;
      row.students += data.students.hours[time] ?? 0;
      row.staff += data.staff.hours[time] ?? 0;
    }
  }
  const all = [...rows.values()];
  // Retain gaps between arrivals but omit unused hours at either end.
  const active = all.filter(r => r.students || r.staff);
  return {
    unit: hourly ? 'hour' : monthly ? 'month' : 'day',
    rows: hourly && active.length ? all.slice(all.indexOf(active[0]), all.indexOf(active[active.length - 1]) + 1) : all,
  };
}

function exportRows(rows: Row[], period: Period) {
  const content = ['Period,Students,Staff', ...rows.map(r => [r.key, r.students, r.staff].join(','))];
  const url = URL.createObjectURL(new Blob([content.join('\r\n')], { type: 'text/csv' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = `attendance-${period.start}-${period.end}.csv`;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function Bar({ value, max, color }: { value: number; max: number; color: string }) {
  return (
    <div className="flex items-center gap-3">
      <div className="h-3 flex-1 rounded bg-gray-100 overflow-hidden">
        <div className={`h-full rounded ${color}`} style={{ width: `${100 * value / max}%` }} />
      </div>
      <span className="w-10 text-right font-semibold tabular-nums">{value}</span>
    </div>
  );
}

function Charts({ period, data }: { period: Period; data: Results }) {
  const { rows, unit } = rowsFor(period, data);
  const maxStudents = Math.max(1, ...rows.map(r => r.students));
  const maxStaff = Math.max(1, ...rows.map(r => r.staff));
  const activeDays = new Set([...Object.keys(data.students.hours), ...Object.keys(data.staff.hours)]
    .map(key => key.slice(0, 10))).size;
  const date = (value: string) => format(parseISO(value), 'MMM d, yyyy');
  const title = period.start === period.end ? date(period.start) : date(period.start) + ' – ' + date(period.end);

  return (
    <>
      <div className="grid gap-4 md:grid-cols-3">
        <StatCard label="Unique students" value={data.students.unique} icon={<Users />} />
        <StatCard label="Unique staff" value={data.staff.unique} icon={<UserCheck />} variant="success" />
        <StatCard label="Days with attendance" value={activeDays} icon={<CalendarDays />} />
      </div>
      <Card>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-semibold text-gray-900">{unit === 'hour' ? 'First arrivals by hour' : 'Attendance by ' + unit}</h2>
            <p className="mt-1 text-sm text-gray-500">{title} · {period.zone}</p>
          </div>
          <Button variant="secondary" size="sm" onClick={() => exportRows(rows, period)}>
            <Download size={15} /> Export CSV
          </Button>
        </div>
        {!activeDays ? (
          <p className="py-12 text-center text-sm text-gray-500">No check-ins for this period.</p>
        ) : (
          <>
            <p className="mt-4 text-sm text-gray-600">
              Each person counts once per day. {unit === 'month' && 'Monthly bars sum daily counts. '}
              Each column uses its own scale.
            </p>
            <div className="overflow-x-auto">
              <table className="mt-5 w-full min-w-[440px] table-fixed text-left text-sm text-gray-800">
                <thead>
                  <tr className="text-gray-600">
                    <th className="w-28 pb-3 capitalize">{unit}</th>
                    <th className="pb-3 pr-6 text-blue-700">Students</th>
                    <th className="pb-3 text-emerald-700">Staff</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map(row => (
                    <tr key={row.key} className="border-t border-gray-100 hover:bg-gray-50">
                      <th scope="row" className="py-3 font-medium">{row.label}</th>
                      <td className="pr-6"><Bar value={row.students} max={maxStudents} color="bg-blue-500" /></td>
                      <td><Bar value={row.staff} max={maxStaff} color="bg-emerald-500" /></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
      </Card>
    </>
  );
}

function ResultsPanel({ period }: { period: Period }) {
  const [data, setData] = useState<Results | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    const controller = new AbortController();
    const params = new URLSearchParams({
      start: parseISO(period.start).toISOString(),
      end: addDays(parseISO(period.end), 1).toISOString(),
      zone: period.zone,
    });
    fetch('/api/analytics?' + params, { signal: controller.signal })
      .then(res => {
        if (!res.ok) throw new Error();
        return res.json();
      })
      .then(setData)
      .catch(() => { if (!controller.signal.aborted) setFailed(true); });
    return () => controller.abort();
  }, [period]);
  if (failed) return <p role="alert">Could not load attendance. Press Apply to retry.</p>;
  if (!data) return <p role="status">Loading attendance…</p>;
  return <Charts data={data} period={period} />;
}

export default function AnalyticsPage() {
  const [mode, setMode] = useState('date');
  const [today] = useState(() => format(new Date(), 'yyyy-MM-dd'));
  const [period, setPeriod] = useState({ start: today, end: today, zone: Intl.DateTimeFormat().resolvedOptions().timeZone, revision: 0 });
  const [error, setError] = useState('');

  function apply(form: FormData) {
    const value = String(form.get('date'));
    let start = value;
    let end = value;
    if (mode === 'range') end = String(form.get('end'));
    if (mode === 'month') {
      start = value + '-01';
      end = format(lastDayOfMonth(parseISO(start)), 'yyyy-MM-dd');
    }
    if (mode === 'year') {
      start = value + '-01-01';
      end = value + '-12-31';
    }
    if (end < start) {
      setError('Choose an end date on or after the start date.');
      return;
    }
    setError('');
    setPeriod({ ...period, start, end, revision: period.revision + 1 });
  }

  return (
    <div>
      <PageHeader title="Analytics" subtitle="Student and staff attendance" />
      <div className="space-y-6 p-8">
        <Card>
          <form className="flex flex-wrap items-end gap-4" onSubmit={event => {
            event.preventDefault();
            apply(new FormData(event.currentTarget));
          }}>
            <Select label="Filter by" value={mode} onChange={event => { setMode(event.target.value); setError(''); }}>
              <option value="date">Single date</option>
              <option value="range">Date range</option>
              <option value="month">Month</option>
              <option value="year">Year</option>
            </Select>
            {mode === 'year' ? (
              <Input key="year" label="Year" type="number" name="date" min="1000" max="9998" defaultValue={today.slice(0, 4)} required />
            ) : mode === 'month' ? (
              <Input key="month" label="Month" type="month" name="date" defaultValue={today.slice(0, 7)} required />
            ) : (
              <Input key="date" label={mode === 'range' ? 'Start date' : 'Date'} type="date" name="date" defaultValue={today} required />
            )}
            {mode === 'range' && <Input label="End date" type="date" name="end" defaultValue={today} required />}
            <Button type="submit">Apply</Button>
          </form>
          {error && <p role="alert" className="mt-3 text-sm text-red-600">{error}</p>}
        </Card>
        <ResultsPanel key={period.revision} period={period} />
      </div>
    </div>
  );
}
