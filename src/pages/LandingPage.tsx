import { Link } from 'react-router-dom';
import { Dumbbell, Swords, Trophy, Zap, Shield, Flame, Activity, Eye, Cpu, ArrowRight, ChevronDown } from 'lucide-react';
import { useState, useEffect } from 'react';

export default function LandingPage() {
  const [scrollY, setScrollY] = useState(0);

  useEffect(() => {
    const handler = () => setScrollY(window.scrollY);
    window.addEventListener('scroll', handler);
    return () => window.removeEventListener('scroll', handler);
  }, []);

  return (
    <div className="min-h-screen bg-background text-foreground overflow-x-hidden">
      {/* Hero */}
      <section className="relative min-h-screen flex items-center justify-center overflow-hidden">
        {/* Animated grid background */}
        <div className="absolute inset-0 grid-bg opacity-20" />
        <div className="absolute inset-0 bg-gradient-to-b from-transparent via-transparent to-background" />

        {/* Glow orbs */}
        <div className="absolute top-1/4 left-1/4 h-64 w-64 rounded-full bg-primary/20 blur-[120px] animate-glow-pulse" />
        <div className="absolute bottom-1/4 right-1/4 h-64 w-64 rounded-full bg-accent/20 blur-[120px] animate-glow-pulse" style={{ animationDelay: '1s' }} />

        <div className="relative z-10 mx-auto max-w-5xl px-4 text-center">
          <div className="inline-flex items-center gap-2 rounded-full border border-primary/30 bg-primary/5 px-4 py-1.5 mb-8 animate-fade-in">
            <span className="flex h-2 w-2 rounded-full bg-primary animate-glow-pulse" />
            <span className="text-sm font-medium text-primary tracking-wide">AI-POWERED FITNESS GAMING</span>
          </div>

          <h1 className="font-display text-5xl md:text-7xl lg:text-8xl font-black tracking-tight mb-6 animate-scale-in">
            YOUR BODY IS
            <br />
            <span className="text-primary text-glow-primary">THE CONTROLLER</span>
          </h1>

          <p className="mx-auto max-w-2xl text-lg md:text-xl text-muted-foreground mb-10 animate-fade-in" style={{ animationDelay: '0.2s' }}>
            Train. Compete. Defeat the Boss. Perform real exercises in front of your camera —
            AI analyzes your form and turns every rep into a game action.
          </p>

          <div className="flex flex-col sm:flex-row items-center justify-center gap-4 animate-fade-in" style={{ animationDelay: '0.4s' }}>
            <Link
              to="/auth"
              className="group inline-flex items-center gap-2 rounded-lg bg-primary px-8 py-4 text-lg font-bold text-primary-foreground transition-all hover:scale-105 hover:shadow-[0_0_30px_hsl(var(--primary)/0.5)]"
            >
              Start Playing
              <ArrowRight className="h-5 w-5 transition-transform group-hover:translate-x-1" />
            </Link>
            <a
              href="#how-it-works"
              className="inline-flex items-center gap-2 rounded-lg border border-border bg-card/50 px-8 py-4 text-lg font-semibold text-foreground transition-all hover:border-primary/50 hover:bg-secondary"
            >
              How It Works
            </a>
          </div>

          <div className="absolute bottom-8 left-1/2 -translate-x-1/2 animate-glow-pulse">
            <ChevronDown className="h-6 w-6 text-muted-foreground" />
          </div>
        </div>
      </section>

      {/* Stats Bar */}
      <section className="border-y border-border bg-card/50 py-12">
        <div className="mx-auto max-w-6xl px-4 grid grid-cols-2 md:grid-cols-4 gap-8">
          {[
            { value: '4', label: 'Exercises Detected', icon: Dumbbell },
            { value: '0-100', label: 'Form Score Range', icon: Activity },
            { value: '1000 HP', label: 'Boss Health', icon: Swords },
            { value: '4', label: 'Max Players Per Room', icon: Trophy },
          ].map((stat) => (
            <div key={stat.label} className="text-center">
              <stat.icon className="h-6 w-6 text-primary mx-auto mb-3" />
              <div className="font-display text-2xl md:text-3xl font-bold text-foreground">{stat.value}</div>
              <div className="text-sm text-muted-foreground mt-1">{stat.label}</div>
            </div>
          ))}
        </div>
      </section>

      {/* How It Works */}
      <section id="how-it-works" className="py-24 relative">
        <div className="mx-auto max-w-6xl px-4">
          <h2 className="font-display text-4xl md:text-5xl font-bold text-center mb-4">
            How It <span className="text-primary">Works</span>
          </h2>
          <p className="text-center text-muted-foreground mb-16 max-w-2xl mx-auto">
            Three layers of technology work together: AI understands your body, the game turns it into action,
            and the platform connects you with friends.
          </p>

          <div className="grid md:grid-cols-3 gap-6">
            {[
              {
                num: '01',
                title: 'AI Detects Your Pose',
                desc: 'Your camera feed is processed locally in the browser. Body landmarks are extracted in real time — no video leaves your device.',
                icon: Eye,
                color: 'var(--primary)',
              },
              {
                num: '02',
                title: 'ML Analyzes Your Form',
                desc: 'Custom ML models classify your exercise, count reps, and score your form quality from 0-100 based on joint angles and body alignment.',
                icon: Cpu,
                color: 'var(--accent)',
              },
              {
                num: '03',
                title: 'Your Body Becomes the Game',
                desc: 'Push-ups attack the boss. Squats raise shields. Jumping jacks build energy. Better form means stronger attacks. Compete with friends in real time.',
                icon: Swords,
                color: 'var(--destructive)',
              },
            ].map((step) => (
              <div
                key={step.num}
                className="group relative rounded-xl border border-border bg-card/50 p-8 transition-all hover:border-primary/40 hover:bg-secondary/30"
              >
                <div
                  className="absolute top-6 right-6 font-display text-5xl font-black opacity-10"
                  style={{ color: step.color }}
                >
                  {step.num}
                </div>
                <div
                  className="flex h-14 w-14 items-center justify-center rounded-xl border mb-6"
                  style={{ borderColor: `${step.color}40`, backgroundColor: `${step.color}10` }}
                >
                  <step.icon className="h-7 w-7" style={{ color: step.color }} />
                </div>
                <h3 className="font-display text-xl font-bold mb-3">{step.title}</h3>
                <p className="text-muted-foreground leading-relaxed">{step.desc}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Exercise → Game Action Mapping */}
      <section className="py-24 bg-card/30 border-y border-border">
        <div className="mx-auto max-w-6xl px-4">
          <h2 className="font-display text-4xl md:text-5xl font-bold text-center mb-4">
            Every Exercise Is A <span className="text-primary">Weapon</span>
          </h2>
          <p className="text-center text-muted-foreground mb-16">
            Form quality determines attack power. Better form = bigger damage.
          </p>

          <div className="grid md:grid-cols-2 lg:grid-cols-4 gap-6">
            {[
              { exercise: 'Push-Up', action: 'Attack', icon: Swords, color: 'var(--destructive)', desc: 'Primary damage dealer. High-quality reps crit for 1.5x.' },
              { exercise: 'Squat', action: 'Shield', icon: Shield, color: 'var(--accent)', desc: 'Defensive move. Creates a temporary shield barrier.' },
              { exercise: 'Jumping Jack', action: 'Energy', icon: Zap, color: 'var(--warning)', desc: 'Generates energy for special attacks and combos.' },
              { exercise: 'Lunge', action: 'Special', icon: Flame, color: 'var(--success)', desc: 'High-damage special attack with form bonus.' },
            ].map((item) => (
              <div key={item.exercise} className="group rounded-xl border border-border bg-background p-6 transition-all hover:scale-105 hover:border-primary/30">
                <div
                  className="flex h-16 w-16 items-center justify-center rounded-xl border mb-4"
                  style={{ borderColor: `${item.color}40`, backgroundColor: `${item.color}10` }}
                >
                  <item.icon className="h-8 w-8" style={{ color: item.color }} />
                </div>
                <h3 className="font-display text-xl font-bold mb-1">{item.exercise}</h3>
                <div className="text-sm font-semibold mb-3" style={{ color: item.color }}>{item.action}</div>
                <p className="text-sm text-muted-foreground">{item.desc}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Form Quality → Game Power */}
      <section className="py-24">
        <div className="mx-auto max-w-4xl px-4">
          <h2 className="font-display text-4xl md:text-5xl font-bold text-center mb-4">
            Better Form. <span className="text-primary">Bigger Damage.</span>
          </h2>
          <p className="text-center text-muted-foreground mb-12">
            The AI doesn't just count reps — it scores your quality. The score directly drives gameplay.
          </p>

          <div className="space-y-3">
            {[
              { range: '90-100', label: 'Critical Hit', desc: '1.5x damage multiplier', color: 'var(--success)' },
              { range: '75-89', label: 'Strong Hit', desc: '1.2x damage multiplier', color: 'var(--accent)' },
              { range: '50-74', label: 'Weak Hit', desc: '0.7x damage multiplier', color: 'var(--warning)' },
              { range: '<50', label: 'No Damage', desc: 'Rep rejected — no game event', color: 'var(--destructive)' },
            ].map((tier) => (
              <div
                key={tier.label}
                className="flex items-center justify-between rounded-lg border border-border bg-card/50 p-5"
              >
                <div className="flex items-center gap-4">
                  <div className="font-mono text-sm font-bold w-16 text-center" style={{ color: tier.color }}>
                    {tier.range}
                  </div>
                  <div className="font-display text-lg font-bold">{tier.label}</div>
                </div>
                <div className="text-sm text-muted-foreground">{tier.desc}</div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* CTA */}
      <section className="py-24 relative overflow-hidden">
        <div className="absolute inset-0 grid-bg opacity-10" />
        <div className="absolute inset-0 bg-gradient-to-b from-background via-card/50 to-background" />
        <div className="relative z-10 mx-auto max-w-3xl px-4 text-center">
          <h2 className="font-display text-4xl md:text-6xl font-black mb-6">
            Ready to <span className="text-primary text-glow-primary">Level Up?</span>
          </h2>
          <p className="text-lg text-muted-foreground mb-8">
            Create a free account, grab your camera, and defeat the boss.
          </p>
          <Link
            to="/auth"
            className="group inline-flex items-center gap-2 rounded-lg bg-primary px-10 py-4 text-lg font-bold text-primary-foreground transition-all hover:scale-105 hover:shadow-[0_0_40px_hsl(var(--primary)/0.5)]"
          >
            Get Started Free
            <ArrowRight className="h-5 w-5 transition-transform group-hover:translate-x-1" />
          </Link>
        </div>
      </section>

      {/* Footer */}
      <footer className="border-t border-border py-8">
        <div className="mx-auto max-w-6xl px-4 flex flex-col md:flex-row items-center justify-between gap-4">
          <div className="flex items-center gap-2">
            <Dumbbell className="h-5 w-5 text-primary" />
            <span className="font-display text-sm font-bold tracking-wider">
              REP<span className="text-primary">ARENA</span>
            </span>
          </div>
          <p className="text-xs text-muted-foreground">
            AI-Powered Exercise Intelligence & Multiplayer Fitness Game
          </p>
        </div>
      </footer>
    </div>
  );
}
