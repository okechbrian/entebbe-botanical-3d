'use client';

import { useState } from 'react';
import { Accessibility, Gamepad2, Monitor, RotateCcw, Volume2 } from 'lucide-react';
import { Button, Slider, Tabs, Toggle } from '@/components/ui/primitives';
import { useSettingsStore } from '@/lib/store/useSettingsStore';
import { useGardenStore, type QualityTier } from '@/lib/store/useGardenStore';
import { soundscape } from '@/lib/audio/soundscape';

type SettingsTab = 'graphics' | 'audio' | 'controls' | 'accessibility';

const QUALITY_OPTIONS: { id: QualityTier; label: string; desc: string }[] = [
  { id: 'balanced', label: 'Balanced (60 FPS)', desc: 'Best for phones & laptops' },
  { id: 'high', label: 'High', desc: 'Crisp textures & shadows' },
  { id: 'ultra', label: 'Ultra', desc: 'Full post-processing & bloom' },
];

export function SettingsPanel() {
  const [tab, setTab] = useState<SettingsTab>('graphics');
  const s = useSettingsStore();

  const updateQuality = (q: QualityTier) => {
    s.setSetting('quality', q);
    useGardenStore.getState().setQuality(q);
  };

  const updateMuted = (muted: boolean) => {
    s.setSetting('muted', muted);
    const garden = useGardenStore.getState();
    if (garden.audioEnabled === muted) {
      garden.toggleAudio();
    }
    soundscape.setEnabled(!muted);
  };

  return (
    <div className="space-y-4">
      <Tabs<SettingsTab>
        value={tab}
        onChange={setTab}
        items={[
          { id: 'graphics', label: 'Graphics', icon: <Monitor className="h-3.5 w-3.5" /> },
          { id: 'audio', label: 'Audio', icon: <Volume2 className="h-3.5 w-3.5" /> },
          { id: 'controls', label: 'Controls', icon: <Gamepad2 className="h-3.5 w-3.5" /> },
          { id: 'accessibility', label: 'Accessibility', icon: <Accessibility className="h-3.5 w-3.5" /> },
        ]}
      />

      {tab === 'graphics' && (
        <div className="space-y-3">
          <div className="grid gap-2 sm:grid-cols-3">
            {QUALITY_OPTIONS.map((opt) => (
              <button
                key={opt.id}
                type="button"
                aria-pressed={s.quality === opt.id}
                onClick={() => updateQuality(opt.id)}
                className={`cursor-pointer rounded-xl border p-3 text-left transition ${
                  s.quality === opt.id
                    ? 'border-[#ffba40] bg-amber-400/15 text-white'
                    : 'border-[var(--border-subtle)] bg-white/[0.03] text-[var(--text-secondary)] hover:border-[var(--border-strong)]'
                }`}
              >
                <span className="block text-sm font-bold">{opt.label}</span>
                <span className="mt-0.5 block text-[11px] text-[var(--text-muted)]">{opt.desc}</span>
              </button>
            ))}
          </div>
          <Slider
            label="Resolution Scale"
            value={s.resolutionScale}
            min={0.75}
            max={1.25}
            step={0.25}
            format={(v) => `${Math.round(v * 100)}%`}
            onChange={(v) => s.setSetting('resolutionScale', v)}
          />
          <Toggle
            label="Dynamic Shadows"
            description="Cast real-time equatorial sun shadows across foliage and cars"
            checked={s.shadows}
            onChange={(v) => s.setSetting('shadows', v)}
          />
        </div>
      )}

      {tab === 'audio' && (
        <div className="space-y-3">
          <Toggle
            label="Mute All Audio"
            description="Silence spatial soundscape, footsteps, and rally engine"
            checked={s.muted}
            onChange={updateMuted}
          />
          <Slider
            label="Master Volume"
            value={s.masterVolume}
            min={0}
            max={1}
            step={0.05}
            format={(v) => `${Math.round(v * 100)}%`}
            onChange={(v) => s.setSetting('masterVolume', v)}
          />
          <Slider
            label="Garden Ambience & Birds"
            value={s.ambienceVolume}
            min={0}
            max={1}
            step={0.05}
            format={(v) => `${Math.round(v * 100)}%`}
            onChange={(v) => s.setSetting('ambienceVolume', v)}
          />
          <Slider
            label="Effects & Footsteps"
            value={s.effectsVolume}
            min={0}
            max={1}
            step={0.05}
            format={(v) => `${Math.round(v * 100)}%`}
            onChange={(v) => s.setSetting('effectsVolume', v)}
          />
          <Slider
            label="Rally Engine"
            value={s.engineVolume}
            min={0}
            max={1}
            step={0.05}
            format={(v) => `${Math.round(v * 100)}%`}
            onChange={(v) => s.setSetting('engineVolume', v)}
          />
        </div>
      )}

      {tab === 'controls' && (
        <div className="space-y-3">
          <Slider
            label="Camera Look Sensitivity"
            value={s.lookSensitivity}
            min={0.4}
            max={2}
            step={0.1}
            format={(v) => `${v.toFixed(1)}×`}
            onChange={(v) => s.setSetting('lookSensitivity', v)}
          />
          <Toggle
            label="Invert Camera Y-Axis"
            description="Flip vertical camera pitch in free-roam and Story"
            checked={s.invertY}
            onChange={(v) => s.setSetting('invertY', v)}
          />
          <Toggle
            label="Left-Handed Touch Layout"
            description="Swap touch stick and action buttons for left-handed play"
            checked={s.leftHandedTouch}
            onChange={(v) => s.setSetting('leftHandedTouch', v)}
          />
          <Toggle
            label="Balance Assist (Story)"
            description="Wider footing tolerance when crossing fallen logs"
            checked={s.balanceAssist}
            onChange={(v) => s.setSetting('balanceAssist', v)}
          />
        </div>
      )}

      {tab === 'accessibility' && (
        <div className="space-y-3">
          <Toggle
            label="Reduced Camera Motion"
            description="Minimize camera sway, shake, and easing transitions"
            checked={s.reducedCameraMotion}
            onChange={(v) => s.setSetting('reducedCameraMotion', v)}
          />
          <Slider
            label="HUD Scale"
            value={s.hudScale}
            min={0.85}
            max={1.25}
            step={0.05}
            format={(v) => `${Math.round(v * 100)}%`}
            onChange={(v) => s.setSetting('hudScale', v)}
          />
          <Toggle
            label="Visual Captions for Audio Cues"
            description="Show on-screen prompts for canopy calls and co-driver notes"
            checked={s.audioCaptions}
            onChange={(v) => s.setSetting('audioCaptions', v)}
          />
          <Toggle
            label="High-Contrast HUD"
            description="Darker backing panels and crisper borders in bright sunlight"
            checked={s.highContrastHud}
            onChange={(v) => s.setSetting('highContrastHud', v)}
          />
        </div>
      )}

      <div className="flex justify-end pt-1">
        <Button
          variant="ghost"
          size="sm"
          onClick={() => {
            s.resetDefaults();
            useGardenStore.getState().setQuality('high');
            soundscape.setEnabled(true);
          }}
        >
          <RotateCcw className="h-3.5 w-3.5" />
          Reset defaults
        </Button>
      </div>
    </div>
  );
}
