'use client';

import { useEffect, useRef } from 'react';
import { Compass, LocateFixed, MapPin, Navigation, X } from 'lucide-react';
import {
  ENTRY_GATES,
  poiWorldPositions,
  speciesPOIs,
} from '@/lib/gis/data';
import { enuToLatLon, latLonToENU } from '@/lib/gis/projection';
import { KalmanGPSFilter } from '@/lib/gis/kalmanGps';
import {
  computeNextTurnInstruction,
  distanceFromEntebbeGardensMeters,
  getCardinalDirection,
  snapWorldToNearestTrail,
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

  const setGpsMode = useGardenStore((s) => s.setGpsMode);
  const updateGpsState = useGardenStore((s) => s.updateGpsState);
  const setTraversalState = useGardenStore((s) => s.setTraversalState);
  const navigateToPOI = useGardenStore((s) => s.navigateToPOI);

  const kalmanRef = useRef<KalmanGPSFilter | null>(null);
  const lastFixTimeRef = useRef<number>(0);

  // Live Phone Geolocation Watcher with 2D Kalman Filtering + 250ms Dead-Reckoning Coasting
  useEffect(() => {
    if (gpsMode !== 'live') {
      kalmanRef.current?.reset();
      return;
    }
    if (typeof window === 'undefined' || !('geolocation' in navigator)) {
      updateGpsState({
        gpsStatus: 'unsupported',
        gpsMessage: 'Browser geolocation is not supported on this device.',
      });
      return;
    }

    if (!kalmanRef.current) {
      kalmanRef.current = new KalmanGPSFilter();
    } else {
      kalmanRef.current.reset();
    }
    lastFixTimeRef.current = performance.now();

    const applySmoothedPosition = (
      sx: number,
      sz: number,
      headingRad: number | null
    ) => {
      const activeEdgeId = useGardenStore.getState().currentEdgeId;
      const snapped = snapWorldToNearestTrail(sx, sz, activeEdgeId);
      setTraversalState({
        currentEdgeId: snapped.edgeId,
        progress: snapped.progress,
        worldX: snapped.snappedX,
        worldZ: snapped.snappedZ,
        currentZoneId: snapped.zone,
        heading: headingRad ?? undefined,
      });
    };

    const watchId = navigator.geolocation.watchPosition(
      (pos) => {
        const { latitude, longitude, accuracy, heading } = pos.coords;
        const distFromPark = distanceFromEntebbeGardensMeters(latitude, longitude);
        const now = performance.now();
        const dtSec = Math.max(0.1, (now - lastFixTimeRef.current) / 1000);
        lastFixTimeRef.current = now;

        if (distFromPark <= 1500) {
          const [rawX, rawZ] = latLonToENU(latitude, longitude);
          const est = kalmanRef.current!.update(rawX, rawZ, accuracy, dtSec);
          const deviceHeading =
            typeof heading === 'number' && Number.isFinite(heading)
              ? (heading * Math.PI) / 180
              : est.headingRad;

          updateGpsState({
            gpsStatus: 'on_site',
            gpsLat: latitude,
            gpsLon: longitude,
            gpsAccuracy: Math.round(accuracy),
            gpsDistanceToPark: Math.round(distFromPark),
            gpsMessage: `Kalman On-Site GPS · ±${Math.round(accuracy)}m`,
          });
          applySmoothedPosition(est.x, est.z, deviceHeading);
        } else {
          const km = (distFromPark / 1000).toFixed(1);
          updateGpsState({
            gpsStatus: 'off_site',
            gpsLat: latitude,
            gpsLon: longitude,
            gpsAccuracy: Math.round(accuracy),
            gpsDistanceToPark: Math.round(distFromPark),
            gpsMessage: `You are ${km} km from Entebbe Botanical Gardens.`,
          });
        }
      },
      (err) => {
        updateGpsState({
          gpsStatus: 'denied',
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

    // Smooth dead-reckoning coasting between 1 Hz GPS fixes while on-site
    const coastInterval = window.setInterval(() => {
      if (useGardenStore.getState().gpsStatus !== 'on_site') return;
      if (!kalmanRef.current?.isInitialized()) return;
      const est = kalmanRef.current.predict(0.25);
      if (est.speedMetersPerSec > 0.25) {
        applySmoothedPosition(est.x, est.z, est.headingRad);
      }
    }, 250);

    return () => {
      navigator.geolocation.clearWatch(watchId);
      window.clearInterval(coastInterval);
    };
  }, [gpsMode, setTraversalState, updateGpsState]);

  const simLatLon = enuToLatLon(worldX, worldZ);

  if (gpsMode === 'off') return null;

  const nearestGate = ENTRY_GATES.reduce(
    (best, gate) => {
      const d = Math.hypot(gate.x - worldX, gate.z - worldZ);
      return d < best.dist ? { gate, dist: d } : best;
    },
    { gate: ENTRY_GATES[0], dist: Infinity }
  );

  const targetPos = targetPoiId ? poiWorldPositions[targetPoiId] : null;
  const targetPoi = targetPoiId ? speciesPOIs.find((p) => p.id === targetPoiId) : null;
  const destTitle =
    targetPoi?.title ?? (routeLabel ? routeLabel.replace(/^Route to\s+/i, '') : 'Destination');

  const turnInstruction =
    plannedRoute.length > 0 || targetPoi
      ? computeNextTurnInstruction({
          currentEdgeId,
          forward,
          progress,
          plannedRoute,
          destinationName: destTitle,
        })
      : null;

  const fallbackDist = targetPos
    ? Math.round(Math.hypot(targetPos[0] - worldX, targetPos[1] - worldZ))
    : null;
  const fallbackDir = targetPos
    ? getCardinalDirection(worldX, worldZ, targetPos[0], targetPos[1])
    : null;

  return (
    <div className="pointer-events-auto fixed left-3 top-20 z-30 w-76 max-w-[calc(100vw-1.5rem)] rounded-2xl border border-sky-400/40 bg-slate-950/92 p-3 text-xs text-sky-50 shadow-2xl backdrop-blur-xl sm:left-4">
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
                {turnInstruction.headline}
              </div>
              <div className="text-[11px] text-sky-200/90">{turnInstruction.subtext}</div>
            </div>
          ) : targetPoi && fallbackDist !== null && fallbackDir ? (
            <div className="rounded-xl bg-sky-500/20 px-3 py-2">
              <div className="text-sm font-bold text-white">
                Head {fallbackDir} · {fallbackDist} m remaining
              </div>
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
            <span>±{gpsAccuracy ?? 4}m Kalman</span>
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

      {(gpsStatus === 'off_site' || gpsStatus === 'denied' || gpsStatus === 'unsupported') && (
        <div className="mt-2.5 space-y-2 border-t border-white/10 pt-2.5">
          <p className="text-[11px] leading-relaxed text-sky-100/80">
            {gpsStatus === 'off_site' && gpsDistanceToPark
              ? `Live phone tracking locks automatically within 1.5 km of Entebbe Botanical Gardens. Preview on-site walking guidance now:`
              : `Use Simulated On-Site GPS to preview real-time Kalman walking navigation starting from the Main Entry Gate.`}
          </p>
          <button
            type="button"
            onClick={() => {
              navigateToPOI('poi-north-gate', 'Main Entry Gate', true);
              setGpsMode('simulated');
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
