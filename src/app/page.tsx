'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  ArrowRight,
  BookOpen,
  Compass,
  Flag,
  Info,
  Play,
  Settings,
  Sparkles,
  Trophy,
  X,
  Zap,
} from 'lucide-react';
import { Button, KeyHint, Panel } from '@/components/ui/primitives';
import { SettingsPanel } from '@/components/shell/SettingsPanel';
import { readDashMetadata, type DashMetadata } from '@/lib/hud/dashMetadata';
import {
  MODE_META,
  useSettingsStore,
  type GameModeRoute,
} from '@/lib/store/useSettingsStore';

const MODE_ORDER: GameModeRoute[] = ['explore', 'run', 'story', 'rally'];

const MODE_ICONS: Record<GameModeRoute, typeof Compass> = {
  explore: Compass,
  run: Zap,
  story: Sparkles,
  rally: Flag,
};

const MODE_ACCENTS: Record<GameModeRoute, string> = {
  explore: 'from-emerald-500/25 to-emerald-950/60 border-emerald-400/30 hover:border-emerald-300',
  run: 'from-amber-500/25 to-emerald-950/60 border-amber-400/30 hover:border-amber-300',
  story: 'from-sky-500/25 to-emerald-950/60 border-sky-400/30 hover:border-sky-300',
  rally: 'from-orange-500/25 to-emerald-950/60 border-orange-400/30 hover:border-orange-300',
};

