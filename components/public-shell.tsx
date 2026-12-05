'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Menu, X } from 'lucide-react';
import { useAuth } from './auth-provider';

const TOP_NAV_LINKS = [
  { href: '/features', label: 'Features' },
  { href: '/how-it-works', label: 'How It Works' },
  { href: '/examples', label: 'Examples' },
  { href: '/pricing', label: 'Pricing' },
  { href: '/docs', label: 'Docs' },
];

export function PublicShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const { user, authReady } = useAuth();
  const [mobileOpen, setMobileOpen] = useState(false);

  const primaryHref = authReady && user ? '/dashboard' : '/login';
  const primaryLabel = authReady && user ? 'Open Studio' : 'Sign In';

  return (
    <div className="min-h-screen flex flex-col bg-[#09090D] text-zinc-100">
      <header className="sticky top-0 z-40 border-b border-white/10 bg-[#09090D]/90 backdrop-blur-md">
        <div className="max-w-7xl mx-auto px-6 h-16 flex items-center justify-between gap-8">
          <Link
            href="/"
            className="font-display text-lg font-semibold tracking-tight text-white whitespace-nowrap shrink-0"
          >
            PersonaFlow
          </Link>

          <nav
            aria-label="Primary navigation"
            className="hidden md:flex items-center gap-7 text-sm text-zinc-400"
          >
            {TOP_NAV_LINKS.map((item) => {
              const active = pathname === item.href;
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={`whitespace-nowrap shrink-0 transition-colors hover:text-white ${
                    active ? 'text-white underline underline-offset-8 decoration-indigo-500' : ''
                  }`}
                >
                  {item.label}
                </Link>
              );
            })}
          </nav>

          <div className="flex items-center gap-3 shrink-0">
            <Link
              href={primaryHref}
              className="hidden sm:inline-flex items-center justify-center px-4 py-2 text-xs font-medium text-white bg-indigo-600 hover:bg-indigo-500 rounded-lg transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400"
            >
              {primaryLabel}
            </Link>
            <button
              type="button"
              onClick={() => setMobileOpen((prev) => !prev)}
              aria-label={mobileOpen ? 'Close menu' : 'Open menu'}
              className="md:hidden inline-flex items-center justify-center w-10 h-10 rounded-lg border border-white/10 text-zinc-300 hover:text-white hover:bg-white/5"
            >
              {mobileOpen ? <X className="w-4 h-4" /> : <Menu className="w-4 h-4" />}
            </button>
          </div>
        </div>

        {mobileOpen && (
          <div className="md:hidden border-t border-white/10 bg-[#0D0F16] px-6 py-4 space-y-3">
            <div className="flex flex-col space-y-2.5">
              {TOP_NAV_LINKS.map((item) => (
                <Link
                  key={item.href}
                  href={item.href}
                  onClick={() => setMobileOpen(false)}
                  className="text-sm text-zinc-300 hover:text-white py-1"
                >
                  {item.label}
                </Link>
              ))}
              <Link
                href="/about"
                onClick={() => setMobileOpen(false)}
                className="text-sm text-zinc-300 hover:text-white py-1"
              >
                About
              </Link>
              <Link
                href="/contact"
                onClick={() => setMobileOpen(false)}
                className="text-sm text-zinc-300 hover:text-white py-1"
              >
                Contact
              </Link>
            </div>
            <div className="pt-2 border-t border-white/10 flex items-center gap-3">
              <Link
                href={primaryHref}
                onClick={() => setMobileOpen(false)}
                className="flex-1 text-center px-4 py-2.5 text-xs font-medium text-white bg-indigo-600 hover:bg-indigo-500 rounded-lg"
              >
                {primaryLabel}
              </Link>
              {!user && (
                <Link
                  href="/register"
                  onClick={() => setMobileOpen(false)}
                  className="flex-1 text-center px-4 py-2.5 text-xs font-medium text-zinc-200 border border-white/15 hover:bg-white/5 rounded-lg"
                >
                  Register
                </Link>
              )}
            </div>
          </div>
        )}
      </header>

      <main className="flex-1">{children}</main>

      <footer className="border-t border-white/10 bg-[#09090D] py-14 px-6">
        <div className="max-w-7xl mx-auto grid grid-cols-1 md:grid-cols-4 gap-10">
          <div className="space-y-3">
            <p className="font-display text-base font-semibold text-white">PersonaFlow</p>
            <p className="text-sm text-zinc-400 leading-relaxed max-w-xs">
              Portrait animation and real-time facial motion transfer workspace built on the open-source PersonaLive architecture by GVCLab.
            </p>
          </div>

          <div>
            <p className="text-xs font-medium text-zinc-300 mb-3">Platform</p>
            <ul className="space-y-2 text-sm text-zinc-400">
              <li><Link href="/" className="hover:text-white transition-colors">Home</Link></li>
              <li><Link href="/features" className="hover:text-white transition-colors">Features</Link></li>
              <li><Link href="/how-it-works" className="hover:text-white transition-colors">How It Works</Link></li>
              <li><Link href="/examples" className="hover:text-white transition-colors">Animation Examples</Link></li>
              <li><Link href="/pricing" className="hover:text-white transition-colors">Pricing</Link></li>
            </ul>
          </div>

          <div>
            <p className="text-xs font-medium text-zinc-300 mb-3">Resources</p>
            <ul className="space-y-2 text-sm text-zinc-400">
              <li><Link href="/docs" className="hover:text-white transition-colors">Documentation</Link></li>
              <li><Link href="/about" className="hover:text-white transition-colors">About</Link></li>
              <li><Link href="/contact" className="hover:text-white transition-colors">Contact</Link></li>
              <li><Link href="/login" className="hover:text-white transition-colors">Login</Link></li>
              <li><Link href="/register" className="hover:text-white transition-colors">Register</Link></li>
            </ul>
          </div>

          <div className="space-y-2">
            <p className="text-xs font-medium text-zinc-300 mb-3">Governance & Privacy</p>
            <p className="text-xs text-zinc-400 leading-relaxed">
              Media assets remain isolated per user account with explicit likeness consent verification, automatic retention pruning, and zero unauthorized impersonation tolerance.
            </p>
          </div>
        </div>

        <div className="max-w-7xl mx-auto mt-10 pt-6 border-t border-white/10 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 text-xs text-zinc-500">
          <p>© {new Date().getFullYear()} PersonaFlow Studio. All rights reserved.</p>
          <p>Private User Storage · Consent-First Biometric Policy</p>
        </div>
      </footer>
    </div>
  );
}
