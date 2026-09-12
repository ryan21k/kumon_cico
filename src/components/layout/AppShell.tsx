'use client';
import React from 'react';
import { useRouter } from 'next/navigation';
import { Sidebar } from './Sidebar';
import { createClient } from '@/lib/supabase/client';
import { UserRole } from '@/types';

interface AppShellProps {
  role: UserRole;
  userName: string;
  children: React.ReactNode;
}

export function AppShell({ role, userName, children }: AppShellProps) {
  const router = useRouter();

  async function handleLogout() {
    const supabase = createClient();
    await supabase.auth.signOut();
    router.push('/login');
    router.refresh();
  }

  return (
    <div className="flex min-h-screen bg-gray-50">
      <Sidebar role={role} userName={userName} onLogout={handleLogout} />
      <main className="flex-1 overflow-auto">
        {children}
      </main>
    </div>
  );
}
