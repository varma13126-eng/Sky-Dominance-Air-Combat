import { RotateCw } from 'lucide-react';
import { useEffect, useState } from 'react';

export function LandscapeGuard({ onOrientationChange }: { onOrientationChange?: (isLandscape: boolean) => void }) {
  const [isPortrait, setIsPortrait] = useState(false);

  useEffect(() => {
    const check = () => {
      const portrait = window.innerHeight > window.innerWidth;
      setIsPortrait(portrait);
      onOrientationChange?.(!portrait);
    };
    check();
    window.addEventListener('resize', check);
    window.addEventListener('orientationchange', check);
    return () => {
      window.removeEventListener('resize', check);
      window.removeEventListener('orientationchange', check);
    };
  }, [onOrientationChange]);

  if (!isPortrait) return null;

  return (
    <div className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-[#070B12] px-6 text-center">
      <div className="mb-5 flex h-20 w-20 items-center justify-center rounded-2xl border border-amber-500/40 bg-amber-500/10 text-amber-400">
        <RotateCw className="h-10 w-10" />
      </div>
      <h2 className="font-display text-2xl font-bold tracking-wide text-white">
        Please rotate your device to landscape mode
      </h2>
      <p className="mt-2 max-w-sm text-sm text-slate-400">
        Sky Dominator is engineered for horizontal 16:9 dual-thumb flight combat. Rotate your screen sideways to continue.
      </p>
    </div>
  );
}
