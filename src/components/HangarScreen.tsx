import {
  ChevronUp,
  Lock,
  Maximize2,
  Play,
  Sliders,
  Volume2,
  VolumeX,
  Wrench,
} from 'lucide-react';
import { useState } from 'react';
import {
  AIRCRAFT_CATALOG,
  getAircraftSpec,
  getEffectiveStats,
  getUpgradeCost,
  PAINT_SCHEMES,
  UPGRADE_INFO,
} from '../game/aircraftData';
import { AircraftId, PaintId, PlayerProgress, UpgradeKey, WeatherMode } from '../game/types';
import { HangarPreview } from './HangarPreview';

interface HangarScreenProps {
  progress: PlayerProgress;
  onSelectJet: (id: AircraftId) => void;
  onUnlockJet: (id: AircraftId, cost: number) => void;
  onSelectPaint: (jetId: AircraftId, paintId: PaintId) => void;
  onUpgradeJet: (jetId: AircraftId, key: UpgradeKey, cost: number) => void;
  onWeatherChange: (mode: WeatherMode) => void;
  onToggleMute: () => void;
  onLaunchFlight: () => void;
}

const WEATHER_OPTIONS: { id: WeatherMode; label: string }[] = [
  { id: 'dynamic', label: 'Dynamic' },
  { id: 'clear', label: 'Clear Day' },
  { id: 'sunset', label: 'Sunset' },
  { id: 'night', label: 'Night Ops' },
  { id: 'storm', label: 'Storm' },
];

