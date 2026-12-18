'use client';

import { useEffect } from 'react';
import { Compass, LocateFixed, MapPin, Navigation, X } from 'lucide-react';
import {
  ENTRY_GATES,
  speciesPOIs,
} from '@/lib/gis/data';
import { enuToLatLon } from '@/lib/gis/projection';
import { GPS_MAX_AGE_MS, LiveGPSNavigator } from '@/lib/gis/liveNavigation';
import {
  computeNextTurnInstruction,
  distanceFromEntebbeGardensMeters,
} from '@/lib/gis/phoneGps';
import { useGardenStore } from '@/lib/store/useGardenStore';

export function LiveGPSController() {
  const gpsMode = useGardenStore((s) => s.gpsMode);
  const gpsStatus = useGardenStore((s) => s.gpsStatus);
  const gpsAccuracy = useGardenStore((s) => s.gpsAccuracy);
  const gpsDistanceToPark = useGardenStore((s) => s.gpsDistanceToPark);
  const gpsMessage = useGardenStore((s) => s.gpsMessage);
  const worldX = useGardenStore((s) => s.worldX);
  const worldZ = useGardenStore((s) => s.worldZ);
  const currentEdgeId = useGardenStore((s) => s.currentEdgeId);
  const forward = useGardenStore((s) => s.forward);
  const progress = useGardenStore((s) => s.progress);
  const plannedRoute = useGardenStore((s) => s.plannedRoute);
  const targetPoiId = useGardenStore((s) => s.targetPoiId);
  const routeLabel = useGardenStore((s) => s.routeLabel);
  const gpsArrived = useGardenStore((s) => s.gpsArrived);

  const setGpsMode = useGardenStore((s) => s.setGpsMode);
  const updateGpsState = useGardenStore((s) => s.updateGpsState);
  const navigateToPOI = useGardenStore((s) => s.navigateToPOI);

  // Only observed, trustworthy fixes may change live traversal or route progress.
  useEffect(() => {
    if (gpsMode !== 'live') return;
    if (typeof window === 'undefined' || !('geolocation' in navigator)) {
      updateGpsState({
        gpsStatus: 'unsupported',
        gpsMessage: 'Browser geolocation is not supported on this device.',
      });
      return;
    }

    const navigatorState = new LiveGPSNavigator();
    let active = true;
    let lastTrustedTimestamp: number | null = null;

    const watchId = navigator.geolocation.watchPosition(
      (pos) => {
        if (!active || useGardenStore.getState().gpsMode !== 'live') return;
        const { latitude, longitude, accuracy, heading } = pos.coords;
        const result = navigatorState.process(
          { latitude, longitude, accuracy, heading, timestamp: pos.timestamp },
          useGardenStore.getState()
        );
        if (result.traversal) lastTrustedTimestamp = pos.timestamp;
        useGardenStore.setState({
          gpsStatus: result.gpsStatus,
          gpsMessage: result.gpsMessage,
          gpsLat: Number.isFinite(latitude) ? latitude : null,
          gpsLon: Number.isFinite(longitude) ? longitude : null,
          gpsAccuracy: Number.isFinite(accuracy) ? Math.round(accuracy) : null,
          gpsDistanceToPark: Number.isFinite(latitude) && Number.isFinite(longitude)
            ? Math.round(distanceFromEntebbeGardensMeters(latitude, longitude)) : null,
          ...(result.traversal ?? {}),
        });
      },
      (err) => {
        if (!active || useGardenStore.getState().gpsMode !== 'live') return;
        updateGpsState({
          gpsStatus: err.code === err.PERMISSION_DENIED ? 'denied' : 'stale',
          gpsMessage:
            err.code === err.PERMISSION_DENIED
              ? 'Location permission denied. Enable GPS or use Simulated On-Site GPS.'
              : 'Unable to acquire GPS fix. Try moving outdoors or simulate on-site GPS.',
        });
      },
      {
        enableHighAccuracy: true,
        maximumAge: 1500,
        timeout: 12000,
      }
    );

    const staleInterval = window.setInterval(() => {
      if (lastTrustedTimestamp !== null && Date.now() - lastTrustedTimestamp > GPS_MAX_AGE_MS &&
        useGardenStore.getState().gpsStatus === 'on_site') {
        updateGpsState({ gpsStatus: 'stale', gpsMessage: 'GPS signal is stale. Holding your last trusted position.' });
      }
    }, 1000);

    return () => {
      active = false;
      navigator.geolocation.clearWatch(watchId);
      window.clearInterval(staleInterval);
    };
  }, [gpsMode, updateGpsState]);

  const simLatLon = enuToLatLon(worldX, worldZ);

  if (gpsMode === 'off') return null;

  const nearestGate = ENTRY_GATES.reduce(
    (best, gate) => {
      const d = Math.hypot(gate.x - worldX, gate.z - worldZ);
      return d < best.dist ? { gate, dist: d } : best;
    },
    { gate: ENTRY_GATES[0], dist: Infinity }
  );

  const targetPoi = targetPoiId ? speciesPOIs.find((p) => p.id === targetPoiId) : null;
  const destTitle =
    targetPoi?.title ?? (routeLabel ? routeLabel.replace(/^Route to\s+/i, '') : 'Destination');

  const turnInstruction =
    plannedRoute.length > 0 || targetPoi || routeLabel
      ? computeNextTurnInstruction({
          currentEdgeId,
          forward,
          progress,
          plannedRoute,
          destinationName: destTitle,
          arrivalThresholdMeters: gpsMode === 'live' ? -1 : undefined,
        })
      : null;

  return (
    <div role="region" aria-label="GPS navigation" className="pointer-events-auto fixed left-3 top-20 z-30 w-76 max-w-[calc(100vw-1.5rem)] rounded-2xl border border-sky-400/40 bg-slate-950/92 p-3 text-xs text-sky-50 shadow-2xl backdrop-blur-xl sm:left-4">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span
            className={`flex h-7 w-7 items-center justify-center rounded-xl ${
              gpsStatus === 'on_site'
                ? 'bg-sky-500/25 text-sky-300'
                : 'bg-amber-500/20 text-amber-300'
            }`}
          >
            <LocateFixed className="h-4 w-4" />
          </span>
          <div>
            <div className="font-semibold text-white">
              {gpsMode === 'simulated' ? 'Simulated On-Site GPS' : 'Live Phone GPS'}
            </div>
            <div className="text-[10px] text-sky-200/80">{gpsMessage}</div>
          </div>
        </div>
        <button
          type="button"
          onClick={() => setGpsMode('off')}
          className="cursor-pointer rounded-lg p-1 text-sky-200 hover:bg-white/10"
          title="Stop GPS Navigation"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      {gpsStatus === 'on_site' && (
        <div className="mt-2.5 space-y-2 border-t border-white/10 pt-2.5">
          {turnInstruction ? (
            <div className="rounded-xl bg-sky-500/20 px-3 py-2">
              <div className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wider text-sky-300">
                <Navigation className="h-3 w-3" />
                Live Trail Guidance
              </div>
              <div className="mt-0.5 text-sm font-bold text-white">
                {gpsMode === 'live' && gpsArrived
                  ? `Reached mapped trail access for ${destTitle}`
                  : gpsMode === 'live' && turnInstruction.totalRemainingMeters <= 8
                    ? 'Near trail access; waiting for a precise fix'
                    : turnInstruction.headline}
              </div>
              <div className="text-[11px] text-sky-200/90">{turnInstruction.subtext}</div>
            </div>
          ) : (
            <div className="rounded-xl bg-white/5 px-3 py-2 text-[11px] text-sky-100/85">
              Tap <strong>Where to?</strong> or any beacon for turn-by-turn walking guidance.
            </div>
          )}

          <div className="flex items-center justify-between text-[11px] text-emerald-200/90">
            <span className="flex items-center gap-1 truncate">
              <MapPin className="h-3 w-3 shrink-0 text-emerald-400" />
              Nearest: {nearestGate.gate.name}
            </span>
            <span className="font-mono font-semibold">{Math.round(nearestGate.dist)} m</span>
          </div>

          <div className="flex items-center justify-between font-mono text-[10px] text-sky-200/75">
            <span>
              {simLatLon.lat.toFixed(5)}°N, {simLatLon.lon.toFixed(5)}°E
            </span>
            <span>±{gpsAccuracy ?? 4}m GPS</span>
          </div>

          <div className="flex gap-1.5 pt-0.5">
            <button
              type="button"
              onClick={() => navigateToPOI('poi-north-gate', 'Main Entry Gate', false)}
              className="flex-1 cursor-pointer rounded-lg bg-emerald-500/20 py-1.5 text-[11px] font-medium text-emerald-200 hover:bg-emerald-500/35"
            >
              Guide to Main Gate
            </button>
            <button
              type="button"
              onClick={() => navigateToPOI('poi-south-gate', 'South Entry Gate', false)}
              className="flex-1 cursor-pointer rounded-lg bg-emerald-500/20 py-1.5 text-[11px] font-medium text-emerald-200 hover:bg-emerald-500/35"
            >
              Guide to South Gate
            </button>
          </div>
        </div>
      )}

      {gpsStatus !== 'on_site' && gpsStatus !== 'locating' && gpsStatus !== 'idle' && (
        <div className="mt-2.5 space-y-2 border-t border-white/10 pt-2.5">
          <p className="text-[11px] leading-relaxed text-sky-100/80">
            {gpsStatus === 'off_site' && gpsDistanceToPark
              ? `Live guidance requires an accurate fix near a mapped garden trail. You can preview a simulated walk instead.`
              : `Live guidance is on hold. Your last trusted trail position is preserved. You can also preview a simulated walk.`}
          </p>
          <button
            type="button"
            onClick={() => {
              setGpsMode('simulated');
              navigateToPOI('poi-north-gate', 'Main Entry Gate', true);
            }}
            className="flex w-full cursor-pointer items-center justify-center gap-1.5 rounded-xl bg-sky-500 py-2 text-xs font-semibold text-slate-950 transition hover:bg-sky-400"
          >
            <Compass className="h-3.5 w-3.5" />
            Simulate On-Site Walk from Main Gate
          </button>
        </div>
      )}
    </div>
  );
}
