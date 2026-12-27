'use client';

import { useEffect } from 'react';
import { applyDocumentAccessibility, useSettingsStore } from '@/lib/store/useSettingsStore';
import { useGardenStore } from '@/lib/store/useGardenStore';
import { soundscape } from '@/lib/audio/soundscape';

export function SettingsSync() {
  const quality = useSettingsStore((s) => s.quality);
  const muted = useSettingsStore((s) => s.muted);
  const hudScale = useSettingsStore((s) => s.hudScale);
  const highContrastHud = useSettingsStore((s) => s.highContrastHud);

  useEffect(() => {
    applyDocumentAccessibility({ hudScale, highContrastHud });
  }, [hudScale, highContrastHud]);

  useEffect(() => {
    const garden = useGardenStore.getState();
    if (garden.quality !== quality) {
      garden.setQuality(quality);
    }
  }, [quality]);

  useEffect(() => {
    const garden = useGardenStore.getState();
    if (garden.audioEnabled === muted) {
      garden.toggleAudio();
    }
    soundscape.setEnabled(!muted);
  }, [muted]);

  return null;
}