export default function TitleMenuPage() {
  const router = useRouter();
  const lastMode = useSettingsStore((s) => s.lastMode);

  const [meta, setMeta] = useState<DashMetadata>({
    runnerHighScore: 0,
    rallyBestTimeSec: null,
    rallyBestLabel: null,
    adventureDiscoveries: 0,
  });
  const [selectedIdx, setSelectedIdx] = useState(0);
  const [overlay, setOverlay] = useState<'none' | 'settings' | 'credits'>('none');
  const [parallax, setParallax] = useState({ x: 0, y: 0 });

  // Handle legacy deep-link query params (?mode=runner, ?roam=rainforest)
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get('mode') === 'runner') {
      router.replace('/run');
      return;
    }
    if (params.get('roam')) {
      router.replace(`/explore?roam=${encodeURIComponent(params.get('roam') || 'rainforest')}`);
      return;
    }
    setMeta(readDashMetadata());
  }, [router]);

  // Keyboard navigation across mode cards & overlays
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (
        e.target instanceof HTMLInputElement ||
        e.target instanceof HTMLSelectElement ||
        e.target instanceof HTMLTextAreaElement
      ) {
        return;
      }
      if (overlay !== 'none') {
        if (e.code === 'Escape') {
          e.preventDefault();
          setOverlay('none');
        }
        return;
      }
      if (e.code === 'ArrowRight' || e.code === 'ArrowDown') {
        e.preventDefault();
        setSelectedIdx((i) => (i + 1) % MODE_ORDER.length);
      } else if (e.code === 'ArrowLeft' || e.code === 'ArrowUp') {
        e.preventDefault();
        setSelectedIdx((i) => (i + MODE_ORDER.length - 1) % MODE_ORDER.length);
      } else if (e.code === 'Enter') {
        e.preventDefault();
        router.push(MODE_META[MODE_ORDER[selectedIdx]].href);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [overlay, selectedIdx, router]);

  const continueMode: GameModeRoute = lastMode ?? 'explore';
  const continueMeta = MODE_META[continueMode];

  const getProgressLine = (id: GameModeRoute) => {
    if (id === 'run') {
      return meta.runnerHighScore > 0
        ? `Personal best · ${meta.runnerHighScore.toLocaleString()} pts`
        : 'Global Supabase leaderboard';
    }
    if (id === 'rally') {
      return meta.rallyBestLabel
        ? `Fastest run · ${meta.rallyBestLabel}`
        : '2 courses · 4 cars · online times';
    }
    if (id === 'story') {
      return meta.adventureDiscoveries > 0
        ? `Fieldbook · ${meta.adventureDiscoveries} found`
        : '5 zones · canopy flight finale';
    }
    return 'Real OSM trails · Lake Victoria shore';
  };

  return (
    <main
      className="ebg-scroll-page relative bg-[var(--bg-deep)] text-[var(--text-primary)]"
      onPointerMove={(e) => {
        const nx = (e.clientX / window.innerWidth - 0.5) * 14;
        const ny = (e.clientY / window.innerHeight - 0.5) * 10;
        setParallax({ x: -nx, y: -ny });
      }}
    >
      {/* Lightweight Satellite Backdrop with Gentle Parallax */}
      <div className="pointer-events-none fixed inset-0 overflow-hidden">
        <div
          className="absolute -inset-8 bg-cover bg-center opacity-35 transition-transform duration-300 ease-out"
          style={{
            backgroundImage: "url('/textures/entebbe-satellite.jpg')",
            transform: `translate3d(${parallax.x}px, ${parallax.y}px, 0) scale(1.06)`,
          }}
        />
        <div className="absolute inset-0 bg-gradient-to-b from-[#05100ae0] via-[#06150dc2] to-[#040c08f8]" />
        <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_top_right,rgba(255,186,64,0.16),transparent_55%)]" />
      </div>

      {/* Main Content Shell */}
      <div className="relative z-10 mx-auto flex min-h-screen w-full max-w-5xl flex-col justify-between px-5 py-8 sm:px-8 sm:py-10">
        {/* Top Bar: Coordinates & Quick Secondary Actions */}
        <header className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <span className="inline-flex h-2.5 w-2.5 rounded-full bg-emerald-400 shadow-[0_0_12px_#34d399]" />
            <span className="text-xs font-semibold uppercase tracking-[0.22em] text-emerald-200/85">
              0.0631° N · 32.4777° E · Est. 1898
            </span>
          </div>

          <nav aria-label="Menu utilities" className="flex flex-wrap items-center gap-2">
            <Link
              href="/profile"
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-panel)] px-3 py-1.5 text-xs font-semibold text-[var(--text-primary)] transition hover:border-[#ffba40]"
            >
              <Trophy className="h-3.5 w-3.5 text-[#ffba40]" />
              Profile &amp; Leaderboards
            </Link>
            <Link
              href="/guide"
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-panel)] px-3 py-1.5 text-xs font-semibold text-[var(--text-primary)] transition hover:border-emerald-300"
            >
              <BookOpen className="h-3.5 w-3.5 text-emerald-300" />
              Field Guide
            </Link>
            <Button variant="secondary" size="sm" onClick={() => setOverlay('settings')}>
              <Settings className="h-3.5 w-3.5 text-[#ffba40]" />
              Settings
            </Button>
            <Button variant="ghost" size="sm" onClick={() => setOverlay('credits')}>
              <Info className="h-3.5 w-3.5" />
              Credits
            </Button>
          </nav>
        </header>

        {/* Center Hero + Play Grid */}
        <section className="my-8 space-y-7 sm:my-10">
          <div className="max-w-2xl space-y-3">
            <p className="text-xs font-bold uppercase tracking-[0.26em] text-[#ffba40]">
              Entebbe National Botanical Gardens · Uganda
            </p>
            <h1 className="text-4xl font-black tracking-tight text-white sm:text-6xl">
              Entebbe <span className="text-[#ffba40]">3D</span>
            </h1>
            <p className="text-sm leading-relaxed text-[var(--text-secondary)] sm:text-base">
              Walk mapped Lake Victoria trails, race red-earth rally stages, sprint the Tarzan
              rainforest, or follow the colobus canopy story.
            </p>

            <div className="flex flex-wrap items-center gap-3 pt-2">
              <Link
                href={continueMeta.href}
                className="inline-flex min-h-[50px] items-center gap-2.5 rounded-2xl border border-amber-300/70 bg-[#ffba40] px-6 py-3 text-base font-extrabold text-[#08150f] shadow-xl shadow-amber-950/40 transition hover:bg-[#ffc864]"
              >
                <Play className="h-5 w-5 fill-current" />
                {lastMode ? `Continue · ${continueMeta.title}` : 'Start Exploring'}
                <ArrowRight className="h-4 w-4" />
              </Link>
            </div>
          </div>

          {/* 4-Mode Play Grid */}
          <div>
            <div className="mb-3 flex items-center justify-between">
              <h2 className="text-xs font-bold uppercase tracking-[0.2em] text-emerald-200/75">
                Choose a Mode
              </h2>
              <span className="hidden items-center gap-1.5 text-[11px] text-[var(--text-muted)] sm:inline-flex">
                <KeyHint>←</KeyHint>
                <KeyHint>→</KeyHint>
                <KeyHint>Enter</KeyHint>
              </span>
            </div>

            <div className="grid gap-3.5 sm:grid-cols-2">
              {MODE_ORDER.map((id, idx) => {
                const Icon = MODE_ICONS[id];
                const item = MODE_META[id];
                const focused = selectedIdx === idx;
                return (
                  <Link
                    key={id}
                    href={item.href}
                    onMouseEnter={() => setSelectedIdx(idx)}
                    onFocus={() => setSelectedIdx(idx)}
                    className={`group relative flex flex-col justify-between rounded-2xl border bg-gradient-to-br p-5 backdrop-blur-md transition ${MODE_ACCENTS[id]} ${
                      focused ? 'ring-2 ring-[#ffba40]/80' : ''
                    }`}
                  >
                    <div>
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex h-11 w-11 items-center justify-center rounded-xl border border-white/15 bg-black/30 text-white">
                          <Icon className="h-5 w-5 text-[#ffba40]" />
                        </div>
                        <span className="rounded-full border border-white/15 bg-black/35 px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-wider text-emerald-100">
                          {item.badge}
                        </span>
                      </div>
                      <h3 className="mt-4 text-lg font-extrabold tracking-tight text-white">
                        {item.title}
                      </h3>
                      <p className="mt-1 text-xs leading-relaxed text-[var(--text-secondary)]">
                        {item.subtitle}
                      </p>
                    </div>

                    <div className="mt-4 flex items-center justify-between border-t border-white/10 pt-3 text-xs font-semibold text-amber-200">
                      <span>{getProgressLine(id)}</span>
                      <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-1" />
                    </div>
                  </Link>
                );
              })}
            </div>
          </div>
        </section>

        {/* Footer */}
        <footer className="flex flex-wrap items-center justify-between gap-2 border-t border-white/10 pt-4 text-xs text-[var(--text-muted)]">
          <span>Mapped to OpenStreetMap GIS &amp; Lake Victoria shoreline · Entebbe, Uganda</span>
          <span>Press Esc in any mode to pause or switch</span>
        </footer>
      </div>

      {/* Settings Overlay */}
      {overlay === 'settings' && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-md"
          role="dialog"
          aria-modal="true"
          aria-label="Game Settings"
          onClick={() => setOverlay('none')}
        >
          <Panel
            className="max-h-[88vh] w-full max-w-lg overflow-y-auto p-5 sm:p-6"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-4 flex items-center justify-between border-b border-[var(--border-subtle)] pb-3">
              <div>
                <p className="text-[11px] font-bold uppercase tracking-[0.2em] text-[#ffba40]">
                  Preferences
                </p>
                <h2 className="text-xl font-extrabold text-white">Settings</h2>
              </div>
              <button
                type="button"
                aria-label="Close settings"
                onClick={() => setOverlay('none')}
                className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-xl border border-[var(--border-subtle)] bg-white/5 text-[var(--text-secondary)] hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <SettingsPanel />
          </Panel>
        </div>
      )}

      {/* Credits Overlay */}
      {overlay === 'credits' && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-md"
          role="dialog"
          aria-modal="true"
          aria-label="Credits"
          onClick={() => setOverlay('none')}
        >
          <Panel
            className="w-full max-w-md p-6"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-[var(--border-subtle)] pb-3">
              <h2 className="text-xl font-extrabold text-white">Credits &amp; Data</h2>
              <button
                type="button"
                aria-label="Close credits"
                onClick={() => setOverlay('none')}
                className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-xl border border-[var(--border-subtle)] bg-white/5 text-[var(--text-secondary)] hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="mt-4 space-y-2.5 text-sm text-[var(--text-secondary)]">
              <p>
                <strong className="text-white">Entebbe Botanical Gardens 3D</strong> is built with
                Next.js, React Three Fiber, Three.js, Zustand, and Supabase.
              </p>
              <p className="text-xs text-[var(--text-muted)]">
                Trail topology and Lake Victoria shoreline derived from OpenStreetMap GIS data;
                aerial mosaic sourced from Esri World Imagery; photographic equatorial sky
                panoramas from Poly Haven (CC0). Dedicated to Uganda&apos;s living botanical
                heritage since 1898.
              </p>
            </div>
          </Panel>
        </div>
      )}
    </main>
  );
}
