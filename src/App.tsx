import { useCallback, useEffect, useRef, useState } from 'react';
import { FlightView } from './components/FlightView';
import { HangarScreen } from './components/HangarScreen';
import { LandscapeGuard } from './components/LandscapeGuard';
import { SoundEngine } from './game/soundEngine';
import { loadProgress, saveProgress } from './game/storage';
import { AircraftId, PaintId, PlayerProgress, UpgradeKey, WeatherMode } from './game/types';

export default function App() {
  const [mode, setMode] = useState<'hangar' | 'flight'>('hangar');
  const [progress, setProgress] = useState<PlayerProgress>(() => loadProgress());
  const soundRef = useRef<SoundEngine | null>(null);

  if (!soundRef.current) {
    soundRef.current = new SoundEngine();
    soundRef.current.setMuted(progress.muted);
  }

  useEffect(() => {
    saveProgress(progress);
  }, [progress]);

  useEffect(() => {
    return () => {
      soundRef.current?.dispose();
    };
  }, []);

  const handleSelectJet = useCallback((id: AircraftId) => {
    setProgress((prev) => ({ ...prev, selectedJet: id }));
  }, []);

  const handleUnlockJet = useCallback((id: AircraftId, cost: number) => {
    setProgress((prev) => {
      if (prev.unlockedJets.includes(id) || prev.credits < cost) return prev;
      return {
        ...prev,
        credits: prev.credits - cost,
        unlockedJets: [...prev.unlockedJets, id],
        selectedJet: id,
      };
    });
  }, []);

  const handleSelectPaint = useCallback((jetId: AircraftId, paintId: PaintId) => {
    setProgress((prev) => ({
      ...prev,
      selectedPaints: {
        ...prev.selectedPaints,
        [jetId]: paintId,
      },
    }));
  }, []);

  const handleUpgradeJet = useCallback((jetId: AircraftId, key: UpgradeKey, cost: number) => {
    setProgress((prev) => {
      const current = prev.upgrades[jetId] ?? {
        engine: 1,
        airframe: 1,
        avionics: 1,
        ordnance: 1,
      };
      if (current[key] >= 5 || prev.credits < cost) return prev;
      return {
        ...prev,
        credits: prev.credits - cost,
        upgrades: {
          ...prev.upgrades,
          [jetId]: {
            ...current,
            [key]: current[key] + 1,
          },
        },
      };
    });
  }, []);

  const handleWeatherChange = useCallback((weatherMode: WeatherMode) => {
    setProgress((prev) => ({ ...prev, weatherMode }));
  }, []);

  const handleToggleMute = useCallback(() => {
    setProgress((prev) => {
      const muted = !prev.muted;
      soundRef.current?.setMuted(muted);
      return { ...prev, muted };
    });
  }, []);

  const handleRewardEarned = useCallback(
    (creditsDelta: number, scoreDelta: number, killsDelta: number) => {
      setProgress((prev) => ({
        ...prev,
        credits: prev.credits + creditsDelta,
        totalScore: prev.totalScore + scoreDelta,
        totalKills: prev.totalKills + killsDelta,
      }));
    },
    []
  );

  const selectedJet = progress.selectedJet;
  const selectedPaint = progress.selectedPaints[selectedJet] ?? 'ghost_gray';
  const selectedUpgrades = progress.upgrades[selectedJet] ?? {
    engine: 1,
    airframe: 1,
    avionics: 1,
    ordnance: 1,
  };

  return (
    <div className="h-screen w-screen overflow-hidden bg-[#070B12]">
      <LandscapeGuard />

      {mode === 'hangar' ? (
        <HangarScreen
          progress={progress}
          onSelectJet={handleSelectJet}
          onUnlockJet={handleUnlockJet}
          onSelectPaint={handleSelectPaint}
          onUpgradeJet={handleUpgradeJet}
          onWeatherChange={handleWeatherChange}
          onToggleMute={handleToggleMute}
          onLaunchFlight={() => {
            soundRef.current?.unlock();
            setMode('flight');
          }}
        />
      ) : (
        <FlightView
          jetId={selectedJet}
          paintId={selectedPaint}
          upgrades={selectedUpgrades}
          weatherMode={progress.weatherMode}
          sound={soundRef.current}
          muted={progress.muted}
          onToggleMute={handleToggleMute}
          onWeatherChange={handleWeatherChange}
          onRewardEarned={handleRewardEarned}
          onExitToHangar={() => setMode('hangar')}
        />
      )}
    </div>
  );
}
