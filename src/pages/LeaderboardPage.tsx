import { useEffect, useState } from 'react';
import { useAuth } from '@/hooks/use-auth';
import { supabase } from '@/lib/supabase';
import { Trophy, Medal, Crown, Flame, Swords, Activity, Target, Users, Search, Filter } from 'lucide-react';
import { cn } from '@/lib/utils';
import type { Profile } from '@/lib/types';

interface LeaderboardEntry {
  id: string;
  rank: number;
  username: string;
  total_reps: number;
  total_workouts: number;
  best_form_score: number;
  damage: number;
  current_streak: number;
  isCurrentUser?: boolean;
}

const DEFAULT_LEADERBOARD_DATA: LeaderboardEntry[] = [
  { id: 'bot-1', rank: 1, username: 'TitanSlayer99', total_reps: 840, total_workouts: 28, best_form_score: 98, damage: 11420, current_streak: 14 },
  { id: 'bot-2', rank: 2, username: 'CyberFlex', total_reps: 710, total_workouts: 24, best_form_score: 96, damage: 9540, current_streak: 11 },
  { id: 'bot-3', rank: 3, username: 'IronValkyrie', total_reps: 620, total_workouts: 21, best_form_score: 95, damage: 8320, current_streak: 9 },
  { id: 'bot-4', rank: 4, username: 'NeonStriker', total_reps: 540, total_workouts: 18, best_form_score: 93, damage: 7100, current_streak: 7 },
  { id: 'bot-5', rank: 5, username: 'ApexPush', total_reps: 490, total_workouts: 16, best_form_score: 91, damage: 6450, current_streak: 6 },
  { id: 'bot-6', rank: 6, username: 'ShadowRep', total_reps: 410, total_workouts: 14, best_form_score: 89, damage: 5200, current_streak: 5 },
  { id: 'bot-7', rank: 7, username: 'VortexFit', total_reps: 360, total_workouts: 12, best_form_score: 88, damage: 4700, current_streak: 4 },
  { id: 'bot-8', rank: 8, username: 'GlitchCrusher', total_reps: 310, total_workouts: 10, best_form_score: 86, damage: 3900, current_streak: 3 },
];

