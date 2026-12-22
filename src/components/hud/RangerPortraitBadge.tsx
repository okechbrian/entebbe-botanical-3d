'use client';

import { Camera, Download } from 'lucide-react';
import {
  EXPRESSION_META,
  WARDROBE_PALETTES,
} from '@/lib/character/rangerExpressions';
import { useGardenStore } from '@/lib/store/useGardenStore';

export function RangerPortraitBadge() {
  const mode = useGardenStore((s) => s.mode);
  const expression = useGardenStore((s) => s.expression);
  const wardrobe = useGardenStore((s) => s.wardrobe);
  const pov = useGardenStore((s) => s.pov);
  const isZonePanelOpen = useGardenStore((s) => s.isZonePanelOpen);
  const isSocialOpen = useGardenStore((s) => s.isSocialOpen);
  const selectedPoiId = useGardenStore((s) => s.selectedPoiId);
  const toggleSelfieView = useGardenStore((s) => s.toggleSelfieView);

  if (isZonePanelOpen || isSocialOpen || selectedPoiId) return null;

  const meta = EXPRESSION_META[expression];
  const outfit = WARDROBE_PALETTES[wardrobe];

  const handlePostcardSnapshot = () => {
    const dataUrl = window.__ebgCapturePostcard?.();
    if (!dataUrl) return;
    const a = document.createElement('a');
    a.href = dataUrl;
    a.download = `entebbe-botanical-postcard-${Date.now()}.png`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  };

  return (
    <>
      {/* Compact Mobile Bottom-Left Selfie Pill (Tour Only — Far Left Corner, Zero Center Character Overlap!) */}
      {mode === 'tour' && (
        <button
          type="button"
          onClick={toggleSelfieView}
          aria-label={pov === 'selfie' ? 'Back View' : 'Selfie Inspect'}
          title="Toggle Selfie Inspect"
          className={`pointer-events-auto fixed bottom-3 left-2.5 z-20 flex h-9 cursor-pointer items-center gap-1.5 rounded-2xl border px-2.5 text-[11px] font-semibold shadow-xl backdrop-blur-md sm:hidden ${
            pov === 'selfie'
              ? 'border-amber-300 bg-amber-400 text-amber-950'
              : 'border-emerald-400/30 bg-emerald-950/88 text-emerald-100'
          }`}
        >
          <Camera className="h-3.5 w-3.5" />
          <span>{pov === 'selfie' ? 'Back' : 'Selfie'}</span>
        </button>
      )}

      {/* Desktop Live Reactive Nano Banana Expression Portrait */}
      <div className="pointer-events-auto fixed bottom-4 left-4 z-20 hidden items-center gap-2.5 rounded-2xl border border-emerald-400/30 bg-emerald-950/88 p-2 pr-3 shadow-2xl backdrop-blur-md sm:flex">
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
    </>
  );
}
