import { Car, Compass, Play } from 'lucide-react';

interface TitleOverlayProps {
  onStart: () => void;
  onOpenGarage: () => void;
  onOpenModes: () => void;
}

export function TitleOverlay({ onStart, onOpenGarage, onOpenModes }: TitleOverlayProps) {
  return (
    <div className="pointer-events-none fixed inset-0 z-20 flex flex-col justify-between p-6 sm:p-10">
      {/* Subtle scrim strictly behind top title for WCAG contrast over live sky */}
      <div
        className="pointer-events-none fixed inset-x-0 top-0 h-64 -z-10"
        style={{ background: 'linear-gradient(to bottom, rgba(12,18,14,0.78) 0%, rgba(12,18,14,0.28) 65%, transparent 100%)' }}
      />
      <div
        className="pointer-events-none fixed inset-x-0 bottom-0 h-44 -z-10"
        style={{ background: 'linear-gradient(to top, rgba(10,16,12,0.92) 0%, rgba(10,16,12,0.52) 55%, transparent 100%)' }}
      />

      {/* Top negative-space bespoke title lockup */}
      <div className="max-w-xl">
        <div className="flex items-center gap-4">
          {/* Bespoke inline SVG Yemeni highland arch emblem */}
          <svg viewBox="0 0 64 64" className="w-14 h-14 shrink-0" aria-hidden="true">
            <rect x="4" y="4" width="56" height="56" rx="14" fill="#132219" stroke="#d9ab43" strokeWidth="2.5" />
            <path d="M12 46 Q24 24 34 34 Q44 18 52 46 Z" fill="#2c7a4d" />
            <path d="M16 48 L32 38 L48 48" stroke="#f4c44e" strokeWidth="2.5" fill="none" strokeLinecap="round" />
            <path d="M22 22 A10 10 0 0 1 42 22" stroke="#f4efe4" strokeWidth="2" fill="none" />
            <circle cx="32" cy="18" r="2.2" fill="#f4c44e" />
          </svg>
          <div>
            <h1 className="text-3xl sm:text-5xl font-extrabold tracking-tight text-[#f7f3ea] leading-tight">
              IBB CITY DRIVE
            </h1>
            <p className="text-base sm:text-xl font-bold text-[#f4c44e]">
              محاكي مدينة إب اليمنية ثلاثي الأبعاد
            </p>
          </div>
        </div>
      </div>

      {/* Bottom Action Cluster + Single-line control hint */}
      <div className="flex flex-col items-start gap-4">
        <div className="pointer-events-auto flex flex-wrap items-center gap-3">
          <button
            type="button"
            data-start="true"
            onClick={onStart}
            className="flex items-center gap-2.5 px-7 py-3.5 rounded-lg bg-[#d9ab43] hover:bg-[#e5b850] text-[#111712] text-base font-extrabold transition-colors cursor-pointer whitespace-nowrap"
          >
            <Play className="w-5 h-5 fill-current" />
            <span>ابدأ القيادة</span>
          </button>
          <button
            type="button"
            onClick={onOpenGarage}
            className="flex items-center gap-2 px-5 py-3.5 rounded-lg bg-[#121a15]/90 hover:bg-[#1a261f] border border-white/18 text-[#f4efe4] text-sm font-bold transition-colors cursor-pointer whitespace-nowrap"
          >
            <Car className="w-4 h-4 text-[#d9ab43]" />
            <span>المرآب والسيارات</span>
          </button>
          <button
            type="button"
            onClick={onOpenModes}
            className="flex items-center gap-2 px-5 py-3.5 rounded-lg bg-[#121a15]/90 hover:bg-[#1a261f] border border-white/18 text-[#f4efe4] text-sm font-bold transition-colors cursor-pointer whitespace-nowrap"
          >
            <Compass className="w-4 h-4 text-[#56c485]" />
            <span>أنماط اللعب</span>
          </button>
        </div>

        <p className="text-xs sm:text-sm text-[#d4dbd5] font-medium">
          W/S أو ↑/↓ تسارع وفرامل · A/D انعطاف · Space فرملة يد · C الكاميرا · L الأضواء · H بوق · P إيقاف
        </p>
      </div>
    </div>
  );
}
