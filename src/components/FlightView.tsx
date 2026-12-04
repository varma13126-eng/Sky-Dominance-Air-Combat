import {
  ArrowDown,
  ArrowUp,
  Camera,
  Crosshair,
  Flame,
  Pause,
  Play,
  RotateCcw,
  Rocket,
  ShieldAlert,
  Volume2,
  VolumeX,
  Zap,
} from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { FlightEngine } from '../game/FlightEngine';
import { SoundEngine } from '../game/soundEngine';
import { AircraftId, HudSnapshot, PaintId, UpgradeLevels, WeatherMode } from '../game/types';

interface FlightViewProps {
  jetId: AircraftId;
  paintId: PaintId;
  upgrades: UpgradeLevels;
  weatherMode: WeatherMode;
  sound: SoundEngine;
  muted: boolean;
  onToggleMute: () => void;
  onWeatherChange: (mode: WeatherMode) => void;
  onRewardEarned: (credits: number, scoreDelta: number, killsDelta: number) => void;
  onExitToHangar: () => void;
}

const INITIAL_HUD: HudSnapshot = {
  speedKnots: 450,
  mach: 0.68,
  altitudeMeters: 260,
  headingDeg: 0,
  pitchDeg: 0,
  rollDeg: 0,
  health: 320,
  maxHealth: 320,
  normalMissiles: 10,
  maxNormalMissiles: 10,
  missileRefillRemaining: 0,
  specialCooldownRemaining: 0,
  specialMaxCooldown: 30,
  throttlePct: 62,
  gearDown: false,
  cameraMode: 'chase',
  score: 0,
  creditsEarned: 0,
  kills: 0,
  timeOfDayLabel: 'DAYLIGHT',
  weatherLabel: 'CLEAR SKIES',
  lockedTarget: null,
  visibleTargets: [],
  minimapBlips: [],
  incomingWarning: false,
  missileIncoming: false,
  incomingMissileDist: null,
  damageFlash: 0,
  respawning: false,
  respawnTimer: 0,
  isPaused: false,
  killFeed: [],
};

const CARDINALS: { deg: number; label: string }[] = [
  { deg: 0, label: 'N' },
  { deg: 45, label: 'NE' },
  { deg: 90, label: 'E' },
  { deg: 135, label: 'SE' },
  { deg: 180, label: 'S' },
  { deg: 225, label: 'SW' },
  { deg: 270, label: 'W' },
  { deg: 315, label: 'NW' },
];