export function HangarScreen({
  progress,
  onSelectJet,
  onUnlockJet,
  onSelectPaint,
  onUpgradeJet,
  onWeatherChange,
  onToggleMute,
  onLaunchFlight,
}: HangarScreenProps) {
  const [gearDown, setGearDown] = useState(true);
  const [activeTab, setActiveTab] = useState<'specs' | 'paint' | 'upgrades'>('specs');

  const spec = getAircraftSpec(progress.selectedJet);
  const isUnlocked = progress.unlockedJets.includes(spec.id);
  const paintId = progress.selectedPaints[spec.id] ?? 'ghost_gray';
  const upgrades = progress.upgrades[spec.id] ?? {
    engine: 1,
    airframe: 1,
    avionics: 1,
    ordnance: 1,
  };
  const effective = getEffectiveStats(spec, upgrades);

  const requestFullscreen = () => {
    try {
      const el = document.documentElement;
      if (!document.fullscreenElement && el.requestFullscreen) {
        el.requestFullscreen().catch(() => {});
      }
      const orientation = screen.orientation as unknown as { lock?: (o: string) => Promise<void> };
      if (orientation && typeof orientation.lock === 'function') {
        orientation.lock('landscape').catch(() => {});
      }
    } catch {
      // Ignore fullscreen/orientation lock errors on unsupported browsers
    }
  };

  return (
    <div className="relative flex h-screen w-screen flex-col overflow-hidden bg-[#070B12] text-slate-100">
      {/* Background 3D Interactive Jet Showcase */}
      <div className="absolute inset-0 z-0">
        <HangarPreview jetId={spec.id} paintId={paintId} gearDown={gearDown} />
      </div>

      {/* Subtle directional gradient scrims for crisp readability without blurring WebGL */}
      <div className="pointer-events-none absolute inset-y-0 left-0 z-10 w-64 bg-gradient-to-r from-[#070B12]/90 via-[#070B12]/55 to-transparent" />
      <div className="pointer-events-none absolute inset-y-0 right-0 z-10 w-80 bg-gradient-to-l from-[#070B12]/92 via-[#070B12]/60 to-transparent" />
      <div className="pointer-events-none absolute inset-x-0 top-0 z-10 h-16 bg-gradient-to-b from-[#070B12]/90 to-transparent" />

      {/* Top Navigation & Telemetry Header */}
      <header className="relative z-20 flex h-13 shrink-0 items-center justify-between border-b border-white/10 bg-[#080D16]/85 px-4">
        <div className="flex items-center gap-4">
          <span className="font-display text-lg font-bold tracking-wider text-white whitespace-nowrap">
            SKY DOMINATOR
          </span>
          <span className="hidden sm:inline text-xs text-slate-400 whitespace-nowrap">
            Ultimate Air Combat Hangar
          </span>
        </div>

        <div className="flex items-center gap-3">
          <div className="flex items-center gap-3 text-xs font-mono-tabular text-slate-300">
            <span>
              CR <strong className="text-amber-400">{progress.credits.toLocaleString()}</strong>
            </span>
            <span className="text-slate-600">/</span>
            <span className="hidden md:inline">
              KILLS <strong className="text-white">{progress.totalKills}</strong>
            </span>
            <span className="hidden md:inline text-slate-600">/</span>
            <span className="hidden md:inline">
              SCORE <strong className="text-cyan-400">{progress.totalScore.toLocaleString()}</strong>
            </span>
          </div>

          <button
            type="button"
            onClick={() => setGearDown((g) => !g)}
            className="rounded border border-white/15 bg-slate-800/80 px-2.5 py-1 text-xs font-medium text-slate-200 hover:border-amber-400/60 hover:text-white transition-colors whitespace-nowrap"
          >
            Gear: {gearDown ? 'Down' : 'Up'}
          </button>

          <button
            type="button"
            onClick={onToggleMute}
            aria-label={progress.muted ? 'Unmute audio' : 'Mute audio'}
            className="flex h-8 w-8 items-center justify-center rounded border border-white/15 bg-slate-800/80 text-slate-200 hover:border-amber-400/60"
          >
            {progress.muted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
          </button>

          <button
            type="button"
            onClick={requestFullscreen}
            aria-label="Toggle fullscreen"
            className="flex h-8 w-8 items-center justify-center rounded border border-white/15 bg-slate-800/80 text-slate-200 hover:border-amber-400/60"
          >
            <Maximize2 className="h-4 w-4" />
          </button>
        </div>
      </header>

      {/* Main Horizontal Landscape Hangar Workspace */}
      <div className="relative z-20 flex min-h-0 flex-1 items-stretch justify-between px-3 py-2.5 gap-3">
        {/* Left Rail: Fighter Jet Roster */}
        <aside className="flex w-52 sm:w-60 shrink-0 flex-col rounded-lg border border-white/10 bg-[#0A101B]/88 overflow-hidden">
          <div className="border-b border-white/10 px-3 py-2">
            <h2 className="font-display text-xs font-semibold tracking-wider text-slate-300">
              AIRCRAFT FLEET ({AIRCRAFT_CATALOG.length})
            </h2>
          </div>
          <div className="hangar-scroll flex-1 overflow-y-auto divide-y divide-white/5">
            {AIRCRAFT_CATALOG.map((jet) => {
              const unlocked = progress.unlockedJets.includes(jet.id);
              const selected = progress.selectedJet === jet.id;
              return (
                <button
                  key={jet.id}
                  type="button"
                  onClick={() => onSelectJet(jet.id)}
                  className={`flex w-full items-center justify-between px-3 py-2 text-left transition-colors ${
                    selected
                      ? 'bg-amber-500/18 text-white'
                      : 'text-slate-300 hover:bg-white/5'
                  }`}
                >
                  <div className="min-w-0 pr-2">
                    <div className="truncate font-display text-sm font-semibold">
                      {jet.name}
                    </div>
                    <div className="truncate text-[11px] text-slate-400">
                      {jet.role}
                    </div>
                  </div>
                  {!unlocked && (
                    <span className="flex shrink-0 items-center gap-1 text-[11px] font-mono-tabular text-amber-400">
                      <Lock className="h-3 w-3" />
                      {jet.unlockCost}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </aside>

        {/* Center Hint (minimal bottom prompt without obstructing jet) */}
        <div className="pointer-events-none flex flex-1 flex-col items-center justify-end pb-2">
          <p className="text-[11px] tracking-wide text-slate-400">
            Drag anywhere on aircraft to inspect 360°
          </p>
        </div>

        {/* Right Deck: Specs / Paint / Upgrades + Weather + Launch */}
        <aside className="flex w-68 sm:w-80 shrink-0 flex-col rounded-lg border border-white/10 bg-[#0A101B]/90 overflow-hidden">
          {/* Jet Title + Subtabs */}
          <div className="border-b border-white/10 px-3 pt-2.5 pb-2">
            <div className="flex items-baseline justify-between gap-2">
              <h1 className="font-display text-lg font-bold text-white truncate">
                {spec.name}
              </h1>
              <span className="font-mono-tabular text-xs text-amber-400 shrink-0">
                {effective.maxHealth} HP
              </span>
            </div>
            <p className="text-[11px] text-slate-400 truncate">
              {spec.origin} · {spec.role}
            </p>

            {/* Segmented Tab Controls */}
            <div className="mt-2 grid grid-cols-3 gap-1 rounded bg-slate-900/90 p-0.5">
              <button
                type="button"
                onClick={() => setActiveTab('specs')}
                className={`flex items-center justify-center gap-1 rounded py-1 text-xs font-medium transition-colors ${
                  activeTab === 'specs'
                    ? 'bg-amber-500 text-slate-950 font-semibold'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                <Sliders className="h-3 w-3" />
                Specs
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('paint')}
                className={`rounded py-1 text-xs font-medium transition-colors ${
                  activeTab === 'paint'
                    ? 'bg-amber-500 text-slate-950 font-semibold'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                Livery
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('upgrades')}
                className={`flex items-center justify-center gap-1 rounded py-1 text-xs font-medium transition-colors ${
                  activeTab === 'upgrades'
                    ? 'bg-amber-500 text-slate-950 font-semibold'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                <Wrench className="h-3 w-3" />
                Upgrades
              </button>
            </div>
          </div>

          {/* Scrollable Tab Content */}
          <div className="hangar-scroll flex-1 overflow-y-auto px-3 py-2.5">
            {activeTab === 'specs' && (
              <div className="space-y-2.5">
                <p className="text-xs leading-relaxed text-slate-300">{spec.description}</p>

                <div className="space-y-2 pt-1">
                  <StatBar
                    label="Top Speed"
                    value={Math.min(100, spec.speedRating + (upgrades.engine - 1) * 4)}
                    detail={`${Math.round(effective.maxSpeed * 2.45)} KTS`}
                  />
                  <StatBar
                    label="Handling"
                    value={Math.min(100, spec.handlingRating + (upgrades.avionics - 1) * 4)}
                    detail={`${effective.pitchRate.toFixed(2)} rad/s`}
                  />
                  <StatBar
                    label="Armor Hull"
                    value={Math.min(100, spec.armorRating + (upgrades.airframe - 1) * 4)}
                    detail={`${effective.maxHealth} HP`}
                  />
                </div>

                {/* Weather & Time Selector */}
                <div className="pt-2 border-t border-white/10">
                  <div className="mb-1.5 text-[11px] font-medium text-slate-400">
                    Open-World Weather & Cycle
                  </div>
                  <div className="grid grid-cols-3 gap-1">
                    {WEATHER_OPTIONS.map((w) => (
                      <button
                        key={w.id}
                        type="button"
                        onClick={() => onWeatherChange(w.id)}
                        className={`rounded border px-1.5 py-1 text-[11px] font-medium transition-colors whitespace-nowrap ${
                          progress.weatherMode === w.id
                            ? 'border-amber-400 bg-amber-500/20 text-amber-300'
                            : 'border-white/10 bg-slate-900/60 text-slate-300 hover:border-white/25'
                        }`}
                      >
                        {w.label}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            )}

            {activeTab === 'paint' && (
              <div className="grid grid-cols-2 gap-2">
                {PAINT_SCHEMES.map((scheme) => {
                  const active = paintId === scheme.id;
                  return (
                    <button
                      key={scheme.id}
                      type="button"
                      onClick={() => onSelectPaint(spec.id, scheme.id)}
                      className={`flex items-center gap-2 rounded border p-2 text-left transition-colors ${
                        active
                          ? 'border-amber-400 bg-amber-500/15 text-white'
                          : 'border-white/10 bg-slate-900/60 text-slate-300 hover:border-white/25'
                      }`}
                    >
                      <span
                        className="h-5 w-5 shrink-0 rounded-sm border border-white/25"
                        style={{
                          background: `linear-gradient(135deg, ${scheme.primary} 55%, ${scheme.accent} 55%)`,
                        }}
                      />
                      <span className="truncate text-xs font-medium">{scheme.name}</span>
                    </button>
                  );
                })}
              </div>
            )}

            {activeTab === 'upgrades' && (
              <div className="space-y-2">
                {(Object.keys(UPGRADE_INFO) as UpgradeKey[]).map((key) => {
                  const info = UPGRADE_INFO[key];
                  const level = upgrades[key];
                  const maxed = level >= 5;
                  const cost = getUpgradeCost(key, level);
                  const canAfford = progress.credits >= cost && isUnlocked && !maxed;
                  return (
                    <div
                      key={key}
                      className="flex items-center justify-between gap-2 rounded border border-white/10 bg-slate-900/65 px-2.5 py-2"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="text-xs font-semibold text-white">{info.label}</span>
                          <span className="font-mono-tabular text-[11px] text-amber-400">
                            LV {level}/5
                          </span>
                        </div>
                        <div className="text-[11px] text-slate-400">{info.effect}</div>
                      </div>
                      <button
                        type="button"
                        disabled={!canAfford}
                        onClick={() => onUpgradeJet(spec.id, key, cost)}
                        className={`flex shrink-0 items-center gap-1 rounded px-2.5 py-1 text-xs font-mono-tabular font-semibold transition-colors ${
                          maxed
                            ? 'bg-emerald-500/20 text-emerald-300 cursor-default'
                            : canAfford
                              ? 'bg-amber-500 text-slate-950 hover:bg-amber-400'
                              : 'bg-slate-800 text-slate-500 cursor-not-allowed'
                        }`}
                      >
                        {maxed ? (
                          'MAX'
                        ) : (
                          <>
                            <ChevronUp className="h-3.5 w-3.5" />
                            {cost}
                          </>
                        )}
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Bottom Primary Action (Unlock or Take Off) */}
          <div className="border-t border-white/10 bg-[#070B12]/90 p-3">
            {isUnlocked ? (
              <button
                type="button"
                onClick={() => {
                  requestFullscreen();
                  onLaunchFlight();
                }}
                className="flex w-full items-center justify-center gap-2 rounded-md bg-amber-500 py-2.5 font-display text-sm font-bold tracking-wider text-slate-950 hover:bg-amber-400 active:scale-[0.99] transition-all"
              >
                <Play className="h-4 w-4 fill-current" />
                DEPLOY TO OPEN WORLD
              </button>
            ) : (
              <button
                type="button"
                disabled={progress.credits < spec.unlockCost}
                onClick={() => onUnlockJet(spec.id, spec.unlockCost)}
                className={`flex w-full items-center justify-center gap-2 rounded-md py-2.5 font-display text-sm font-bold tracking-wider transition-all ${
                  progress.credits >= spec.unlockCost
                    ? 'bg-cyan-500 text-slate-950 hover:bg-cyan-400'
                    : 'bg-slate-800 text-slate-400 cursor-not-allowed'
                }`}
              >
                <Lock className="h-4 w-4" />
                UNLOCK FOR {spec.unlockCost.toLocaleString()} CR
              </button>
            )}
          </div>
        </aside>
      </div>
    </div>
  );
}

function StatBar({
  label,
  value,
  detail,
}: {
  label: string;
  value: number;
  detail: string;
}) {
  return (
    <div>
      <div className="mb-1 flex items-center justify-between text-[11px]">
        <span className="text-slate-300">{label}</span>
        <span className="font-mono-tabular text-slate-200">{detail}</span>
      </div>
      <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-800">
        <div
          className="h-full bg-amber-400 transition-all duration-300"
          style={{ width: `${Math.min(100, Math.max(8, value))}%` }}
        />
      </div>
    </div>
  );
}
