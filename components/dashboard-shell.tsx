'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import {
  Activity,
  CreditCard,
  Film,
  FolderKanban,
  HelpCircle,
  Images,
  LayoutDashboard,
  LogOut,
  Menu,
  Radio,
  Settings,
  Shield,
  X,
} from 'lucide-react';
import { useAuth } from './auth-provider';

const NAV_ITEMS = [
  { href: '/dashboard', label: 'Overview', icon: LayoutDashboard },
  { href: '/dashboard/studio', label: 'Animation Studio', icon: Film },
  { href: '/dashboard/live', label: 'Live Studio', icon: Radio },
  { href: '/dashboard/projects', label: 'My Projects', icon: FolderKanban },
  { href: '/dashboard/library', label: 'Media Library', icon: Images },
  { href: '/dashboard/usage', label: 'Usage History', icon: Activity },
  { href: '/dashboard/billing', label: 'Billing', icon: CreditCard },
  { href: '/dashboard/settings', label: 'Settings', icon: Settings },
  { href: '/dashboard/help', label: 'Help Center', icon: HelpCircle },
];

export function DashboardShell({
  title,
  children,
}: {
  title: string;
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const { user, profile, authReady, isAdmin, logout, resendVerification, refreshProfile } = useAuth();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [verifyMsg, setVerifyMsg] = useState('');

  useEffect(() => {
    if (authReady && !user) {
      router.replace('/login');
    }
  }, [authReady, user, router]);

  if (!authReady || !user) {
    return (
      <div className="min-h-screen bg-[#09090D] flex items-center justify-center p-6">
        <div className="w-full max-w-md space-y-3">
          <div className="h-6 w-40 bg-white/10 rounded animate-pulse" />
          <div className="h-24 w-full bg-white/5 rounded-xl animate-pulse" />
        </div>
      </div>
    );
  }

  async function handleResendVerification() {
    setVerifyMsg('');
    try {
      await resendVerification();
      setVerifyMsg('Verification email sent. Check your inbox and click the verification link.');
    } catch (err) {
      setVerifyMsg(err instanceof Error ? err.message : 'Unable to send verification email.');
    }
  }

  async function handleSignOut() {
    await logout();
    router.push('/');
  }

  return (
    <div className="min-h-screen bg-[#09090D] text-zinc-100 flex">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:flex-col w-64 shrink-0 border-r border-white/10 bg-[#0C0E14]">
        <div className="h-16 px-5 border-b border-white/10 flex items-center justify-between">
          <Link href="/" className="font-display text-lg font-semibold text-white">
            PersonaFlow
          </Link>
        </div>

        <nav className="flex-1 px-3 py-4 space-y-1 overflow-y-auto">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = pathname === item.href;
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`flex items-center gap-3 px-3 py-2 text-sm rounded-lg transition-colors whitespace-nowrap ${
                  active
                    ? 'bg-indigo-600/20 text-white border border-indigo-500/40 font-medium'
                    : 'text-zinc-400 hover:text-white hover:bg-white/5'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span>{item.label}</span>
              </Link>
            );
          })}

          {isAdmin && (
            <div className="pt-4 mt-4 border-t border-white/10">
              <Link
                href="/admin"
                className={`flex items-center gap-3 px-3 py-2 text-sm rounded-lg transition-colors whitespace-nowrap ${
                  pathname.startsWith('/admin')
                    ? 'bg-cyan-500/15 text-cyan-300 border border-cyan-500/30 font-medium'
                    : 'text-cyan-400 hover:bg-cyan-500/10'
                }`}
              >
                <Shield className="w-4 h-4 shrink-0" />
                <span>Admin Console</span>
              </Link>
            </div>
          )}
        </nav>

        <div className="p-4 border-t border-white/10 space-y-3">
          <div className="space-y-0.5">
            <p className="text-xs font-medium text-white truncate">
              {profile?.displayName || user.displayName || 'Creator'}
            </p>
            <p className="text-xs text-zinc-500 truncate">{user.email}</p>
          </div>
          <div className="flex items-center justify-between text-xs text-zinc-400 pt-1">
            <span>Credits</span>
            <span className="font-mono tabular-nums text-white">
              {profile?.creditsRemaining ?? 0}
            </span>
          </div>
          <button
            type="button"
            onClick={handleSignOut}
            className="w-full flex items-center justify-center gap-2 px-3 py-2 text-xs font-medium text-zinc-300 hover:text-white border border-white/10 hover:bg-white/5 rounded-lg transition-colors"
          >
            <LogOut className="w-3.5 h-3.5" />
            Sign Out
          </button>
        </div>
      </aside>

      {/* Mobile Sidebar Overlay */}
      {sidebarOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-black/70"
            onClick={() => setSidebarOpen(false)}
          />
          <aside className="relative z-10 w-64 bg-[#0C0E14] border-r border-white/10 flex flex-col">
            <div className="h-16 px-5 border-b border-white/10 flex items-center justify-between">
              <span className="font-display text-lg font-semibold text-white">PersonaFlow</span>
              <button
                type="button"
                onClick={() => setSidebarOpen(false)}
                aria-label="Close navigation"
                className="p-2 text-zinc-400 hover:text-white"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <nav className="flex-1 px-3 py-4 space-y-1 overflow-y-auto">
              {NAV_ITEMS.map((item) => {
                const Icon = item.icon;
                const active = pathname === item.href;
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    onClick={() => setSidebarOpen(false)}
                    className={`flex items-center gap-3 px-3 py-2 text-sm rounded-lg ${
                      active
                        ? 'bg-indigo-600/20 text-white border border-indigo-500/40'
                        : 'text-zinc-400 hover:text-white'
                    }`}
                  >
                    <Icon className="w-4 h-4 shrink-0" />
                    <span>{item.label}</span>
                  </Link>
                );
              })}
              {isAdmin && (
                <Link
                  href="/admin"
                  onClick={() => setSidebarOpen(false)}
                  className="flex items-center gap-3 px-3 py-2 text-sm rounded-lg text-cyan-400 hover:bg-cyan-500/10 mt-3"
                >
                  <Shield className="w-4 h-4 shrink-0" />
                  <span>Admin Console</span>
                </Link>
              )}
            </nav>
            <div className="p-4 border-t border-white/10">
              <button
                type="button"
                onClick={handleSignOut}
                className="w-full flex items-center justify-center gap-2 px-3 py-2 text-xs font-medium text-zinc-300 border border-white/10 rounded-lg"
              >
                <LogOut className="w-3.5 h-3.5" />
                Sign Out
              </button>
            </div>
          </aside>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0">
        <header className="h-16 px-6 border-b border-white/10 bg-[#09090D] flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setSidebarOpen(true)}
              aria-label="Open navigation"
              className="lg:hidden p-2 rounded-lg border border-white/10 text-zinc-300 hover:text-white"
            >
              <Menu className="w-4 h-4" />
            </button>
            <div className="text-sm text-zinc-400 truncate">
              <span>Workspace</span>
              <span className="mx-2 text-zinc-600">/</span>
              <span className="text-white font-medium">{title}</span>
            </div>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <Link
              href="/dashboard/studio"
              className="px-4 py-2 text-xs font-medium bg-indigo-600 hover:bg-indigo-500 text-white rounded-lg transition-colors whitespace-nowrap shrink-0"
            >
              New Animation
            </Link>
          </div>
        </header>

        {!user.emailVerified && (
          <div className="mx-6 mt-5 p-4 rounded-xl border border-amber-500/30 bg-amber-500/10 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="space-y-1">
              <p className="text-xs font-medium text-amber-300">Email Verification Required</p>
              <p className="text-xs text-zinc-300">
                Verify {user.email} to upload portraits, create projects, and submit inference jobs.
              </p>
              {verifyMsg && <p className="text-xs text-amber-200">{verifyMsg}</p>}
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={handleResendVerification}
                className="px-3 py-1.5 text-xs font-medium bg-amber-500/20 hover:bg-amber-500/30 text-amber-200 rounded-lg border border-amber-500/30"
              >
                Resend Email
              </button>
              <button
                type="button"
                onClick={() => void refreshProfile()}
                className="px-3 py-1.5 text-xs font-medium bg-white/10 hover:bg-white/15 text-white rounded-lg"
              >
                Refresh Status
              </button>
            </div>
          </div>
        )}

        {profile?.status === 'suspended' ? (
          <main className="flex-1 p-6">
            <div className="max-w-lg p-6 rounded-xl border border-red-500/30 bg-red-500/10 space-y-2">
              <h2 className="font-display text-lg font-semibold text-red-300">Account Suspended</h2>
              <p className="text-sm text-zinc-300">
                Your workspace access has been suspended by an administrator. Contact support via the Contact page for review.
              </p>
            </div>
          </main>
        ) : (
          <main className="flex-1 p-6 max-w-7xl w-full mx-auto">{children}</main>
        )}
      </div>
    </div>
  );
}
