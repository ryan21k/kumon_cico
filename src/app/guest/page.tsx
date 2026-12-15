'use client';
import { PageHeader } from '@/components/layout/PageHeader';
import { CurrentStudents, DashboardScanner, useDashboard } from '@/components/DashboardAttendance';
import { Button } from '@/components/ui/Button';
import { format } from 'date-fns';
import { ExternalLink } from 'lucide-react';

export default function GuestDashboard() {
  const { stats, loading } = useDashboard();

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
        <DashboardScanner />
        <CurrentStudents stats={stats} loading={loading} showAllotted />
      </div>
    </div>
  );
}
