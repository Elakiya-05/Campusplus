import { Cpu } from 'lucide-react';
import { Outlet } from 'react-router-dom';

export function AuthLayout() {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-[#090D16] px-4 py-12">
      <div className="mb-8 flex flex-col items-center text-center">
        <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-xl border border-cyan-500/30 bg-cyan-500/10 text-cyan-400">
          <Cpu className="h-6 w-6" />
        </div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-100">CampusPulse</h1>
        <p className="mt-1 text-sm text-slate-400">Every Resource. One Smart Campus.</p>
      </div>
      <div className="w-full max-w-md rounded-2xl border border-slate-800 bg-[#111827] p-6 shadow-2xl sm:p-8">
        <Outlet />
      </div>
    </div>
  );
}
