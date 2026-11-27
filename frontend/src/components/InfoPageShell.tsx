import Link from "next/link";
import { Activity, ArrowLeft } from "lucide-react";

/** Layout for the standalone pages (Pricing, Terms of Service, SuperAdmin inbox). */
export default function InfoPageShell({
  title,
  subtitle,
  children,
}: {
  title: string;
  subtitle?: string;
  children: React.ReactNode;
}) {
  return (
    <div className="min-h-screen bg-[#070b11] text-gray-200 font-sans">
      <header className="flex items-center justify-between gap-3 px-4 sm:px-6 py-2.5 bg-[#0d141f] border-b border-[#182332]">
        <Link href="/" className="flex items-center gap-2 text-xs text-gray-300 hover:text-white transition-colors">
          <ArrowLeft className="w-3.5 h-3.5" />
          <Activity className="w-4 h-4 text-cyan-400" />
          <span className="font-extrabold tracking-wider text-cyan-400 uppercase">Teach Me</span>
          <span className="font-bold text-white -ml-1">Healthcare</span>
        </Link>
        <nav className="flex items-center gap-3 text-[11px]">
          <Link href="/pricing" className="text-gray-400 hover:text-cyan-300 transition-colors">
            Pricing
          </Link>
          <Link href="/terms" className="text-gray-400 hover:text-cyan-300 transition-colors">
            Terms of Service
          </Link>
          <Link href="/privacy" className="text-gray-400 hover:text-cyan-300 transition-colors">
            Privacy Policy
          </Link>
        </nav>
      </header>
      <main className="max-w-3xl mx-auto px-4 sm:px-6 py-6 sm:py-8 space-y-6 text-sm leading-relaxed">
        <div className="space-y-1">
          <h1 className="text-xl sm:text-2xl font-bold text-white">{title}</h1>
          {subtitle && <p className="text-xs text-gray-400">{subtitle}</p>}
        </div>
        {children}
      </main>
    </div>
  );
}
