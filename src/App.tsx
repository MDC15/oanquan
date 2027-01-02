import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Volume2,
  VolumeX,
  Pause,
  Lightbulb,
  Smile,
  Eye,
  ChevronDown,
  ChevronUp,
  Users,
  Bot,
  Play,
  ArrowLeft,
  ArrowRight,
  Palette,
  Music,
  HelpCircle,
} from 'lucide-react';
import {
  createInitialGameState,
  executeMove,
  getValidPits,
  previewMove,
  screenHorizontalToDir,
} from './game/rules';
import { chooseAiMove, getHintMove } from './game/ai';
import { GameAudio } from './game/audio';
import { GameNetClient } from './game/netClient';
import { OAnQuanEngine, type CameraPreset } from './game/three/engine';
import { BOARD_THEMES } from './game/three/themes';
import {
  REACTIONS,
  type AiDifficulty,
  type AppScreen,
  type BoardThemeId,
  type GameMode,
  type GameState,
  type Language,
  type MoveDirection,
  type MoveStep,
  type PlayerId,
  type RuleOptions,
} from './game/types';
import {
  randomRpsChoice,
  resolveRps,
  type RpsChoice,
} from './game/rps';
import type { PublicRoomSummary, RoomSnapshot, ServerToClientMessage } from './game/netTypes';
import { TitleEmblem } from './components/TitleEmblem';
import { LobbyModal } from './components/LobbyModal';
import { StatusModal } from './components/StatusModal';
import { RulesModal } from './components/RulesModal';
import { RpsModal, type LocalRpsView } from './components/RpsModal';
import { QuanStoneIcon, ReactionSvg } from './components/ReactionIcons';

interface FloatingCallout {
  id: number;
  text: string;
  x: number;
  y: number;
  accent: 'gold' | 'quan' | 'jade';
}

interface FloatingReaction {
  id: number;
  seat: PlayerId;
  reactionId: string;
}

const THEME_ORDER: BoardThemeId[] = ['rosewood', 'lacquer', 'jade'];

function getSavedPlayerName(): string {
  try {
    return window.localStorage.getItem('oaq_name') || 'Bạn';
  } catch {
    return 'Bạn';
  }
}

