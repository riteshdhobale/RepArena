import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '@/hooks/use-auth';
import { supabase } from '@/lib/supabase';
import { Dumbbell, Swords, Trophy, Flame, Activity, Zap, Target, TrendingUp, ArrowRight, Calendar, FlaskConical, Brain } from 'lucide-react';
import { EXERCISE_LABELS, type ExerciseType } from '@/lib/types';

interface WorkoutRow {
  id: string;
  exercise: string;
  duration_seconds: number;
  total_reps: number;
  valid_reps: number;
  average_form_score: number;
  calories_estimate: number;
  created_at: string;
}

export default function DashboardPage() {
  const { profile, user } = useAuth();
  const navigate = useNavigate();
  const [workouts, setWorkouts] = useState<WorkoutRow[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function loadWorkouts() {
      if (!user) return;
      const { data, error } = await supabase
        .from('workouts')
        .select('*')
        .eq('user_id', user.id)
        .order('created_at', { ascending: false })
        .limit(10);

      if (!error && data) {
        setWorkouts(data as WorkoutRow[]);
      }
      setLoading(false);
    }
    loadWorkouts();
  }, [user]);

  const recentWorkouts = workouts.slice(0, 5);
  const thisWeekWorkouts = workouts.filter((w) => {
    const weekAgo = Date.now() - 7 * 24 * 60 * 60 * 1000;
    return new Date(w.created_at).getTime() > weekAgo;
  });

  const stats = [
    { label: 'Total Workouts', value: profile?.total_workouts ?? 0, icon: Dumbbell, color: 'var(--primary)' },
    { label: 'Total Reps', value: profile?.total_reps ?? 0, icon: Activity, color: 'var(--accent)' },
    { label: 'Best Form Score', value: `${profile?.best_form_score ?? 0}%`, icon: Target, color: 'var(--success)' },
    { label: 'Current Streak', value: `${profile?.current_streak ?? 0}`, icon: Flame, color: 'var(--warning)' },
  ];

  return (
    <div className="min-h-screen bg-background">
      <div className="mx-auto max-w-7xl px-4 lg:px-6 py-8">
        {/* Header */}
        <div className="mb-8">
          <h1 className="font-display text-3xl md:text-4xl font-bold mb-2">
            Welcome back, <span className="text-primary">{profile?.username ?? 'Player'}</span>
          </h1>
          <p className="text-muted-foreground">Ready to defeat the boss?</p>
        </div>

        {/* Quick Start CTA Grid */}
        <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4 mb-8">
          <Link
            to="/lobby"
            className="group relative overflow-hidden rounded-xl border border-primary/30 bg-gradient-to-br from-primary/10 to-transparent p-5 transition-all hover:border-primary/50 hover:scale-[1.02]"
          >
            <div className="flex items-center gap-3.5">
              <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-primary/20 border border-primary/30">
                <Swords className="h-6 w-6 text-primary" />
              </div>
              <div className="flex-1">
                <h3 className="font-display text-base font-bold">Boss Battle</h3>
                <p className="text-xs text-muted-foreground">Multiplayer room</p>
              </div>
              <ArrowRight className="h-4 w-4 text-primary transition-transform group-hover:translate-x-1" />
            </div>
          </Link>

          <Link
            to="/exercise-lab"
            className="group relative overflow-hidden rounded-xl border border-accent/30 bg-gradient-to-br from-accent/10 to-transparent p-5 transition-all hover:border-accent/50 hover:scale-[1.02]"
          >
            <div className="flex items-center gap-3.5">
              <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-accent/20 border border-accent/30">
                <FlaskConical className="h-6 w-6 text-accent" />
              </div>
              <div className="flex-1">
                <h3 className="font-display text-base font-bold">Exercise Lab</h3>
                <p className="text-xs text-muted-foreground">Real-time form AI</p>
              </div>
              <ArrowRight className="h-4 w-4 text-accent transition-transform group-hover:translate-x-1" />
            </div>
          </Link>

          <Link
            to="/leaderboard"
            className="group relative overflow-hidden rounded-xl border border-warning/30 bg-gradient-to-br from-warning/10 to-transparent p-5 transition-all hover:border-warning/50 hover:scale-[1.02]"
          >
            <div className="flex items-center gap-3.5">
              <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-warning/20 border border-warning/30">
                <Trophy className="h-6 w-6 text-warning" />
              </div>
              <div className="flex-1">
                <h3 className="font-display text-base font-bold">Leaderboard</h3>
                <p className="text-xs text-muted-foreground">Global rankings</p>
              </div>
              <ArrowRight className="h-4 w-4 text-warning transition-transform group-hover:translate-x-1" />
            </div>
          </Link>

          <Link
            to="/evaluation"
            className="group relative overflow-hidden rounded-xl border border-emerald-500/30 bg-gradient-to-br from-emerald-500/10 to-transparent p-5 transition-all hover:border-emerald-500/50 hover:scale-[1.02]"
          >
            <div className="flex items-center gap-3.5">
              <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-emerald-500/20 border border-emerald-500/30">
                <Brain className="h-6 w-6 text-emerald-400" />
              </div>
              <div className="flex-1">
                <h3 className="font-display text-base font-bold">AI Evaluation</h3>
                <p className="text-xs text-muted-foreground">Academic report</p>
              </div>
              <ArrowRight className="h-4 w-4 text-emerald-400 transition-transform group-hover:translate-x-1" />
            </div>
          </Link>
        </div>

        {/* Stats Grid */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-8">
          {stats.map((stat) => (
            <div key={stat.label} className="rounded-xl border border-border bg-card/50 p-5">
              <div className="flex items-center justify-between mb-3">
                <div
                  className="flex h-10 w-10 items-center justify-center rounded-lg border"
                  style={{ borderColor: `${stat.color}30`, backgroundColor: `${stat.color}10` }}
                >
                  <stat.icon className="h-5 w-5" style={{ color: stat.color }} />
                </div>
              </div>
              <div className="font-display text-2xl md:text-3xl font-bold">{stat.value}</div>
              <div className="text-sm text-muted-foreground mt-1">{stat.label}</div>
            </div>
          ))}
        </div>

        {/* This Week Summary */}
        <div className="grid lg:grid-cols-3 gap-6 mb-8">
          <div className="lg:col-span-1 rounded-xl border border-border bg-card/50 p-6">
            <div className="flex items-center gap-2 mb-4">
              <TrendingUp className="h-5 w-5 text-primary" />
              <h3 className="font-display text-lg font-bold">This Week</h3>
            </div>
            <div className="space-y-3">
              <div className="flex justify-between items-center">
                <span className="text-sm text-muted-foreground">Workouts</span>
                <span className="font-display text-xl font-bold">{thisWeekWorkouts.length}</span>
              </div>
              <div className="flex justify-between items-center">
                <span className="text-sm text-muted-foreground">Reps</span>
                <span className="font-display text-xl font-bold">
                  {thisWeekWorkouts.reduce((s, w) => s + w.total_reps, 0)}
                </span>
              </div>
              <div className="flex justify-between items-center">
                <span className="text-sm text-muted-foreground">Avg Form</span>
                <span className="font-display text-xl font-bold">
                  {thisWeekWorkouts.length > 0
                    ? Math.round(thisWeekWorkouts.reduce((s, w) => s + w.average_form_score, 0) / thisWeekWorkouts.length)
                    : 0}%
                </span>
              </div>
              <div className="flex justify-between items-center">
                <span className="text-sm text-muted-foreground">Calories</span>
                <span className="font-display text-xl font-bold">
                  {Math.round(thisWeekWorkouts.reduce((s, w) => s + w.calories_estimate, 0))}
                </span>
              </div>
            </div>
          </div>

          {/* Recent Workouts */}
          <div className="lg:col-span-2 rounded-xl border border-border bg-card/50 p-6">
            <div className="flex items-center justify-between mb-4">
              <div className="flex items-center gap-2">
                <Calendar className="h-5 w-5 text-primary" />
                <h3 className="font-display text-lg font-bold">Recent Workouts</h3>
              </div>
              <Link to="/leaderboard" className="text-sm text-primary hover:underline">View All</Link>
            </div>

            {loading ? (
              <div className="space-y-3">
                {[1, 2, 3].map((i) => (
                  <div key={i} className="h-14 rounded-lg bg-secondary/30 animate-pulse" />
                ))}
              </div>
            ) : recentWorkouts.length === 0 ? (
              <div className="text-center py-8">
                <Dumbbell className="h-10 w-10 text-muted-foreground/30 mx-auto mb-3" />
                <p className="text-sm text-muted-foreground mb-4">No workouts yet. Time to start training!</p>
                <Link
                  to="/exercise-lab"
                  className="inline-flex items-center gap-2 rounded-lg bg-primary/10 border border-primary/30 px-4 py-2 text-sm font-semibold text-primary hover:bg-primary/20"
                >
                  <Zap className="h-4 w-4" />
                  Start Training
                </Link>
              </div>
            ) : (
              <div className="space-y-2">
                {recentWorkouts.map((w) => {
                  const exercise = EXERCISE_LABELS[w.exercise as ExerciseType] ?? w.exercise;
                  const date = new Date(w.created_at);
                  const dateStr = date.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
                  const timeStr = date.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
                  return (
                    <button
                      key={w.id}
                      onClick={() => navigate(`/results/${w.id}`)}
                      className="w-full flex items-center justify-between rounded-lg bg-secondary/30 p-3 hover:bg-secondary/50 transition-all text-left"
                    >
                      <div className="flex items-center gap-3">
                        <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-primary/10">
                          <Dumbbell className="h-5 w-5 text-primary" />
                        </div>
                        <div>
                          <div className="font-semibold text-sm">{exercise}</div>
                          <div className="text-xs text-muted-foreground">{dateStr} · {timeStr}</div>
                        </div>
                      </div>
                      <div className="flex items-center gap-6">
                        <div className="text-right">
                          <div className="font-display text-lg font-bold">{w.total_reps}</div>
                          <div className="text-xs text-muted-foreground">reps</div>
                        </div>
                        <div className="text-right">
                          <div className={`font-display text-lg font-bold ${w.average_form_score >= 80 ? 'text-success' : w.average_form_score >= 60 ? 'text-warning' : 'text-destructive'}`}>
                            {w.average_form_score}%
                          </div>
                          <div className="text-xs text-muted-foreground">form</div>
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

