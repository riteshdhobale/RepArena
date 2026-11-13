import { useEffect, useState, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '@/hooks/use-auth';
import { supabase } from '@/lib/supabase';
import { Swords, Users, Plus, LogIn, Copy, Check, Loader2, Crown, Clock } from 'lucide-react';
import { toast } from 'sonner';
import { cn } from '@/lib/utils';
import type { GameRoom, GamePlayer } from '@/lib/types';

function generateRoomCode(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let code = '';
  for (let i = 0; i < 6; i++) {
    code += chars[Math.floor(Math.random() * chars.length)];
  }
  return code;
}

export default function GameLobbyPage() {
  const { user, profile } = useAuth();
  const navigate = useNavigate();
  const [mode, setMode] = useState<'create' | 'join'>('create');
  const [roomCode, setRoomCode] = useState('');
  const [maxPlayers, setMaxPlayers] = useState(4);
  const [gameDuration, setGameDuration] = useState(120);
  const [bossHp, setBossHp] = useState(1000);
  const [creating, setCreating] = useState(false);
  const [joining, setJoining] = useState(false);
  const [activeRoom, setActiveRoom] = useState<GameRoom | null>(null);
  const [players, setPlayers] = useState<GamePlayer[]>([]);
  const [copied, setCopied] = useState(false);

  // Load existing room if user is in one
  useEffect(() => {
    if (!user) return;
    (async () => {
      const { data: existingPlayer } = await supabase
        .from('game_players')
        .select('room_id')
        .eq('user_id', user.id)
        .maybeSingle();

      if (existingPlayer) {
        const { data: room } = await supabase
          .from('game_rooms')
          .select('*')
          .eq('id', existingPlayer.room_id)
          .maybeSingle();
        if (room && room.status === 'waiting') {
          setActiveRoom(room as GameRoom);
        }
      }
    })();
  }, [user]);

  // Subscribe to room and players
  useEffect(() => {
    if (!activeRoom) return;

    const loadPlayers = async () => {
      const { data: rawPlayers } = await supabase
        .from('game_players')
        .select(`
          *,
          profiles!inner (username)
        `)
        .eq('room_id', activeRoom.id);

      if (rawPlayers) {
        setPlayers(rawPlayers.map((p: any) => ({
          id: p.id,
          room_id: p.room_id,
          user_id: p.user_id,
          username: p.profiles?.username ?? 'Unknown',
          is_ready: p.is_ready,
          reps: p.reps,
          damage: p.damage,
          score: p.score,
          joined_at: p.joined_at,
        })));
      }
    };

    loadPlayers();

    const playersChannel = supabase
      .channel(`room-players-${activeRoom.id}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'game_players', filter: `room_id=eq.${activeRoom.id}` }, loadPlayers)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'game_rooms', filter: `id=eq.${activeRoom.id}` }, (payload) => {
        if (payload.new) {
          const room = payload.new as GameRoom;
          if (room.status === 'countdown' || room.status === 'active') {
            navigate(`/battle/${room.room_code}`);
          }
          setActiveRoom(room);
        }
      })
      .subscribe();

    return () => {
      supabase.removeChannel(playersChannel);
    };
  }, [activeRoom, navigate]);

  const handleCreateRoom = async () => {
    if (!user) return;
    setCreating(true);
    const code = generateRoomCode();

    const { data: room, error } = await supabase
      .from('game_rooms')
      .insert({
        room_code: code,
        host_id: user.id,
        status: 'waiting',
        boss_hp: bossHp,
        max_players: maxPlayers,
        game_duration: gameDuration,
      })
      .select()
      .maybeSingle();

    if (error || !room) {
      toast.error('Failed to create room');
      setCreating(false);
      return;
    }

    const { error: playerError } = await supabase
      .from('game_players')
      .insert({
        room_id: room.id,
        user_id: user.id,
        is_ready: false,
      });

    if (playerError) {
      toast.error('Failed to join room');
      setCreating(false);
      return;
    }

    setActiveRoom(room as GameRoom);
    setCreating(false);
    toast.success(`Room ${code} created!`);
  };

  const handleJoinRoom = async () => {
    if (!user || !roomCode.trim()) return;
    setJoining(true);
    const code = roomCode.trim().toUpperCase();

    const { data: room, error } = await supabase
      .from('game_rooms')
      .select('*')
      .eq('room_code', code)
      .eq('status', 'waiting')
      .maybeSingle();

    if (error || !room) {
      toast.error('Room not found or already started');
      setJoining(false);
      return;
    }

    // Check if already in room
    const { data: existing } = await supabase
      .from('game_players')
      .select('id')
      .eq('room_id', room.id)
      .eq('user_id', user.id)
      .maybeSingle();

    if (!existing) {
      // Check player count
      const { count } = await supabase
        .from('game_players')
        .select('*', { count: 'exact', head: true })
        .eq('room_id', room.id);

      if (count && count >= room.max_players) {
        toast.error('Room is full');
        setJoining(false);
        return;
      }

      const { error: playerError } = await supabase
        .from('game_players')
        .insert({ room_id: room.id, user_id: user.id, is_ready: false });

      if (playerError) {
        toast.error('Failed to join room');
        setJoining(false);
        return;
      }
    }

    setActiveRoom(room as GameRoom);
    setJoining(false);
    toast.success(`Joined room ${code}!`);
  };

  const handleToggleReady = async () => {
    if (!user || !activeRoom) return;
    const player = players.find((p) => p.user_id === user.id);
    if (!player) return;
    await supabase.from('game_players').update({ is_ready: !player.is_ready }).eq('id', player.id);
  };

  const handleStartGame = async () => {
    if (!user || !activeRoom) return;
    const allReady = players.length >= 1 && players.every((p) => p.is_ready);
    if (!allReady) {
      toast.error('All players in the room must be ready');
      return;
    }
    try {
      await supabase.from('game_rooms').update({ status: 'countdown' }).eq('id', activeRoom.id);
    } catch {
      // offline fallback
    }
    navigate(`/battle/${activeRoom.room_code}`);
  };

  const handleLeaveRoom = async () => {
    if (!user || !activeRoom) return;
    try {
      await supabase.from('game_players').delete().eq('room_id', activeRoom.id).eq('user_id', user.id);
      if (activeRoom.host_id === user.id) {
        await supabase.from('game_rooms').delete().eq('id', activeRoom.id);
      }
    } catch {
      // offline fallback
    }
    setActiveRoom(null);
    setPlayers([]);
    toast.info('Left the room');
  };

  const handleCopyCode = () => {
    if (activeRoom) {
      navigator.clipboard.writeText(activeRoom.room_code);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }
  };

  const isHost = activeRoom?.host_id === user?.id;
  const allReady = players.length >= 1 && players.every((p) => p.is_ready);

  // In-room view
  if (activeRoom) {
    return (
      <div className="min-h-screen bg-background">
        <div className="mx-auto max-w-4xl px-4 py-8">
          <h1 className="font-display text-3xl md:text-4xl font-bold mb-2 text-center">
            Game <span className="text-primary">Lobby</span>
          </h1>

          {/* Room Code */}
          <div className="rounded-xl border border-primary/30 bg-gradient-to-br from-primary/10 to-transparent p-6 mb-6 text-center">
            <div className="text-sm font-semibold text-muted-foreground mb-2">ROOM CODE</div>
            <div className="flex items-center justify-center gap-3">
              <span className="font-display text-4xl md:text-5xl font-black tracking-widest text-primary text-glow-primary">
                {activeRoom.room_code}
              </span>
              <button onClick={handleCopyCode} className="rounded-lg bg-secondary/50 p-2 hover:bg-secondary transition-all">
                {copied ? <Check className="h-5 w-5 text-success" /> : <Copy className="h-5 w-5 text-foreground" />}
              </button>
            </div>
            <p className="text-sm text-muted-foreground mt-2">Share this code with friends to invite them</p>
          </div>

          {/* Room Settings */}
          <div className="grid grid-cols-3 gap-4 mb-6">
            <div className="rounded-lg border border-border bg-card/50 p-4 text-center">
              <Users className="h-5 w-5 text-accent mx-auto mb-2" />
              <div className="font-display text-xl font-bold">{players.length}/{activeRoom.max_players}</div>
              <div className="text-xs text-muted-foreground">Players</div>
            </div>
            <div className="rounded-lg border border-border bg-card/50 p-4 text-center">
              <Clock className="h-5 w-5 text-warning mx-auto mb-2" />
              <div className="font-display text-xl font-bold">{activeRoom.game_duration}s</div>
              <div className="text-xs text-muted-foreground">Duration</div>
            </div>
            <div className="rounded-lg border border-border bg-card/50 p-4 text-center">
              <Swords className="h-5 w-5 text-destructive mx-auto mb-2" />
              <div className="font-display text-xl font-bold">{activeRoom.boss_hp}</div>
              <div className="text-xs text-muted-foreground">Boss HP</div>
            </div>
          </div>

          {/* Player List */}
          <div className="rounded-xl border border-border bg-card/50 p-6 mb-6">
            <h3 className="font-display text-lg font-bold mb-4">Players</h3>
            <div className="space-y-3">
              {players.map((p) => (
                <div key={p.id} className="flex items-center justify-between rounded-lg bg-secondary/30 p-3">
                  <div className="flex items-center gap-3">
                    <div className="flex h-10 w-10 items-center justify-center rounded-full bg-primary/20 font-bold text-primary">
                      {p.username[0]?.toUpperCase()}
                    </div>
                    <div>
                      <div className="font-semibold flex items-center gap-2">
                        {p.username}
                        {activeRoom.host_id === p.user_id && (
                          <Crown className="h-4 w-4 text-warning" />
                        )}
                      </div>
                      {p.user_id === user?.id && <span className="text-xs text-muted-foreground">(You)</span>}
                    </div>
                  </div>
                  <div className={cn(
                    'rounded-md px-3 py-1 text-xs font-bold',
                    p.is_ready ? 'bg-success/15 text-success' : 'bg-muted/30 text-muted-foreground'
                  )}>
                    {p.is_ready ? 'READY' : 'NOT READY'}
                  </div>
                </div>
              ))}
              {players.length < activeRoom.max_players && (
                <div className="flex items-center justify-center rounded-lg border border-dashed border-border p-4 text-muted-foreground text-sm">
                  Waiting for more players to join...
                </div>
              )}
            </div>
          </div>

          {/* Actions */}
          <div className="flex gap-3">
            <button
              onClick={handleToggleReady}
              className={cn(
                'flex-1 rounded-lg py-3 text-sm font-bold transition-all',
                players.find((p) => p.user_id === user?.id)?.is_ready
                  ? 'bg-success/15 border border-success/30 text-success'
                  : 'bg-primary text-primary-foreground hover:shadow-[0_0_20px_hsl(var(--primary)/0.4)]'
              )}
            >
              {players.find((p) => p.user_id === user?.id)?.is_ready ? 'Not Ready' : 'Ready Up!'}
            </button>
            {isHost ? (
              <button
                onClick={handleStartGame}
                disabled={!allReady}
                className="flex-1 rounded-lg bg-destructive/15 border border-destructive/30 py-3 text-sm font-bold text-destructive disabled:opacity-40 hover:bg-destructive/25 transition-all"
              >
                Start Battle
              </button>
            ) : null}
            <button
              onClick={handleLeaveRoom}
              className="rounded-lg bg-secondary border border-border px-4 py-3 text-sm font-semibold text-muted-foreground hover:text-destructive transition-all"
            >
              Leave
            </button>
          </div>

          {!allReady && (
            <p className="text-center text-xs text-muted-foreground mt-4">
              Waiting for all players in room to click Ready
            </p>
          )}
        </div>
      </div>
    );
  }

  // Create/Join view
  return (
    <div className="min-h-screen bg-background">
      <div className="mx-auto max-w-2xl px-4 py-8">
        <h1 className="font-display text-3xl md:text-4xl font-bold mb-2 text-center">
          Boss <span className="text-primary">Battle</span>
        </h1>
        <p className="text-center text-muted-foreground mb-8">Create a room or join with a code</p>

        {/* Mode toggle */}
        <div className="flex rounded-lg bg-secondary/50 p-1 mb-6">
          <button
            onClick={() => setMode('create')}
            className={cn(
              'flex-1 flex items-center justify-center gap-2 rounded-md py-2.5 text-sm font-semibold transition-all',
              mode === 'create' ? 'bg-primary text-primary-foreground' : 'text-muted-foreground hover:text-foreground'
            )}
          >
            <Plus className="h-4 w-4" />
            Create Room
          </button>
          <button
            onClick={() => setMode('join')}
            className={cn(
              'flex-1 flex items-center justify-center gap-2 rounded-md py-2.5 text-sm font-semibold transition-all',
              mode === 'join' ? 'bg-primary text-primary-foreground' : 'text-muted-foreground hover:text-foreground'
            )}
          >
            <LogIn className="h-4 w-4" />
            Join Room
          </button>
        </div>

        {mode === 'create' ? (
          <div className="rounded-xl border border-border bg-card/50 p-6 space-y-6">
            <div>
              <label className="text-sm font-semibold mb-2 block">Max Players</label>
              <div className="grid grid-cols-3 gap-2">
                {[2, 3, 4].map((n) => (
                  <button
                    key={n}
                    onClick={() => setMaxPlayers(n)}
                    className={cn(
                      'rounded-lg border py-2.5 text-sm font-bold transition-all',
                      maxPlayers === n
                        ? 'border-primary bg-primary/10 text-primary'
                        : 'border-border bg-secondary/30 text-muted-foreground hover:text-foreground'
                    )}
                  >
                    {n} Players
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="text-sm font-semibold mb-2 block">Game Duration</label>
              <div className="grid grid-cols-4 gap-2">
                {[60, 90, 120, 180].map((d) => (
                  <button
                    key={d}
                    onClick={() => setGameDuration(d)}
                    className={cn(
                      'rounded-lg border py-2.5 text-sm font-bold transition-all',
                      gameDuration === d
                        ? 'border-primary bg-primary/10 text-primary'
                        : 'border-border bg-secondary/30 text-muted-foreground hover:text-foreground'
                    )}
                  >
                    {d}s
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="text-sm font-semibold mb-2 block">Boss HP</label>
              <div className="grid grid-cols-3 gap-2">
                {[500, 1000, 2000].map((hp) => (
                  <button
                    key={hp}
                    onClick={() => setBossHp(hp)}
                    className={cn(
                      'rounded-lg border py-2.5 text-sm font-bold transition-all',
                      bossHp === hp
                        ? 'border-primary bg-primary/10 text-primary'
                        : 'border-border bg-secondary/30 text-muted-foreground hover:text-foreground'
                    )}
                  >
                    {hp} HP
                  </button>
                ))}
              </div>
            </div>

            <button
              onClick={handleCreateRoom}
              disabled={creating}
              className="w-full inline-flex items-center justify-center gap-2 rounded-lg bg-primary py-3 text-sm font-bold text-primary-foreground hover:shadow-[0_0_20px_hsl(var(--primary)/0.4)] transition-all disabled:opacity-50"
            >
              {creating ? <Loader2 className="h-4 w-4 animate-spin" /> : <><Plus className="h-4 w-4" /> Create Room</>}
            </button>
          </div>
        ) : (
          <div className="rounded-xl border border-border bg-card/50 p-6 space-y-4">
            <div>
              <label className="text-sm font-semibold mb-2 block">Enter Room Code</label>
              <input
                type="text"
                value={roomCode}
                onChange={(e) => setRoomCode(e.target.value.toUpperCase())}
                maxLength={6}
                placeholder="ABCDEF"
                className="w-full rounded-lg border border-input bg-background px-4 py-3 text-center font-display text-2xl font-bold tracking-widest text-foreground placeholder:text-muted-foreground/50 focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary transition-all uppercase"
              />
            </div>
            <button
              onClick={handleJoinRoom}
              disabled={joining || roomCode.length < 6}
              className="w-full inline-flex items-center justify-center gap-2 rounded-lg bg-primary py-3 text-sm font-bold text-primary-foreground hover:shadow-[0_0_20px_hsl(var(--primary)/0.4)] transition-all disabled:opacity-50"
            >
              {joining ? <Loader2 className="h-4 w-4 animate-spin" /> : <><LogIn className="h-4 w-4" /> Join Room</>}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