export default function App() {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<OAnQuanEngine | null>(null);
  const audioRef = useRef<GameAudio | null>(null);
  const netRef = useRef<GameNetClient | null>(null);
  const badgeElsRef = useRef<Array<HTMLDivElement | null>>(Array(12).fill(null));
  const aiTimerRef = useRef<number | null>(null);
  const calloutIdRef = useRef(1);
  const reactionIdRef = useRef(1);

  const [screen, setScreen] = useState<AppScreen>('title');
  const [mode, setMode] = useState<GameMode>('ai');
  const [aiDifficulty, setAiDifficulty] = useState<AiDifficulty>('medium');
  const [themeId, setThemeId] = useState<BoardThemeId>('rosewood');
  const [cameraPreset, setCameraPreset] = useState<CameraPreset>('classic');
  const [lang, setLang] = useState<Language>('vi');
  const [muted, setMuted] = useState(false);
  const [ambientOn, setAmbientOn] = useState(true);
  const [dockOpen, setDockOpen] = useState(true);
  const [reactionsOpen, setReactionsOpen] = useState(false);
  const [themeMenuOpen, setThemeMenuOpen] = useState(false);
  const [rulesOpen, setRulesOpen] = useState(false);
  const [rpsOpen, setRpsOpen] = useState(false);
  const [onlineMyRpsPicked, setOnlineMyRpsPicked] = useState(false);
  const [localRps, setLocalRps] = useState<LocalRpsView>({
    round: 1,
    phase: 'choosing',
    activeSeat: 0,
    picked: [false, false],
    myChoice: null,
    lastResult: null,
    shakeBeat: 0,
  });

  const [rules, setRules] = useState<RuleOptions>({ allowQuanNon: true, quanValue: 10 });
  const [gameState, setGameState] = useState<GameState>(() => createInitialGameState());
  const [selectedPit, setSelectedPit] = useState<number | null>(null);
  const [previewSide, setPreviewSide] = useState<'left' | 'right' | null>(null);
  const [hintMove, setHintMove] = useState<{ pitIndex: number; dir: MoveDirection } | null>(null);
  const [animating, setAnimating] = useState(false);

  const rpsTimersRef = useRef<number[]>([]);
  const localRpsP0Ref = useRef<RpsChoice | null>(null);
  const localRpsModeRef = useRef<GameMode>('ai');
  const localRpsDiffRef = useRef<AiDifficulty | undefined>(undefined);
  const lastOnlineRpsKeyRef = useRef<string>('');

  const [callouts, setCallouts] = useState<FloatingCallout[]>([]);
  const [reactions, setReactions] = useState<FloatingReaction[]>([]);

  // Online multiplayer state
  const [lobbyOpen, setLobbyOpen] = useState(false);
  const [playerName, setPlayerName] = useState<string>(getSavedPlayerName);
  const [roomIsPrivate, setRoomIsPrivate] = useState(false);
  const [openRooms, setOpenRooms] = useState<PublicRoomSummary[]>([]);
  const [queueCount, setQueueCount] = useState(0);
  const [netConnected, setNetConnected] = useState(false);
  const [waitingQueue, setWaitingQueue] = useState(false);
  const [activeRoom, setActiveRoom] = useState<RoomSnapshot | null>(null);
  const [mySeat, setMySeat] = useState<PlayerId>(0);
  const [netError, setNetError] = useState<string | null>(null);
  const [onlineNotice, setOnlineNotice] = useState<string | null>(null);
  const [timerPct, setTimerPct] = useState<number>(100);
  const [timerSec, setTimerSec] = useState<number>(35);
  const noticeTimerRef = useRef<number | null>(null);

  // Refs for stable event callbacks inside Three.js & WebSocket closures
  const stateRef = useRef({
    screen,
    mode,
    gameState,
    selectedPit,
    animating,
    mySeat,
    aiDifficulty,
    lang,
    activeRoom,
    rules,
  });
  stateRef.current = {
    screen,
    mode,
    gameState,
    selectedPit,
    animating,
    mySeat,
    aiDifficulty,
    lang,
    activeRoom,
    rules,
  };

  const pendingOnlineMoveRef = useRef<{ nextState: GameState; seq: number } | null>(null);
  const lastAppliedSeqRef = useRef<number>(0);

  const isVi = lang === 'vi';

  const viewerSeat: PlayerId = mode === 'online' ? mySeat : 0;
  const playerNames: [string, string] = useMemo(() => {
    if (mode === 'online' && activeRoom) {
      const p0 = activeRoom.players.find((p) => p.seat === 0);
      const p1 = activeRoom.players.find((p) => p.seat === 1);
      return [
        p0?.name || (isVi ? 'Người chơi 1' : 'Player 1'),
        p1?.name || (isVi ? 'Đang đợi...' : 'Waiting...'),
      ];
    }
    if (mode === 'local') {
      return isVi ? ['Nam (P1)', 'Bắc (P2)'] : ['South (P1)', 'North (P2)'];
    }
    const aiLabel =
      aiDifficulty === 'easy'
        ? isVi
          ? 'Máy · Dễ'
          : 'AI · Easy'
        : aiDifficulty === 'hard'
          ? isVi
            ? 'Máy · Khó'
            : 'AI · Hard'
          : isVi
            ? 'Máy · Vừa'
            : 'AI · Medium';
    return [playerName || (isVi ? 'Bạn' : 'You'), aiLabel];
  }, [mode, activeRoom, isVi, aiDifficulty, playerName]);

  const isMyTurn = useMemo(() => {
    if (screen !== 'playing' || animating || gameState.phase !== 'playing') return false;
    if (mode === 'local') return true;
    if (mode === 'ai') return gameState.turn === 0;
    return gameState.turn === mySeat;
  }, [screen, animating, gameState.phase, gameState.turn, mode, mySeat]);

  const validPits = useMemo(() => {
    if (!isMyTurn) return [];
    return getValidPits(gameState, gameState.turn);
  }, [isMyTurn, gameState]);

  const leftPreview = useMemo(() => {
    if (selectedPit === null || !isMyTurn) return null;
    const dir = screenHorizontalToDir('left', viewerSeat, selectedPit);
    return previewMove(gameState, selectedPit, dir);
  }, [selectedPit, isMyTurn, viewerSeat, gameState]);

  const rightPreview = useMemo(() => {
    if (selectedPit === null || !isMyTurn) return null;
    const dir = screenHorizontalToDir('right', viewerSeat, selectedPit);
    return previewMove(gameState, selectedPit, dir);
  }, [selectedPit, isMyTurn, viewerSeat, gameState]);

  // Mirror state to document.body.dataset.state for shell & test visibility
  useEffect(() => {
    document.body.dataset.state = screen;
  }, [screen]);

  const pushCallout = useCallback((text: string, x: number, y: number, accent: FloatingCallout['accent']) => {
    const id = calloutIdRef.current++;
    setCallouts((prev) => [...prev.slice(-4), { id, text, x, y, accent }]);
    window.setTimeout(() => {
      setCallouts((prev) => prev.filter((c) => c.id !== id));
    }, 1350);
  }, []);

  const pushReaction = useCallback((seat: PlayerId, reactionId: string) => {
    const id = reactionIdRef.current++;
    audioRef.current?.playReaction();
    setReactions((prev) => [...prev.slice(-3), { id, seat, reactionId }]);
    window.setTimeout(() => {
      setReactions((prev) => prev.filter((r) => r.id !== id));
    }, 2400);
  }, []);

  const clearRpsTimers = useCallback(() => {
    for (const id of rpsTimersRef.current) {
      window.clearTimeout(id);
    }
    rpsTimersRef.current = [];
  }, []);

  const pendingLocalStateRef = useRef<GameState | null>(null);
  const executeLocalMoveTracked = useCallback((pitIndex: number, dir: MoveDirection) => {
    const cur = stateRef.current;
    if (cur.animating || cur.gameState.phase !== 'playing') return;

    const result = executeMove(cur.gameState, pitIndex, dir);
    pendingLocalStateRef.current = result.nextState;
    setSelectedPit(null);
    setPreviewSide(null);
    setHintMove(null);
    setAnimating(true);
    engineRef.current?.clearPreviewArc();
    engineRef.current?.playMoveSequence(result.steps, result.nextState);
  }, []);

  // Trigger AI turn smoothly after player finishes animating (or after resuming from pause / AI winning RPS)
  const maybeScheduleAiTurn = useCallback(
    (nextState: GameState) => {
      if (aiTimerRef.current !== null) {
        window.clearTimeout(aiTimerRef.current);
        aiTimerRef.current = null;
      }
      const cur = stateRef.current;
      if (cur.mode !== 'ai' || nextState.phase !== 'playing' || nextState.turn !== 1) return;

      aiTimerRef.current = window.setTimeout(() => {
        aiTimerRef.current = null;
        if (stateRef.current.screen !== 'playing' || stateRef.current.mode !== 'ai') return;
        const move = chooseAiMove(nextState, stateRef.current.aiDifficulty);
        if (move) {
          executeLocalMoveTracked(move.pitIndex, move.dir);
        }
      }, 620);
    },
    [executeLocalMoveTracked],
  );

  const startLocalGame = useCallback(
    (nextMode: GameMode, difficulty?: AiDifficulty, startingPlayer: PlayerId = 0) => {
      clearRpsTimers();
      audioRef.current?.unlock();
      audioRef.current?.setAmbientEnabled(ambientOn);
      if (aiTimerRef.current !== null) {
        window.clearTimeout(aiTimerRef.current);
        aiTimerRef.current = null;
      }
      if (nextMode !== 'online' && stateRef.current.activeRoom !== null) {
        netRef.current?.send({ type: 'room:leave' });
        setActiveRoom(null);
        setWaitingQueue(false);
      }

      pendingLocalStateRef.current = null;
      pendingOnlineMoveRef.current = null;

      const fresh = createInitialGameState(stateRef.current.rules, startingPlayer);
      setMode(nextMode);
      if (difficulty) setAiDifficulty(difficulty);
      setGameState(fresh);
      setSelectedPit(null);
      setPreviewSide(null);
      setHintMove(null);
      setAnimating(false);
      setLobbyOpen(false);
      setRulesOpen(false);
      setRpsOpen(false);
      setReactionsOpen(false);
      setThemeMenuOpen(false);
      setScreen('playing');

      // Keep refs immediately in sync so AI opening turn schedules cleanly if AI won Oẳn Tù Xì
      stateRef.current.mode = nextMode;
      stateRef.current.screen = 'playing';
      stateRef.current.gameState = fresh;
      stateRef.current.animating = false;
      if (difficulty) stateRef.current.aiDifficulty = difficulty;

      (document.activeElement as HTMLElement | null)?.blur?.();

      engineRef.current?.clearPreviewArc();
      engineRef.current?.setViewerSeat(0);
      engineRef.current?.setOpponentHover(null);
      engineRef.current?.syncState(fresh);
      engineRef.current?.setScreenMode('playing', true);
      audioRef.current?.playTurnStart(startingPlayer === 0 || nextMode === 'local');

      if (nextMode === 'ai' && startingPlayer === 1) {
        maybeScheduleAiTurn(fresh);
      }
    },
    [ambientOn, clearRpsTimers, maybeScheduleAiTurn],
  );

  const beginLocalRps = useCallback(
    (nextMode: GameMode, difficulty?: AiDifficulty) => {
      clearRpsTimers();
      audioRef.current?.unlock();
      if (aiTimerRef.current !== null) {
        window.clearTimeout(aiTimerRef.current);
        aiTimerRef.current = null;
      }
      if (nextMode !== 'online' && stateRef.current.activeRoom !== null) {
        netRef.current?.send({ type: 'room:leave' });
        setActiveRoom(null);
        setWaitingQueue(false);
      }
      localRpsModeRef.current = nextMode;
      localRpsDiffRef.current = difficulty;
      localRpsP0Ref.current = null;
      stateRef.current.mode = nextMode;
      setMode(nextMode);
      if (difficulty) setAiDifficulty(difficulty);
      setLobbyOpen(false);
      setRulesOpen(false);
      setReactionsOpen(false);
      setThemeMenuOpen(false);
      setOnlineMyRpsPicked(false);
      setLocalRps({
        round: 1,
        phase: 'choosing',
        activeSeat: 0,
        picked: [false, false],
        myChoice: null,
        lastResult: null,
        shakeBeat: 0,
      });
      setRpsOpen(true);
    },
    [clearRpsTimers],
  );

  const playLocalRpsShowdown = useCallback(
    (c0: RpsChoice, c1: RpsChoice) => {
      clearRpsTimers();
      setLocalRps((prev) => ({
        ...prev,
        phase: 'shaking',
        picked: [true, true],
        myChoice: c0,
        shakeBeat: 1,
      }));
      audioRef.current?.playRpsShake(0);

      const t1 = window.setTimeout(() => {
        setLocalRps((prev) => ({ ...prev, shakeBeat: 2 }));
        audioRef.current?.playRpsShake(1);
      }, 330);

      const t2 = window.setTimeout(() => {
        setLocalRps((prev) => ({ ...prev, shakeBeat: 3 }));
        audioRef.current?.playRpsShake(2);
      }, 660);

      const t3 = window.setTimeout(() => {
        const winner = resolveRps(c0, c1);
        const curMode = localRpsModeRef.current;
        if (winner === 'draw') {
          audioRef.current?.playRpsDraw();
        } else {
          audioRef.current?.playRpsReveal(winner === 0 || curMode === 'local');
        }
        setLocalRps((prev) => ({
          ...prev,
          phase: winner === 'draw' ? 'reveal' : 'done',
          lastResult: {
            round: prev.round,
            choices: [c0, c1],
            winner,
          },
        }));

        if (winner === 'draw') {
          const tNext = window.setTimeout(() => {
            localRpsP0Ref.current = null;
            setLocalRps((prev) => ({
              round: prev.round + 1,
              phase: 'choosing',
              activeSeat: 0,
              picked: [false, false],
              myChoice: null,
              lastResult: prev.lastResult,
              shakeBeat: 0,
            }));
          }, 1250);
          rpsTimersRef.current.push(tNext);
        } else {
          const tStart = window.setTimeout(() => {
            startLocalGame(curMode, localRpsDiffRef.current, winner);
          }, 1350);
          rpsTimersRef.current.push(tStart);
        }
      }, 980);

      rpsTimersRef.current.push(t1, t2, t3);
    },
    [clearRpsTimers, startLocalGame],
  );

  const handleRpsPick = useCallback(
    (choice: RpsChoice) => {
      audioRef.current?.unlock();
      if (stateRef.current.mode === 'online') {
        if (onlineMyRpsPicked) return;
        setOnlineMyRpsPicked(true);
        audioRef.current?.playSelect();
        netRef.current?.send({ type: 'rps:pick', choice });
        return;
      }

      if (localRps.phase !== 'choosing') return;

      if (localRpsModeRef.current === 'local') {
        if (localRps.activeSeat === 0) {
          localRpsP0Ref.current = choice;
          audioRef.current?.playSelect();
          setLocalRps((prev) => ({
            ...prev,
            activeSeat: 1,
            picked: [true, false],
          }));
        } else {
          const p0 = localRpsP0Ref.current ?? randomRpsChoice();
          playLocalRpsShowdown(p0, choice);
        }
        return;
      }

      // AI mode: simultaneous pick against random AI choice
      playLocalRpsShowdown(choice, randomRpsChoice());
    },
    [onlineMyRpsPicked, localRps.phase, localRps.activeSeat, playLocalRpsShowdown],
  );

  const handleRpsQuickRandom = useCallback(() => {
    audioRef.current?.unlock();
    if (stateRef.current.mode === 'online' || localRps.phase !== 'choosing') return;
    playLocalRpsShowdown(randomRpsChoice(), randomRpsChoice());
  }, [localRps.phase, playLocalRpsShowdown]);

  // Sync pit badge counts into DOM elements directly (no React re-render per frame!)
  const refreshBadgeText = useCallback((state: GameState) => {
    for (let i = 0; i < 12; i++) {
      const el = badgeElsRef.current[i];
      if (!el) continue;
      const pit = state.pits[i];
      const isQuan = i === 5 || i === 11;
      if (isQuan) {
        el.textContent = pit.hasQuan ? (pit.dan > 0 ? `Q+${pit.dan}` : 'Q') : `${pit.dan}`;
      } else {
        el.textContent = `${pit.dan}`;
      }
      el.dataset.empty = pit.dan === 0 && !pit.hasQuan ? '1' : '0';
      el.dataset.quan = pit.hasQuan ? '1' : '0';
    }
  }, []);

  useEffect(() => {
    refreshBadgeText(gameState);
  }, [gameState, refreshBadgeText]);

  const handleAnimationEvent = useCallback(
    (step: MoveStep, screenPt: { x: number; y: number } | null) => {
      const eng = engineRef.current;
      if (eng) {
        // Update live badge counts directly from engine visual state
        const counts = eng.getVisualCounts();
        for (let i = 0; i < 12; i++) {
          const el = badgeElsRef.current[i];
          if (!el) continue;
          const isQuan = i === 5 || i === 11;
          el.textContent = isQuan
            ? counts.quan[i]
              ? counts.dan[i] > 0
                ? `Q+${counts.dan[i]}`
                : 'Q'
              : `${counts.dan[i]}`
            : `${counts.dan[i]}`;
          el.dataset.empty = counts.dan[i] === 0 && !counts.quan[i] ? '1' : '0';
          el.dataset.quan = counts.quan[i] ? '1' : '0';
        }
      }

      const vi = stateRef.current.lang === 'vi';
      switch (step.type) {
        case 'pickup':
          audioRef.current?.playPickup(step.count);
          break;
        case 'drop':
          audioRef.current?.playDrop(step.resultingDan, step.toPit === 5 || step.toPit === 11);
          break;
        case 'capture': {
          audioRef.current?.playCapture(step.points, step.comboIndex, step.quanTaken);
          if (screenPt) {
            const label = step.quanTaken
              ? vi
                ? `Quan! +${step.points}`
                : `Mandarin! +${step.points}`
              : step.comboIndex > 1
                ? vi
                  ? `Liên hoàn x${step.comboIndex} · +${step.points}`
                  : `Chain x${step.comboIndex} · +${step.points}`
                : vi
                  ? `Ăn +${step.points}`
                  : `Capture +${step.points}`;
            pushCallout(label, screenPt.x, screenPt.y, step.quanTaken ? 'quan' : 'gold');
          }
          break;
        }
        case 'reseed': {
          audioRef.current?.playReseed();
          if (screenPt) {
            pushCallout(vi ? 'Rải Quân!' : 'Re-seed!', screenPt.x, screenPt.y, 'jade');
          }
          break;
        }
        case 'gameover': {
          const cur = stateRef.current;
          const viewer = cur.mode === 'online' ? cur.mySeat : 0;
          if (step.winner === viewer || step.winner === 'draw') {
            audioRef.current?.playVictory();
          } else {
            audioRef.current?.playDefeat();
          }
          break;
        }
      }
    },
    [pushCallout],
  );

  const onEngineAnimComplete = useCallback(() => {
    setAnimating(false);
    const cur = stateRef.current;

    if (cur.mode === 'online' && pendingOnlineMoveRef.current) {
      const { nextState } = pendingOnlineMoveRef.current;
      pendingOnlineMoveRef.current = null;
      setGameState(nextState);
      if (nextState.phase === 'gameover') {
        setScreen('gameover');
      } else {
        audioRef.current?.playTurnStart(nextState.turn === cur.mySeat);
      }
      return;
    }

    if (pendingLocalStateRef.current) {
      const next = pendingLocalStateRef.current;
      pendingLocalStateRef.current = null;
      setGameState(next);
      if (next.phase === 'gameover') {
        setScreen('gameover');
      } else {
        audioRef.current?.playTurnStart(next.turn === 0 || cur.mode === 'local');
        maybeScheduleAiTurn(next);
      }
    }
  }, [maybeScheduleAiTurn]);

  const commitMoveTracked = useCallback(
    (pitIndex: number, dir: MoveDirection) => {
      audioRef.current?.unlock();
      const cur = stateRef.current;
      if (cur.animating || cur.screen !== 'playing' || cur.gameState.phase !== 'playing') return;
      if (cur.mode === 'online') {
        if (cur.gameState.turn !== cur.mySeat) return;
        setSelectedPit(null);
        setHintMove(null);
        engineRef.current?.clearPreviewArc();
        netRef.current?.send({ type: 'move:submit', pitIndex, dir });
        return;
      }
      executeLocalMoveTracked(pitIndex, dir);
    },
    [executeLocalMoveTracked],
  );

  // Initialize Three.js engine & audio once
  useEffect(() => {
    audioRef.current = new GameAudio();

    const mount = mountRef.current;
    if (!mount) return;

    const eng = new OAnQuanEngine(mount, 'rosewood', stateRef.current.gameState, {
      onPitTap: (pitIndex) => {
        audioRef.current?.unlock();
        const cur = stateRef.current;
        if (cur.screen !== 'playing' || cur.animating || cur.gameState.phase !== 'playing') return;
        if (cur.mode === 'ai' && cur.gameState.turn !== 0) return;
        if (cur.mode === 'online' && cur.gameState.turn !== cur.mySeat) return;

        const valid = getValidPits(cur.gameState, cur.gameState.turn);
        if (!valid.includes(pitIndex)) {
          setSelectedPit(null);
          setPreviewSide(null);
          engineRef.current?.clearPreviewArc();
          return;
        }

        audioRef.current?.playSelect();
        setHintMove(null);
        setPreviewSide(null);
        setSelectedPit((prev) => (prev === pitIndex ? null : pitIndex));
      },
      onPitSwipe: (pitIndex, screenDir) => {
        audioRef.current?.unlock();
        const cur = stateRef.current;
        if (cur.screen !== 'playing' || cur.animating || cur.gameState.phase !== 'playing') return;
        if (cur.mode === 'ai' && cur.gameState.turn !== 0) return;
        if (cur.mode === 'online' && cur.gameState.turn !== cur.mySeat) return;

        const valid = getValidPits(cur.gameState, cur.gameState.turn);
        if (!valid.includes(pitIndex)) return;

        const seat = cur.mode === 'online' ? cur.mySeat : 0;
        const dir = screenHorizontalToDir(screenDir, seat, pitIndex);
        commitMoveTracked(pitIndex, dir);
      },
      onPitHover: (pitIndex) => {
        const cur = stateRef.current;
        if (cur.mode === 'online' && cur.screen === 'playing' && cur.gameState.turn === cur.mySeat) {
          netRef.current?.send({ type: 'pit:hover', pitIndex });
        }
        if (pitIndex !== null && cur.screen === 'playing') {
          const valid = getValidPits(cur.gameState, cur.gameState.turn);
          if (valid.includes(pitIndex)) {
            audioRef.current?.playHover();
          }
        }
      },
      onAnimationEvent: handleAnimationEvent,
      onAnimationComplete: onEngineAnimComplete,
      onPitBadgeRefsUpdate: (positions) => {
        for (let i = 0; i < 12; i++) {
          const el = badgeElsRef.current[i];
          if (!el) continue;
          const p = positions[i];
          if (!p || !p.visible) {
            el.style.opacity = '0';
          } else {
            el.style.opacity = '1';
            el.style.transform = `translate3d(${p.x}px, ${p.y}px, 0) translate(-50%, -50%)`;
          }
        }
      },
    });

    engineRef.current = eng;

    // Handle ?autostart=1 and ?room=XXXX URL parameters
    const params = new URLSearchParams(window.location.search);
    if (params.get('autostart') === '1') {
      const fresh = createInitialGameState();
      setMode('ai');
      setGameState(fresh);
      setScreen('playing');
      eng.syncState(fresh);
      eng.setScreenMode('playing', true);
    } else if (params.get('room')) {
      const code = params.get('room')!.toUpperCase();
      setLobbyOpen(true);
      window.setTimeout(() => {
        netRef.current?.send({
          type: 'room:join',
          code,
          name: getSavedPlayerName(),
        });
      }, 250);
    }

    return () => {
      if (aiTimerRef.current !== null) window.clearTimeout(aiTimerRef.current);
      clearRpsTimers();
      eng.dispose();
      engineRef.current = null;
      audioRef.current?.dispose();
      audioRef.current = null;
    };
  }, [commitMoveTracked, handleAnimationEvent, onEngineAnimComplete, clearRpsTimers]);

  // Keep engine screen mode, camera preset, and highlights synchronized
  useEffect(() => {
    engineRef.current?.setScreenMode(screen, screen === 'playing');
    if (screen === 'playing') {
      refreshBadgeText(stateRef.current.gameState);
      engineRef.current?.refreshBadgePositions();
    }
  }, [screen, refreshBadgeText]);

  useEffect(() => {
    engineRef.current?.setCameraPreset(cameraPreset);
  }, [cameraPreset]);

  useEffect(() => {
    engineRef.current?.setInteractionState({
      validPits,
      selectedPit,
      hintMove,
    });
  }, [validPits, selectedPit, hintMove]);

  useEffect(() => {
    if (selectedPit === null || !isMyTurn) {
      if (hintMove && isMyTurn) {
        const hp = previewMove(gameState, hintMove.pitIndex, hintMove.dir);
        engineRef.current?.setPreviewArc(
          hp?.pathPits ?? null,
          hp?.outcome === 'capture',
          hp?.capturePits ?? [],
        );
      } else {
        engineRef.current?.clearPreviewArc();
      }
      return;
    }

    // Preserve explicit hover side, then Hint recommendation, then higher-capture side
    let chosenSide: 'left' | 'right' = 'right';
    if (previewSide) {
      chosenSide = previewSide;
    } else if (hintMove && hintMove.pitIndex === selectedPit) {
      const leftDir = screenHorizontalToDir('left', viewerSeat, selectedPit);
      chosenSide = hintMove.dir === leftDir ? 'left' : 'right';
    } else if (leftPreview && rightPreview) {
      chosenSide = leftPreview.estimatedCapture > rightPreview.estimatedCapture ? 'left' : 'right';
    }

    const pv = chosenSide === 'left' ? leftPreview : rightPreview;
    engineRef.current?.setPreviewArc(
      pv?.pathPits ?? null,
      pv?.outcome === 'capture',
      pv?.capturePits ?? [],
    );
  }, [selectedPit, isMyTurn, viewerSeat, gameState, hintMove, previewSide, leftPreview, rightPreview]);

  const showOnlineNotice = useCallback((text: string) => {
    setOnlineNotice(text);
    if (noticeTimerRef.current !== null) {
      window.clearTimeout(noticeTimerRef.current);
    }
    noticeTimerRef.current = window.setTimeout(() => {
      noticeTimerRef.current = null;
      setOnlineNotice(null);
    }, 3200);
  }, []);

  const clearSavedRoom = useCallback(() => {
    try {
      window.sessionStorage.removeItem('oaq_tok');
      window.sessionStorage.removeItem('oaq_room');
    } catch {
      // ignore
    }
  }, []);

  // WebSocket multiplayer client setup
  const handleServerMessage = useCallback(
    (msg: ServerToClientMessage) => {
      const vi = stateRef.current.lang === 'vi';
      switch (msg.type) {
        case 'error':
          setNetError(msg.message);
          setWaitingQueue(false);
          if (msg.code === 'ROOM_NOT_FOUND' || msg.code === 'ROOM_FULL') {
            clearSavedRoom();
          }
          if (stateRef.current.screen === 'playing' || stateRef.current.screen === 'paused') {
            showOnlineNotice(msg.message);
          }
          break;

        case 'rooms:updated':
          setOpenRooms(msg.rooms);
          setQueueCount(msg.queueCount);
          break;

        case 'queue:waiting':
          setWaitingQueue(true);
          setNetError(null);
          break;

        case 'queue:cancelled':
          setWaitingQueue(false);
          break;

        case 'opponent:left': {
          if (msg.reason === 'forfeit') {
            showOnlineNotice(vi ? `${msg.name} đã đầu hàng / rời phòng.` : `${msg.name} forfeited / left.`);
          } else if (msg.reason === 'disconnect') {
            showOnlineNotice(vi ? `${msg.name} mất kết nối quá lâu.` : `${msg.name} disconnected.`);
          } else {
            showOnlineNotice(vi ? `${msg.name} đã rời phòng.` : `${msg.name} left the room.`);
          }
          break;
        }

        case 'room:joined': {
          setNetError(null);
          setWaitingQueue(false);
          setActiveRoom(msg.room);
          setMySeat(msg.seat);
          lastAppliedSeqRef.current = msg.room.lastMoveSeq;
          try {
            window.sessionStorage.setItem('oaq_tok', msg.token);
            window.sessionStorage.setItem('oaq_room', msg.room.code);
          } catch {
            // ignore
          }
          if (msg.isReconnect) {
            showOnlineNotice(vi ? 'Đã kết nối lại vào phòng!' : 'Reconnected to room!');
          }
          if (msg.room.status === 'rps') {
            clearRpsTimers();
            lastOnlineRpsKeyRef.current = '';
            setMode('online');
            stateRef.current.mode = 'online';
            setLobbyOpen(false);
            setRulesOpen(false);
            setHintMove(null);
            setOnlineMyRpsPicked(Boolean(msg.room.rps?.picked[msg.seat]));
            setGameState(msg.room.state);
            setRpsOpen(true);
            setScreen('title');
            engineRef.current?.setViewerSeat(msg.seat);
            engineRef.current?.syncState(msg.room.state);
          } else if (msg.room.status === 'playing') {
            setMode('online');
            stateRef.current.mode = 'online';
            setGameState(msg.room.state);
            setSelectedPit(null);
            setPreviewSide(null);
            setHintMove(null);
            setAnimating(false);
            setLobbyOpen(false);
            setRpsOpen(false);
            setScreen('playing');
            engineRef.current?.setViewerSeat(msg.seat);
            engineRef.current?.setOpponentHover(null);
            engineRef.current?.syncState(msg.room.state);
            engineRef.current?.setScreenMode('playing', true);
            audioRef.current?.playTurnStart(msg.room.state.turn === msg.seat);
          } else if (msg.room.status === 'gameover') {
            setMode('online');
            stateRef.current.mode = 'online';
            setGameState(msg.room.state);
            setLobbyOpen(false);
            setRpsOpen(false);
            setAnimating(false);
            setScreen('gameover');
          }
          break;
        }

        case 'rps:updated': {
          setActiveRoom(msg.room);
          const seat = stateRef.current.mySeat;
          const rps = msg.room.rps;
          if (rps) {
            setMode('online');
            stateRef.current.mode = 'online';
            setLobbyOpen(false);
            setRpsOpen(true);
            setOnlineMyRpsPicked(rps.picked[seat]);
            if (rps.phase === 'reveal' || rps.phase === 'done') {
              const key = `${rps.round}:${rps.phase}:${rps.lastResult?.winner ?? ''}`;
              if (key !== lastOnlineRpsKeyRef.current) {
                lastOnlineRpsKeyRef.current = key;
                if (rps.lastResult?.winner === 'draw') {
                  audioRef.current?.playRpsDraw();
                } else {
                  audioRef.current?.playRpsReveal(rps.lastResult?.winner === seat);
                }
              }
            }
          }
          break;
        }

        case 'room:updated': {
          setActiveRoom(msg.room);
          const seat = stateRef.current.mySeat;

          if (msg.room.status === 'waiting') {
            clearRpsTimers();
            pendingOnlineMoveRef.current = null;
            setRpsOpen(false);
            setOnlineMyRpsPicked(false);
            setAnimating(false);
            setSelectedPit(null);
            setHintMove(null);
            setLobbyOpen(true);
            setScreen('title');
            break;
          }

          if (msg.room.status === 'rps') {
            lastAppliedSeqRef.current = msg.room.lastMoveSeq;
            lastOnlineRpsKeyRef.current = '';
            pendingOnlineMoveRef.current = null;
            setMode('online');
            stateRef.current.mode = 'online';
            setLobbyOpen(false);
            setGameState(msg.room.state);
            setHintMove(null);
            setOnlineMyRpsPicked(Boolean(msg.room.rps?.picked[seat]));
            setRpsOpen(true);
            setScreen('title');
            engineRef.current?.setViewerSeat(seat);
            engineRef.current?.syncState(msg.room.state);
            break;
          }

          if (msg.room.status === 'gameover') {
            const isNormalEndAnim =
              stateRef.current.animating &&
              pendingOnlineMoveRef.current !== null &&
              msg.room.lastMoveSeq <= lastAppliedSeqRef.current;
            if (!isNormalEndAnim) {
              pendingOnlineMoveRef.current = null;
              lastAppliedSeqRef.current = msg.room.lastMoveSeq;
              setGameState(msg.room.state);
              setSelectedPit(null);
              setPreviewSide(null);
              setHintMove(null);
              setAnimating(false);
              setRpsOpen(false);
              setLobbyOpen(false);
              setScreen('gameover');
              engineRef.current?.clearPreviewArc();
              engineRef.current?.syncState(msg.room.state);
              if (msg.room.state.winner === seat || msg.room.state.winner === 'draw') {
                audioRef.current?.playVictory();
              } else {
                audioRef.current?.playDefeat();
              }
            }
            break;
          }

          const isNormalMidAnim =
            msg.room.status === 'playing' &&
            stateRef.current.animating &&
            msg.room.lastMoveSeq <= lastAppliedSeqRef.current + 1;
          if (
            msg.room.status === 'playing' &&
            !isNormalMidAnim &&
            (stateRef.current.screen !== 'playing' || lastAppliedSeqRef.current !== msg.room.lastMoveSeq)
          ) {
            lastAppliedSeqRef.current = msg.room.lastMoveSeq;
            pendingOnlineMoveRef.current = null;
            setMode('online');
            stateRef.current.mode = 'online';
            setGameState(msg.room.state);
            setSelectedPit(null);
            setPreviewSide(null);
            setHintMove(null);
            setAnimating(false);
            setLobbyOpen(false);
            setRpsOpen(false);
            setOnlineMyRpsPicked(false);
            setScreen('playing');
            engineRef.current?.setViewerSeat(seat);
            engineRef.current?.syncState(msg.room.state);
            engineRef.current?.setScreenMode('playing', true);
            audioRef.current?.playTurnStart(msg.room.state.turn === seat);
          }
          break;
        }

        case 'room:left':
          setActiveRoom(null);
          setWaitingQueue(false);
          clearSavedRoom();
          if (stateRef.current.mode === 'online') {
            setRpsOpen(false);
          }
          break;

        case 'move:applied': {
          if (msg.seq <= lastAppliedSeqRef.current) return;
          lastAppliedSeqRef.current = msg.seq;
          setActiveRoom(msg.room);
          pendingOnlineMoveRef.current = { nextState: msg.room.state, seq: msg.seq };
          setSelectedPit(null);
          setHintMove(null);
          setAnimating(true);
          engineRef.current?.clearPreviewArc();
          engineRef.current?.setOpponentHover(null);
          engineRef.current?.playMoveSequence(msg.steps, msg.room.state);
          break;
        }

        case 'opponent:hover':
          if (msg.seat !== stateRef.current.mySeat) {
            engineRef.current?.setOpponentHover(msg.pitIndex);
          }
          break;

        case 'reaction:received':
          pushReaction(msg.seat, msg.reactionId);
          break;
      }
    },
    [pushReaction, clearRpsTimers, showOnlineNotice, clearSavedRoom],
  );

  useEffect(() => {
    const client = new GameNetClient({
      onMessage: handleServerMessage,
      onStatusChange: (st) => setNetConnected(st === 'open'),
      onOpen: (isReconnect) => {
        if (!isReconnect) return;
        try {
          const savedRoom = window.sessionStorage.getItem('oaq_room');
          const savedTok = window.sessionStorage.getItem('oaq_tok');
          if (savedRoom && savedTok && stateRef.current.activeRoom) {
            client.send({
              type: 'room:join',
              code: savedRoom,
              name: getSavedPlayerName(),
              token: savedTok,
            });
          }
        } catch {
          // ignore
        }
      },
    });
    netRef.current = client;
    client.connect();

    return () => {
      if (noticeTimerRef.current !== null) {
        window.clearTimeout(noticeTimerRef.current);
        noticeTimerRef.current = null;
      }
      client.close();
      netRef.current = null;
    };
  }, [handleServerMessage]);

  // Subscribe to open public rooms while LobbyModal is open
  useEffect(() => {
    if (!lobbyOpen) return;
    netRef.current?.send({ type: 'rooms:subscribe' });
    return () => {
      netRef.current?.send({ type: 'rooms:unsubscribe' });
    };
  }, [lobbyOpen]);

  // Turn countdown timer readout for Online mode
  useEffect(() => {
    if (mode !== 'online' || screen !== 'playing' || !activeRoom?.turnDeadlineMs) {
      setTimerPct(100);
      return;
    }
    const update = () => {
      const deadline = activeRoom.turnDeadlineMs!;
      const rem = Math.max(0, deadline - Date.now());
      setTimerSec(Math.ceil(rem / 1000));
      setTimerPct(Math.max(0, Math.min(100, (rem / activeRoom.turnDurationMs) * 100)));
    };
    update();
    const id = window.setInterval(update, 250);
    return () => window.clearInterval(id);
  }, [mode, screen, activeRoom?.turnDeadlineMs, activeRoom?.turnDurationMs]);

  const handleResume = useCallback(() => {
    setScreen('playing');
    const cur = stateRef.current;
    if (
      cur.mode === 'ai' &&
      cur.gameState.turn === 1 &&
      !cur.animating &&
      cur.gameState.phase === 'playing'
    ) {
      maybeScheduleAiTurn(cur.gameState);
    }
  }, [maybeScheduleAiTurn]);

  // Global keyboard shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      const cur = stateRef.current;

      if (cur.screen === 'title' && !lobbyOpen && !rulesOpen && !rpsOpen && (e.key === 'Enter' || e.key === ' ')) {
        e.preventDefault();
        beginLocalRps('ai');
        return;
      }

      if (e.key === 'm' || e.key === 'M') {
        audioRef.current?.unlock();
        setMuted(audioRef.current?.toggleMute() ?? false);
        return;
      }

      if (e.key === 'h' || e.key === 'H') {
        if (cur.screen === 'playing') setDockOpen((v) => !v);
        return;
      }

      if (e.key === 'Escape' || e.key === 'p' || e.key === 'P') {
        if (rpsOpen && cur.mode !== 'online') {
          clearRpsTimers();
          setRpsOpen(false);
          return;
        }
        if (rulesOpen) {
          setRulesOpen(false);
          return;
        }
        if (lobbyOpen) {
          setLobbyOpen(false);
          return;
        }
        if (cur.screen === 'playing') setScreen('paused');
        else if (cur.screen === 'paused') handleResume();
        return;
      }

      if (cur.screen === 'playing' && cur.selectedPit !== null) {
        if (e.key === 'ArrowLeft') {
          e.preventDefault();
          const dir = screenHorizontalToDir('left', cur.mode === 'online' ? cur.mySeat : 0, cur.selectedPit);
          commitMoveTracked(cur.selectedPit, dir);
        } else if (e.key === 'ArrowRight') {
          e.preventDefault();
          const dir = screenHorizontalToDir('right', cur.mode === 'online' ? cur.mySeat : 0, cur.selectedPit);
          commitMoveTracked(cur.selectedPit, dir);
        }
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [lobbyOpen, rulesOpen, rpsOpen, beginLocalRps, clearRpsTimers, commitMoveTracked, handleResume]);

  const handleThemeSelect = (id: BoardThemeId) => {
    setThemeId(id);
    engineRef.current?.setTheme(id);
    setThemeMenuOpen(false);
  };

  const handleHint = () => {
    if (mode === 'online' || !isMyTurn) return;
    audioRef.current?.unlock();
    const move = getHintMove(gameState);
    if (move) {
      const leftDir = screenHorizontalToDir('left', viewerSeat, move.pitIndex);
      setHintMove(move);
      setSelectedPit(move.pitIndex);
      setPreviewSide(move.dir === leftDir ? 'left' : 'right');
      audioRef.current?.playSelect();
    }
  };

  const handleSendReaction = (reactionId: string) => {
    setReactionsOpen(false);
    audioRef.current?.unlock();
    if (mode === 'online') {
      netRef.current?.send({ type: 'reaction:send', reactionId });
    } else {
      pushReaction(0, reactionId);
    }
  };

  const handleToggleMute = () => {
    audioRef.current?.unlock();
    setMuted(audioRef.current?.toggleMute() ?? false);
  };

  const handleToggleAmbient = () => {
    audioRef.current?.unlock();
    const next = !ambientOn;
    setAmbientOn(next);
    audioRef.current?.setAmbientEnabled(next);
  };

  const handleNameChange = (name: string) => {
    setPlayerName(name);
    try {
      window.localStorage.setItem('oaq_name', name);
    } catch {
      // ignore
    }
  };

  const handleRestartOrRematch = () => {
    if (mode === 'online') {
      netRef.current?.send({ type: 'rematch:vote' });
    } else {
      beginLocalRps(mode);
    }
  };

  const handleForfeitOnline = () => {
    if (mode !== 'online') return;
    netRef.current?.send({ type: 'room:forfeit' });
  };

  const handleFindNewOnlineMatch = () => {
    netRef.current?.send({ type: 'room:leave' });
    setActiveRoom(null);
    setWaitingQueue(false);
    clearSavedRoom();
    setRpsOpen(false);
    setScreen('title');
    setNetError(null);
    setLobbyOpen(true);
  };

  const handleReturnHome = () => {
    clearRpsTimers();
    if (aiTimerRef.current !== null) {
      window.clearTimeout(aiTimerRef.current);
      aiTimerRef.current = null;
    }
    pendingLocalStateRef.current = null;
    pendingOnlineMoveRef.current = null;
    if (mode === 'online' || stateRef.current.activeRoom !== null) {
      netRef.current?.send({ type: 'room:leave' });
      setActiveRoom(null);
      clearSavedRoom();
    }
    setWaitingQueue(false);
    setLobbyOpen(false);
    setRulesOpen(false);
    setRpsOpen(false);
    setOnlineMyRpsPicked(false);
    setSelectedPit(null);
    setPreviewSide(null);
    setHintMove(null);
    setAnimating(false);
    engineRef.current?.clearPreviewArc();
    engineRef.current?.setOpponentHover(null);
    engineRef.current?.setViewerSeat(0);
    setScreen('title');
  };

  const myInfo = activeRoom?.players.find((p) => p.seat === mySeat);
  const oppInfo = activeRoom?.players.find((p) => p.seat !== mySeat);

  const hintSide =
    hintMove && selectedPit === hintMove.pitIndex
      ? hintMove.dir === screenHorizontalToDir('left', viewerSeat, selectedPit)
        ? 'left'
        : 'right'
      : null;

  return (
    <div className="relative h-full w-full overflow-hidden bg-[#23160f]">
      {/* Isolated Full-Viewport WebGL Mount */}
      <div ref={mountRef} className="fixed inset-0 h-full w-full" />

      {/* 3D-Projected Pit Stone Count Badges (DOM-ref mutated, zero React re-renders) */}
      {screen === 'playing' && (
        <div className="pointer-events-none fixed inset-0 z-10 overflow-hidden">
          {Array.from({ length: 12 }, (_, idx) => {
            const isQuan = idx === 5 || idx === 11;
            const isSelected = selectedPit === idx;
            return (
              <div
                key={idx}
                ref={(el) => {
                  badgeElsRef.current[idx] = el;
                }}
                style={{
                  position: 'fixed',
                  left: 0,
                  top: 0,
                  opacity: 0,
                  backgroundColor: isSelected
                    ? 'rgba(232, 182, 84, 0.96)'
                    : isQuan
                      ? 'rgba(26, 56, 44, 0.9)'
                      : 'rgba(38, 19, 12, 0.86)',
                  color: isSelected ? '#23100a' : isQuan ? '#ffe49e' : '#f7ead0',
                }}
                className={`rounded-full border px-2 py-0.5 text-center font-mono text-xs font-bold tabular-nums shadow-md transition-colors ${
                  isSelected
                    ? 'border-[#fff2c2]'
                    : isQuan
                      ? 'border-[#e6b85c]/80'
                      : 'border-[#d6a64c]/55'
                }`}
              >
                {isQuan ? 'Q' : '5'}
              </div>
            );
          })}
        </div>
      )}

      {/* Projected Floating Callouts & Reactions */}
      {screen === 'playing' && (
        <div className="pointer-events-none fixed inset-0 z-20 overflow-hidden">
          {callouts.map((c) => (
            <div
              key={c.id}
              style={{
                left: `${c.x}px`,
                top: `${c.y}px`,
                textShadow: '0 2px 10px rgba(0,0,0,0.85)',
              }}
              className={`anim-callout fixed whitespace-nowrap font-bold tracking-tight ${
                c.accent === 'quan'
                  ? 'text-2xl text-[#ffe37d]'
                  : c.accent === 'jade'
                    ? 'text-lg text-[#7ff0c6]'
                    : 'text-xl text-[#ffd370]'
              }`}
            >
              {c.text}
            </div>
          ))}

          {reactions.map((r) => {
            const item = REACTIONS.find((x) => x.id === r.reactionId);
            if (!item) return null;
            const isTop = (mode === 'online' ? r.seat !== mySeat : r.seat === 1);
            return (
              <div
                key={r.id}
                style={{
                  left: '50%',
                  top: isTop ? '18%' : '68%',
                  backgroundColor: 'rgba(38, 19, 13, 0.94)',
                }}
                className="anim-reaction fixed inline-flex items-center gap-2 rounded-full border border-[#e6b85c]/65 px-4 py-1.5 text-sm font-semibold text-[#ffe8ad] shadow-lg"
              >
                <ReactionSvg kind={item.kind} className="h-5 w-5" />
                <span>{isVi ? item.labelVi : item.labelEn}</span>
              </div>
            );
          })}
        </div>
      )}

      {/* TITLE SCREEN OVERLAY */}
      {screen === 'title' && (
        <div className="pointer-events-none fixed inset-0 z-20 flex flex-col items-center justify-between px-4 pb-5 pt-7 sm:pt-10 short:px-3 short:pb-2.5 short:pt-2">
          {/* Upper calm emblem region */}
          <div className="flex flex-col items-center short:-mb-8 short:origin-top short:scale-[0.65]">
            <TitleEmblem />
          </div>

          {/* Lower action cluster + single flat control hint line */}
          <div className="pointer-events-auto flex w-full max-w-2xl flex-col items-center gap-3 short:gap-1.5">
            <div className="flex w-full flex-col items-center gap-3 short:flex-row short:justify-center short:gap-2.5">
              <button
                type="button"
                data-start="true"
                onClick={() => beginLocalRps('ai')}
                className="flex min-h-[52px] w-full max-w-[290px] items-center justify-center gap-2.5 rounded-2xl border border-[#ffe299]/60 bg-[#d9a23e] px-8 text-base font-bold text-[#220f09] shadow-[0_12px_32px_rgba(0,0,0,0.45)] transition-colors hover:bg-[#eab855] short:min-h-[40px] short:w-auto short:max-w-none short:rounded-xl short:px-5 short:text-sm"
              >
                <Play className="h-5 w-5 fill-current short:h-4 short:w-4" />
                {isVi ? 'Chơi Ngay' : 'Play Now'}
              </button>

              <div className="flex flex-wrap items-center justify-center gap-2.5 short:gap-2">
                <button
                  type="button"
                  onClick={() => {
                    audioRef.current?.unlock();
                    setNetError(null);
                    setLobbyOpen(true);
                  }}
                  className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-[#e6b85c]/50 px-4 text-sm font-semibold text-[#f8e7c5] transition-colors hover:bg-[#4e2618] short:min-h-[40px] short:px-3.5 short:text-xs"
                  style={{ backgroundColor: 'rgba(42, 20, 13, 0.88)' }}
                >
                  <Users className="h-4 w-4 text-[#f4cf73]" />
                  {isVi ? 'Chơi Online' : 'Online'}
                </button>

                <button
                  type="button"
                  onClick={() => beginLocalRps('local')}
                  className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-[#e6b85c]/40 px-4 text-sm font-semibold text-[#f1e1c4] transition-colors hover:bg-[#4e2618] short:min-h-[40px] short:px-3.5 short:text-xs"
                  style={{ backgroundColor: 'rgba(42, 20, 13, 0.82)' }}
                >
                  <Bot className="h-4 w-4 text-[#e6c477]" />
                  {isVi ? '2 Người' : '2 Players'}
                </button>
              </div>
            </div>

            {/* Quiet inline AI difficulty, theme & language row */}
            <div className="flex flex-wrap items-center justify-center gap-x-2.5 gap-y-1.5 text-xs text-[#e5d2b3] short:gap-x-2 short:gap-y-1">
              <div className="flex items-center gap-1 rounded-lg p-0.5" style={{ backgroundColor: 'rgba(32, 16, 10, 0.72)' }}>
                {(['easy', 'medium', 'hard'] as AiDifficulty[]).map((d) => (
                  <button
                    key={d}
                    type="button"
                    onClick={() => setAiDifficulty(d)}
                    className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors ${
                      aiDifficulty === d
                        ? 'bg-[#e6b85c] text-[#23100a]'
                        : 'text-[#d9c4a1] hover:text-white'
                    }`}
                  >
                    {d === 'easy'
                      ? isVi
                        ? 'Dễ'
                        : 'Easy'
                      : d === 'medium'
                        ? isVi
                          ? 'Vừa'
                          : 'Med'
                        : isVi
                          ? 'Khó'
                          : 'Hard'}
                  </button>
                ))}
              </div>

              <div className="flex items-center gap-1.5">
                {THEME_ORDER.map((id) => (
                  <button
                    key={id}
                    type="button"
                    aria-label={isVi ? BOARD_THEMES[id].labelVi : BOARD_THEMES[id].labelEn}
                    onClick={() => handleThemeSelect(id)}
                    className={`h-6 w-6 rounded-full border-2 transition-transform ${
                      themeId === id ? 'scale-110 border-[#ffe49e]' : 'border-white/30 opacity-80'
                    }`}
                    style={{ backgroundColor: BOARD_THEMES[id].swatchHex }}
                  />
                ))}
              </div>

              <button
                type="button"
                onClick={() => setRules((r) => ({ ...r, allowQuanNon: !r.allowQuanNon }))}
                className="rounded-md px-2 py-1 text-[11px] font-medium transition-colors hover:bg-white/10"
                style={{ backgroundColor: 'rgba(32, 16, 10, 0.72)' }}
              >
                {isVi
                  ? rules.allowQuanNon
                    ? 'Quan non: Bật'
                    : 'Quan non: Tắt'
                  : rules.allowQuanNon
                    ? 'Quan Non: On'
                    : 'Quan Non: Off'}
              </button>

              <button
                type="button"
                onClick={() => setRulesOpen(true)}
                className="inline-flex items-center gap-1 rounded-md px-2 py-1 font-medium text-[#e9d5b2] hover:bg-white/10"
              >
                <HelpCircle className="h-3.5 w-3.5 text-[#7ceec3]" />
                {isVi ? 'Luật' : 'Rules'}
              </button>

              <button
                type="button"
                onClick={() => setLang((l) => (l === 'vi' ? 'en' : 'vi'))}
                className="rounded-md px-2 py-1 font-semibold text-[#f3d485] hover:bg-white/10"
              >
                {isVi ? 'VI' : 'EN'}
              </button>
            </div>

            {/* Single flat control hint line */}
            <p
              className="mt-1 rounded-md px-3 py-1 text-center text-[11px] font-medium text-[#efe0c4] short:mt-0 short:px-2.5 short:py-0.5 short:text-[10px]"
              style={{
                backgroundColor: 'rgba(26, 13, 8, 0.56)',
                textShadow: '0 1px 3px rgba(0,0,0,0.85)',
              }}
            >
              {isVi
                ? 'Chạm ô chọn quân · Vuốt hoặc phím ← → rải quân · M tắt tiếng · P tạm dừng'
                : 'Tap pit to select · Swipe or ← → to sow · M mute · P pause'}
            </p>
          </div>
        </div>
      )}

      {/* ACTIVE PLAYING HUD (Low-occlusion perimeter clusters, zero backdrop-filter!) */}
      {screen === 'playing' && (
        <div className="pointer-events-none fixed inset-0 z-20 flex flex-col justify-between p-3 sm:p-4 short:p-2">
          {/* Top Perimeter Score Strip */}
          <div className="mx-auto flex w-full max-w-2xl items-center justify-between gap-2">
            {/* Opponent / Player 1 side */}
            <div
              className={`flex min-w-0 flex-1 items-center justify-between gap-2 rounded-xl border px-3 py-2 shadow-lg transition-colors short:px-2.5 short:py-1 ${
                gameState.turn !== viewerSeat
                  ? 'border-[#ffe082] text-[#fff6e0]'
                  : 'border-[#d6a64c]/30 text-[#d8c3a2]'
              }`}
              style={{ backgroundColor: 'rgba(36, 18, 12, 0.88)' }}
            >
              <div className="min-w-0">
                <div className="truncate text-[11px] font-medium opacity-85">
                  {playerNames[viewerSeat === 0 ? 1 : 0]}
                </div>
                <div className="flex items-center gap-1.5 text-xs text-[#f2ce73]">
                  <QuanStoneIcon className="h-3.5 w-3.5" />
                  <span className="tabular-nums">
                    {gameState.stats[viewerSeat === 0 ? 1 : 0].quanCaptured}
                  </span>
                </div>
              </div>
              <div
                className="text-2xl font-bold leading-none tabular-nums text-[#ffe399] sm:text-3xl short:text-xl"
                data-testid="score-opponent"
              >
                {gameState.scores[viewerSeat === 0 ? 1 : 0]}
              </div>
            </div>

            {/* Center Turn / Timer Badge */}
            <div
              className="flex shrink-0 flex-col items-center justify-center rounded-xl border border-[#e6b85c]/45 px-3 py-1.5 text-center shadow-lg short:px-2.5 short:py-1"
              style={{ backgroundColor: 'rgba(42, 20, 13, 0.9)' }}
            >
              <div className="whitespace-nowrap text-[11px] font-semibold text-[#f5d380]">
                {animating
                  ? isVi
                    ? 'Đang rải...'
                    : 'Sowing...'
                  : gameState.turn === viewerSeat
                    ? mode === 'local'
                      ? isVi
                        ? 'Lượt Nam (P1)'
                        : 'South (P1)'
                      : isVi
                        ? 'Lượt bạn'
                        : 'Your Turn'
                    : mode === 'local'
                      ? isVi
                        ? 'Lượt Bắc (P2)'
                        : 'North (P2)'
                      : mode === 'ai'
                        ? isVi
                          ? 'Máy đang nghĩ...'
                          : 'AI thinking...'
                        : isVi
                          ? 'Lượt đối thủ'
                          : 'Opponent'}
              </div>
              {mode === 'online' ? (
                <div className="mt-1 flex items-center gap-1.5">
                  <div className="h-1.5 w-14 overflow-hidden rounded-full bg-white/15">
                    <div
                      className="h-full transition-all duration-200"
                      style={{
                        width: `${timerPct}%`,
                        backgroundColor: timerSec <= 8 ? '#ef6a52' : '#e8b954',
                      }}
                    />
                  </div>
                  <span className="font-mono text-[11px] font-bold tabular-nums text-[#ffe49e]">
                    {timerSec}s
                  </span>
                </div>
              ) : (
                <div className="font-mono text-[10px] tabular-nums text-[#cdb794]">
                  {isVi ? `Lượt ${gameState.turnNumber}` : `Turn ${gameState.turnNumber}`}
                </div>
              )}
            </div>

            {/* My side */}
            <div
              className={`flex min-w-0 flex-1 items-center justify-between gap-2 rounded-xl border px-3 py-2 shadow-lg transition-colors short:px-2.5 short:py-1 ${
                gameState.turn === viewerSeat
                  ? 'border-[#ffe082] text-[#fff6e0]'
                  : 'border-[#d6a64c]/30 text-[#d8c3a2]'
              }`}
              style={{ backgroundColor: 'rgba(36, 18, 12, 0.88)' }}
            >
              <div
                className="text-2xl font-bold leading-none tabular-nums text-[#ffe399] sm:text-3xl short:text-xl"
                data-testid="score-player"
              >
                {gameState.scores[viewerSeat]}
              </div>
              <div className="min-w-0 text-right">
                <div className="truncate text-[11px] font-medium opacity-85">
                  {playerNames[viewerSeat]}
                </div>
                <div className="flex items-center justify-end gap-1.5 text-xs text-[#f2ce73]">
                  <span className="tabular-nums">
                    {gameState.stats[viewerSeat].quanCaptured}
                  </span>
                  <QuanStoneIcon className="h-3.5 w-3.5" />
                </div>
              </div>
            </div>
          </div>

          {/* Bottom Controls Area: Direction Picker + Unified Collapsible Dock */}
          <div className="flex flex-col items-center gap-2.5 short:gap-1.5">
            {/* Tactile Direction Selector when a pit is selected */}
            {selectedPit !== null && isMyTurn && (
              <div className="pointer-events-auto flex items-center gap-3 short:gap-2">
                <button
                  type="button"
                  onMouseEnter={() => setPreviewSide('left')}
                  onFocus={() => setPreviewSide('left')}
                  onClick={() => {
                    const dir = screenHorizontalToDir('left', viewerSeat, selectedPit);
                    commitMoveTracked(selectedPit, dir);
                  }}
                  className={`flex min-h-[48px] items-center gap-2 rounded-xl border px-5 text-sm font-bold text-[#23100a] shadow-xl transition-colors short:min-h-[38px] short:px-4 short:text-xs ${
                    hintSide === 'left'
                      ? 'border-[#7ceec3] bg-[#eab855] ring-2 ring-[#7ceec3]/70'
                      : 'border-[#ffe299]/65 bg-[#d9a23e] hover:bg-[#eab855]'
                  }`}
                >
                  <ArrowLeft className="h-5 w-5 short:h-4 short:w-4" />
                  <span>{isVi ? 'Rải Trái' : 'Left'}</span>
                  {leftPreview && leftPreview.estimatedCapture > 0 ? (
                    <span className="rounded-md bg-[#4a180d] px-1.5 py-0.5 text-[11px] font-bold tabular-nums text-[#ffe38a]">
                      {leftPreview.willCaptureQuan
                        ? isVi
                          ? `Quan +${leftPreview.estimatedCapture}`
                          : `Q +${leftPreview.estimatedCapture}`
                        : isVi
                          ? `Ăn +${leftPreview.estimatedCapture}`
                          : `+${leftPreview.estimatedCapture}`}
                    </span>
                  ) : leftPreview?.outcome === 'chain' ? (
                    <span className="rounded-md bg-[#283f36] px-1.5 py-0.5 text-[10px] font-semibold text-[#9ef0cf]">
                      {isVi ? 'Rải tiếp' : 'Chain'}
                    </span>
                  ) : null}
                </button>

                <button
                  type="button"
                  onMouseEnter={() => setPreviewSide('right')}
                  onFocus={() => setPreviewSide('right')}
                  onClick={() => {
                    const dir = screenHorizontalToDir('right', viewerSeat, selectedPit);
                    commitMoveTracked(selectedPit, dir);
                  }}
                  className={`flex min-h-[48px] items-center gap-2 rounded-xl border px-5 text-sm font-bold text-[#23100a] shadow-xl transition-colors short:min-h-[38px] short:px-4 short:text-xs ${
                    hintSide === 'right'
                      ? 'border-[#7ceec3] bg-[#eab855] ring-2 ring-[#7ceec3]/70'
                      : 'border-[#ffe299]/65 bg-[#d9a23e] hover:bg-[#eab855]'
                  }`}
                >
                  {rightPreview && rightPreview.estimatedCapture > 0 ? (
                    <span className="rounded-md bg-[#4a180d] px-1.5 py-0.5 text-[11px] font-bold tabular-nums text-[#ffe38a]">
                      {rightPreview.willCaptureQuan
                        ? isVi
                          ? `Quan +${rightPreview.estimatedCapture}`
                          : `Q +${rightPreview.estimatedCapture}`
                        : isVi
                          ? `Ăn +${rightPreview.estimatedCapture}`
                          : `+${rightPreview.estimatedCapture}`}
                    </span>
                  ) : rightPreview?.outcome === 'chain' ? (
                    <span className="rounded-md bg-[#283f36] px-1.5 py-0.5 text-[10px] font-semibold text-[#9ef0cf]">
                      {isVi ? 'Rải tiếp' : 'Chain'}
                    </span>
                  ) : null}
                  <span>{isVi ? 'Rải Phải' : 'Right'}</span>
                  <ArrowRight className="h-5 w-5" />
                </button>
              </div>
            )}

            {/* Reactions Popup Tray */}
            {reactionsOpen && (
              <div
                className="pointer-events-auto flex flex-wrap justify-center gap-1.5 rounded-2xl border border-[#e6b85c]/45 p-2 shadow-xl"
                style={{ backgroundColor: 'rgba(38, 19, 13, 0.96)' }}
              >
                {REACTIONS.map((r) => (
                  <button
                    key={r.id}
                    type="button"
                    onClick={() => handleSendReaction(r.id)}
                    className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-medium text-[#f5e3c2] hover:bg-white/10"
                  >
                    <ReactionSvg kind={r.kind} className="h-4 w-4" />
                    <span>{isVi ? r.labelVi : r.labelEn}</span>
                  </button>
                ))}
              </div>
            )}

            {/* Theme Switcher Popup */}
            {themeMenuOpen && (
              <div
                className="pointer-events-auto flex items-center gap-2 rounded-2xl border border-[#e6b85c]/45 p-2 shadow-xl"
                style={{ backgroundColor: 'rgba(38, 19, 13, 0.96)' }}
              >
                {THEME_ORDER.map((id) => (
                  <button
                    key={id}
                    type="button"
                    onClick={() => handleThemeSelect(id)}
                    className={`inline-flex min-h-[40px] items-center gap-2 rounded-xl border px-3 text-xs font-semibold transition-colors ${
                      themeId === id
                        ? 'border-[#ffe299] bg-[#542818] text-[#ffe5a0]'
                        : 'border-transparent text-[#e2cfa9] hover:bg-white/10'
                    }`}
                  >
                    <span
                      className="h-3.5 w-3.5 rounded-full border border-white/40"
                      style={{ backgroundColor: BOARD_THEMES[id].swatchHex }}
                    />
                    {isVi ? BOARD_THEMES[id].labelVi : BOARD_THEMES[id].labelEn}
                  </button>
                ))}
              </div>
            )}

            {/* Collapsible Unified Bottom Dock */}
            <div className="pointer-events-auto flex flex-col items-center">
              <button
                type="button"
                aria-expanded={dockOpen}
                aria-label={dockOpen ? (isVi ? 'Thu gọn thanh công cụ' : 'Hide controls') : (isVi ? 'Mở thanh công cụ' : 'Show controls')}
                onClick={() => {
                  setDockOpen((v) => !v);
                  setReactionsOpen(false);
                  setThemeMenuOpen(false);
                }}
                className="flex items-center gap-1 rounded-t-lg border border-b-0 border-[#e6b85c]/30 px-3 py-0.5 text-[10px] font-medium text-[#e4cfa9] hover:text-white"
                style={{ backgroundColor: 'rgba(34, 17, 11, 0.85)' }}
              >
                {dockOpen ? <ChevronDown className="h-3.5 w-3.5" /> : <ChevronUp className="h-3.5 w-3.5" />}
                {dockOpen ? (isVi ? 'Ẩn' : 'Hide') : (isVi ? 'Mở' : 'Menu')}
              </button>

              {dockOpen && (
                <div
                  className="flex max-w-[94vw] items-center gap-1 rounded-2xl border border-[#e6b85c]/40 px-2 py-1.5 shadow-2xl short:py-1"
                  style={{ backgroundColor: 'rgba(34, 17, 11, 0.92)' }}
                >
                  {mode !== 'online' && (
                    <button
                      type="button"
                      disabled={!isMyTurn}
                      onClick={handleHint}
                      tabIndex={-1}
                      aria-label={isVi ? 'Gợi ý nước đi' : 'Hint'}
                      className="flex min-h-[42px] items-center gap-1.5 rounded-xl px-3 text-xs font-medium text-[#f2dfbe] hover:bg-white/10 disabled:opacity-35 short:min-h-[36px] short:px-2.5"
                    >
                      <Lightbulb className="h-4 w-4 text-[#7ceec3]" />
                      <span className="hidden sm:inline">{isVi ? 'Gợi ý' : 'Hint'}</span>
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => {
                      setReactionsOpen((v) => !v);
                      setThemeMenuOpen(false);
                    }}
                    tabIndex={-1}
                    aria-label={isVi ? 'Gửi cảm xúc' : 'Reactions'}
                    className="flex min-h-[42px] items-center gap-1.5 rounded-xl px-3 text-xs font-medium text-[#f2dfbe] hover:bg-white/10 short:min-h-[36px] short:px-2.5"
                  >
                    <Smile className="h-4 w-4 text-[#f5cf70]" />
                    <span className="hidden sm:inline">{isVi ? 'Cảm xúc' : 'Emote'}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setCameraPreset((p) => (p === 'classic' ? 'top' : 'classic'))}
                    tabIndex={-1}
                    aria-label={isVi ? 'Đổi góc nhìn camera' : 'Toggle camera view'}
                    className="flex min-h-[42px] items-center gap-1.5 rounded-xl px-3 text-xs font-medium text-[#f2dfbe] hover:bg-white/10 short:min-h-[36px] short:px-2.5"
                  >
                    <Eye className="h-4 w-4 text-[#e8c67e]" />
                    <span className="hidden sm:inline">
                      {cameraPreset === 'classic' ? '3D' : isVi ? 'Từ trên' : 'Top'}
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setThemeMenuOpen((v) => !v);
                      setReactionsOpen(false);
                    }}
                    tabIndex={-1}
                    aria-label={isVi ? 'Đổi giao diện bàn cờ' : 'Change board theme'}
                    className="flex min-h-[42px] items-center gap-1.5 rounded-xl px-3 text-xs font-medium text-[#f2dfbe] hover:bg-white/10 short:min-h-[36px] short:px-2.5"
                  >
                    <Palette className="h-4 w-4 text-[#e6b85c]" />
                    <span className="hidden sm:inline">{isVi ? 'Bàn cờ' : 'Theme'}</span>
                  </button>

                  <button
                    type="button"
                    onClick={handleToggleAmbient}
                    tabIndex={-1}
                    aria-label={isVi ? 'Bật/tắt nhạc nền ngũ cung' : 'Toggle ambient music'}
                    className={`flex min-h-[42px] items-center justify-center rounded-xl px-2.5 text-xs hover:bg-white/10 short:min-h-[36px] ${
                      ambientOn && !muted ? 'text-[#f5d07a]' : 'text-[#8e785e]'
                    }`}
                  >
                    <Music className="h-4 w-4" />
                  </button>

                  <button
                    type="button"
                    onClick={handleToggleMute}
                    tabIndex={-1}
                    aria-label={muted ? (isVi ? 'Bật âm thanh' : 'Unmute') : (isVi ? 'Tắt âm thanh' : 'Mute')}
                    className="flex min-h-[42px] items-center justify-center rounded-xl px-2.5 text-[#f2dfbe] hover:bg-white/10 short:min-h-[36px]"
                  >
                    {muted ? <VolumeX className="h-4 w-4 text-[#e07a64]" /> : <Volume2 className="h-4 w-4" />}
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setReactionsOpen(false);
                      setThemeMenuOpen(false);
                      setRulesOpen(true);
                    }}
                    tabIndex={-1}
                    aria-label={isVi ? 'Luật chơi' : 'Rules'}
                    className="flex min-h-[42px] items-center justify-center rounded-xl px-2.5 text-[#f2dfbe] hover:bg-white/10 short:min-h-[36px]"
                  >
                    <HelpCircle className="h-4 w-4 text-[#7ceec3]" />
                  </button>

                  <button
                    type="button"
                    onClick={(e) => {
                      e.currentTarget.blur();
                      setScreen('paused');
                    }}
                    tabIndex={-1}
                    aria-label={isVi ? 'Tạm dừng' : 'Pause'}
                    className="flex min-h-[42px] items-center justify-center rounded-xl px-2.5 text-[#f2dfbe] hover:bg-white/10 short:min-h-[36px]"
                  >
                    <Pause className="h-4 w-4" />
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ONLINE DISCONNECT / NOTICE BANNER */}
      {(onlineNotice || (mode === 'online' && screen === 'playing' && oppInfo && !oppInfo.connected)) && (
        <div
          className="pointer-events-none fixed left-1/2 top-16 z-30 -translate-x-1/2 rounded-xl border border-[#e6b85c]/55 px-4 py-1.5 text-center text-xs font-semibold text-[#ffe6a8] shadow-xl short:top-12"
          style={{ backgroundColor: 'rgba(54, 23, 14, 0.94)' }}
        >
          {onlineNotice
            ? onlineNotice
            : isVi
              ? `${oppInfo?.name} tạm mất kết nối · Đang chờ vào lại...`
              : `${oppInfo?.name} disconnected · Waiting to reconnect...`}
        </div>
      )}

      {/* MULTIPLAYER LOBBY MODAL */}
      {lobbyOpen && (
        <LobbyModal
          lang={lang}
          playerName={playerName}
          onPlayerNameChange={handleNameChange}
          rules={rules}
          onToggleQuanNon={() => setRules((r) => ({ ...r, allowQuanNon: !r.allowQuanNon }))}
          isPrivate={roomIsPrivate}
          onTogglePrivate={() => setRoomIsPrivate((v) => !v)}
          connected={netConnected}
          waitingQueue={waitingQueue}
          queueCount={queueCount}
          openRooms={openRooms}
          activeRoom={activeRoom}
          errorMsg={netError}
          onQuickMatch={() => {
            audioRef.current?.unlock();
            setNetError(null);
            netRef.current?.send({
              type: 'room:quickmatch',
              name: playerName,
              rules,
            });
          }}
          onCreateRoom={() => {
            audioRef.current?.unlock();
            setNetError(null);
            netRef.current?.send({
              type: 'room:create',
              name: playerName,
              rules,
              isPrivate: roomIsPrivate,
            });
          }}
          onJoinRoom={(code) => {
            audioRef.current?.unlock();
            setNetError(null);
            const savedTok = (() => {
              try {
                return window.sessionStorage.getItem('oaq_room') === code
                  ? window.sessionStorage.getItem('oaq_tok') || undefined
                  : undefined;
              } catch {
                return undefined;
              }
            })();
            netRef.current?.send({
              type: 'room:join',
              code,
              name: playerName,
              token: savedTok,
            });
          }}
          onCancelQueueOrLeave={() => {
            netRef.current?.send({ type: 'room:leave' });
            setWaitingQueue(false);
            setActiveRoom(null);
            clearSavedRoom();
          }}
          onClose={() => {
            if (activeRoom?.status === 'waiting' || waitingQueue) {
              netRef.current?.send({ type: 'room:leave' });
              setActiveRoom(null);
              setWaitingQueue(false);
              clearSavedRoom();
            }
            setLobbyOpen(false);
          }}
        />
      )}

      {/* RULES QUICK GUIDE MODAL */}
      {rulesOpen && (
        <RulesModal
          lang={lang}
          allowQuanNon={activeRoom?.state?.rules?.allowQuanNon ?? rules.allowQuanNon}
          onClose={() => setRulesOpen(false)}
        />
      )}

      {/* OẲN TÙ XÌ MODAL — decide who goes first */}
      {rpsOpen && (
        <RpsModal
          lang={lang}
          mode={mode}
          viewerSeat={viewerSeat}
          names={playerNames}
          localState={localRps}
          onlineRps={activeRoom?.rps ?? null}
          onlineMyPicked={onlineMyRpsPicked}
          onPick={handleRpsPick}
          onQuickRandom={handleRpsQuickRandom}
          onSkip={
            mode !== 'online'
              ? () => startLocalGame(localRpsModeRef.current, localRpsDiffRef.current, 0)
              : undefined
          }
          onCancel={
            mode !== 'online'
              ? () => {
                  clearRpsTimers();
                  setRpsOpen(false);
                }
              : undefined
          }
        />
      )}

      {/* PAUSE / VICTORY / DEFEAT MODAL */}
      {(screen === 'paused' || screen === 'gameover') && !rpsOpen && (
        <StatusModal
          kind={screen}
          lang={lang}
          mode={mode}
          state={gameState}
          viewerSeat={viewerSeat}
          names={playerNames}
          roomCode={activeRoom?.code}
          opponentLeft={mode === 'online' && Boolean(activeRoom) && !oppInfo}
          rematchVoted={myInfo?.wantsRematch}
          opponentWantsRematch={oppInfo?.wantsRematch}
          onResume={handleResume}
          onForfeit={mode === 'online' ? handleForfeitOnline : undefined}
          onFindNewMatch={mode === 'online' ? handleFindNewOnlineMatch : undefined}
          onRestart={handleRestartOrRematch}
          onHome={handleReturnHome}
        />
      )}
    </div>
  );
}
