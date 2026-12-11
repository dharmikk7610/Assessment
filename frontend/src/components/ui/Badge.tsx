type BadgeTone = 'neutral' | 'violet' | 'success' | 'warning' | 'danger' | 'navy';

const TONE_CLASSES: Record<BadgeTone, string> = {
  neutral: 'bg-slate-100 text-[#1D2939] border-slate-200',
  violet: 'bg-[#635BFF]/10 text-[#635BFF] border-[#635BFF]/20',
  success: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  warning: 'bg-amber-50 text-amber-800 border-amber-200',
  danger: 'bg-[#FF6B6B]/10 text-rose-700 border-[#FF6B6B]/25',
  navy: 'bg-[#101828] text-white border-[#101828]',
};

interface BadgeProps {
  tone?: BadgeTone;
  children: React.ReactNode;
  className?: string;
}

export function Badge({ tone = 'neutral', children, className = '' }: BadgeProps) {
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-semibold ${TONE_CLASSES[tone]} ${className}`}
    >
      {children}
    </span>
  );
}