export function FlightView({
  jetId,
  paintId,
  upgrades,
  weatherMode,
  sound,
  muted,
  onToggleMute,
  onWeatherChange,
  onRewardEarned,
  onExitToHangar,
}: FlightViewProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<FlightEngine | null>(null);
  const [hud, setHud] = useState<HudSnapshot>(INITIAL_HUD);
  const [localWeather, setLocalWeather] = useState<WeatherMode>(weatherMode);

  // Virtual joystick state
  const joyBaseRef = useRef<HTMLDivElement | null>(null);
  const joyPointerId = useRef<number | null>(null);
  const [joyVisual, setJoyVisual] = useState({ x: 0, y: 0 });

  // Direct viewport swipe steering state
  const swipePointerId = useRef<number | null>(null);
  const swipeOrigin = useRef({ x: 0, y: 0 });

  const rewardRef = useRef(onRewardEarned);
  rewardRef.current = onRewardEarned;

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    sound.unlock();
    const engine = new FlightEngine({
      container,
      jetId,
      paintId,
      upgrades,
      weatherMode,
      sound,
      onHudUpdate: (snap) => setHud(snap),
      onRewardEarned: (c, s, k) => rewardRef.current(c, s, k),
    });
    engineRef.current = engine;

    return () => {
      engine.dispose();
      engineRef.current = null;
    };
    // Mount flight simulation once per sortie
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [jetId, paintId]);

  useEffect(() => {
    engineRef.current?.setWeatherMode(localWeather);
  }, [localWeather]);

  // Auto-pause if device rotates to portrait
  useEffect(() => {
    const onResize = () => {
      if (window.innerHeight > window.innerWidth) {
        engineRef.current?.setPaused(true);
      }
    };
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  const updateJoystick = useCallback((clientX: number, clientY: number) => {
    const el = joyBaseRef.current;
    if (!el || !engineRef.current) return;
    const rect = el.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    const maxR = rect.width * 0.42;

    let dx = clientX - cx;
    let dy = clientY - cy;
    const dist = Math.hypot(dx, dy);
    if (dist > maxR) {
      dx = (dx / dist) * maxR;
      dy = (dy / dist) * maxR;
    }

    const nx = dx / maxR; // -1..1
    const ny = -dy / maxR; // +1 up, -1 down

    // Small deadzone for rock-steady straight flight
    engineRef.current.input.joyX = Math.abs(nx) < 0.08 ? 0 : nx;
    engineRef.current.input.joyY = Math.abs(ny) < 0.08 ? 0 : ny;
    setJoyVisual({ x: dx, y: dy });
  }, []);

  const resetJoystick = useCallback(() => {
    joyPointerId.current = null;
    if (engineRef.current) {
      engineRef.current.input.joyX = 0;
      engineRef.current.input.joyY = 0;
    }
    setJoyVisual({ x: 0, y: 0 });
  }, []);

  const setHoldInput = (
    field: 'firingGun' | 'accelerating' | 'decelerating' | 'climbing' | 'diving',
    val: boolean
  ) => {
    sound.unlock();
    if (engineRef.current) {
      engineRef.current.input[field] = val;
    }
  };

  const hpPct = Math.max(0, Math.min(100, (hud.health / Math.max(1, hud.maxHealth)) * 100));
  const hpBarColor =
    hpPct > 55 ? 'bg-emerald-400' : hpPct > 28 ? 'bg-amber-400' : 'bg-rose-500';

  return (
    <div className="relative h-screen w-screen overflow-hidden bg-[#070B12] select-none touch-none">
      {/* 3D WebGL Flight Canvas + Direct Screen Swipe Steering */}
      <div
        ref={mountRef}
        className="absolute inset-0 z-0 touch-none"
        onPointerDown={(e) => {
          sound.unlock();
          swipePointerId.current = e.pointerId;
          swipeOrigin.current = { x: e.clientX, y: e.clientY };
          e.currentTarget.setPointerCapture(e.pointerId);
        }}
        onPointerMove={(e) => {
          if (swipePointerId.current !== e.pointerId || !engineRef.current) return;
          const dx = e.clientX - swipeOrigin.current.x;
          const dy = e.clientY - swipeOrigin.current.y;
          const range = 95;
          const sx = Math.max(-1, Math.min(1, dx / range));
          const sy = Math.max(-1, Math.min(1, -dy / range));
          engineRef.current.input.swipeX = Math.abs(sx) < 0.06 ? 0 : sx;
          engineRef.current.input.swipeY = Math.abs(sy) < 0.06 ? 0 : sy;
        }}
        onPointerUp={(e) => {
          if (swipePointerId.current === e.pointerId) {
            swipePointerId.current = null;
            if (engineRef.current) {
              engineRef.current.input.swipeX = 0;
              engineRef.current.input.swipeY = 0;
            }
          }
        }}
        onPointerCancel={(e) => {
          if (swipePointerId.current === e.pointerId) {
            swipePointerId.current = null;
            if (engineRef.current) {
              engineRef.current.input.swipeX = 0;
              engineRef.current.input.swipeY = 0;
            }
          }
        }}
      />

      {/* Damage Impact Vignette */}
      {hud.damageFlash > 0.02 && (
        <div
          className="pointer-events-none absolute inset-0 z-10 border-[10px] border-rose-500/80 bg-rose-600/20"
          style={{ opacity: hud.damageFlash }}
        />
      )}

      {/* 3D Projected Target Indicators, Gun Lead Pip & Lock Reticles */}
      <div className="pointer-events-none absolute inset-0 z-10 overflow-hidden">
        {/* Center Gunsight Reticle */}
        <div className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2">
          <div className="relative h-10 w-10">
            <div className="absolute left-1/2 top-0 h-2.5 w-0.5 -translate-x-1/2 bg-cyan-300/65" />
            <div className="absolute left-1/2 bottom-0 h-2.5 w-0.5 -translate-x-1/2 bg-cyan-300/65" />
            <div className="absolute top-1/2 left-0 h-0.5 w-2.5 -translate-y-1/2 bg-cyan-300/65" />
            <div className="absolute top-1/2 right-0 h-0.5 w-2.5 -translate-y-1/2 bg-cyan-300/65" />
            <div className="absolute left-1/2 top-1/2 h-1.5 w-1.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-amber-400/80" />
          </div>
        </div>

        {/* Gun Lead Aiming Pip for Locked Moving Aircraft */}
        {hud.lockedTarget?.leadScreenX !== undefined &&
          hud.lockedTarget?.leadScreenY !== undefined && (
            <div
              className="absolute -translate-x-1/2 -translate-y-1/2"
              style={{
                left: `${hud.lockedTarget.leadScreenX * 100}%`,
                top: `${hud.lockedTarget.leadScreenY * 100}%`,
              }}
            >
              <div className="flex h-6 w-6 items-center justify-center rounded-full border border-dashed border-cyan-300 bg-cyan-400/10">
                <div className="h-1 w-1 rounded-full bg-cyan-300" />
              </div>
            </div>
          )}

        {hud.visibleTargets.map((t) => {
          const isLocked = t.isLocked;
          const tHp = Math.max(0, Math.min(100, (t.health / Math.max(1, t.maxHealth)) * 100));
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => engineRef.current?.selectTarget(t.id)}
              className="pointer-events-auto absolute -translate-x-1/2 -translate-y-1/2 bg-transparent p-1 focus:outline-none"
              style={{
                left: `${t.screenX * 100}%`,
                top: `${t.screenY * 100}%`,
              }}
            >
              <div
                className={`flex flex-col items-center ${
                  isLocked ? 'text-amber-300' : 'text-rose-300/85'
                }`}
              >
                <div
                  className={`h-7 w-7 rotate-45 border-2 ${
                    isLocked
                      ? 'border-amber-400 bg-amber-400/15'
                      : 'border-rose-400/75'
                  }`}
                />
                <div className="mt-1.5 flex flex-col items-center bg-[#070B12]/78 px-1.5 py-0.5 rounded">
                  <span className="font-mono-tabular text-[10px] font-semibold leading-none whitespace-nowrap">
                    {isLocked ? `AUTO-LOCK · ${t.distance}m` : `${t.distance}m`}
                  </span>
                  {isLocked && (
                    <span className="text-[9px] text-amber-200 leading-tight whitespace-nowrap">
                      {t.name}
                    </span>
                  )}
                  <div className="mt-0.5 h-1 w-10 overflow-hidden rounded-full bg-slate-800">
                    <div
                      className={`h-full ${isLocked ? 'bg-amber-400' : 'bg-rose-400'}`}
                      style={{ width: `${tHp}%` }}
                    />
                  </div>
                </div>
              </div>
            </button>
          );
        })}
      </div>

      {/* TOP TACTICAL HUD BAR */}
      <header className="pointer-events-none absolute inset-x-0 top-0 z-20 flex items-start justify-between gap-2 px-3 pt-2">
        {/* Top-Left: Health + Speed + Altitude + Radar Mini-map */}
        <div className="flex flex-col gap-1.5">
          <div className="pointer-events-auto flex items-center gap-3 rounded-md border border-white/12 bg-[#080E18]/85 px-3 py-1.5">
            {/* Health Bar */}
            <div className="w-28 sm:w-36">
              <div className="flex items-center justify-between text-[10px] font-mono-tabular">
                <span className="text-slate-300">HULL</span>
                <span className="text-white font-semibold">
                  {hud.health}/{hud.maxHealth}
                </span>
              </div>
              <div className="mt-0.5 h-2 w-full overflow-hidden rounded-sm bg-slate-800">
                <div
                  className={`h-full transition-all duration-150 ${hpBarColor}`}
                  style={{ width: `${hpPct}%` }}
                />
              </div>
            </div>

            <div className="h-6 w-px bg-white/10" />

            {/* Speed & Altitude */}
            <div className="flex items-center gap-3 font-mono-tabular text-xs">
              <div>
                <div className="text-[9px] text-slate-400">SPD</div>
                <div className="font-bold text-cyan-300">
                  {hud.speedKnots} <span className="text-[10px] font-normal text-slate-400">KTS</span>
                </div>
              </div>
              <div>
                <div className="text-[9px] text-slate-400">ALT</div>
                <div className="font-bold text-white">
                  {hud.altitudeMeters} <span className="text-[10px] font-normal text-slate-400">M</span>
                </div>
              </div>
              <div className="hidden md:block">
                <div className="text-[9px] text-slate-400">MACH</div>
                <div className="font-bold text-amber-300">{hud.mach.toFixed(2)}</div>
              </div>
            </div>
          </div>

          {/* Compact Circular Mini-Map Radar */}
          <div className="relative h-22 w-22 sm:h-26 sm:w-26 rounded-full border border-cyan-400/35 bg-[#070E17]/82 overflow-hidden">
            {/* Radar rings & crosshairs */}
            <div className="absolute inset-3 rounded-full border border-cyan-500/20" />
            <div className="absolute left-1/2 top-0 bottom-0 w-px -translate-x-1/2 bg-cyan-500/20" />
            <div className="absolute top-1/2 left-0 right-0 h-px -translate-y-1/2 bg-cyan-500/20" />
            {/* Player triangle at center */}
            <div className="absolute left-1/2 top-1/2 h-2 w-2 -translate-x-1/2 -translate-y-1/2 rotate-45 border-t-2 border-l-2 border-white" />

            {/* Blips rotated into player-heading-up frame */}
            {hud.minimapBlips.map((b) => {
              const rad = (hud.headingDeg * Math.PI) / 180;
              const rx = b.dx * Math.cos(rad) + b.dz * Math.sin(rad);
              const rz = -b.dx * Math.sin(rad) + b.dz * Math.cos(rad);
              const range = 3600;
              const px = Math.max(-0.9, Math.min(0.9, rx / range));
              const py = Math.max(-0.9, Math.min(0.9, rz / range));
              const dotColor = b.isLocked
                ? 'bg-amber-400 ring-2 ring-amber-300'
                : b.kind === 'jet'
                  ? 'bg-rose-500'
                  : b.kind === 'carrier' || b.kind === 'battleship' || b.kind === 'tanker'
                    ? 'bg-cyan-400'
                    : 'bg-orange-400';
              return (
                <span
                  key={b.id}
                  className={`absolute h-1.5 w-1.5 -translate-x-1/2 -translate-y-1/2 rounded-full ${dotColor}`}
                  style={{
                    left: `${50 + px * 46}%`,
                    top: `${50 + py * 46}%`,
                  }}
                />
              );
            })}
          </div>
        </div>

        {/* Top-Center: Compass Tape & Atmosphere Status */}
        <div className="hidden sm:flex flex-col items-center gap-1">
          <div className="flex items-center gap-3 rounded-md border border-white/12 bg-[#080E18]/85 px-3 py-1">
            <div className="flex items-center gap-2 font-mono-tabular text-[11px] text-slate-400">
              {CARDINALS.map((c) => {
                const diff = ((c.deg - hud.headingDeg + 540) % 360) - 180;
                if (Math.abs(diff) > 60) return null;
                return (
                  <span
                    key={c.label}
                    className={
                      Math.abs(diff) < 12 ? 'text-amber-400 font-bold' : 'text-slate-400'
                    }
                  >
                    {c.label}
                  </span>
                );
              })}
            </div>
            <div className="rounded bg-amber-500/20 px-1.5 py-0.5 font-mono-tabular text-xs font-bold text-amber-300">
              {String(hud.headingDeg).padStart(3, '0')}°
            </div>
            <span className="text-[10px] font-medium text-slate-300 whitespace-nowrap">
              {hud.timeOfDayLabel} · {hud.weatherLabel}
            </span>
          </div>

          {hud.missileIncoming ? (
            <div className="flex items-center gap-1.5 rounded bg-rose-600/92 px-3 py-0.5 text-[11px] font-display font-bold tracking-wider text-white">
              <ShieldAlert className="h-3.5 w-3.5" />
              MISSILE INCOMING {hud.incomingMissileDist ? `· ${hud.incomingMissileDist}m` : ''}
            </div>
          ) : (
            hud.incomingWarning && (
              <div className="flex items-center gap-1.5 rounded bg-amber-600/85 px-2.5 py-0.5 text-[11px] font-display font-bold tracking-wider text-white">
                <ShieldAlert className="h-3.5 w-3.5" />
                HOSTILE AIRCRAFT ENGAGED
              </div>
            )
          )}
        </div>

        {/* Top-Right: Missile Inventory, Special Timer, Score, Camera & Pause */}
        <div className="pointer-events-auto flex items-center gap-2">
          {/* Weapons Status Strip */}
          <div className="flex items-center gap-3 rounded-md border border-white/12 bg-[#080E18]/85 px-2.5 py-1.5 font-mono-tabular text-xs">
            <div>
              <div className="text-[9px] text-slate-400">MISSILES</div>
              {hud.missileRefillRemaining > 0 ? (
                <div className="font-bold text-rose-400">
                  REFILL {hud.missileRefillRemaining}s
                </div>
              ) : (
                <div className="font-bold text-white">
                  {hud.normalMissiles}/{hud.maxNormalMissiles}
                </div>
              )}
            </div>
            <div className="h-6 w-px bg-white/10" />
            <div>
              <div className="text-[9px] text-slate-400">SPECIAL</div>
              <div
                className={`font-bold ${
                  hud.specialCooldownRemaining > 0 ? 'text-amber-300' : 'text-emerald-400'
                }`}
              >
                {hud.specialCooldownRemaining > 0 ? `${hud.specialCooldownRemaining}s` : 'READY'}
              </div>
            </div>
            <div className="hidden md:block h-6 w-px bg-white/10" />
            <div className="hidden md:block">
              <div className="text-[9px] text-slate-400">SCORE</div>
              <div className="font-bold text-amber-400">{hud.score.toLocaleString()}</div>
            </div>
          </div>

          {/* Camera Reset & Pause */}
          <button
            type="button"
            onClick={() => engineRef.current?.resetCamera()}
            title="Reset Camera (V)"
            className="flex h-9 w-9 items-center justify-center rounded-md border border-white/15 bg-[#080E18]/85 text-slate-200 hover:border-amber-400"
          >
            <RotateCcw className="h-4 w-4" />
          </button>

          <button
            type="button"
            onClick={() => engineRef.current?.setPaused(!hud.isPaused)}
            title="Pause (P / Esc)"
            className="flex h-9 w-9 items-center justify-center rounded-md border border-white/15 bg-[#080E18]/85 text-slate-200 hover:border-amber-400"
          >
            <Pause className="h-4 w-4" />
          </button>
        </div>
      </header>

      {/* Kill Feed Notifications */}
      {hud.killFeed.length > 0 && (
        <div className="pointer-events-none absolute right-3 top-16 z-20 flex flex-col items-end gap-1">
          {hud.killFeed.map((item) => (
            <div
              key={item.id}
              className="rounded border border-amber-400/35 bg-[#080E18]/85 px-2.5 py-1 text-xs font-medium text-white"
            >
              <span>{item.text}</span>
              <span className="ml-2 font-mono-tabular font-bold text-amber-400">
                +{item.credits} CR
              </span>
            </div>
          ))}
        </div>
      )}

      {/* Respawn Overlay */}
      {hud.respawning && (
        <div className="pointer-events-none absolute inset-0 z-30 flex flex-col items-center justify-center bg-black/55">
          <div className="font-display text-2xl font-bold tracking-wider text-rose-400">
            AIRCRAFT DESTROYED
          </div>
          <div className="mt-1 font-mono-tabular text-sm text-slate-200">
            Respawning over Vanguard Airbase in {hud.respawnTimer}s
          </div>
        </div>
      )}

      {/* BOTTOM-LEFT: Virtual Flight Joystick + Altitude Trim + Gear */}
      <div className="absolute bottom-3 left-3 z-20 flex items-end gap-3">
        <div
          ref={joyBaseRef}
          onPointerDown={(e) => {
            e.preventDefault();
            sound.unlock();
            joyPointerId.current = e.pointerId;
            e.currentTarget.setPointerCapture(e.pointerId);
            updateJoystick(e.clientX, e.clientY);
          }}
          onPointerMove={(e) => {
            if (joyPointerId.current === e.pointerId) {
              updateJoystick(e.clientX, e.clientY);
            }
          }}
          onPointerUp={(e) => {
            if (joyPointerId.current === e.pointerId) {
              resetJoystick();
            }
          }}
          onPointerCancel={(e) => {
            if (joyPointerId.current === e.pointerId) {
              resetJoystick();
            }
          }}
          className="relative flex h-28 w-28 sm:h-32 sm:w-32 items-center justify-center rounded-full border-2 border-white/20 bg-[#080E18]/70 touch-none"
        >
          <div className="pointer-events-none absolute inset-4 rounded-full border border-white/10" />
          <div
            className="pointer-events-none h-11 w-11 sm:h-12 sm:w-12 rounded-full border-2 border-amber-400 bg-amber-500/35"
            style={{
              transform: `translate(${joyVisual.x}px, ${joyVisual.y}px)`,
            }}
          />
        </div>

        {/* Altitude & Landing Gear Quick Controls */}
        <div className="flex flex-col gap-1.5 pb-1">
          <button
            type="button"
            onPointerDown={() => setHoldInput('climbing', true)}
            onPointerUp={() => setHoldInput('climbing', false)}
            onPointerLeave={() => setHoldInput('climbing', false)}
            onPointerCancel={() => setHoldInput('climbing', false)}
            className="flex h-10 w-12 items-center justify-center rounded-md border border-white/15 bg-[#080E18]/80 text-slate-200 active:border-amber-400 active:bg-amber-500/25"
            title="Increase Altitude"
          >
            <ArrowUp className="h-4 w-4" />
          </button>
          <button
            type="button"
            onPointerDown={() => setHoldInput('diving', true)}
            onPointerUp={() => setHoldInput('diving', false)}
            onPointerLeave={() => setHoldInput('diving', false)}
            onPointerCancel={() => setHoldInput('diving', false)}
            className="flex h-10 w-12 items-center justify-center rounded-md border border-white/15 bg-[#080E18]/80 text-slate-200 active:border-amber-400 active:bg-amber-500/25"
            title="Decrease Altitude"
          >
            <ArrowDown className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={() => engineRef.current?.toggleGear()}
            className={`h-8 w-12 rounded-md border text-[10px] font-mono-tabular font-bold ${
              hud.gearDown
                ? 'border-emerald-400 bg-emerald-500/25 text-emerald-300'
                : 'border-white/15 bg-[#080E18]/80 text-slate-300'
            }`}
          >
            {hud.gearDown ? 'GEAR' : 'UP'}
          </button>
        </div>
      </div>

      {/* BOTTOM-RIGHT: Two-Thumb Weapon, Throttle & Camera Controls */}
      <div className="absolute bottom-3 right-3 z-20 flex items-end gap-2.5">
        {/* Speed & Camera Column */}
        <div className="flex flex-col gap-1.5 pb-1">
          <button
            type="button"
            onClick={() => engineRef.current?.cycleCamera()}
            className="flex h-9 w-14 items-center justify-center gap-1 rounded-md border border-white/15 bg-[#080E18]/80 text-[10px] font-mono-tabular font-semibold text-slate-200 active:border-cyan-400"
            title="Switch Camera (C)"
          >
            <Camera className="h-3.5 w-3.5" />
            {hud.cameraMode === 'chase' ? 'CAM1' : hud.cameraMode === 'far' ? 'CAM2' : 'HUD'}
          </button>
          <button
            type="button"
            onPointerDown={() => setHoldInput('accelerating', true)}
            onPointerUp={() => setHoldInput('accelerating', false)}
            onPointerLeave={() => setHoldInput('accelerating', false)}
            onPointerCancel={() => setHoldInput('accelerating', false)}
            className="flex h-10 w-14 items-center justify-center gap-0.5 rounded-md border border-white/15 bg-[#080E18]/80 text-[11px] font-mono-tabular font-bold text-cyan-300 active:border-cyan-400 active:bg-cyan-500/25"
          >
            <Flame className="h-3.5 w-3.5" />
            +SPD
          </button>
          <button
            type="button"
            onPointerDown={() => setHoldInput('decelerating', true)}
            onPointerUp={() => setHoldInput('decelerating', false)}
            onPointerLeave={() => setHoldInput('decelerating', false)}
            onPointerCancel={() => setHoldInput('decelerating', false)}
            className="flex h-10 w-14 items-center justify-center rounded-md border border-white/15 bg-[#080E18]/80 text-[11px] font-mono-tabular font-bold text-slate-300 active:border-amber-400 active:bg-amber-500/20"
          >
            -SPD
          </button>
        </div>

        {/* Missiles & Special Column */}
        <div className="flex flex-col gap-2">
          <button
            type="button"
            onClick={() => {
              sound.unlock();
              engineRef.current?.fireSpecialMissile();
            }}
            disabled={hud.specialCooldownRemaining > 0}
            className={`flex h-13 w-20 flex-col items-center justify-center rounded-lg border-2 font-display transition-all ${
              hud.specialCooldownRemaining > 0
                ? 'border-white/10 bg-[#080E18]/75 text-slate-400'
                : 'border-amber-400 bg-amber-500/25 text-amber-300 active:scale-95'
            }`}
          >
            <Zap className="h-4 w-4" />
            <span className="text-[10px] font-bold leading-tight">
              {hud.specialCooldownRemaining > 0
                ? `BIG ${hud.specialCooldownRemaining}s`
                : 'BIG MSL'}
            </span>
          </button>

          <button
            type="button"
            onClick={() => {
              sound.unlock();
              engineRef.current?.fireNormalMissile();
            }}
            disabled={hud.normalMissiles <= 0 || hud.missileRefillRemaining > 0}
            className={`flex h-14 w-20 flex-col items-center justify-center rounded-lg border-2 font-display transition-all ${
              hud.missileRefillRemaining > 0
                ? 'border-rose-500/40 bg-rose-950/60 text-rose-300'
                : 'border-cyan-400 bg-cyan-500/25 text-cyan-200 active:scale-95'
            }`}
          >
            <Rocket className="h-4 w-4" />
            <span className="font-mono-tabular text-[11px] font-bold leading-tight">
              {hud.missileRefillRemaining > 0
                ? `REFILL ${hud.missileRefillRemaining}s`
                : `MSL ${hud.normalMissiles}`}
            </span>
          </button>
        </div>

        {/* Primary Machine Gun Hold Button */}
        <button
          type="button"
          onPointerDown={(e) => {
            e.preventDefault();
            setHoldInput('firingGun', true);
          }}
          onPointerUp={() => setHoldInput('firingGun', false)}
          onPointerLeave={() => setHoldInput('firingGun', false)}
          onPointerCancel={() => setHoldInput('firingGun', false)}
          className="flex h-24 w-24 sm:h-28 sm:w-28 flex-col items-center justify-center rounded-full border-2 border-rose-400 bg-rose-600/35 text-white active:scale-95 active:bg-rose-500/60 transition-transform"
        >
          <Crosshair className="h-7 w-7" />
          <span className="mt-1 font-display text-xs font-bold tracking-wider">FIRE</span>
        </button>
      </div>

      {/* PAUSE MODAL */}
      {hud.isPaused && (
        <div className="absolute inset-0 z-40 flex items-center justify-center bg-[#05080E]/82 px-4">
          <div className="w-full max-w-md rounded-xl border border-white/15 bg-[#0B121F] p-5 text-slate-100">
            <div className="flex items-center justify-between border-b border-white/10 pb-3">
              <div>
                <h2 className="font-display text-xl font-bold tracking-wide text-white">
                  FLIGHT PAUSED
                </h2>
                <p className="text-xs text-slate-400">
                  Score {hud.score.toLocaleString()} · Kills {hud.kills} · +{hud.creditsEarned} CR
                </p>
              </div>
              <button
                type="button"
                onClick={onToggleMute}
                className="flex h-9 w-9 items-center justify-center rounded border border-white/15 bg-slate-800 text-slate-200"
              >
                {muted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
              </button>
            </div>

            <div className="mt-3">
              <div className="mb-1.5 text-xs font-medium text-slate-400">Weather & Cycle</div>
              <div className="grid grid-cols-5 gap-1">
                {(['dynamic', 'clear', 'sunset', 'night', 'storm'] as WeatherMode[]).map((w) => (
                  <button
                    key={w}
                    type="button"
                    onClick={() => {
                      setLocalWeather(w);
                      onWeatherChange(w);
                    }}
                    className={`rounded border py-1.5 text-[11px] font-medium capitalize ${
                      localWeather === w
                        ? 'border-amber-400 bg-amber-500/20 text-amber-300'
                        : 'border-white/10 bg-slate-900 text-slate-300'
                    }`}
                  >
                    {w}
                  </button>
                ))}
              </div>
            </div>

            <div className="mt-3 rounded bg-slate-900/80 p-2.5 text-[11px] text-slate-300">
              <div className="font-semibold text-white mb-1">Controls</div>
              <div>
                Touch: Left joystick steers · Right buttons fire gun, homing missiles, special big missile, throttle & camera.
              </div>
              <div className="mt-0.5 text-slate-400">
                Keyboard: WASD / Arrows fly · Space gun · F/E missile · Q/R special · Shift/Ctrl speed · C cam · G gear
              </div>
            </div>

            <div className="mt-4 grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => engineRef.current?.setPaused(false)}
                className="flex items-center justify-center gap-1.5 rounded-md bg-amber-500 py-2.5 font-display text-sm font-bold text-slate-950 hover:bg-amber-400"
              >
                <Play className="h-4 w-4 fill-current" />
                RESUME
              </button>
              <button
                type="button"
                onClick={onExitToHangar}
                className="rounded-md border border-white/15 bg-slate-800 py-2.5 font-display text-sm font-semibold text-white hover:bg-slate-700"
              >
                RETURN TO HANGAR
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
