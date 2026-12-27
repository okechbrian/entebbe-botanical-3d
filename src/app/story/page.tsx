'use client';

import { useEffect } from 'react';
import Adventure from '@/app/expedition/3d/Adventure';
import { ZoneSelector } from '@/components/hud/ZoneSelector';
import { SpecimenDrawer } from '@/components/hud/SpecimenDrawer';
import { InteractionPromptHUD } from '@/components/hud/InteractionPromptHUD';
import { useGardenStore } from '@/lib/store/useGardenStore';
import { soundscape } from '@/lib/audio/soundscape';

export default function StoryPage() {
  useEffect(() => {
    const initial = useGardenStore.getState();
    initial.setMode('tour');
    if (initial.gpsMode === 'off') {
      initial.setTourControlMode('free_roam');
      initial.navigateToZone('rainforest', 'Rainforest', true);
    }
    const unlockAudio = () => {
      if (useGardenStore.getState().audioEnabled) {
        soundscape.init();
      }
    };
    window.addEventListener('pointerdown', unlockAudio, { once: true });
    window.addEventListener('keydown', unlockAudio, { once: true });
    return () => {
      window.removeEventListener('pointerdown', unlockAudio);
      window.removeEventListener('keydown', unlockAudio);
    };
  }, []);

  return (
    <main className="relative h-screen w-screen overflow-hidden bg-[var(--bg-deep)]">
      <Adventure active />
      <InteractionPromptHUD />
      <ZoneSelector />
      <SpecimenDrawer />
    </main>
  );
}
