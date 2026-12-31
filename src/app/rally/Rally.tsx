'use client';
import { Component, Suspense, useCallback, useEffect, useMemo, useState, useRef } from 'react';
import Link from 'next/link';
import * as T from 'three';
import { graphicsProfile } from './quality';
import { Canvas } from '@react-three/fiber';
import {
  ArrowLeft,
  ArrowRight,
  Camera,
  Palette,
  Pause,
  SlidersHorizontal,
  Trophy,
  Volume2,
  VolumeX,
  Flag,
  ChevronLeft,
  ChevronRight,
} from 'lucide-react';
import { GameShell } from '@/components/shell/GameShell';
import { useSettingsStore } from '@/lib/store/useSettingsStore';
import { useGardenStore } from '@/lib/store/useGardenStore';
import {
  carSwatches,
  defaultCustomization,
  loadCustomization,
  saveCustomization,
  sanitizePlate,
  type CarCustomization,
  type PaintFinish,
  type RimTone,
} from './customization';
import { RallyMinimap } from './RallyMinimap';
import { operate, flashes, keyAction, type Switch } from './poloElectrics';
import { KeyRound, TriangleAlert, Megaphone } from 'lucide-react';
import { starts, wipers, lamps } from './weather';
import { faults } from './damage';
import { engineAudio } from './engine';
import Scene, { Session } from './Scene';
import { mode as togglePolo, gearLabel } from './poloDrive';
import { poloId, cars, race, shift, recover, clock, course, place, Mode } from './race';
import { DriveMap, streetHint } from './DriveMap';
import {
  activeDispatchTarget,
  cancelDispatch,
  createDispatchState,
  startNextDispatch,
} from './missions';
import './rally.css';
import RallyLoading from './RallyLoading';

class SceneBoundary extends Component<{ children: React.ReactNode }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  render() {
    return this.state.failed ? <RallyLoading failed /> : this.props.children;
  }
}

function best(key: string) {
  try {
    const run = JSON.parse(localStorage.getItem(key) || 'null');
    if (
      Number.isFinite(run?.time) &&
      Array.isArray(run.trace) &&
      run.trace.every((p: unknown) => Array.isArray(p) && p.length === 5 && p.every(Number.isFinite))
    )
      return run as { time: number; trace: number[][] };
  } catch {}
  return null;
}
export default function Rally(props: { exit?: () => void }) {
  return <SceneBoundary><RallyGame {...props} /></SceneBoundary>;
}