export default function LeaderboardPage() {
  const { user, profile } = useAuth();
  const [timeframe, setTimeframe] = useState<'all' | 'monthly' | 'weekly' | 'daily'>('all');
  const [metric, setMetric] = useState<'damage' | 'reps' | 'form'>('damage');
  const [search, setSearch] = useState('');
  const [players, setPlayers] = useState<LeaderboardEntry[]>(DEFAULT_LEADERBOARD_DATA);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function loadLeaderboard() {
      try {
        const { data: dbProfiles } = await supabase
          .from('profiles')
          .select('*')
          .order('total_reps', { ascending: false })
          .limit(20);

        if (dbProfiles && dbProfiles.length > 0) {
          // Merge db profiles with defaults
          const merged: LeaderboardEntry[] = dbProfiles.map((p: any, idx: number) => ({
            id: p.id,
            rank: idx + 1,
            username: p.username || 'Warrior',
            total_reps: p.total_reps || 0,
            total_workouts: p.total_workouts || 0,
            best_form_score: p.best_form_score || 0,
            damage: (p.total_reps || 0) * 14 + (p.total_workouts || 0) * 50,
            current_streak: p.current_streak || 1,
            isCurrentUser: user?.id === p.id,
          }));

          // Ensure current user is in list if logged in
          if (profile && !merged.some((m) => m.id === profile.id)) {
            merged.push({
              id: profile.id,
              rank: merged.length + 1,
              username: profile.username || 'Player',
              total_reps: profile.total_reps || 0,
              total_workouts: profile.total_workouts || 0,
              best_form_score: profile.best_form_score || 0,
              damage: (profile.total_reps || 0) * 14,
              current_streak: profile.current_streak || 1,
              isCurrentUser: true,
            });
          }

          // Fill with default bots if fewer than 8
          if (merged.length < 8) {
            DEFAULT_LEADERBOARD_DATA.forEach((bot) => {
              if (!merged.some((m) => m.username === bot.username)) {
                merged.push(bot);
              }
            });
          }

          setPlayers(merged);
        } else if (profile) {
          // If DB returned nothing, add current profile to mock list
          const list = [
            ...DEFAULT_LEADERBOARD_DATA,
            {
              id: profile.id,
              rank: DEFAULT_LEADERBOARD_DATA.length + 1,
              username: profile.username || 'Player',
              total_reps: profile.total_reps || 0,
              total_workouts: profile.total_workouts || 0,
              best_form_score: profile.best_form_score || 0,
              damage: (profile.total_reps || 0) * 14,
              current_streak: profile.current_streak || 1,
              isCurrentUser: true,
            },
          ];
          setPlayers(list);
        }
      } catch (err) {
        console.error('Failed to load leaderboard:', err);
      } finally {
        setLoading(false);
      }
    }

    loadLeaderboard();
  }, [user?.id, profile]);

  // Sort and filter based on metric & search
  const sortedPlayers = [...players]
    .filter((p) => p.username.toLowerCase().includes(search.toLowerCase()))
    .sort((a, b) => {
      if (metric === 'damage') return b.damage - a.damage;
      if (metric === 'reps') return b.total_reps - a.total_reps;
      if (metric === 'form') return b.best_form_score - a.best_form_score;
      return 0;
    })
    .map((p, index) => ({
      ...p,
      rank: index + 1,
      isCurrentUser: p.isCurrentUser || p.id === user?.id,
    }));

  const top3 = sortedPlayers.slice(0, 3);
  const remaining = sortedPlayers.slice(3);
  const currentUserEntry = sortedPlayers.find((p) => p.isCurrentUser);

  return (
    <div className="min-h-screen bg-background text-foreground py-8 px-4 lg:px-6">
      <div className="mx-auto max-w-6xl">
        {/* Header */}
        <div className="text-center mb-10">
          <div className="inline-flex items-center gap-2 rounded-full border border-primary/30 bg-primary/10 px-4 py-1.5 mb-3">
            <Trophy className="h-4 w-4 text-primary" />
            <span className="text-xs font-mono font-bold uppercase text-primary tracking-wider">
              GLOBAL EXERCISE LEADERBOARD
            </span>
          </div>
          <h1 className="font-display text-4xl md:text-5xl font-black tracking-tight">
            HALL OF <span className="text-primary text-glow-primary">WARRIORS</span>
          </h1>
          <p className="text-sm md:text-base text-muted-foreground mt-2 max-w-xl mx-auto">
            Ranked by AI-verified exercise form quality, Boss damage inflicted, and repetition volume.
          </p>
        </div>

        {/* Controls: Timeframe, Metric, Search */}
        <div className="flex flex-col md:flex-row items-center justify-between gap-4 mb-8 bg-card/60 backdrop-blur-md p-4 rounded-2xl border border-border">
          {/* Timeframe tabs */}
          <div className="flex items-center rounded-xl bg-secondary/50 p-1 border border-border w-full md:w-auto overflow-x-auto">
            {(['all', 'monthly', 'weekly', 'daily'] as const).map((t) => (
              <button
                key={t}
                onClick={() => setTimeframe(t)}
                className={cn(
                  'rounded-lg px-3.5 py-1.5 text-xs font-bold uppercase tracking-wider transition-all whitespace-nowrap',
                  timeframe === t
                    ? 'bg-primary text-primary-foreground shadow-sm'
                    : 'text-muted-foreground hover:text-foreground'
                )}
              >
                {t}
              </button>
            ))}
          </div>

          {/* Metric selector */}
          <div className="flex items-center rounded-xl bg-secondary/50 p-1 border border-border w-full md:w-auto">
            <button
              onClick={() => setMetric('damage')}
              className={cn(
                'flex-1 md:flex-none flex items-center justify-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-bold transition-all',
                metric === 'damage' ? 'bg-accent text-accent-foreground' : 'text-muted-foreground hover:text-foreground'
              )}
            >
              <Swords className="h-3.5 w-3.5" />
              Boss Damage
            </button>
            <button
              onClick={() => setMetric('reps')}
              className={cn(
                'flex-1 md:flex-none flex items-center justify-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-bold transition-all',
                metric === 'reps' ? 'bg-primary text-primary-foreground' : 'text-muted-foreground hover:text-foreground'
              )}
            >
              <Activity className="h-3.5 w-3.5" />
              Total Reps
            </button>
            <button
              onClick={() => setMetric('form')}
              className={cn(
                'flex-1 md:flex-none flex items-center justify-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-bold transition-all',
                metric === 'form' ? 'bg-emerald-500 text-black' : 'text-muted-foreground hover:text-foreground'
              )}
            >
              <Target className="h-3.5 w-3.5" />
              Form Quality
            </button>
          </div>

          {/* Search box */}
          <div className="relative w-full md:w-64">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search warrior..."
              className="w-full rounded-xl border border-input bg-background pl-9 pr-3 py-1.5 text-xs text-foreground placeholder:text-muted-foreground focus:border-primary focus:outline-none"
            />
          </div>
        </div>

        {/* Top 3 Podium Cards */}
        {top3.length >= 3 && (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-8 items-end">
            {/* #2 Silver (Left) */}
            <div className="order-2 md:order-1 rounded-2xl border border-border/80 bg-gradient-to-t from-card to-card/50 p-6 text-center relative overflow-hidden">
              <div className="inline-flex h-12 w-12 items-center justify-center rounded-full bg-slate-300/20 text-slate-300 border border-slate-300/30 text-xl font-bold mb-3">
                🥈
              </div>
              <div className="text-xs font-mono text-muted-foreground uppercase font-bold">Rank #2</div>
              <h3 className="font-display text-xl font-bold mt-1 text-foreground">{top3[1].username}</h3>
              <div className="mt-3 font-display text-3xl font-black text-slate-200">
                {metric === 'damage' && `${top3[1].damage.toLocaleString()} DMG`}
                {metric === 'reps' && `${top3[1].total_reps} REPS`}
                {metric === 'form' && `${top3[1].best_form_score}% FORM`}
              </div>
              <div className="text-xs text-muted-foreground mt-2 font-mono flex items-center justify-center gap-2">
                <span>{top3[1].total_reps} Reps</span>
                <span>•</span>
                <span>{top3[1].best_form_score}% Form</span>
              </div>
            </div>

            {/* #1 Gold (Center, elevated) */}
            <div className="order-1 md:order-2 rounded-2xl border border-primary/40 bg-gradient-to-t from-primary/10 via-card to-primary/5 p-8 text-center relative overflow-hidden shadow-2xl md:-translate-y-4">
              <div className="absolute top-0 left-1/2 -translate-x-1/2 h-20 w-32 bg-primary/20 blur-2xl pointer-events-none" />
              <div className="inline-flex h-16 w-16 items-center justify-center rounded-2xl bg-primary/20 text-primary border border-primary/40 text-3xl font-bold mb-3 shadow-[0_0_20px_hsl(var(--primary)/0.3)]">
                👑
              </div>
              <div className="text-xs font-mono text-primary uppercase font-bold">CHAMPION • RANK #1</div>
              <h3 className="font-display text-2xl font-black mt-1 text-foreground">{top3[0].username}</h3>
              <div className="mt-3 font-display text-4xl font-black text-primary text-glow-primary">
                {metric === 'damage' && `${top3[0].damage.toLocaleString()} DMG`}
                {metric === 'reps' && `${top3[0].total_reps} REPS`}
                {metric === 'form' && `${top3[0].best_form_score}% FORM`}
              </div>
              <div className="text-xs text-muted-foreground mt-2 font-mono flex items-center justify-center gap-2">
                <span className="text-foreground font-semibold">{top3[0].total_reps} Reps</span>
                <span>•</span>
                <span className="text-primary font-semibold">{top3[0].best_form_score}% Form</span>
                <span>•</span>
                <span className="flex items-center gap-0.5 text-warning font-semibold">
                  <Flame className="h-3 w-3" /> {top3[0].current_streak}d
                </span>
              </div>
            </div>

            {/* #3 Bronze (Right) */}
            <div className="order-3 md:order-3 rounded-2xl border border-border/80 bg-gradient-to-t from-card to-card/50 p-6 text-center relative overflow-hidden">
              <div className="inline-flex h-12 w-12 items-center justify-center rounded-full bg-amber-600/20 text-amber-500 border border-amber-600/30 text-xl font-bold mb-3">
                🥉
              </div>
              <div className="text-xs font-mono text-muted-foreground uppercase font-bold">Rank #3</div>
              <h3 className="font-display text-xl font-bold mt-1 text-foreground">{top3[2].username}</h3>
              <div className="mt-3 font-display text-3xl font-black text-amber-400">
                {metric === 'damage' && `${top3[2].damage.toLocaleString()} DMG`}
                {metric === 'reps' && `${top3[2].total_reps} REPS`}
                {metric === 'form' && `${top3[2].best_form_score}% FORM`}
              </div>
              <div className="text-xs text-muted-foreground mt-2 font-mono flex items-center justify-center gap-2">
                <span>{top3[2].total_reps} Reps</span>
                <span>•</span>
                <span>{top3[2].best_form_score}% Form</span>
              </div>
            </div>
          </div>
        )}

        {/* Current User Fixed Position Bar (if outside top 3) */}
        {currentUserEntry && (
          <div className="mb-6 rounded-2xl border border-primary/50 bg-primary/10 p-4 flex items-center justify-between shadow-lg">
            <div className="flex items-center gap-4">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-primary text-primary-foreground font-display font-black text-lg">
                #{currentUserEntry.rank}
              </div>
              <div>
                <div className="text-xs font-mono text-primary font-bold">YOUR CURRENT STANDING</div>
                <div className="font-display text-lg font-bold text-foreground flex items-center gap-2">
                  {currentUserEntry.username}
                  <span className="text-xs rounded-full bg-primary/20 px-2 py-0.5 text-primary border border-primary/30">You</span>
                </div>
              </div>
            </div>

            <div className="flex items-center gap-6 font-mono text-xs">
              <div className="text-right hidden sm:block">
                <div className="text-muted-foreground">Total Reps</div>
                <div className="font-bold text-foreground text-sm">{currentUserEntry.total_reps}</div>
              </div>
              <div className="text-right hidden sm:block">
                <div className="text-muted-foreground">Best Form</div>
                <div className="font-bold text-primary text-sm">{currentUserEntry.best_form_score}%</div>
              </div>
              <div className="text-right">
                <div className="text-muted-foreground">Boss Damage</div>
                <div className="font-display font-black text-accent text-base sm:text-lg">
                  {currentUserEntry.damage.toLocaleString()} DMG
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Complete Table of Rankings */}
        <div className="rounded-2xl border border-border bg-card/60 backdrop-blur-md overflow-hidden shadow-xl">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-secondary/40 text-[11px] font-mono uppercase text-muted-foreground border-b border-border">
                <tr>
                  <th className="py-3 px-4 w-16 text-center">Rank</th>
                  <th className="py-3 px-4">Warrior</th>
                  <th className="py-3 px-4 text-right">Boss Damage</th>
                  <th className="py-3 px-4 text-right">Total Reps</th>
                  <th className="py-3 px-4 text-right">Best Form</th>
                  <th className="py-3 px-4 text-right hidden sm:table-cell">Streak</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/40 font-mono">
                {sortedPlayers.map((player) => (
                  <tr
                    key={player.id}
                    className={cn(
                      'transition-colors hover:bg-secondary/40',
                      player.isCurrentUser && 'bg-primary/5 font-semibold'
                    )}
                  >
                    <td className="py-3 px-4 text-center">
                      {player.rank === 1 ? (
                        <span className="text-lg">🥇</span>
                      ) : player.rank === 2 ? (
                        <span className="text-lg">🥈</span>
                      ) : player.rank === 3 ? (
                        <span className="text-lg">🥉</span>
                      ) : (
                        <span className="text-xs text-muted-foreground font-bold">#{player.rank}</span>
                      )}
                    </td>

                    <td className="py-3 px-4 font-sans font-medium">
                      <div className="flex items-center gap-2.5">
                        <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-secondary border border-border text-xs font-bold text-foreground">
                          {player.username.charAt(0).toUpperCase()}
                        </div>
                        <div>
                          <div className="flex items-center gap-2">
                            <span>{player.username}</span>
                            {player.isCurrentUser && (
                              <span className="rounded bg-primary/20 px-1.5 py-0.2 text-[10px] text-primary border border-primary/30">
                                You
                              </span>
                            )}
                          </div>
                          <div className="text-[10px] text-muted-foreground font-mono">
                            {player.total_workouts} sessions
                          </div>
                        </div>
                      </div>
                    </td>

                    <td className="py-3 px-4 text-right font-display text-base font-bold text-accent">
                      {player.damage.toLocaleString()}
                    </td>

                    <td className="py-3 px-4 text-right text-foreground font-semibold">
                      {player.total_reps}
                    </td>

                    <td className="py-3 px-4 text-right">
                      <span
                        className={cn(
                          'rounded-md px-2 py-0.5 text-xs font-bold',
                          player.best_form_score >= 90
                            ? 'bg-primary/15 text-primary'
                            : player.best_form_score >= 75
                            ? 'bg-accent/15 text-accent'
                            : 'bg-warning/15 text-warning'
                        )}
                      >
                        {player.best_form_score}%
                      </span>
                    </td>

                    <td className="py-3 px-4 text-right text-xs text-muted-foreground hidden sm:table-cell">
                      <span className="inline-flex items-center gap-1 text-warning">
                        <Flame className="h-3.5 w-3.5" />
                        {player.current_streak}d
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
}
