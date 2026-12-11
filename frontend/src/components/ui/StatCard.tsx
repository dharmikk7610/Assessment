import type { LucideIcon } from 'lucide-react';

interface StatCardProps {
  label: string;
  value: string | number;
  hint?: string;
  icon: LucideIcon;
  tone?: 'violet' | 'navy' | 'emerald' | 'coral';
}

const ICON_BG: Record<NonNullable<StatCardProps['tone']>, string> = {
  violet: 'bg-[#635BFF]/10 text-[#635BFF]',
  navy: 'bg-[#101828]/8 text-[#101828]',
  emerald: 'bg-emerald-50 text-emerald-700',
  coral: 'bg-[#FF6B6B]/12 text-rose-700',
};

export function StatCard({ label, value, hint, icon: Icon, tone = 'violet' }: StatCardProps) {
  return (
    <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-xs font-medium tracking-wide text-[#667085] uppercase">{label}</p>
          <p className="mt-2 truncate text-2xl font-bold text-[#101828]">{value}</p>
          {hint && <p className="mt-1 text-xs text-[#667085]">{hint}</p>}
        </div>
        <div
          className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-lg ${ICON_BG[tone]}`}
        >
          <Icon className="h-5 w-5" aria-hidden="true" />
        </div>
      </div>
    </div>
  );
}
