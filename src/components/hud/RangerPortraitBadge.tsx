'use client';

import { Camera, Download } from 'lucide-react';
import {
  EXPRESSION_META,
  WARDROBE_PALETTES,
} from '@/lib/character/rangerExpressions';
import { useGardenStore } from '@/lib/store/useGardenStore';

export function RangerPortraitBadge() {
  const expression = useGardenStore((s) => s.expression);
  const wardrobe = useGardenStore((s) => s.wardrobe);
  const pov = useGardenStore((s) => s.pov);
  const isZonePanelOpen = useGardenStore((s) => s.isZonePanelOpen);
  const selectedPoiId = useGardenStore((s) => s.selectedPoiId);
  const toggleSelfieView = useGardenStore((s) => s.toggleSelfieView);

  if (isZonePanelOpen || selectedPoiId) return null;

  const meta = EXPRESSION_META[expression];
  const outfit = WARDROBE_PALETTES[wardrobe];

  const handlePostcardSnapshot = () => {
    const canvas = document.querySelector('canvas');
    if (!canvas) return;
    try {
      const dataUrl = canvas.toDataURL('image/png');
      const a = document.createElement('a');
      a.href = dataUrl;
      a.download = `entebbe-botanical-postcard-${Date.now()}.png`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
    } catch {
      // Ignore WebGL taint errors if any
    }
  };

  return (
    <div className="pointer-events-auto fixed bottom-4 left-3 z-20 hidden items-center gap-2.5 rounded-2xl border border-emerald-400/30 bg-emerald-950/88 p-2 pr-3 shadow-2xl backdrop-blur-md sm:flex sm:left-4">
      {/* Live Reactive Nano Banana Expression Portrait */}
      <div
        aria-label={`Ranger Expression: ${meta.label}`}
        className="h-12 w-12 shrink-0 rounded-xl border-2 border-amber-300/75 bg-emerald-900 shadow-inner transition-all duration-300"
        style={{
          backgroundImage: 'url(/textures/ranger-expressions.jpg)',
          backgroundSize: '200% 200%',
          backgroundPosition: meta.bgPosition,
        }}
      />
      <div className="min-w-0">
        <div className="text-xs font-bold text-white">{outfit.name}</div>
        <div className="text-[10px] font-medium text-emerald-300">{meta.label}</div>
        <div className="mt-1 flex items-center gap-1.5">
          <button
            type="button"
            onClick={toggleSelfieView}
            title="Inspect 3D Face & Expressions (C)"
            className={`flex cursor-pointer items-center gap-1 rounded-lg px-2 py-0.5 text-[10px] font-semibold transition ${
              pov === 'selfie'
                ? 'bg-amber-400 text-amber-950'
                : 'bg-white/10 text-emerald-100 hover:bg-white/20'
            }`}
          >
            <Camera className="h-3 w-3" />
            {pov === 'selfie' ? 'Back View' : 'Selfie View'}
          </button>
          {pov === 'selfie' && (
            <button
              type="button"
              onClick={handlePostcardSnapshot}
              title="Save Entebbe Botanical Postcard PNG"
              className="flex cursor-pointer items-center gap-1 rounded-lg bg-emerald-500/25 px-2 py-0.5 text-[10px] font-semibold text-emerald-200 hover:bg-emerald-500/40"
            >
              <Download className="h-3 w-3" />
              Postcard
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
