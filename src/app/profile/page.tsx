'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import {
  ArrowLeft,
  Check,
  Flag,
  RefreshCw,
  Sparkles,
  Trophy,
  User,
  Zap,
} from 'lucide-react';
import { Button, Card, Panel, Tabs } from '@/components/ui/primitives';
import { formatRallyClock, readDashMetadata, type DashMetadata } from '@/lib/hud/dashMetadata';
import type { LeaderboardEntry } from '@/lib/leaderboard/types';
import type { RallyTimeEntry } from '@/lib/leaderboard/rallyTypes';
import { useGardenStore } from '@/lib/store/useGardenStore';
import { MODE_META, useSettingsStore } from '@/lib/store/useSettingsStore';

type BoardTab = 'runner' | 'rally_circuit' | 'rally_stage';

export default function ProfilePage() {
  const playerName = useGardenStore((s) => s.playerName);
  const setPlayerName = useGardenStore((s) => s.setPlayerName);
  const rankTitle = useGardenStore((s) => s.rankTitle);
  const lastMode = useSettingsStore((s) => s.lastMode);

  const [draftName, setDraftName] = useState(playerName);
  const [savedNotice, setSavedNotice] = useState(false);
  const [meta, setMeta] = useState<DashMetadata>({
    runnerHighScore: 0,
    rallyBestTimeSec: null,
    rallyBestLabel: null,
    adventureDiscoveries: 0,
  });

  const [tab, setTab] = useState<BoardTab>('runner');
  const [runnerBoard, setRunnerBoard] = useState<LeaderboardEntry[]>([]);
  const [circuitBoard, setCircuitBoard] = useState<RallyTimeEntry[]>([]);
  const [stageBoard, setStageBoard] = useState<RallyTimeEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setDraftName(playerName);
  }, [playerName]);

  const loadLeaderboards = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [runRes, cirRes, stgRes] = await Promise.all([
        fetch('/api/leaderboard', { cache: 'no-store' }),
        fetch('/api/rally-leaderboard?course=Circuit', { cache: 'no-store' }),
        fetch('/api/rally-leaderboard?course=Stage', { cache: 'no-store' }),
      ]);

      if (runRes.ok) {
        const d = (await runRes.json()) as { entries?: LeaderboardEntry[] };
        setRunnerBoard(d.entries ?? []);
      }
      if (cirRes.ok) {
        const d = (await cirRes.json()) as { entries?: RallyTimeEntry[] };
        setCircuitBoard(d.entries ?? []);
      }
      if (stgRes.ok) {
        const d = (await stgRes.json()) as { entries?: RallyTimeEntry[] };
        setStageBoard(d.entries ?? []);
      }
      const failed = [!runRes.ok && 'Trail Runner', !cirRes.ok && 'Circuit', !stgRes.ok && 'Stage'].filter(Boolean);
      if (failed.length) {
        setError('Unavailable leaderboards: ' + failed.join(', '));
      }
    } catch {
      setError('Could not reach the leaderboard service.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    setMeta(readDashMetadata());
    void loadLeaderboards();
  }, [loadLeaderboards]);

  const saveName = (e: React.FormEvent) => {
    e.preventDefault();
    setPlayerName(draftName);
    setSavedNotice(true);
    window.setTimeout(() => setSavedNotice(false), 1800);
  };

  return (
    <main className="ebg-scroll-page bg-[var(--bg-deep)] text-[var(--text-primary)]">
      <div className="mx-auto max-w-4xl space-y-6 px-5 py-8 sm:px-8">
        {/* Header */}
        <header className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border-subtle)] pb-4">
          <div className="flex items-center gap-3">
            <Link
              href="/"
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-white/5 px-3 py-1.5 text-xs font-semibold text-white transition hover:border-[#ffba40]"
            >
              <ArrowLeft className="h-4 w-4" />
              Main Menu
            </Link>
            <div>
              <p className="text-[10px] font-bold uppercase tracking-[0.22em] text-[#ffba40]">
                Entebbe Botanical Gardens 3D
              </p>
              <h1 className="text-2xl font-extrabold tracking-tight text-white">
                Profile &amp; Leaderboards
              </h1>
            </div>
          </div>

          {lastMode && (
            <Link
              href={MODE_META[lastMode].href}
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-amber-300/60 bg-[#ffba40] px-3.5 py-1.5 text-xs font-extrabold text-[#08150f] transition hover:bg-[#ffc864]"
            >
              Resume {MODE_META[lastMode].title}
            </Link>
          )}
        </header>

        {/* Player Profile & Personal Stats */}
        <section className="grid gap-4 md:grid-cols-3">
          <Panel className="p-4 md:col-span-1">
            <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-emerald-300">
              <User className="h-4 w-4" />
              Player Identity
            </div>
            <form onSubmit={saveName} className="mt-3 space-y-2.5">
              <label className="block text-xs text-[var(--text-muted)]">
                Display Name (used in Multiplayer &amp; Leaderboards)
                <input
                  type="text"
                  maxLength={20}
                  value={draftName}
                  onChange={(e) => setDraftName(e.target.value)}
                  className="mt-1.5 w-full rounded-xl border border-[var(--border-subtle)] bg-black/35 px-3 py-2 text-sm font-semibold text-white outline-none focus:border-[#ffba40]"
                />
              </label>
              <Button variant="primary" size="sm" type="submit" fullWidth>
                {savedNotice ? (
                  <>
                    <Check className="h-3.5 w-3.5" /> Saved
                  </>
                ) : (
                  'Save Name'
                )}
              </Button>
            </form>
            <p className="mt-3 text-xs text-[var(--text-muted)]">
              Ranger Rank: <strong className="text-emerald-200">{rankTitle}</strong>
            </p>
          </Panel>

          <div className="grid gap-3 sm:grid-cols-3 md:col-span-2">
            <Card className="flex flex-col justify-between">
              <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-amber-300">
                <Zap className="h-4 w-4" />
                Trail Runner
              </div>
              <div className="mt-3">
                <div className="font-mono text-2xl font-black text-white">
                  {meta.runnerHighScore > 0 ? meta.runnerHighScore.toLocaleString() : '—'}
                </div>
                <p className="text-xs text-[var(--text-muted)]">Personal high score</p>
              </div>
              <Link href="/run" className="mt-3 text-xs font-semibold text-[#ffba40] hover:underline">
                Play Trail Runner →
              </Link>
            </Card>

            <Card className="flex flex-col justify-between">
              <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-orange-300">
                <Flag className="h-4 w-4" />
                Red Earth Rally
              </div>
              <div className="mt-3">
                <div className="font-mono text-2xl font-black text-white">
                  {meta.rallyBestLabel ?? '—'}
                </div>
                <p className="text-xs text-[var(--text-muted)]">Fastest local time</p>
              </div>
              <Link href="/rally" className="mt-3 text-xs font-semibold text-[#ffba40] hover:underline">
                Drive Red Earth Rally →
              </Link>
            </Card>

            <Card className="flex flex-col justify-between">
              <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-sky-300">
                <Sparkles className="h-4 w-4" />
                The White Flash
              </div>
              <div className="mt-3">
                <div className="font-mono text-2xl font-black text-white">
                  {meta.adventureDiscoveries}
                </div>
                <p className="text-xs text-[var(--text-muted)]">Fieldbook discoveries</p>
              </div>
              <Link href="/story" className="mt-3 text-xs font-semibold text-sky-300 hover:underline">
                Continue Story →
              </Link>
            </Card>
          </div>
        </section>

        {/* Online Supabase Leaderboards */}
        <Panel className="p-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <Trophy className="h-5 w-5 text-[#ffba40]" />
              <h2 className="text-lg font-extrabold text-white">Online Leaderboards</h2>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <Tabs<BoardTab>
                value={tab}
                onChange={setTab}
                items={[
                  { id: 'runner', label: 'Trail Runner' },
                  { id: 'rally_circuit', label: 'Rally · Circuit' },
                  { id: 'rally_stage', label: 'Rally · Time Trial' },
                ]}
              />
              <Button variant="ghost" size="sm" onClick={() => void loadLeaderboards()}>
                <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
              </Button>
            </div>
          </div>

          {error && (
            <p className="mt-4 rounded-xl border border-rose-400/30 bg-rose-500/10 p-3 text-xs text-rose-100">
              {error}
            </p>
          )}

          {loading ? (
            <p className="mt-6 text-center text-sm text-[var(--text-muted)]">
              Loading rankings…
            </p>
          ) : tab === 'runner' ? (
            runnerBoard.length === 0 ? (
              <p className="mt-6 text-center text-sm text-[var(--text-muted)]">
                No Trail Runner scores submitted yet. Complete a run in{' '}
                <Link href="/run" className="font-semibold text-[#ffba40] underline">
                  Trail Runner
                </Link>{' '}
                to claim #1!
              </p>
            ) : (
              <div className="mt-4 overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="border-b border-[var(--border-subtle)] text-[11px] uppercase tracking-wider text-[var(--text-muted)]">
                    <tr>
                      <th className="py-2 pr-3">#</th>
                      <th className="py-2 pr-3">Ranger</th>
                      <th className="py-2 pr-3 text-right">Score</th>
                      <th className="py-2 pr-3 text-right">Distance</th>
                      <th className="py-2 pr-3 text-right">Seeds</th>
                      <th className="py-2">Zone</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/5">
                    {runnerBoard.map((row, idx) => (
                      <tr key={row.id}>
                        <td className="py-2.5 pr-3 font-mono text-xs font-bold text-[#ffba40]">
                          {idx + 1}
                        </td>
                        <td className="py-2.5 pr-3 font-semibold text-white">{row.name}</td>
                        <td className="py-2.5 pr-3 text-right font-mono font-bold text-amber-200">
                          {row.score.toLocaleString()}
                        </td>
                        <td className="py-2.5 pr-3 text-right font-mono text-xs text-[var(--text-secondary)]">
                          {row.distanceMeters} m
                        </td>
                        <td className="py-2.5 pr-3 text-right font-mono text-xs text-emerald-300">
                          {row.seedsCollected}
                        </td>
                        <td className="py-2.5 text-xs text-[var(--text-muted)]">{row.zone}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )
          ) : (
            (() => {
              const rows = tab === 'rally_circuit' ? circuitBoard : stageBoard;
              if (rows.length === 0) {
                return (
                  <p className="mt-6 text-center text-sm text-[var(--text-muted)]">
                    No {tab === 'rally_circuit' ? 'Circuit' : 'Time Trial'} times submitted yet.
                    Finish a run in{' '}
                    <Link href="/rally" className="font-semibold text-[#ffba40] underline">
                      Red Earth Rally
                    </Link>{' '}
                    and submit your time!
                  </p>
                );
              }
              return (
                <div className="mt-4 overflow-x-auto">
                  <table className="w-full text-left text-sm">
                    <thead className="border-b border-[var(--border-subtle)] text-[11px] uppercase tracking-wider text-[var(--text-muted)]">
                      <tr>
                        <th className="py-2 pr-3">#</th>
                        <th className="py-2 pr-3">Driver</th>
                        <th className="py-2 pr-3 text-right">Time</th>
                        <th className="py-2 pr-3">Car</th>
                        <th className="py-2">Conditions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-white/5">
                      {rows.map((row, idx) => (
                        <tr key={row.id}>
                          <td className="py-2.5 pr-3 font-mono text-xs font-bold text-[#ffba40]">
                            {idx + 1}
                          </td>
                          <td className="py-2.5 pr-3 font-semibold text-white">{row.name}</td>
                          <td className="py-2.5 pr-3 text-right font-mono font-bold text-amber-200">
                            {formatRallyClock(row.timeSeconds)}
                          </td>
                          <td className="py-2.5 pr-3 text-xs text-[var(--text-secondary)]">
                            {row.car}
                          </td>
                          <td className="py-2.5 text-xs text-[var(--text-muted)]">
                            {row.conditions}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              );
            })()
          )}
        </Panel>
      </div>
    </main>
  );
}
