import React, { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import {
  Activity,
  BookOpen,
  Building2,
  ClipboardCheck,
  FileBarChart,
  GraduationCap,
  History,
  LayoutDashboard,
  LogOut,
  MapPin,
  Menu,
  QrCode,
  ScrollText,
  Settings,
  ShieldAlert,
  UserCheck,
  Users,
  X,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { OutrLogo } from './OutrLogo';

interface NavItem {
  label: string;
  to: string;
  icon: React.ComponentType<{ className?: string }>;
}

const ADMIN_NAV: NavItem[] = [
  { label: 'Overview', to: '/admin', icon: LayoutDashboard },
  { label: 'Students', to: '/admin/students', icon: GraduationCap },
  { label: 'Faculty', to: '/admin/teachers', icon: Users },
  { label: 'Academics', to: '/admin/academics', icon: Building2 },
  { label: 'Classrooms & Geofence', to: '/admin/classrooms', icon: MapPin },
  { label: 'Monitoring', to: '/admin/monitoring', icon: ShieldAlert },
  { label: 'Reports', to: '/admin/reports', icon: FileBarChart },
  { label: 'Audit Logs', to: '/admin/audit-logs', icon: ScrollText },
  { label: 'Settings', to: '/admin/settings', icon: Settings },
];

const TEACHER_NAV: NavItem[] = [
  { label: 'Dashboard', to: '/teacher', icon: LayoutDashboard },
  { label: 'My Classes', to: '/teacher/classes', icon: BookOpen },
  { label: 'Student List', to: '/teacher/students', icon: Users },
  { label: 'Start Session', to: '/teacher/start-session', icon: QrCode },
  { label: 'Attendance History', to: '/teacher/history', icon: History },
  { label: 'Reports', to: '/teacher/reports', icon: FileBarChart },
];

const STUDENT_NAV: NavItem[] = [
  { label: 'Dashboard', to: '/student', icon: LayoutDashboard },
  { label: 'Mark Attendance', to: '/student/verify', icon: QrCode },
  { label: 'Subject Attendance', to: '/student/subjects', icon: ClipboardCheck },
  { label: 'Attendance History', to: '/student/history', icon: History },
  { label: 'My Profile & Biometrics', to: '/student/profile', icon: UserCheck },
];

interface AppShellProps {
  title: string;
  subtitle?: string;
  primaryAction?: React.ReactNode;
  children: React.ReactNode;
}

export const AppShell: React.FC<AppShellProps> = ({
  title,
  subtitle,
  primaryAction,
  children,
}) => {
  const { user, logout } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const [mobileOpen, setMobileOpen] = useState(false);

  const navItems =
    user?.role === 'ADMIN'
      ? ADMIN_NAV
      : user?.role === 'TEACHER'
      ? TEACHER_NAV
      : STUDENT_NAV;

  const handleSignOut = async () => {
    await logout();
    navigate('/login');
  };

  const roleLabel =
    user?.role === 'ADMIN'
      ? 'Administrator'
      : user?.role === 'TEACHER'
      ? 'Faculty'
      : 'Student';

  const SidebarContent = (
    <div className="flex flex-col h-full bg-[#0B2545] text-slate-100 select-none">
      {/* Institutional Header */}
      <div className="flex items-center gap-3 px-5 py-5 border-b border-white/10">
        <OutrLogo size="md" onDark />
        <div className="min-w-0">
          <div className="font-display font-bold text-base tracking-tight text-white truncate">
            SmartAttend
          </div>
          <div className="text-[11px] text-amber-300/90 font-medium truncate">
            OUTR, Bhubaneswar
          </div>
        </div>
      </div>

      {/* Navigation Links */}
      <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-1">
        {navItems.map((item) => {
          const Icon = item.icon;
          const isExact =
            item.to === '/admin' ||
            item.to === '/teacher' ||
            item.to === '/student';
          const active = isExact
            ? location.pathname === item.to
            : location.pathname.startsWith(item.to);

          return (
            <Link
              key={item.to}
              to={item.to}
              onClick={() => setMobileOpen(false)}
              className={`flex items-center gap-3 px-3.5 py-2.5 rounded-lg text-sm font-medium transition-colors whitespace-nowrap ${
                active
                  ? 'bg-white/12 text-white'
                  : 'text-slate-300 hover:bg-white/6 hover:text-white'
              }`}
            >
              <Icon
                className={`w-4 h-4 shrink-0 ${
                  active ? 'text-amber-300' : 'text-slate-400'
                }`}
              />
              <span className="truncate">{item.label}</span>
            </Link>
          );
        })}
      </nav>

      {/* Account Footer */}
      <div className="p-4 border-t border-white/10 space-y-3">
        <div className="px-1">
          <div className="text-sm font-semibold text-white truncate">
            {user?.fullName}
          </div>
          <div className="text-xs text-slate-300 truncate">
            {roleLabel} · {user?.email}
          </div>
        </div>
        <button
          type="button"
          onClick={handleSignOut}
          className="w-full flex items-center justify-center gap-2 px-3 py-2 rounded-lg text-xs font-medium bg-white/8 hover:bg-white/15 text-slate-200 transition-colors"
        >
          <LogOut className="w-3.5 h-3.5" />
          <span>Sign Out</span>
        </button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen flex bg-slate-50 text-slate-900">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:block w-[264px] shrink-0 border-r border-slate-200 sticky top-0 h-screen">
        {SidebarContent}
      </aside>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-slate-900/50"
            onClick={() => setMobileOpen(false)}
          />
          <aside className="relative w-72 max-w-[85vw] h-full z-10">
            <button
              type="button"
              aria-label="Close navigation"
              onClick={() => setMobileOpen(false)}
              className="absolute top-4 right-4 p-1.5 text-slate-300 hover:text-white"
            >
              <X className="w-5 h-5" />
            </button>
            {SidebarContent}
          </aside>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Top Bar */}
        <header className="bg-white border-b border-slate-200 px-4 sm:px-8 py-4 sticky top-0 z-30">
          <div className="max-w-7xl mx-auto flex items-center justify-between gap-4">
            <div className="flex items-center gap-3 min-w-0">
              <button
                type="button"
                aria-label="Open navigation"
                onClick={() => setMobileOpen(true)}
                className="lg:hidden p-2 rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-50"
              >
                <Menu className="w-5 h-5" />
              </button>
              <OutrLogo size="sm" />
              <div className="min-w-0">
                <div className="text-xs text-slate-500 truncate">
                  Odisha University of Technology and Research, Bhubaneswar
                </div>
                <h1 className="font-display text-lg sm:text-xl font-bold text-slate-900 truncate">
                  {title}
                </h1>
                {subtitle && (
                  <p className="text-xs text-slate-500 truncate hidden sm:block">
                    {subtitle}
                  </p>
                )}
              </div>
            </div>

            <div className="flex items-center gap-3 shrink-0">
              {primaryAction}
              {user?.role === 'TEACHER' && !primaryAction && (
                <Link
                  to="/teacher/start-session"
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#0B2545] text-white text-xs sm:text-sm font-semibold hover:bg-[#13315C] transition-colors whitespace-nowrap shrink-0"
                >
                  <Activity className="w-4 h-4" />
                  <span>Start Attendance</span>
                </Link>
              )}
              {user?.role === 'STUDENT' && !primaryAction && (
                <Link
                  to="/student/verify"
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#0B2545] text-white text-xs sm:text-sm font-semibold hover:bg-[#13315C] transition-colors whitespace-nowrap shrink-0"
                >
                  <QrCode className="w-4 h-4" />
                  <span>Scan Attendance QR</span>
                </Link>
              )}
            </div>
          </div>
        </header>

        <main className="flex-1 px-4 sm:px-8 py-6">
          <div className="max-w-7xl mx-auto">{children}</div>
        </main>
      </div>
    </div>
  );
};
