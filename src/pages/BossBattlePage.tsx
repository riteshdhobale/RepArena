import { useCallback, useRef, useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { usePoseDetection } from '@/hooks/use-pose-detection';
import { useAuth } from '@/hooks/use-auth';
import { supabase } from '@/lib/supabase';
import { classifyExercise, type ClassificationResult } from '@/lib/exercise-classifier';
import { createRepState, updateRepState, createRepResult, getExerciseThresholds, type RepDetectionState } from '@/lib/rep-detector';
import { analyzeForm, FORM_ERROR_LABELS } from '@/lib/form-analyzer';
import { calculateDamage, calculateCalories, type DamageResult } from '@/lib/game-engine';
import {
  EXERCISE_LABELS,
  EXERCISE_GAME_ACTIONS,
  getFormQuality,
  type ExerciseType,
  type RepResult,
  type GameRoom,
  type GamePlayer,
  type GameEvent,
} from '@/lib/types';
import {
  Swords,
  Shield,
  Zap,
  Flame,
  Camera,
  CameraOff,
  Gauge,
  Activity,
  Heart,
  Timer,
  Trophy,
  Users,
  AlertCircle,
  Sparkles,
  ArrowRight,
  RotateCcw,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { toast } from 'sonner';

interface FloatingCombatText {
  id: string;
  text: string;
  type: 'crit' | 'strong' | 'weak' | 'shield' | 'energy' | 'invalid';
  x: number;
  y: number;
}

export default function BossBattlePage() {
  const { roomCode } = useParams<{ roomCode: string }>();
  const { user, profile } = useAuth();
  const navigate = useNavigate();

  // Pose Detection Hook
  const handleFrameRef = useRef<(landmarks: any[], fps: number) => void>(() => {});
  const { start, stop, isRunning, error: cameraError, fps, videoRef, canvasRef } = usePoseDetection({
    onFrame: (landmarks, f) => handleFrameRef.current(landmarks, f),
  });

  // Game Room & Multiplayer State
  const [room, setRoom] = useState<GameRoom | null>(null);
  const [players, setPlayers] = useState<GamePlayer[]>([]);
  const [combatLog, setCombatLog] = useState<Array<{ id: string; text: string; time: string; color?: string }>>([]);
  const [bossHp, setBossHp] = useState<number>(1000);
  const [maxBossHp, setMaxBossHp] = useState<number>(1000);
  const [bossState, setBossState] = useState<'idle' | 'hit' | 'raging' | 'defeated'>('idle');
  const [bossShake, setBossShake] = useState(false);

  // Match Timeline State
  const [countdown, setCountdown] = useState<number | null>(3);
  const [battleTimeLeft, setBattleTimeLeft] = useState<number>(120);
  const [battleStarted, setBattleStarted] = useState<boolean>(false);
  const [battleEnded, setBattleEnded] = useState<boolean>(false);
  const [victory, setVictory] = useState<boolean>(false);

  // Player Live Combat State
  const [selectedExercise, setSelectedExercise] = useState<ExerciseType>('push_up');
  const [autoDetectExercise, setAutoDetectExercise] = useState<boolean>(false);
  const [detectedExercise, setDetectedExercise] = useState<ExerciseType>('idle');
  const [detectionConfidence, setDetectionConfidence] = useState<number>(0);
  const [repStateLabel, setRepStateLabel] = useState<string>('idle');
  const [repCount, setRepCount] = useState<number>(0);
  const [validReps, setValidReps] = useState<number>(0);
  const [currentFormScore, setCurrentFormScore] = useState<number>(0);
  const [combo, setCombo] = useState<number>(0);
  const [maxCombo, setMaxCombo] = useState<number>(0);
  const [totalDamage, setTotalDamage] = useState<number>(0);
  const [shieldPoints, setShieldPoints] = useState<number>(0);
  const [energyPoints, setEnergyPoints] = useState<number>(0);
  const [lastQuality, setLastQuality] = useState<string>('');
  const [lastQualityColor, setLastQualityColor] = useState<string>('');
  const [recentErrors, setRecentErrors] = useState<string[]>([]);
  const [floatingTexts, setFloatingTexts] = useState<FloatingCombatText[]>([]);
  const [soundEnabled, setSoundEnabled] = useState<boolean>(true);

  // Refs for tracking
  const repStateRef = useRef<RepDetectionState>(createRepState('push_up'));
  const prevFeaturesRef = useRef<ClassificationResult | null>(null);
  const repResultsRef = useRef<RepResult[]>([]);
  const startTimeRef = useRef<number>(0);
  const selectedExerciseRef = useRef<ExerciseType>('push_up');
  const autoDetectRef = useRef<boolean>(false);
  const comboRef = useRef<number>(0);
  const totalDamageRef = useRef<number>(0);
  const bossHpRef = useRef<number>(1000);

  // Audio effects synthesizer via Web Audio API
  const playSound = useCallback((type: 'hit' | 'crit' | 'shield' | 'energy' | 'victory') => {
    if (!soundEnabled) return;
    try {
      const AudioContextClass = window.AudioContext || (window as any).webkitAudioContext;
      if (!AudioContextClass) return;
      const ctx = new AudioContextClass();
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.connect(gain);
      gain.connect(ctx.destination);

      const now = ctx.currentTime;
      if (type === 'crit') {
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(220, now);
        osc.frequency.exponentialRampToValueAtTime(880, now + 0.15);
        gain.gain.setValueAtTime(0.3, now);
        gain.gain.exponentialRampToValueAtTime(0.01, now + 0.3);
        osc.start(now);
        osc.stop(now + 0.3);
      } else if (type === 'hit') {
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(180, now);
        osc.frequency.exponentialRampToValueAtTime(60, now + 0.15);
        gain.gain.setValueAtTime(0.25, now);
        gain.gain.exponentialRampToValueAtTime(0.01, now + 0.2);
        osc.start(now);
        osc.stop(now + 0.2);
      } else if (type === 'shield') {
        osc.type = 'sine';
        osc.frequency.setValueAtTime(320, now);
        osc.frequency.linearRampToValueAtTime(520, now + 0.25);
        gain.gain.setValueAtTime(0.2, now);
        gain.gain.exponentialRampToValueAtTime(0.01, now + 0.3);
        osc.start(now);
        osc.stop(now + 0.3);
      } else if (type === 'energy') {
        osc.type = 'square';
        osc.frequency.setValueAtTime(440, now);
        osc.frequency.exponentialRampToValueAtTime(880, now + 0.2);
        gain.gain.setValueAtTime(0.15, now);
        gain.gain.exponentialRampToValueAtTime(0.01, now + 0.25);
        osc.start(now);
        osc.stop(now + 0.25);
      } else if (type === 'victory') {
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(523.25, now); // C5
        osc.frequency.setValueAtTime(659.25, now + 0.15); // E5
        osc.frequency.setValueAtTime(783.99, now + 0.3); // G5
        osc.frequency.setValueAtTime(1046.5, now + 0.45); // C6
        gain.gain.setValueAtTime(0.3, now);
        gain.gain.exponentialRampToValueAtTime(0.01, now + 0.8);
        osc.start(now);
        osc.stop(now + 0.8);
      }
    } catch {
      // AudioContext policy catch
    }
  }, [soundEnabled]);

  // Keep refs in sync
  useEffect(() => {
    selectedExerciseRef.current = selectedExercise;
    repStateRef.current = createRepState(selectedExercise);
  }, [selectedExercise]);

  useEffect(() => {
    autoDetectRef.current = autoDetectExercise;
  }, [autoDetectExercise]);

  useEffect(() => {
    comboRef.current = combo;
  }, [combo]);

  useEffect(() => {
    totalDamageRef.current = totalDamage;
  }, [totalDamage]);

  useEffect(() => {
    bossHpRef.current = bossHp;
  }, [bossHp]);

  // Load Room and setup Realtime
  useEffect(() => {
    let channel: any = null;

    async function initRoom() {
      if (!roomCode) return;

      const { data: roomData } = await supabase
        .from('game_rooms')
        .select('*')
        .eq('room_code', roomCode.toUpperCase())
        .maybeSingle();

      if (roomData) {
        const parsedRoom = roomData as GameRoom;
        setRoom(parsedRoom);
        setBossHp(parsedRoom.boss_hp);
        setMaxBossHp(parsedRoom.boss_hp);
        bossHpRef.current = parsedRoom.boss_hp;
        setBattleTimeLeft(parsedRoom.game_duration || 120);

        // Load players in room
        const { data: rawPlayers } = await supabase
          .from('game_players')
          .select(`*, profiles(username)`)
          .eq('room_id', parsedRoom.id);

        if (rawPlayers && rawPlayers.length > 0) {
          setPlayers(
            rawPlayers.map((p: any) => ({
              id: p.id,
              room_id: p.room_id,
              user_id: p.user_id,
              username: p.profiles?.username || 'Player',
              is_ready: p.is_ready,
              reps: p.reps || 0,
              damage: p.damage || 0,
              score: p.score || 0,
              joined_at: p.joined_at,
            }))
          );
        } else {
          // Provide self in players list
          setPlayers([
            {
              id: 'local-player',
              room_id: parsedRoom.id,
              user_id: user?.id || 'guest',
              username: profile?.username || 'Player 1',
              is_ready: true,
              reps: 0,
              damage: 0,
              score: 0,
              joined_at: new Date().toISOString(),
            },
          ]);
        }

        // Subscribe to Realtime updates for game state
        channel = supabase
          .channel(`battle-${parsedRoom.id}`)
          .on(
            'postgres_changes',
            { event: 'UPDATE', schema: 'public', table: 'game_rooms', filter: `id=eq.${parsedRoom.id}` },
            (payload) => {
              const updatedRoom = payload.new as GameRoom;
              setBossHp(updatedRoom.boss_hp);
              bossHpRef.current = updatedRoom.boss_hp;
              if (updatedRoom.status === 'ended' && !battleEnded) {
                endBattle(updatedRoom.boss_hp <= 0);
              }
            }
          )
          .on(
            'postgres_changes',
            { event: 'INSERT', schema: 'public', table: 'game_events', filter: `room_id=eq.${parsedRoom.id}` },
            (payload) => {
              const evt = payload.new as GameEvent;
              // Add to combat log if from another player
              if (evt.user_id !== user?.id) {
                const exLabel = evt.exercise ? EXERCISE_LABELS[evt.exercise as ExerciseType] : 'Action';
                setCombatLog((prev) => [
                  {
                    id: evt.id,
                    text: `${evt.username || 'Ally'} performed ${exLabel} for ${evt.damage} DMG!`,
                    time: new Date(evt.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' }),
                    color: 'text-accent',
                  },
                  ...prev.slice(0, 19),
                ]);
              }
            }
          )
          .subscribe();
      } else {
        // Fallback demo room state for solo test / offline
        const fallbackRoom: GameRoom = {
          id: 'demo-room-id',
          room_code: roomCode.toUpperCase(),
          host_id: user?.id || 'demo-host',
          status: 'active',
          boss_hp: 1000,
          max_players: 4,
          game_duration: 120,
          exercise_types: ['push_up', 'squat', 'jumping_jack', 'lunge'],
          created_at: new Date().toISOString(),
          started_at: new Date().toISOString(),
          ended_at: null,
        };
        setRoom(fallbackRoom);
        setBossHp(1000);
        setMaxBossHp(1000);
        bossHpRef.current = 1000;
        setPlayers([
          {
            id: 'local-player',
            room_id: 'demo-room-id',
            user_id: user?.id || 'guest',
            username: profile?.username || 'Hero',
            is_ready: true,
            reps: 0,
            damage: 0,
            score: 0,
            joined_at: new Date().toISOString(),
          },
        ]);
      }
    }

    initRoom();

    return () => {
      if (channel) supabase.removeChannel(channel);
    };
  }, [roomCode, user?.id, profile?.username]);

  // Initial 3-2-1 Countdown
  useEffect(() => {
    if (countdown === null) return;
    if (countdown > 0) {
      const timer = setTimeout(() => {
        setCountdown((c) => (c !== null ? c - 1 : null));
      }, 1000);
      return () => clearTimeout(timer);
    } else {
      // Countdown reached 0: Start Battle!
      setCountdown(null);
      setBattleStarted(true);
      startTimeRef.current = performance.now();
      toast.success('BATTLE START! ATTACK THE BOSS!', { duration: 3000 });
      // Start camera automatically
      const video = document.getElementById('battle-pose-video') as HTMLVideoElement;
      const canvas = document.getElementById('battle-pose-canvas') as HTMLCanvasElement;
      if (video && canvas) {
        start(video, canvas);
      }
    }
  }, [countdown, start]);

  // Battle Timer Countdown
  useEffect(() => {
    if (!battleStarted || battleEnded) return;

    const interval = setInterval(() => {
      setBattleTimeLeft((time) => {
        if (time <= 1) {
          clearInterval(interval);
          endBattle(bossHpRef.current <= 0);
          return 0;
        }
        return time - 1;
      });
    }, 1000);

    return () => clearInterval(interval);
  }, [battleStarted, battleEnded]);

  // Trigger floating combat text
  const addFloatingText = useCallback((text: string, type: FloatingCombatText['type']) => {
    const id = Math.random().toString(36).substring(2, 9);
    const x = 50 + (Math.random() * 20 - 10);
    const y = 40 + (Math.random() * 20 - 10);
    setFloatingTexts((prev) => [...prev, { id, text, type, x, y }]);
    setTimeout(() => {
      setFloatingTexts((prev) => prev.filter((item) => item.id !== id));
    }, 1200);
  }, []);

  // Process frames from camera
  const handleFrame = useCallback(
    (landmarks: any[], _currentFps: number) => {
      if (battleEnded || !battleStarted) return;

      // Exercise classification
      const classification = classifyExercise(landmarks, prevFeaturesRef.current?.features ?? null);
      prevFeaturesRef.current = classification;

      setDetectedExercise(classification.exercise);
      setDetectionConfidence(classification.confidence);

      // Determine active exercise
      let activeExercise = selectedExerciseRef.current;
      if (autoDetectRef.current && classification.exercise !== 'idle' && classification.exercise !== 'unknown') {
        activeExercise = classification.exercise;
        if (selectedExerciseRef.current !== activeExercise) {
          selectedExerciseRef.current = activeExercise;
          setSelectedExercise(activeExercise);
          repStateRef.current = createRepState(activeExercise);
        }
      }

      const now = performance.now();
      const repResult = updateRepState(
        repStateRef.current,
        classification.features,
        now,
        classification.confidence
      );

      setRepStateLabel(repResult.state);

      // A full repetition was completed!
      if (repResult.repCompleted && repResult.bottomFeatures) {
        const thresholds = getExerciseThresholds(activeExercise);
        const currentAngle = thresholds.getAngle(repResult.bottomFeatures);
        let depthRatio = 0;
        if (thresholds.type === 'spread_increase') {
          depthRatio = (currentAngle - thresholds.topAngle) / (thresholds.bottomAngle - thresholds.topAngle);
        } else {
          depthRatio = 1 - (currentAngle - thresholds.bottomAngle) / (thresholds.topAngle - thresholds.bottomAngle);
        }
        const clampedDepth = Math.max(0, Math.min(1, depthRatio));

        // Form Analysis
        const formAnalysis = analyzeForm(
          activeExercise,
          repResult.bottomFeatures,
          repStateRef.current.topFeatures,
          clampedDepth
        );

        // Game Damage & Impact Calculation
        const damageResult = calculateDamage(
          activeExercise,
          formAnalysis.score,
          comboRef.current,
          classification.confidence
        );

        // Rep Result Record
        const rep = createRepResult(
          repResult.repCount,
          activeExercise,
          formAnalysis.score,
          formAnalysis.errors,
          formAnalysis.confidence
        );
        repResultsRef.current.push(rep);

        // State updates
        setRepCount(repResult.repCount);
        setCurrentFormScore(formAnalysis.score);
        setLastQuality(damageResult.qualityLabel);
        setLastQualityColor(damageResult.qualityColor);
        setRecentErrors(formAnalysis.errors);

        // Exercise Game Actions
        if (activeExercise === 'squat') {
          // Squat = Defensive Shield
          const shieldGain = Math.round(15 * (formAnalysis.score / 100));
          setShieldPoints((s) => Math.min(100, s + shieldGain));
          playSound('shield');
          addFloatingText(`+${shieldGain} SHIELD!`, 'shield');
        } else if (activeExercise === 'jumping_jack') {
          // Jumping Jack = Energy Charge
          const energyGain = Math.round(20 * (formAnalysis.score / 100));
          setEnergyPoints((e) => Math.min(100, e + energyGain));
          playSound('energy');
          addFloatingText(`+${energyGain} ENERGY!`, 'energy');
        } else {
          // Push-up / Lunge = Boss Attack
          let finalDamage = damageResult.damage;
          // Consume energy for critical bonus if available
          if (energyPoints >= 50 && finalDamage > 0) {
            finalDamage = Math.round(finalDamage * 1.5);
            setEnergyPoints((e) => Math.max(0, e - 50));
            addFloatingText('ENERGY OVERCHARGE!', 'energy');
          }

          if (damageResult.isCritical) {
            playSound('crit');
            addFloatingText(`CRITICAL HIT! -${finalDamage}`, 'crit');
          } else if (damageResult.damage > 0) {
            playSound('hit');
            addFloatingText(`-${finalDamage}`, damageResult.isInvalid ? 'weak' : 'strong');
          } else {
            addFloatingText('NO DAMAGE (BAD FORM)', 'invalid');
          }

          // Apply damage to Boss
          if (finalDamage > 0) {
            setBossHp((prev) => {
              const next = Math.max(0, prev - finalDamage);
              bossHpRef.current = next;
              return next;
            });
            setTotalDamage((prev) => prev + finalDamage);
            totalDamageRef.current += finalDamage;

            // Boss hit reaction
            setBossShake(true);
            setBossState(bossHpRef.current < 300 ? 'raging' : 'hit');
            setTimeout(() => {
              setBossShake(false);
              setBossState(bossHpRef.current < 300 ? 'raging' : 'idle');
            }, 300);

            // Sync with backend if room exists
            if (room && room.id !== 'demo-room-id') {
              supabase
                .from('game_rooms')
                .update({ boss_hp: Math.max(0, bossHpRef.current) })
                .eq('id', room.id)
                .then();

              supabase
                .from('game_events')
                .insert({
                  room_id: room.id,
                  user_id: user?.id,
                  event_type: damageResult.isCritical ? 'CRITICAL_ATTACK' : 'ATTACK',
                  exercise: activeExercise,
                  form_score: formAnalysis.score,
                  damage: finalDamage,
                  combo: damageResult.combo,
                  timestamp: Date.now(),
                })
                .then();
            }
          }
        }

        // Update Combo & Valid Reps
        if (rep.valid) {
          const nextCombo = comboRef.current + 1;
          setCombo(nextCombo);
          comboRef.current = nextCombo;
          setMaxCombo((m) => Math.max(m, nextCombo));
          setValidReps((v) => v + 1);
        } else {
          setCombo(0);
          comboRef.current = 0;
        }

        // Add to Combat Log
        const exName = EXERCISE_LABELS[activeExercise];
        const errorText = formAnalysis.errors.length > 0 ? ` (${FORM_ERROR_LABELS[formAnalysis.errors[0]] || formAnalysis.errors[0]})` : '';
        setCombatLog((prev) => [
          {
            id: Math.random().toString(36),
            text: `${rep.valid ? '✓' : '✗'} Rep #${rep.rep_id}: ${damageResult.qualityLabel} on ${exName} [Score: ${formAnalysis.score}%]${errorText}`,
            time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' }),
            color: rep.valid ? (damageResult.isCritical ? 'text-primary' : 'text-accent') : 'text-destructive',
          },
          ...prev.slice(0, 19),
        ]);

        // Check for boss defeat
        if (bossHpRef.current <= 0) {
          endBattle(true);
        }
      }
    },
    [battleStarted, battleEnded, energyPoints, room, user?.id, playSound, addFloatingText]
  );

  // Hook up camera with onFrame
  useEffect(() => {
    handleFrameRef.current = handleFrame;
  }, [handleFrame]);

  useEffect(() => {
    if (!battleStarted || battleEnded) return;

    let frameId: number;
    // Periodic hook callback handler
    const video = document.getElementById('battle-pose-video') as HTMLVideoElement;
    const canvas = document.getElementById('battle-pose-canvas') as HTMLCanvasElement;
    if (video && canvas && !isRunning) {
      start(video, canvas);
    }

    return () => {
      cancelAnimationFrame(frameId);
    };
  }, [battleStarted, battleEnded, isRunning, start]);

  // End Battle Handler
  const endBattle = useCallback(
    async (isVictory: boolean) => {
      if (battleEnded) return;
      setBattleEnded(true);
      setVictory(isVictory);
      stop();

      if (isVictory) {
        playSound('victory');
        setBossState('defeated');
      }

      const results = repResultsRef.current;
      const durationSeconds = Math.max(1, Math.round((performance.now() - startTimeRef.current) / 1000));
      const avgForm = results.length > 0 ? Math.round(results.reduce((s, r) => s + r.form_score, 0) / results.length) : 0;
      const validCount = results.filter((r) => r.valid).length;
      const calories = calculateCalories(selectedExerciseRef.current, results.length);

      // Save workout session to Supabase
      let workoutId = 'local-' + Date.now();
      if (user) {
        try {
          const { data: workoutData } = await supabase
            .from('workouts')
            .insert({
              user_id: user.id,
              exercise: selectedExerciseRef.current,
              duration_seconds: durationSeconds,
              total_reps: results.length,
              valid_reps: validCount,
              average_form_score: avgForm,
              calories_estimate: calories,
            })
            .select()
            .maybeSingle();

          if (workoutData) {
            workoutId = workoutData.id;

            // Save exercise session
            const { data: sessionData } = await supabase
              .from('exercise_sessions')
              .insert({
                workout_id: workoutData.id,
                exercise: selectedExerciseRef.current,
                rep_count: results.length,
                valid_reps: validCount,
                average_form_score: avgForm,
              })
              .select()
              .maybeSingle();

            if (sessionData && results.length > 0) {
              const repEvents = results.map((r) => ({
                session_id: sessionData.id,
                rep_number: r.rep_id,
                form_score: r.form_score,
                valid: r.valid,
                errors: r.errors,
                confidence: r.confidence,
                timestamp: r.timestamp,
              }));
              await supabase.from('rep_events').insert(repEvents);
            }

            // Update user profile stats
            const { data: currentProf } = await supabase
              .from('profiles')
              .select('total_reps, total_workouts, best_form_score')
              .eq('id', user.id)
              .maybeSingle();

            if (currentProf) {
              await supabase
                .from('profiles')
                .update({
                  total_reps: (currentProf.total_reps || 0) + results.length,
                  total_workouts: (currentProf.total_workouts || 0) + 1,
                  best_form_score: Math.max(currentProf.best_form_score || 0, avgForm),
                })
                .eq('id', user.id);
            }
          }
        } catch (err) {
          console.error('Error saving workout:', err);
        }
      }

      // If room is multiplayer, end room in DB
      if (room && room.id !== 'demo-room-id' && room.host_id === user?.id) {
        await supabase
          .from('game_rooms')
          .update({ status: 'ended', ended_at: new Date().toISOString() })
          .eq('id', room.id);
      }

      // Store local results in sessionStorage for ResultsPage fallback
      sessionStorage.setItem(
        `workout_${workoutId}`,
        JSON.stringify({
          workoutId,
          victory: isVictory,
          roomCode,
          exercise: selectedExerciseRef.current,
          duration_seconds: durationSeconds,
          total_reps: results.length,
          valid_reps: validCount,
          average_form_score: avgForm,
          calories_estimate: calories,
          damage_dealt: totalDamageRef.current,
          max_combo: maxCombo,
          rep_results: results,
        })
      );

      // Auto redirect to results after a victory/defeat delay
      setTimeout(() => {
        navigate(`/results/${workoutId}`, {
          state: {
            workoutId,
            victory: isVictory,
            total_reps: results.length,
            valid_reps: validCount,
            average_form_score: avgForm,
            damage_dealt: totalDamageRef.current,
            rep_results: results,
          },
        });
      }, 3500);
    },
    [battleEnded, maxCombo, navigate, playSound, room, roomCode, stop, user]
  );

  // Manual Trigger to start camera if needed
  const handleStartCamera = () => {
    const video = document.getElementById('battle-pose-video') as HTMLVideoElement;
    const canvas = document.getElementById('battle-pose-canvas') as HTMLCanvasElement;
    if (video && canvas) {
      start(video, canvas);
    }
  };

  const bossHpPercent = Math.max(0, Math.min(100, Math.round((bossHp / maxBossHp) * 100)));

  return (
    <div className="min-h-screen bg-background text-foreground relative overflow-hidden flex flex-col">
      {/* Background ambient lighting */}
      <div className="absolute inset-0 grid-bg opacity-15 pointer-events-none" />
      <div
        className={cn(
          'absolute top-0 left-1/2 -translate-x-1/2 w-full max-w-4xl h-80 rounded-full blur-[140px] pointer-events-none transition-all duration-700',
          bossState === 'raging'
            ? 'bg-destructive/30'
            : bossHpPercent < 50
            ? 'bg-warning/20'
            : 'bg-primary/15'
        )}
      />

      {/* 3-2-1 Countdown Overlay */}
      {countdown !== null && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-background/90 backdrop-blur-md animate-fade-in">
          <div className="text-center">
            <div className="text-xs uppercase tracking-widest text-primary font-bold mb-4">PREPARE YOUR STANCE</div>
            <div className="font-display text-9xl font-black text-primary text-glow-primary animate-scale-in">
              {countdown === 0 ? 'FIGHT!' : countdown}
            </div>
            <p className="text-muted-foreground mt-4 text-lg">Position your body clearly in camera view</p>
          </div>
        </div>
      )}

      {/* Battle End Modal Overlay */}
      {battleEnded && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-background/90 backdrop-blur-md animate-fade-in">
          <div className="max-w-md w-full mx-4 rounded-2xl border border-primary/40 bg-card p-8 text-center shadow-2xl">
            <div className="inline-flex h-20 w-20 items-center justify-center rounded-2xl bg-primary/20 border border-primary/40 mb-6 animate-bounce">
              {victory ? <Trophy className="h-10 w-10 text-primary" /> : <Flame className="h-10 w-10 text-destructive" />}
            </div>
            <h2 className="font-display text-4xl font-black mb-2 tracking-wide">
              {victory ? <span className="text-primary text-glow-primary">BOSS DEFEATED!</span> : <span className="text-destructive">TIME EXPIRED!</span>}
            </h2>
            <p className="text-muted-foreground mb-6">
              {victory ? 'Incredible performance! The boss has been crushed.' : 'Good effort! Check your form insights and strike back.'}
            </p>
            <div className="grid grid-cols-3 gap-3 rounded-xl bg-secondary/50 p-4 mb-6">
              <div>
                <div className="text-xs text-muted-foreground">Total Reps</div>
                <div className="font-display text-2xl font-bold">{repCount}</div>
              </div>
              <div>
                <div className="text-xs text-muted-foreground">Avg Form</div>
                <div className="font-display text-2xl font-bold text-accent">{currentFormScore}%</div>
              </div>
              <div>
                <div className="text-xs text-muted-foreground">Damage</div>
                <div className="font-display text-2xl font-bold text-primary">{totalDamage}</div>
              </div>
            </div>
            <div className="text-xs text-muted-foreground animate-pulse">Loading AI Coaching & Results...</div>
          </div>
        </div>
      )}

      {/* Top Header: Room Code, Timer, Audio */}
      <header className="border-b border-border bg-card/60 backdrop-blur-md px-4 py-3 sticky top-0 z-30">
        <div className="max-w-7xl mx-auto flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="flex items-center gap-2 rounded-lg bg-secondary/60 px-3 py-1.5 border border-border">
              <span className="text-xs font-semibold text-muted-foreground">ROOM</span>
              <span className="font-display font-bold text-primary tracking-wider">{roomCode || 'SOLO'}</span>
            </div>
            <div className="hidden sm:flex items-center gap-1.5 rounded-lg bg-secondary/40 px-3 py-1.5 border border-border text-xs text-muted-foreground">
              <Users className="h-3.5 w-3.5 text-accent" />
              <span>{players.length} Player{players.length > 1 ? 's' : ''}</span>
            </div>
          </div>

          {/* Battle Timer Bar */}
          <div className="flex items-center gap-2">
            <div className="flex items-center gap-2 rounded-lg bg-secondary/60 px-4 py-1.5 border border-border">
              <Timer className={cn('h-4 w-4', battleTimeLeft <= 20 ? 'text-destructive animate-pulse' : 'text-primary')} />
              <span className={cn('font-display font-bold text-lg tracking-wider', battleTimeLeft <= 20 && 'text-destructive')}>
                {Math.floor(battleTimeLeft / 60)}:{String(battleTimeLeft % 60).padStart(2, '0')}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={() => setSoundEnabled(!soundEnabled)}
              className="rounded-lg bg-secondary/50 p-2 text-muted-foreground hover:text-foreground transition-all"
              title="Toggle Audio Effects"
            >
              {soundEnabled ? <Volume2 className="h-4 w-4 text-primary" /> : <VolumeX className="h-4 w-4" />}
            </button>
            <button
              onClick={() => endBattle(false)}
              className="rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-1.5 text-xs font-semibold text-destructive hover:bg-destructive/20 transition-all"
            >
              Surrender
            </button>
          </div>
        </div>
      </header>

      {/* Main Battle Arena */}
      <div className="flex-1 max-w-7xl w-full mx-auto p-4 md:p-6 grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left Column: Boss Status & Visual Arena (lg:col-span-7) */}
        <div className="lg:col-span-7 flex flex-col gap-4">
          {/* Boss Display Card */}
          <div
            className={cn(
              'relative rounded-2xl border bg-card/80 backdrop-blur-xl p-6 overflow-hidden transition-all duration-300',
              bossShake ? 'animate-shake border-destructive/60 shadow-[0_0_30px_hsl(var(--destructive)/0.3)]' : 'border-border',
              bossState === 'raging' && 'border-destructive/40 shadow-[0_0_20px_hsl(var(--destructive)/0.2)]'
            )}
          >
            {/* Floating Damage Text Container */}
            <div className="absolute inset-0 pointer-events-none z-20">
              {floatingTexts.map((ft) => (
                <div
                  key={ft.id}
                  style={{ left: `${ft.x}%`, top: `${ft.y}%` }}
                  className={cn(
                    'absolute -translate-x-1/2 -translate-y-1/2 font-display text-2xl md:text-3xl font-black tracking-wider animate-float-up pointer-events-none',
                    ft.type === 'crit' && 'text-primary text-glow-primary scale-125',
                    ft.type === 'strong' && 'text-accent text-glow-accent',
                    ft.type === 'weak' && 'text-warning',
                    ft.type === 'shield' && 'text-sky-400',
                    ft.type === 'energy' && 'text-yellow-400',
                    ft.type === 'invalid' && 'text-destructive text-sm'
                  )}
                >
                  {ft.text}
                </div>
              ))}
            </div>

            {/* Boss Header & Health Bar */}
            <div className="mb-4">
              <div className="flex items-center justify-between mb-2">
                <div className="flex items-center gap-3">
                  <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-destructive/20 border border-destructive/40 text-xl font-bold">
                    👹
                  </div>
                  <div>
                    <h2 className="font-display text-xl md:text-2xl font-black tracking-wide flex items-center gap-2">
                      TITANUS PRIMUS
                      {bossState === 'raging' && (
                        <span className="rounded-full bg-destructive/20 border border-destructive/40 px-2 py-0.5 text-xs text-destructive font-mono animate-pulse">
                          ENRAGED
                        </span>
                      )}
                    </h2>
                    <p className="text-xs text-muted-foreground font-mono">Cybernetic Exercise Boss • Tier 1</p>
                  </div>
                </div>

                <div className="text-right">
                  <div className="font-display text-2xl font-black tracking-wider">
                    <span className={cn(bossHpPercent < 30 ? 'text-destructive' : 'text-foreground')}>{bossHp}</span>
                    <span className="text-muted-foreground text-sm font-normal"> / {maxBossHp} HP</span>
                  </div>
                  <div className="text-xs text-muted-foreground">{bossHpPercent}% Health</div>
                </div>
              </div>

              {/* HP Bar */}
              <div className="relative h-5 w-full rounded-full bg-secondary/80 overflow-hidden border border-border p-0.5">
                <div
                  className={cn(
                    'h-full rounded-full transition-all duration-300 relative',
                    bossHpPercent > 50
                      ? 'bg-gradient-to-r from-emerald-500 to-primary'
                      : bossHpPercent > 25
                      ? 'bg-gradient-to-r from-amber-500 to-warning'
                      : 'bg-gradient-to-r from-red-600 to-destructive animate-pulse'
                  )}
                  style={{ width: `${bossHpPercent}%` }}
                >
                  <div className="absolute inset-0 bg-white/20 scanline" />
                </div>
              </div>
            </div>

            {/* Boss Character Visual Illustration */}
            <div className="relative flex items-center justify-center py-6 min-h-[200px]">
              <div
                className={cn(
                  'relative transition-all duration-300 transform',
                  bossShake && 'scale-95 translate-y-1',
                  bossState === 'raging' && 'scale-105'
                )}
              >
                {/* SVG Boss Avatar */}
                <div className="w-48 h-48 md:w-56 md:h-56 relative flex items-center justify-center">
                  <div
                    className={cn(
                      'absolute inset-0 rounded-full blur-2xl transition-all duration-500',
                      bossState === 'raging'
                        ? 'bg-destructive/40 animate-pulse'
                        : bossHpPercent < 50
                        ? 'bg-warning/20'
                        : 'bg-primary/20'
                    )}
                  />
                  <svg viewBox="0 0 200 200" className="w-full h-full relative z-10 drop-shadow-2xl">
                    <defs>
                      <linearGradient id="bossArmor" x1="0%" y1="0%" x2="100%" y2="100%">
                        <stop offset="0%" stopColor="#1e293b" />
                        <stop offset="50%" stopColor="#0f172a" />
                        <stop offset="100%" stopColor="#020617" />
                      </linearGradient>
                      <linearGradient id="bossCore" x1="0%" y1="0%" x2="100%" y2="100%">
                        <stop offset="0%" stopColor={bossState === 'raging' ? '#ef4444' : '#10b981'} />
                        <stop offset="100%" stopColor={bossState === 'raging' ? '#7f1d1d' : '#047857'} />
                      </linearGradient>
                    </defs>

                    {/* Shoulder Pads */}
                    <polygon points="30,80 15,120 50,110" fill="#334155" stroke="#475569" strokeWidth="2" />
                    <polygon points="170,80 185,120 150,110" fill="#334155" stroke="#475569" strokeWidth="2" />

                    {/* Torso */}
                    <polygon points="50,60 150,60 160,150 100,180 40,150" fill="url(#bossArmor)" stroke="#0ea5e9" strokeWidth="3" />

                    {/* Glowing Core Reactor */}
                    <polygon points="100,90 125,120 100,145 75,120" fill="url(#bossCore)" stroke="#38bdf8" strokeWidth="2">
                      <animate attributeName="opacity" values="0.7;1;0.7" dur="2s" repeatCount="indefinite" />
                    </polygon>

                    {/* Head / Mask */}
                    <polygon points="75,25 125,25 135,65 100,85 65,65" fill="#1e293b" stroke="#0ea5e9" strokeWidth="3" />

                    {/* Glowing Eyes */}
                    <circle cx="85" cy="50" r="5" fill={bossState === 'raging' ? '#ff0033' : '#00ffcc'}>
                      <animate attributeName="r" values="4;6;4" dur="1.5s" repeatCount="indefinite" />
                    </circle>
                    <circle cx="115" cy="50" r="5" fill={bossState === 'raging' ? '#ff0033' : '#00ffcc'}>
                      <animate attributeName="r" values="4;6;4" dur="1.5s" repeatCount="indefinite" />
                    </circle>

                    {/* Cyber Horns */}
                    <path d="M 65 30 Q 50 10 40 5 Q 55 15 75 25" fill="#475569" />
                    <path d="M 135 30 Q 150 10 160 5 Q 145 15 125 25" fill="#475569" />
                  </svg>
                </div>
              </div>
            </div>

            {/* Combat Stats Ticker under Boss */}
            <div className="grid grid-cols-4 gap-2 border-t border-border/60 pt-4">
              <div className="text-center">
                <div className="text-[11px] text-muted-foreground uppercase font-mono">My Reps</div>
                <div className="font-display text-xl font-black text-primary">{validReps} <span className="text-xs text-muted-foreground font-normal">/ {repCount}</span></div>
              </div>
              <div className="text-center">
                <div className="text-[11px] text-muted-foreground uppercase font-mono">My Damage</div>
                <div className="font-display text-xl font-black text-accent">{totalDamage}</div>
              </div>
              <div className="text-center">
                <div className="text-[11px] text-muted-foreground uppercase font-mono">Combo</div>
                <div className="font-display text-xl font-black text-warning">
                  {combo}x <span className="text-xs text-muted-foreground font-normal">(max {maxCombo})</span>
                </div>
              </div>
              <div className="text-center">
                <div className="text-[11px] text-muted-foreground uppercase font-mono">Form Score</div>
                <div className="font-display text-xl font-black" style={{ color: lastQualityColor || 'var(--primary)' }}>
                  {currentFormScore}%
                </div>
              </div>
            </div>
          </div>

          {/* Combat Log / Realtime Activity Feed */}
          <div className="rounded-2xl border border-border bg-card/60 backdrop-blur-md p-4 flex-1 min-h-[160px] flex flex-col">
            <div className="flex items-center justify-between mb-2">
              <div className="flex items-center gap-2">
                <Activity className="h-4 w-4 text-primary" />
                <span className="font-display text-xs font-bold tracking-wider uppercase text-muted-foreground">
                  BATTLE COMBAT FEED
                </span>
              </div>
              <span className="text-[10px] text-muted-foreground font-mono">Real-time Sync</span>
            </div>
            <div className="flex-1 overflow-y-auto max-h-36 space-y-1.5 pr-1 font-mono text-xs">
              {combatLog.length === 0 ? (
                <div className="text-muted-foreground text-center py-4">Waiting for first strike... Perform a rep!</div>
              ) : (
                combatLog.map((log) => (
                  <div key={log.id} className="flex items-center justify-between py-0.5 border-b border-border/30 last:border-0">
                    <span className={cn('truncate', log.color || 'text-foreground')}>{log.text}</span>
                    <span className="text-[10px] text-muted-foreground ml-2 shrink-0">{log.time}</span>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>

        {/* Right Column: Camera, AI Pose Skeleton, Exercise Controls (lg:col-span-5) */}
        <div className="lg:col-span-5 flex flex-col gap-4">
          {/* Camera Viewport Card */}
          <div className="rounded-2xl border border-border bg-card/80 backdrop-blur-xl p-4 overflow-hidden flex flex-col">
            <div className="flex items-center justify-between mb-3">
              <div className="flex items-center gap-2">
                <span className="flex h-2.5 w-2.5 rounded-full bg-primary animate-glow-pulse" />
                <span className="font-display text-xs font-bold tracking-wider uppercase">
                  AI POSE CONTROLLER
                </span>
              </div>
              <div className="flex items-center gap-2 text-xs font-mono text-muted-foreground">
                <Gauge className="h-3.5 w-3.5 text-accent" />
                <span>{fps} FPS</span>
              </div>
            </div>

            {/* Video & Skeleton Overlay Viewport */}
            <div className="relative aspect-[4/3] w-full rounded-xl overflow-hidden bg-black/60 border border-border/80 flex items-center justify-center">
              <video
                id="battle-pose-video"
                playsInline
                muted
                className="absolute inset-0 w-full h-full object-cover transform -scale-x-100"
              />
              <canvas
                id="battle-pose-canvas"
                className="absolute inset-0 w-full h-full object-cover transform -scale-x-100 z-10 pointer-events-none"
              />

              {/* Camera Error or Off fallback */}
              {cameraError && (
                <div className="absolute inset-0 flex flex-col items-center justify-center p-4 bg-background/90 text-center z-20">
                  <CameraOff className="h-8 w-8 text-destructive mb-2" />
                  <p className="text-xs text-destructive mb-3">{cameraError}</p>
                  <button
                    onClick={handleStartCamera}
                    className="rounded-lg bg-primary px-3 py-1.5 text-xs font-bold text-primary-foreground"
                  >
                    Retry Camera
                  </button>
                </div>
              )}

              {/* Real-time On-Camera HUD Overlay */}
              <div className="absolute top-2 left-2 z-20 flex flex-col gap-1 pointer-events-none">
                <div className="rounded-md bg-black/70 backdrop-blur-md px-2.5 py-1 border border-white/10 text-[11px] font-mono text-white flex items-center gap-1.5">
                  <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
                  <span>State: <b className="uppercase text-primary">{repStateLabel}</b></span>
                </div>
                <div className="rounded-md bg-black/70 backdrop-blur-md px-2.5 py-1 border border-white/10 text-[11px] font-mono text-white">
                  Motion Conf: <b>{Math.round(detectionConfidence * 100)}%</b>
                </div>
              </div>

              {/* Form Quality Badge Popup */}
              {lastQuality && (
                <div
                  className="absolute bottom-2 left-2 right-2 z-20 rounded-lg bg-black/80 backdrop-blur-md p-2 border border-white/10 flex items-center justify-between animate-fade-in"
                >
                  <div className="flex items-center gap-2">
                    <span
                      className="h-2.5 w-2.5 rounded-full"
                      style={{ backgroundColor: lastQualityColor || 'var(--primary)' }}
                    />
                    <span className="font-display text-xs font-bold" style={{ color: lastQualityColor || 'var(--primary)' }}>
                      {lastQuality}
                    </span>
                  </div>
                  <span className="font-mono text-xs font-bold text-white">{currentFormScore}/100</span>
                </div>
              )}
            </div>

            {/* Error correction toast cue below video */}
            {recentErrors.length > 0 && (
              <div className="mt-2 rounded-lg bg-destructive/10 border border-destructive/30 px-3 py-1.5 flex items-center gap-2 text-xs text-destructive">
                <AlertCircle className="h-3.5 w-3.5 shrink-0" />
                <span className="truncate">Correction: {FORM_ERROR_LABELS[recentErrors[0]] || recentErrors[0]}</span>
              </div>
            )}
          </div>

          {/* Exercise Game Action Controls */}
          <div className="rounded-2xl border border-border bg-card/80 backdrop-blur-xl p-4 flex flex-col gap-3">
            <div className="flex items-center justify-between">
              <span className="font-display text-xs font-bold uppercase tracking-wider text-muted-foreground">
                EXERCISE ATTACK MODE
              </span>
              <button
                onClick={() => setAutoDetectExercise(!autoDetectExercise)}
                className={cn(
                  'rounded-md px-2.5 py-1 text-[11px] font-mono font-semibold transition-all border',
                  autoDetectExercise
                    ? 'bg-accent/20 border-accent/40 text-accent'
                    : 'bg-secondary/40 border-border text-muted-foreground hover:text-foreground'
                )}
              >
                Auto-Detect: {autoDetectExercise ? 'ON' : 'OFF'}
              </button>
            </div>

            {/* Exercise Selector Buttons */}
            <div className="grid grid-cols-2 gap-2">
              {(['push_up', 'squat', 'jumping_jack', 'lunge'] as ExerciseType[]).map((ex) => {
                const action = EXERCISE_GAME_ACTIONS[ex];
                const active = selectedExercise === ex;
                return (
                  <button
                    key={ex}
                    onClick={() => {
                      setSelectedExercise(ex);
                      setAutoDetectExercise(false);
                    }}
                    className={cn(
                      'relative rounded-xl border p-2.5 text-left transition-all flex items-center justify-between',
                      active
                        ? 'border-primary bg-primary/10 shadow-[0_0_15px_hsl(var(--primary)/0.2)]'
                        : 'border-border bg-secondary/30 hover:bg-secondary/60 hover:border-border/80'
                    )}
                  >
                    <div>
                      <div className="text-xs font-bold">{EXERCISE_LABELS[ex]}</div>
                      <div className="text-[10px] text-muted-foreground font-mono flex items-center gap-1 mt-0.5">
                        <span className="font-semibold" style={{ color: action.color }}>{action.label}</span>
                      </div>
                    </div>
                    {ex === 'push_up' && <Swords className="h-4 w-4 text-destructive" />}
                    {ex === 'squat' && <Shield className="h-4 w-4 text-accent" />}
                    {ex === 'jumping_jack' && <Zap className="h-4 w-4 text-warning" />}
                    {ex === 'lunge' && <Flame className="h-4 w-4 text-emerald-400" />}
                  </button>
                );
              })}
            </div>

            {/* Shield & Energy Gauge Bars */}
            <div className="grid grid-cols-2 gap-3 pt-1 border-t border-border/50">
              <div>
                <div className="flex items-center justify-between text-[11px] font-mono text-muted-foreground mb-1">
                  <span className="flex items-center gap-1 text-sky-400">
                    <Shield className="h-3 w-3" /> Shield
                  </span>
                  <span>{shieldPoints}%</span>
                </div>
                <div className="h-2 w-full rounded-full bg-secondary overflow-hidden">
                  <div className="h-full bg-sky-400 transition-all" style={{ width: `${shieldPoints}%` }} />
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between text-[11px] font-mono text-muted-foreground mb-1">
                  <span className="flex items-center gap-1 text-yellow-400">
                    <Zap className="h-3 w-3" /> Special
                  </span>
                  <span>{energyPoints}%</span>
                </div>
                <div className="h-2 w-full rounded-full bg-secondary overflow-hidden">
                  <div
                    className={cn(
                      'h-full transition-all',
                      energyPoints >= 50 ? 'bg-yellow-400 animate-pulse' : 'bg-yellow-500/60'
                    )}
                    style={{ width: `${energyPoints}%` }}
                  />
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
