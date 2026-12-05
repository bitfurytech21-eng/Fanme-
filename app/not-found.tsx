import Link from 'next/link';

export default function NotFoundPage() {
  return (
    <main className="min-h-screen bg-[#09090D] text-zinc-100 flex items-center justify-center px-6">
      <div className="max-w-md w-full p-8 rounded-xl border border-white/10 bg-[#11131C] text-center space-y-5">
        <p className="font-mono text-xs text-indigo-400">404 · Page Not Found</p>
        <h1 className="font-display text-2xl font-semibold text-white">
          This studio route does not exist
        </h1>
        <p className="text-sm text-zinc-400">
          The page or workspace resource you requested could not be located.
        </p>
        <div className="flex items-center justify-center gap-3 pt-2">
          <Link
            href="/"
            className="px-4 py-2 text-xs font-medium bg-indigo-600 hover:bg-indigo-500 text-white rounded-lg"
          >
            Back to Home
          </Link>
          <Link
            href="/dashboard"
            className="px-4 py-2 text-xs font-medium border border-white/15 hover:bg-white/5 text-zinc-200 rounded-lg"
          >
            Dashboard
          </Link>
        </div>
      </div>
    </main>
  );
}