function RallyGame({ exit }: { exit?: () => void }) {
  const [profile] = useState(() =>
    graphicsProfile(
      window.innerWidth,
      window.innerHeight,
      window.matchMedia('(pointer: coarse)').matches,
      window.devicePixelRatio,
    ),
  );
  const [resolution, setResolution] = useState(profile.maxDpr);
  const [mode, setMode] = useState<Mode | 'Free Drive'>('Circuit'),
    [id, select] = useState(0),
    [attempt, restart] = useState(0);
  const [startIndex, setStartIndex] = useState(3);
  // New identity even for a rapid A → B → A. Paint edits reuse loaded assets.
  const request = useMemo(() => ({ mode, id, attempt }), [mode, id, attempt]);
  const [rendered, setRendered] = useState<typeof request>();
  const onFrame = useCallback(() => setRendered(request), [request]);
  const pending = rendered !== request;
  const swapping = pending && !!rendered && !attempt;
  const track = useMemo(() => course(mode), [mode]);
  const polo = id === poloId;
  const key = (polo ? 'entebbe.rally.v8.' : 'entebbe.rally.v7.') + startIndex + '.' + mode + '.' + id;
  const [, draw] = useState(0);
  const audio = useRef<Session['sound']>(undefined);
  const globalMuted = useSettingsStore((s) => s.muted);
  const resolutionScale = useSettingsStore((s) => s.resolutionScale);
  const playerName = useGardenStore((s) => s.playerName);
  const [muted, mute] = useState(() => globalMuted);
  const [storageError, fail] = useState(false);
  const [controlsOpen, setControlsOpen] = useState(false);
  const [customizeOpen, setCustomizeOpen] = useState(false);
  const [vehiclePanelOpen, setVehiclePanelOpen] = useState(false);
  const [submitState, setSubmitState] = useState<'idle' | 'saving' | 'saved' | 'error'>('idle');
  const [custom, setCustom] = useState<CarCustomization>(() =>
    loadCustomization(0, cars[0].paint),
  );
  useEffect(() => {
    setCustom(loadCustomization(id, cars[id].paint));
  }, [id]);
  const updateCustom = useCallback(
    (patch: Partial<CarCustomization>) => {
      setCustom((prev) => {
        const next = { ...prev, ...patch };
        saveCustomization(id, next);
        return next;
      });
    },
    [id],
  );
  useEffect(() => {
    mute(globalMuted);
  }, [globalMuted]);
  useEffect(() => {
    setResolution(Math.max(0.75, Math.min(2, profile.maxDpr * resolutionScale)));
  }, [profile.maxDpr, resolutionScale]);
  const { session, previous } = useMemo(() => {
    const previous = track.city ? null : best(key);
    const session: Session = {
      r: race(track, id, startIndex, false),
      garage: !attempt,
      keys: new Set(),
      view: 0,
      ghost: previous?.trace ?? [],
      custom,
      dispatch: track.city ? createDispatchState() : undefined,
    };
    return { session, previous };
  }, [track, id, attempt, key, startIndex, custom]);
  const { r, garage, keys } = session;
  const { player } = r;
  const eState = player.electric;
  const control = useCallback(
    (action: Switch) => {
      if (r.paused || player.finish || (action === 'ignition' && player.id !== poloId)) return;
      operate(player, action, keys.has('ShiftLeft') || keys.has('ShiftRight'));
      refresh();
    },
    [player, keys, r],
  );
  const cycleWiper = useCallback(() => {
    r.weather.wiper = (r.weather.wiper + 1) % wipers.length;
    refresh();
  }, [r]);
  const cycleLamp = useCallback(() => {
    r.weather.lamp = (r.weather.lamp + 1) % lamps.length;
    refresh();
  }, [r]);
  const finished = !!player.finish;
  function refresh() {
    draw((n) => n + 1);
  }
  function sound() {
    if (!audio.current && window.AudioContext) audio.current = engineAudio();
    void audio.current?.resume().catch(() => mute(true));
  }
  const changeView = useCallback(() => {
    session.view = (session.view + 1) % 4;
    refresh();
  }, [session]);
  const gear = useCallback(
    (direction: 1 | -1) => {
      if (r.paused || finished) return;
      if (shift(player, direction, keys.has('ShiftLeft') || keys.has('ShiftRight')))
        player.manual = true;
      refresh();
    },
    [player, keys, r, finished],
  );
  function start() {
    if (!muted) sound();
    setVehiclePanelOpen(false);
    setSubmitState('idle');
    restart((n) => n + 1);
  }
  const setRallyPaused = useCallback(
    (nextPaused: boolean) => {
      if (nextPaused) keys.clear();
      r.paused = nextPaused;
      refresh();
    },
    [keys, r],
  );
  function pause() {
    setRallyPaused(!r.paused);
  }
  async function submitOnlineTime() {
    if (submitState === 'saving' || submitState === 'saved' || !finished) return;
    setSubmitState('saving');
    try {
      const res = await fetch('/api/rally-leaderboard', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: playerName,
          course: mode,
          car: cars[id].name,
          conditions: starts[startIndex]?.name ?? 'Clear',
          timeSeconds: player.finish,
          penaltySeconds: Math.round(r.penalty),
        }),
      });
      setSubmitState(res.ok ? 'saved' : 'error');
    } catch {
      setSubmitState('error');
    }
  }
  useEffect(
    () => () => {
      const active = audio.current;
      audio.current = undefined;
      void active?.close();
    },
    [],
  );
  useEffect(() => {
    session.sound = muted || garage ? undefined : audio.current;
    return () => {
      audio.current?.silence();
    };
  }, [session, garage, muted]);
  useEffect(() => {
    if (!finished || (previous && previous.time <= player.finish)) return;
    try {
      localStorage.setItem(key, JSON.stringify({ time: player.finish, trace: r.trace }));
    } catch {
      fail(true);
    }
  }, [finished, previous, key, player, r]);
  useEffect(() => {
    if (pending || garage || finished) return;
    const down = (e: KeyboardEvent) => {
      if (e.code === 'Escape' || e.code === 'KeyP') {
        if (!e.repeat) {
          keys.clear();
          r.paused = !r.paused;
          refresh();
        }
        return;
      }
      if (r.paused) return;
      if (e.code === 'KeyR' && !e.repeat) recover(r);
      if (!e.repeat) {
        if (e.code === 'KeyI') control('ignition');
        if (e.code === 'KeyZ') control('left');
        if (e.code === 'KeyX') control('right');
        if (e.code === 'KeyB') control('hazard');
        if (e.code === 'KeyV') cycleWiper();
        if (e.code === 'KeyL') cycleLamp();
        if (e.code === 'KeyC') changeView();
        if (e.code === 'KeyQ') gear(-1);
        if (e.code === 'KeyE') gear(1);
        if (e.code === 'KeyM') {
          if (player.id === poloId) togglePolo(player);
          else player.manual = !player.manual;
          refresh();
        }
      }
      if (e.code.startsWith('Arrow') || e.code === 'Space') e.preventDefault();
      keys.add(e.code);
    };
    const up = (e: KeyboardEvent) => keys.delete(e.code);
    const blur = () => {
      keys.clear();
      r.paused = true;
      refresh();
    };
    window.addEventListener('keydown', down);
    window.addEventListener('keyup', up);
    window.addEventListener('blur', blur);
    return () => {
      window.removeEventListener('keydown', down);
      window.removeEventListener('keyup', up);
      window.removeEventListener('blur', blur);
    };
  }, [pending, session, garage, finished, r, keys, player, control, gear, changeView, cycleLamp, cycleWiper]);
  const bend = track.turn(player.d + Math.max(4, player.speed * 0.55), 17);
  const left = track.total - player.d;
  const rank = place(r);
  const lap = Math.max(1, Math.min(3, 1 + Math.floor(player.d / track.length)));
  function pedal(code: string, label: string, content: React.ReactNode) {
    return (
      <button
        aria-label={label}
        title={code === 'KeyH' ? 'Hold horn (H)' : label}
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId);
          keys.add(code);
        }}
        onLostPointerCapture={() => keys.delete(code)}
        onContextMenu={(e) => e.preventDefault()}
      >
        {content}
      </button>
    );
  }
  return (
    <GameShell
      mode="rally"
      paused={!garage && r.paused && !finished}
      onPauseChange={setRallyPaused}
      onRestart={start}
      restartLabel={track.city ? 'Restart Drive' : 'Restart Run'}
      disableEscToggle
      pauseSubtitle={`${cars[id].name} · ${mode} · ${starts[startIndex]?.name ?? ''}`}
      modeSlot={
        <div className="space-y-2.5 text-xs">
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              className="cursor-pointer rounded-xl border border-amber-300/40 bg-amber-400/15 px-3 py-2 font-bold text-amber-100 hover:bg-amber-400/25"
              onClick={() => {
                setRallyPaused(false);
                restart(0);
              }}
            >
              Change Car / Course
            </button>
            <button
              type="button"
              className="cursor-pointer rounded-xl border border-white/15 bg-white/5 px-3 py-2 font-semibold text-white hover:bg-white/10"
              onClick={() => {
                r.paused = false;
                recover(r);
                setRallyPaused(false);
              }}
            >
              ↺ Recover {track.city ? '' : '(+5s)'}
            </button>
          </div>
          {player.damage.revision > 0 && (
            <p className="rounded-lg border border-rose-400/30 bg-rose-500/10 px-2.5 py-1.5 text-rose-100">
              Damage: {faults(player.damage).join(' · ')}
            </p>
          )}
          {polo && (
            <p className="text-[11px] text-emerald-100/75">
              VW Polo 6AT Tiptronic: Drive (D) shifts automatically across 6 gears, or tap M / Q / E for clutchless Tiptronic +/−. Press I for ignition.
            </p>
          )}
        </div>
      }
    >
    <main
      className="red-rally"
      data-cockpit={!garage && session.view === 1}
      data-driving={!garage && !r.paused && !finished && player.speed > 5}
    >
      <Canvas
        frameloop={garage || r.paused || finished ? 'demand' : 'always'}
        shadows
        dpr={resolution}
        camera={{ fov: 56, near: 0.08, far: 2600 }}
        gl={{
          antialias: true,
          toneMapping: T.ACESFilmicToneMapping,
          toneMappingExposure: 1.05,
        }}
      >
        <Suspense fallback={null}>
          <Scene session={session} refresh={refresh} profile={profile}
            setResolution={setResolution} onFrame={onFrame} />
        </Suspense>
      </Canvas>
      {pending && (
        <RallyLoading
          preview={swapping}
          car={rendered ? cars[id].name : undefined}
          course={!garage || (rendered && rendered.mode !== mode) ? mode : undefined}
        />
      )}
      {pending && !swapping ? null : garage ? (
        <div className="rr-garage">
          <section>
            <div className="rr-garage-nav">
              {exit ? (
                <button type="button" onClick={exit}>
                  ← Back to Story
                </button>
              ) : (
                <Link href="/">← Main Menu</Link>
              )}
              <Link href="/profile" className="rr-hub-btn">
                <Trophy size={14} /> Leaderboards
              </Link>
            </div>
            <small>ENTEBBE / UGANDA</small>
            <h1>
              RED EARTH
              <br />
              <em>RALLY</em>
            </h1>
            <div className="rr-controls">
              {(['Circuit', 'Stage', 'Free Drive'] as const).map((m) => (
                <button key={m} aria-pressed={mode === m} onClick={() => setMode(m)}>
                  {m === 'Free Drive' ? m : m === 'Stage' ? 'Time trial' : 'Circuit race'}
                </button>
              ))}
            </div>
            <p>
              {track.city ? `Botanical Gardens ↔ Berkeley Rd → Kitooro → Nakiwogo` : track.loop
                ? '3 laps · 2 rivals · ' + Math.round(track.length) + ' m per lap'
                : 'Solo · 5 zones · 1.98 km' + (previous ? ' · Ghost on' : '')}
            </p>
            <div className="rr-weather-start">
              {starts.map((option, n) => (
                <button
                  key={option.name}
                  aria-pressed={startIndex === n}
                  onClick={() => setStartIndex(n)}
                >
                  {option.name}
                </button>
              ))}
            </div>
            <div className="rr-select">
              <button
                aria-label="Previous car"
                onClick={() => select((id + cars.length - 1) % cars.length)}
              >
                <ChevronLeft />
              </button>
              <strong>
                {cars[id].name}
                <span role="status">{swapping ? 'Loading preview…' : cars[id].type}</span>
              </strong>
              <button aria-label="Next car" onClick={() => select((id + 1) % cars.length)}>
                <ChevronRight />
              </button>
            </div>
            {polo && (
              <Link href="/rally/showroom" prefetch={false} className="rr-controls-toggle">
                <Camera size={16} /> Inspect black Polo · 360°
              </Link>
            )}
            <button
              type="button"
              className="rr-controls-toggle"
              aria-expanded={customizeOpen}
              onClick={() => setCustomizeOpen((v) => !v)}
            >
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                <Palette size={14} /> Paint, finish, rims &amp; plate
              </span>
              <span>{customizeOpen ? 'Hide' : 'Customize'}</span>
            </button>
            {customizeOpen && (
              <div className="rr-custom-panel" role="region" aria-label="Car customization">
                <div className="rr-swatches">
                  {carSwatches(id).map((sw) => (
                    <button
                      key={sw.hex}
                      type="button"
                      title={sw.name}
                      aria-label={sw.name}
                      aria-pressed={custom.paint.toLowerCase() === sw.hex.toLowerCase()}
                      className="rr-swatch"
                      style={{ background: sw.hex }}
                      onClick={() => updateCustom({ paint: sw.hex })}
                    />
                  ))}
                  <label className="rr-swatch rr-swatch-picker" title="Custom paint color">
                    <input
                      type="color"
                      aria-label="Custom paint color"
                      value={custom.paint}
                      onChange={(e) => updateCustom({ paint: e.target.value })}
                    />
                  </label>
                </div>
                <div className="rr-chip-row">
                  {(['gloss', 'metallic', 'matte'] as PaintFinish[]).map((f) => (
                    <button
                      key={f}
                      type="button"
                      aria-pressed={custom.finish === f}
                      onClick={() => updateCustom({ finish: f })}
                    >
                      {f[0].toUpperCase() + f.slice(1)}
                    </button>
                  ))}
                </div>
                <div className="rr-chip-row">
                  {(['silver', 'black', 'gold', 'white'] as RimTone[]).map((rm) => (
                    <button
                      key={rm}
                      type="button"
                      aria-pressed={custom.rim === rm}
                      onClick={() => updateCustom({ rim: rm })}
                    >
                      {rm[0].toUpperCase() + rm.slice(1)}
                    </button>
                  ))}
                </div>
                <label className="rr-plate-input">
                  <span>Plate</span>
                  <input
                    type="text"
                    maxLength={9}
                    value={custom.plate}
                    onChange={(e) =>
                      updateCustom({
                        plate: sanitizePlate(
                          e.target.value,
                          defaultCustomization(id, cars[id].paint).plate,
                        ),
                      })
                    }
                  />
                </label>
              </div>
            )}
            <button className="rr-primary" disabled={pending} onClick={start}>
              <Flag size={19} /> Start {track.city ? 'drive' : track.loop ? 'race' : 'stage'}
            </button>
            <p>
              {track.city ? (
                <>Mapped streets · Prototype scenery<br/>
                  <a className="rr-source" href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">© OpenStreetMap contributors</a>
                  <a className="rr-source" href="/rally/entebbe-drive.json" download>ODbL data</a>
                </>
              ) : <>{previous ? 'Best ' + clock(previous.time) + ' · ' : ''}Reimagined on mapped garden roads</>}
            </p>
            <button
              type="button"
              className="rr-controls-toggle"
              aria-expanded={controlsOpen}
              onClick={() => setControlsOpen((v) => !v)}
            >
              <span>Controls &amp; shortcuts</span>
              <span>{controlsOpen ? 'Hide' : 'Show'}</span>
            </button>
            {controlsOpen && (
              <div className="rr-controls-sheet">
                <span>
                  WASD / arrows · Hold brake to reverse · Space handbrake · R recover
                </span>
                <span>
                  C camera · Q / E {polo ? 'Tiptronic +/−' : 'shift'} · M {polo ? 'D / Tiptronic' : 'auto / manual'} · V wipers · L lights
                </span>
                <span>{polo && 'I ignition · '}Z / X indicators · B hazards{polo && ' · H horn'}</span>
              </div>
            )}
          </section>
        </div>
      ) : (
        <>
          <header>
            <div>
              <small>
                {track.city ? 'FREE DRIVE' : track.loop
                  ? 'LAP ' + lap + ' / 3   ·   P' + rank + ' / 3'
                  : 'SECTOR ' + (r.splits.length + 1) + ' / 3'}
              </small>
              {track.city ? 'Entebbe' : clock(Math.max(0, r.time) + r.penalty)}
              <span className="rr-env-tag">
                {r.weather.sky.time} · {r.weather.sky.weather}
              </span>
            </div>
            <div className="rr-controls">
              <button
                aria-label="Vehicle controls"
                aria-expanded={vehiclePanelOpen}
                aria-pressed={vehiclePanelOpen}
                title="Wipers, Headlights, Recover & Vehicle Controls"
                onClick={() => setVehiclePanelOpen((v) => !v)}
              >
                <SlidersHorizontal size={18} />
              </button>
              <button
                aria-label={muted ? 'Enable engine' : 'Mute engine'}
                onClick={() => {
                  if (muted) sound();
                  mute(!muted);
                }}
              >
                {muted ? <VolumeX /> : <Volume2 />}
              </button>
              <button
                aria-label="Change camera"
                title="Chase / Cockpit / Hood / Bumper (C)"
                onClick={changeView}
              >
                <Camera />
              </button>
              <button aria-label={track.city ? 'Pause drive' : 'Pause race'} onClick={pause}>
                <Pause />
              </button>
            </div>
          </header>

          {/* Progressive Vehicle Controls Drawer (Secondary Controls) */}
          {vehiclePanelOpen && (
            <div className="rr-vehicle-drawer" role="region" aria-label="Vehicle controls panel">
              <div className="rr-drawer-row">
                <button title="Wipers (V)" onClick={cycleWiper}>
                  Wipers · {wipers[r.weather.wiper]}
                </button>
                <button title="Headlights (L)" onClick={cycleLamp}>
                  Lights · {lamps[r.weather.lamp]}
                </button>
                <button
                  aria-label={track.city ? 'Recover car' : 'Recover car with five second penalty'}
                  title={track.city ? 'Recover car' : 'Recover car (+5 s)'}
                  onClick={() => {
                    recover(r);
                    setVehiclePanelOpen(false);
                  }}
                >
                  ↺ Recover {track.city ? '' : '+5s'}
                </button>
              </div>
              <div className="rr-drawer-row rr-electric-inline" role="group" aria-label="Vehicle lights and switches">
                  {polo && <button
                    className="rr-key"
                    onClick={() => control('ignition')}
                    title="Ignition / start / stop (I)"
                  >
                    <KeyRound size={16} />
                    {keyAction(player)}
                  </button>}
                  <button
                    aria-label="Left indicator"
                    title="Left indicator (Z)"
                    aria-pressed={eState.side === -1 && !eState.hazard}
                    data-flash={flashes(player, -1)}
                    onClick={() => control('left')}
                  >
                    <ArrowLeft />
                  </button>
                  <button
                    aria-label="Hazards"
                    title="Hazards (B)"
                    aria-pressed={eState.hazard}
                    data-flash={eState.hazard && flashes(player, 1)}
                    onClick={() => control('hazard')}
                  >
                    <TriangleAlert size={19} />
                  </button>
                  <button
                    aria-label="Right indicator"
                    title="Right indicator (X)"
                    aria-pressed={eState.side === 1 && !eState.hazard}
                    data-flash={flashes(player, 1)}
                    onClick={() => control('right')}
                  >
                    <ArrowRight />
                  </button>
                  {polo && pedal('KeyH', 'Horn', <Megaphone size={19} />)}
              </div>
            </div>
          )}

          {/* State-Based Contextual Action Chips (Auto-revealed only when needed) */}
          {!vehiclePanelOpen && !r.paused && !finished && (
            <div className="rr-context-strip">
              {track.city && session.dispatch && (() => {
                const jobTarget = activeDispatchTarget(session.dispatch);
                const distM = jobTarget ? Math.round(Math.hypot(jobTarget.x - player.x, jobTarget.z - player.z)) : 0;
                return jobTarget ? (
                  <>
                    <button
                      className="rr-context-chip"
                      onClick={() => {
                        cancelDispatch(session.dispatch!);
                        refresh();
                      }}
                      title="Cancel active Special-Hire dispatch job"
                    >
                      {jobTarget.stage === 'pickup' ? 'Pick up' : 'Drop off'} · {jobTarget.label} ({distM}m · UGX {jobTarget.fareUgx.toLocaleString()}) ✕
                    </button>
                  </>
                ) : (
                  <button
                    className="rr-context-chip"
                    onClick={() => {
                      startNextDispatch(session.dispatch!, player.x, player.z);
                      refresh();
                    }}
                    title="Start an optional Ugandan Special-Hire / Matatu dispatch route around Entebbe"
                  >
                    🚕 Special-Hire Dispatch{session.dispatch.totalEarningsUgx > 0 ? ` · UGX ${session.dispatch.totalEarningsUgx.toLocaleString()}` : ''}
                  </button>
                );
              })()}
              {polo && (eState.key !== 'running' || player.drive.stalled) && (
                <button
                  className="rr-context-chip rr-context-urgent"
                  onClick={() => control('ignition')}
                  title="Start engine (I)"
                >
                  <KeyRound size={15} />
                  {player.drive.stalled ? 'Stalled · Start (I)' : keyAction(player) + ' (I)'}
                </button>
              )}
              {r.weather.sky.weather === 'Rain' && r.weather.wiper === 0 && (
                <button className="rr-context-chip" onClick={cycleWiper} title="Turn on wipers (V)">
                  Wipers Off · Tap V
                </button>
              )}
              {(r.weather.sky.time === 'Dusk' || r.weather.sky.time === 'Night') &&
                r.weather.lamp === 0 && (
                  <button className="rr-context-chip" onClick={cycleLamp} title="Turn on headlights (L)">
                    Lights Off · Tap L
                  </button>
                )}
            </div>
          )}
          {track.city ? <DriveMap player={player} dispatch={session.dispatch} /> : <div className="rr-progress">
            <div style={{ width: Math.max(0, player.d / track.total) * 100 + '%' }} />
          </div>}
          <div className={track.city ? "rr-note rr-street" : "rr-note"}>
            {track.city && session.dispatch?.banner ? (
              session.dispatch.banner
            ) : polo && player.drive.timer > 0 ? (
              player.drive.notice
            ) : polo && eState.key !== 'running' ? (
              eState.key === 'off' ? (
                'Ignition off · I'
              ) : eState.key === 'on' ? (
                'Start engine · I'
              ) : (
                'Starting…'
              )
            ) : !track.city && r.time < 0.7 ? (
              <b>{r.time < 0 ? Math.ceil(-r.time) : 'GO!'}</b>
            ) : polo && player.manual && player.gear === 0 ? (
              'Neutral · Tap + for D1'
            ) : r.reset ? (
              track.city ? 'Back on road' : 'Recovered +5 s'
            ) : r.hit ? (
              faults(player.damage)[0] || 'Impact'
            ) : player.reverse > 0.32 || player.forward < -0.65 ? (
              'Reverse'
            ) : track.city ? streetHint(player) : Math.cos(player.yaw + track.heading(player.d)) < -0.25 ? (
              'Wrong way'
            ) : Math.abs(player.lane) > 6 ? (
              'Loose shoulder'
            ) : left < 40 ? (
              'Finish · ' + Math.ceil(left) + ' m'
            ) : Math.abs(bend) > 0.22 ? (
              (bend > 0 ? 'Right ↗' : '↖ Left') + (Math.abs(bend) > 0.8 ? ' · Brake' : '')
            ) : (
              'Straight'
            )}
          </div>
          {!garage && !r.paused && !finished && player.speed > 10 && (
            <div
              className="rr-speed-fx"
              aria-hidden="true"
              style={
                {
                  '--rr-rush': Math.min(1, Math.max(0, (player.speed - 10) / 26)).toFixed(3),
                } as React.CSSProperties
              }
            />
          )}
          <div className="rr-gears">
            <button className="rr-touch-only" aria-label="Shift down" onClick={() => gear(-1)}>
              −
            </button>
            <button
              aria-label="Toggle transmission"
              onClick={() => {
                if (player.id === poloId) togglePolo(player);
                else player.manual = !player.manual;
                refresh();
              }}
            >
              {polo
                ? player.gear < 0 || player.reverse > 0.32
                  ? 'R'
                  : player.gear === 0
                    ? 'N'
                    : (player.manual ? 'M' : 'D') + gearLabel(player)
                : (player.manual ? 'M ' : 'A ') +
                  (player.reverse > 0.32 || player.forward < -0.65 ? 'R' : player.gear)}
            </button>
            <button className="rr-touch-only" aria-label="Shift up" onClick={() => gear(1)}>
              +
            </button>
          </div>
          {!track.city && !r.paused && !finished && <RallyMinimap race={r} />}
          <footer>
            <div className="rr-touch-only">
              {pedal('ArrowLeft', 'Left', <ArrowLeft />)}
              {pedal('ArrowRight', 'Right', <ArrowRight />)}
            </div>
            {session.view !== 1 && (
              <strong className="rr-speedo">
                {Math.round(player.speed * 3.6)}
                <span>KM/H</span>
              </strong>
            )}
            <div className="rr-touch-only">
              {pedal('Space', 'Handbrake', 'Slide')}
              {pedal(
                'ArrowDown',
                'Brake',
                polo && player.manual
                  ? 'Brake'
                  : player.reverse > 0.32 || player.forward < -0.65
                    ? 'Rev'
                    : 'Brake',
              )}
              {pedal('ArrowUp', 'Throttle', 'Gas')}
            </div>
          </footer>
          {finished && (
            <div className="rr-modal">
              <section>
                <small>RED EARTH / {mode.toUpperCase()}</small>
                <h2>{track.loop ? 'Placed ' + rank + ' of 3' : 'Stage complete'}</h2>
                <strong>
                  {clock(player.finish)}{' '}
                  {(!previous || previous.time > player.finish) && !storageError
                    ? '· Personal best'
                    : ''}
                </strong>
                <p>
                  {[...r.splits, player.finish]
                    .map((t, i) => clock(t - (r.splits[i - 1] || 0)))
                    .join('  /  ')}
                </p>
                <p>
                  {r.penalty}s penalties included {storageError ? '· Save unavailable' : ''}
                </p>
                {player.damage.revision > 0 && (
                  <p>
                    {faults(player.damage).join(' · ')}
                  </p>
                )}
                <button
                  className="rr-primary"
                  disabled={submitState === 'saving' || submitState === 'saved'}
                  onClick={submitOnlineTime}
                >
                  <Trophy size={17} />
                  {submitState === 'saved'
                    ? 'Submitted to Online Leaderboard'
                    : submitState === 'saving'
                      ? 'Submitting…'
                      : submitState === 'error'
                        ? 'Retry Submit Time'
                        : `Submit Time as ${playerName}`}
                </button>
                <div style={{ display: 'flex', gap: '8px', justifyContent: 'center', marginTop: '10px', flexWrap: 'wrap' }}>
                  <button onClick={start}>Restart</button>
                  <button onClick={() => restart(0)}>Garage</button>
                  <Link href="/profile">Leaderboards</Link>
                  <Link href="/">Main Menu</Link>
                </div>
              </section>
            </div>
          )}
        </>
      )}
    </main>
    </GameShell>
  );
}
