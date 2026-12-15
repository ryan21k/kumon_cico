'use client';
import React from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  LayoutDashboard, Users, UserCheck, ClipboardList,
  BarChart2, ChartLine, Bell, Settings, LogOut, BookOpen, Clock
} from 'lucide-react';
import { UserRole } from '@/types';

interface NavItem {
  href: string;
  label: string;
  icon: React.ReactNode;
  adminOnly?: boolean;
  permission?: string;
}

const adminNav: NavItem[] = [
  { href: '/admin', label: 'Dashboard', icon: <LayoutDashboard size={18} /> },
  { href: '/admin/students', label: 'Students', icon: <Users size={18} /> },
  { href: '/admin/staff', label: 'Staff', icon: <UserCheck size={18} /> },
  { href: '/admin/attendance', label: 'Attendance', icon: <ClipboardList size={18} /> },
  { href: '/admin/reports', label: 'Reports', icon: <BarChart2 size={18} /> },
  { href: '/admin/analytics', label: 'Analytics', icon: <ChartLine size={18} /> },
  { href: '/admin/notifications', label: 'Notifications', icon: <Bell size={18} /> },
  { href: '/admin/settings', label: 'Settings', icon: <Settings size={18} /> },
];

const staffNav: NavItem[] = [
  { href: '/staff', label: 'Dashboard', icon: <LayoutDashboard size={18} /> },
  { href: '/staff/attendance', label: 'My Attendance', icon: <Clock size={18} /> },
];

const guestNav: NavItem[] = [
  { href: '/guest', label: 'Dashboard', icon: <LayoutDashboard size={18} /> },
];

interface SidebarProps {
  role: UserRole;
  userName: string;
  onLogout: () => void;
}

export function Sidebar({ role, userName, onLogout }: SidebarProps) {
  const pathname = usePathname();
  const navItems = role === 'admin' ? adminNav : role === 'guest' ? guestNav : staffNav;

  return (
    <aside className="w-56 bg-gray-900 text-gray-100 flex flex-col min-h-screen">
      {/* Logo / Brand */}
      <div className="px-5 py-5 border-b border-gray-700">
        <div className="flex items-center gap-2">
          <BookOpen size={20} className="text-blue-400" />
          <span className="text-sm font-bold text-white">Kumon Center</span>
        </div>
        <p className="text-xs text-gray-400 mt-1 truncate">{userName}</p>
      </div>

      {/* Nav */}
      <nav className="flex-1 py-4 px-3 space-y-0.5">
        {navItems.map((item) => {
          const active = item.href === '/admin' || item.href === '/staff' || item.href === '/guest'
            ? pathname === item.href
            : pathname.startsWith(item.href);
          return (
            <Link
              key={item.href}
              href={item.href}
              className={`flex items-center gap-3 px-3 py-2 rounded-md text-sm transition-colors ${
                active
                  ? 'bg-blue-600 text-white'
                  : 'text-gray-300 hover:bg-gray-800 hover:text-white'
              }`}
            >
              {item.icon}
              {item.label}
            </Link>
          );
        })}
      </nav>

      {/* Kiosk link */}
      <div className="px-3 pb-2">
        <Link
          href="/kiosk"
          target="_blank"
          className="flex items-center gap-3 px-3 py-2 rounded-md text-sm text-gray-300 hover:bg-gray-800 hover:text-white transition-colors"
        >
          <BookOpen size={18} />
          Open Kiosk
        </Link>
      </div>

      {/* Logout */}
      <div className="px-3 pb-4 border-t border-gray-700 pt-4">
        <button
          onClick={onLogout}
          className="flex items-center gap-3 w-full px-3 py-2 rounded-md text-sm text-gray-300 hover:bg-gray-800 hover:text-red-400 transition-colors"
        >
          <LogOut size={18} />
          Sign Out
        </button>
      </div>
    </aside>
  );
}
