import { useEffect, useMemo, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import {
  BarChart3,
  Check,
  CheckSquare,
  Dices,
  GripHorizontal,
  GripVertical,
  Pause,
  Pencil,
  Play,
  Plus,
  RotateCcw,
  Timer,
  Trash2,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { reorderArray, usePointerReorder } from '../hooks/usePointerReorder.js';
import type { CanvasThemePreset } from '../lib/canvasThemes.js';
import { createId } from '../lib/createId.js';
import type {
  ChecklistWidgetData,
  PollWidgetData,
  SpinnerWidgetData,
  TimerWidgetData,
  WhiteboardItemRecord,
  WhiteboardWidgetData,
  WhiteboardWidgetType,
} from '../types/whiteboard.js';

export const WIDGET_CATALOG: Array<{
  type: WhiteboardWidgetType;
  label: string;
  description: string;
  defaultW: number;
  defaultH: number;
}> = [
  {
    type: 'timer',
    label: 'Session Timer',
    description: 'Synced countdown for workshops & class exercises',
    defaultW: 296,
    defaultH: 224,
  },
  {
    type: 'poll',
    label: 'Live Poll',
    description: 'Real-time group voting & dot-prioritization',
    defaultW: 320,
    defaultH: 286,
  },
  {
    type: 'spinner',
    label: 'Random Picker',
    description: 'Spin wheel to pick students, teams, or prompts',
    defaultW: 312,
    defaultH: 332,
  },
  {
    type: 'checklist',
    label: 'Group Checklist',
    description: 'Shared activity steps & breakout room agenda',
    defaultW: 300,
    defaultH: 274,
  },
];

export function createDefaultWidgetData(type: WhiteboardWidgetType): WhiteboardWidgetData {
  if (type === 'timer') {
    return {
      durationSec: 300,
      remainingSec: 300,
      running: false,
      startedAtMs: null,
      soundEnabled: true,
    };
  }
  if (type === 'poll') {
    return {
      question: 'Which topic should we explore next?',
      options: [
        { id: createId('opt'), label: 'Design Sprint', votes: 0 },
        { id: createId('opt'), label: 'Case Study Review', votes: 0 },
        { id: createId('opt'), label: 'Group Q&A', votes: 0 },
      ],
    };
  }
  if (type === 'spinner') {
    return {
      title: 'Who goes next?',
      entries: ['Team A', 'Team B', 'Team C', 'Team D', 'Team E'],
      selectedIndex: null,
      spinNonce: 0,
    };
  }
  return {
    title: 'Workshop Agenda',
    items: [
      { id: createId('chk'), text: 'Warm-up & icebreaker', done: true },
      { id: createId('chk'), text: 'Brainstorm ideas on stickies', done: false },
      { id: createId('chk'), text: 'Vote on top priorities', done: false },
    ],
  };
}

function playGentleChime(): void {
  try {
    const AudioCtx =
      window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const now = ctx.currentTime;
    const notes = [523.25, 659.25, 783.99];
    notes.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now + idx * 0.14);
      gain.gain.setValueAtTime(0.0001, now + idx * 0.14);
      gain.gain.exponentialRampToValueAtTime(0.14, now + idx * 0.14 + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + idx * 0.14 + 0.45);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + idx * 0.14);
      osc.stop(now + idx * 0.14 + 0.48);
    });
  } catch {
    // Audio playback may be blocked until user interaction
  }
}

function formatClock(totalSec: number): string {
  const clamped = Math.max(0, Math.floor(totalSec));
  const mins = Math.floor(clamped / 60);
  const secs = clamped % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

const WHEEL_SLICE_COLORS = [
  '#4f46e5',
  '#0d9488',
  '#d97706',
  '#e11d48',
  '#7c3aed',
  '#0284c7',
  '#16a34a',
  '#db2777',
];

interface WhiteboardWidgetCardProps {
  item: WhiteboardItemRecord;
  canEdit: boolean;
  themePreset: CanvasThemePreset;
  onUpdateWidgetData: (nextData: WhiteboardWidgetData) => void;
  onDragStartPointerDown: (e: ReactPointerEvent<HTMLElement>) => void;
  onSelectWidget?: () => void;
}

export function WhiteboardWidgetCard({
  item,
  canEdit,
  themePreset,
  onUpdateWidgetData,
  onDragStartPointerDown,
  onSelectWidget,
}: WhiteboardWidgetCardProps) {
  const widgetType: WhiteboardWidgetType = item.widgetType || 'timer';
  const isDarkCanvas = themePreset.mode === 'dark';

  const surfaceClass = themePreset.cardSurfaceClass;
  const headerClass = themePreset.cardHeaderClass;
  const mutedTextClass = themePreset.mutedTextClass;
  const inputClass = themePreset.inputClass;
  const subtleBtnClass = `${themePreset.subSurfaceClass} ${themePreset.hoverClass}`;

  return (
    <div
      className={`flex h-full w-full flex-col overflow-hidden rounded-2xl border transition-colors ${surfaceClass}`}
    >
      {/* Drag Handle Header */}
      <div
        onPointerDown={onDragStartPointerDown}
        className={`flex h-9 shrink-0 cursor-grab items-center justify-between gap-2 border-b px-3 active:cursor-grabbing ${headerClass}`}
      >
        <div className="flex min-w-0 items-center gap-1.5 text-xs font-semibold">
          {widgetType === 'timer' && <Timer className="size-3.5 shrink-0 text-indigo-500" />}
          {widgetType === 'poll' && <BarChart3 className="size-3.5 shrink-0 text-emerald-500" />}
          {widgetType === 'spinner' && <Dices className="size-3.5 shrink-0 text-amber-500" />}
          {widgetType === 'checklist' && <CheckSquare className="size-3.5 shrink-0 text-sky-500" />}
          <span className="truncate font-display">
            {widgetType === 'timer'
              ? 'Session Timer'
              : widgetType === 'poll'
              ? 'Live Poll'
              : widgetType === 'spinner'
              ? 'Random Picker'
              : 'Group Checklist'}
          </span>
        </div>
        <GripHorizontal className="size-3.5 shrink-0 opacity-45" />
      </div>

      {/* Widget Body */}
      <div
        onPointerDown={(e) => {
          onSelectWidget?.();
          e.stopPropagation();
        }}
        className="flex min-h-0 flex-1 flex-col overflow-hidden p-3.5"
      >
        {widgetType === 'timer' && (
          <TimerWidgetBody
            data={(item.widgetData as TimerWidgetData) || (createDefaultWidgetData('timer') as TimerWidgetData)}
            canEdit={canEdit}
            isDarkCanvas={isDarkCanvas}
            subtleBtnClass={subtleBtnClass}
            mutedTextClass={mutedTextClass}
            onUpdate={onUpdateWidgetData}
          />
        )}

        {widgetType === 'poll' && (
          <PollWidgetBody
            data={(item.widgetData as PollWidgetData) || (createDefaultWidgetData('poll') as PollWidgetData)}
            canEdit={canEdit}
            isDarkCanvas={isDarkCanvas}
            subSurfaceClass={themePreset.subSurfaceClass}
            inputClass={inputClass}
            mutedTextClass={mutedTextClass}
            onUpdate={onUpdateWidgetData}
          />
        )}

        {widgetType === 'spinner' && (
          <SpinnerWidgetBody
            data={(item.widgetData as SpinnerWidgetData) || (createDefaultWidgetData('spinner') as SpinnerWidgetData)}
            canEdit={canEdit}
            isDarkCanvas={isDarkCanvas}
            subSurfaceClass={themePreset.subSurfaceClass}
            inputClass={inputClass}
            subtleBtnClass={subtleBtnClass}
            mutedTextClass={mutedTextClass}
            onUpdate={onUpdateWidgetData}
          />
        )}

        {widgetType === 'checklist' && (
          <ChecklistWidgetBody
            data={
              (item.widgetData as ChecklistWidgetData) ||
              (createDefaultWidgetData('checklist') as ChecklistWidgetData)
            }
            canEdit={canEdit}
            isDarkCanvas={isDarkCanvas}
            hoverClass={themePreset.hoverClass}
            inputClass={inputClass}
            mutedTextClass={mutedTextClass}
            onUpdate={onUpdateWidgetData}
          />
        )}
      </div>
    </div>
  );
}

/* ============================================================================
 * 1. SYNCED COUNTDOWN TIMER WIDGET
 * ========================================================================== */
function TimerWidgetBody({
  data,
  canEdit,
  isDarkCanvas,
  subtleBtnClass,
  mutedTextClass,
  onUpdate,
}: {
  data: TimerWidgetData;
  canEdit: boolean;
  isDarkCanvas: boolean;
  subtleBtnClass: string;
  mutedTextClass: string;
  onUpdate: (next: TimerWidgetData) => void;
}) {
  const [nowMs, setNowMs] = useState(() => Date.now());
  const chimedForRunRef = useRef<number | null>(null);

  const liveRemainingSec = useMemo(() => {
    if (!data.running || !data.startedAtMs) return data.remainingSec;
    const elapsedSec = Math.max(0, (nowMs - data.startedAtMs) / 1000);
    return Math.max(0, Math.ceil(data.remainingSec - elapsedSec));
  }, [data.remainingSec, data.running, data.startedAtMs, nowMs]);

  useEffect(() => {
    if (!data.running) return;
    setNowMs(Date.now());
    const id = window.setInterval(() => {
      setNowMs(Date.now());
    }, 250);
    return () => window.clearInterval(id);
  }, [data.running, data.startedAtMs]);

  useEffect(() => {
    if (data.running && liveRemainingSec <= 0 && data.startedAtMs) {
      if (chimedForRunRef.current !== data.startedAtMs) {
        chimedForRunRef.current = data.startedAtMs;
        if (data.soundEnabled !== false) {
          playGentleChime();
        }
        if (canEdit) {
          onUpdate({
            ...data,
            remainingSec: 0,
            running: false,
            startedAtMs: null,
          });
        }
      }
    }
  }, [canEdit, data, liveRemainingSec, onUpdate]);

  const progressPct =
    data.durationSec > 0 ? Math.max(0, Math.min(100, (liveRemainingSec / data.durationSec) * 100)) : 0;
  const isFinished = liveRemainingSec === 0;
  const isLow = liveRemainingSec > 0 && liveRemainingSec <= 30;

  const togglePlay = () => {
    if (!canEdit) return;
    if (data.running) {
      onUpdate({
        ...data,
        remainingSec: liveRemainingSec,
        running: false,
        startedAtMs: null,
      });
    } else {
      const startFrom = liveRemainingSec <= 0 ? data.durationSec : liveRemainingSec;
      onUpdate({
        ...data,
        remainingSec: startFrom,
        running: true,
        startedAtMs: Date.now(),
      });
    }
  };

  const applyPreset = (seconds: number) => {
    if (!canEdit) return;
    onUpdate({
      ...data,
      durationSec: seconds,
      remainingSec: seconds,
      running: false,
      startedAtMs: null,
    });
  };

  const addMinute = () => {
    if (!canEdit) return;
    const nextDuration = Math.min(7200, data.durationSec + 60);
    const nextRemaining = Math.min(7200, liveRemainingSec + 60);
    onUpdate({
      ...data,
      durationSec: nextDuration,
      remainingSec: nextRemaining,
      startedAtMs: data.running ? Date.now() : null,
    });
  };

  const resetTimer = () => {
    if (!canEdit) return;
    onUpdate({
      ...data,
      remainingSec: data.durationSec,
      running: false,
      startedAtMs: null,
    });
  };

  const timerContainerRef = useRef<HTMLDivElement | null>(null);
  const [clockFontSize, setClockFontSize] = useState(36);

  useEffect(() => {
    const el = timerContainerRef.current;
    if (!el) return;
    const updateClockSize = () => {
      const w = el.clientWidth;
      const h = el.clientHeight;
      const computed = Math.round(Math.max(32, Math.min(88, w * 0.16, h * 0.34)));
      setClockFontSize(computed);
    };
    updateClockSize();
    const ro = new ResizeObserver(updateClockSize);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  return (
    <div ref={timerContainerRef} className="flex h-full min-h-0 flex-col justify-between gap-2.5">
      <div className="flex items-center justify-between gap-2">
        <span
          style={{ fontSize: `${clockFontSize}px`, lineHeight: 1.05 }}
          className={`font-mono font-bold tracking-tight tabular-nums ${
            isFinished
              ? 'text-rose-500'
              : isLow
              ? 'text-amber-500'
              : isDarkCanvas
              ? 'text-white'
              : 'text-slate-900'
          }`}
        >
          {formatClock(liveRemainingSec)}
        </span>

        {canEdit && (
          <button
            type="button"
            onClick={() =>
              onUpdate({ ...data, soundEnabled: data.soundEnabled === false })
            }
            aria-label={data.soundEnabled === false ? 'Unmute timer chime' : 'Mute timer chime'}
            title={data.soundEnabled === false ? 'Sound muted' : 'Chime on finish'}
            className={`grid size-8 shrink-0 cursor-pointer place-items-center rounded-lg border transition-colors ${subtleBtnClass}`}
          >
            {data.soundEnabled === false ? (
              <VolumeX className="size-3.5 opacity-70" />
            ) : (
              <Volume2 className="size-3.5" />
            )}
          </button>
        )}
      </div>

      {/* Progress Bar */}
      <div
        className={`h-2 w-full overflow-hidden rounded-full ${
          isDarkCanvas ? 'bg-slate-800' : 'bg-slate-100'
        }`}
      >
        <div
          className={`h-full rounded-full transition-all duration-200 ${
            isFinished ? 'bg-rose-500' : isLow ? 'bg-amber-500' : 'bg-indigo-500'
          }`}
          style={{ width: `${progressPct}%` }}
        />
      </div>

      {/* Quick Presets */}
      <div className="flex items-center gap-1">
        {[60, 180, 300, 600].map((sec) => (
          <button
            key={sec}
            type="button"
            disabled={!canEdit}
            onClick={() => applyPreset(sec)}
            className={`flex-1 cursor-pointer rounded-lg border py-1 text-[11px] font-semibold tabular-nums transition-colors disabled:opacity-50 ${
              data.durationSec === sec && !data.running
                ? 'border-indigo-500/60 bg-indigo-500/15 text-indigo-500'
                : subtleBtnClass
            }`}
          >
            {sec / 60}m
          </button>
        ))}
        <button
          type="button"
          disabled={!canEdit}
          onClick={addMinute}
          className={`cursor-pointer rounded-lg border px-2 py-1 text-[11px] font-semibold tabular-nums transition-colors disabled:opacity-50 ${subtleBtnClass}`}
        >
          +1m
        </button>
      </div>

      {/* Transport Controls */}
      <div className="flex items-center gap-2">
        <button
          type="button"
          disabled={!canEdit}
          onClick={togglePlay}
          className="flex flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-xl bg-indigo-600 px-3 py-2 text-xs font-semibold text-white transition-colors hover:bg-indigo-500 disabled:opacity-50"
        >
          {data.running ? (
            <>
              <Pause className="size-3.5" />
              <span>Pause</span>
            </>
          ) : (
            <>
              <Play className="size-3.5 fill-current" />
              <span>{isFinished ? 'Restart' : 'Start'}</span>
            </>
          )}
        </button>

        <button
          type="button"
          disabled={!canEdit}
          onClick={resetTimer}
          aria-label="Reset timer"
          className={`grid size-9 shrink-0 cursor-pointer place-items-center rounded-xl border transition-colors disabled:opacity-50 ${subtleBtnClass}`}
        >
          <RotateCcw className="size-3.5" />
        </button>
      </div>

      {!canEdit && (
        <p className={`text-[10px] ${mutedTextClass}`}>Synced live with facilitator</p>
      )}
    </div>
  );
}

/* ============================================================================
 * 2. LIVE POLL / GROUP VOTING WIDGET
 * ========================================================================== */
function PollWidgetBody({
  data,
  canEdit,
  isDarkCanvas,
  subSurfaceClass,
  inputClass,
  mutedTextClass,
  onUpdate,
}: {
  data: PollWidgetData;
  canEdit: boolean;
  isDarkCanvas: boolean;
  subSurfaceClass: string;
  inputClass: string;
  mutedTextClass: string;
  onUpdate: (next: PollWidgetData) => void;
}) {
  const [newOptionLabel, setNewOptionLabel] = useState('');
  const [editingQuestion, setEditingQuestion] = useState(false);

  const totalVotes = useMemo(
    () => data.options.reduce((sum, opt) => sum + (opt.votes || 0), 0),
    [data.options]
  );

  const handleVote = (optionId: string) => {
    if (!canEdit) return;
    onUpdate({
      ...data,
      options: data.options.map((opt) =>
        opt.id === optionId ? { ...opt, votes: (opt.votes || 0) + 1 } : opt
      ),
    });
  };

  const handleAddOption = () => {
    const clean = newOptionLabel.trim();
    if (!clean || !canEdit || data.options.length >= 10) return;
    onUpdate({
      ...data,
      options: [...data.options, { id: createId('opt'), label: clean.slice(0, 80), votes: 0 }],
    });
    setNewOptionLabel('');
  };

  const handleResetVotes = () => {
    if (!canEdit) return;
    onUpdate({
      ...data,
      options: data.options.map((opt) => ({ ...opt, votes: 0 })),
    });
  };

  const handleReorderOptions = (fromIdx: number, toIdx: number) => {
    if (!canEdit) return;
    onUpdate({
      ...data,
      options: reorderArray(data.options, fromIdx, toIdx),
    });
  };

  const {
    draggingIndex,
    registerRowRef,
    startDrag,
    isEffectiveDropBefore,
    isEffectiveDropAfterLast,
  } = usePointerReorder({
    count: data.options.length,
    enabled: canEdit && data.options.length > 1,
    onReorder: handleReorderOptions,
  });

  return (
    <div className="flex h-full min-h-0 flex-col gap-2.5">
      <div className="flex items-start justify-between gap-2">
        {editingQuestion && canEdit ? (
          <input
            type="text"
            autoFocus
            value={data.question}
            maxLength={160}
            onChange={(e) => onUpdate({ ...data, question: e.target.value })}
            onBlur={() => setEditingQuestion(false)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === 'Escape') {
                e.stopPropagation();
                setEditingQuestion(false);
              }
            }}
            className={`w-full rounded-lg border px-2 py-1 font-display text-xs font-semibold focus:outline-none select-text ${inputClass}`}
          />
        ) : (
          <button
            type="button"
            onClick={() => canEdit && setEditingQuestion(true)}
            className="flex-1 cursor-pointer text-left font-display text-sm font-semibold leading-snug hover:text-indigo-500"
          >
            {data.question || 'Quick Poll'}
          </button>
        )}
        {canEdit && totalVotes > 0 && (
          <button
            type="button"
            onClick={handleResetVotes}
            title="Reset all votes"
            className={`shrink-0 cursor-pointer rounded-md px-1.5 py-0.5 text-[10px] font-medium ${mutedTextClass} hover:text-rose-500`}
          >
            Reset
          </button>
        )}
      </div>

      {/* Options list */}
      <div className="min-h-0 flex-1 space-y-1.5 overflow-y-auto pr-0.5">
        {data.options.map((opt, idx) => {
          const pct = totalVotes > 0 ? Math.round((opt.votes / totalVotes) * 100) : 0;
          const isDragged = draggingIndex === idx;
          return (
            <div
              key={opt.id}
              ref={registerRowRef(idx)}
              className="relative"
            >
              {isEffectiveDropBefore(idx) && (
                <div className="pointer-events-none absolute -top-1 left-1 right-1 z-20 h-0.5 rounded-full bg-emerald-500" />
              )}
              <div
                className={`group/opt relative flex w-full items-center overflow-hidden rounded-xl border transition-all ${subSurfaceClass} ${
                  isDragged
                    ? 'scale-[0.985] opacity-45 ring-1 ring-emerald-500/40'
                    : canEdit
                    ? 'hover:border-emerald-400/70'
                    : ''
                }`}
              >
                <span
                  className={`pointer-events-none absolute inset-y-0 left-0 transition-all duration-300 ${
                    isDarkCanvas ? 'bg-emerald-500/20' : 'bg-emerald-500/15'
                  }`}
                  style={{ width: `${pct}%` }}
                />
                {canEdit && data.options.length > 1 && (
                  <button
                    type="button"
                    onPointerDown={(e) => startDrag(e, idx)}
                    aria-label={`Drag to reorder "${opt.label}"`}
                    title="Drag to reorder"
                    className={`relative z-10 flex h-full shrink-0 cursor-grab items-center pl-2 pr-1 py-2 opacity-40 transition-opacity hover:opacity-100 active:cursor-grabbing ${mutedTextClass}`}
                  >
                    <GripVertical className="size-3.5" />
                  </button>
                )}
                <button
                  type="button"
                  disabled={!canEdit}
                  onClick={() => handleVote(opt.id)}
                  className={`relative z-10 flex min-w-0 flex-1 cursor-pointer items-center justify-between gap-2 py-2 pr-3 text-left disabled:cursor-default ${
                    canEdit && data.options.length > 1 ? 'pl-1' : 'pl-3'
                  }`}
                >
                  <span className="min-w-0 flex-1 truncate text-xs font-medium">
                    {opt.label}
                  </span>
                  <span className="shrink-0 text-[11px] font-semibold tabular-nums">
                    {opt.votes}{' '}
                    <span className={`font-normal ${mutedTextClass}`}>({pct}%)</span>
                  </span>
                </button>
              </div>
              {idx === data.options.length - 1 && isEffectiveDropAfterLast(data.options.length) && (
                <div className="pointer-events-none absolute -bottom-1 left-1 right-1 z-20 h-0.5 rounded-full bg-emerald-500" />
              )}
            </div>
          );
        })}
      </div>

      {/* Add option + Footer */}
      {canEdit && data.options.length < 10 && (
        <div className="flex items-center gap-1.5">
          <input
            type="text"
            value={newOptionLabel}
            maxLength={80}
            onChange={(e) => setNewOptionLabel(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                handleAddOption();
              }
            }}
            placeholder="Add option…"
            className={`min-w-0 flex-1 rounded-lg border px-2.5 py-1.5 text-xs focus:outline-none select-text ${inputClass}`}
          />
          <button
            type="button"
            onClick={handleAddOption}
            disabled={!newOptionLabel.trim()}
            aria-label="Add poll option"
            className="grid size-7.5 shrink-0 cursor-pointer place-items-center rounded-lg bg-emerald-600 text-white transition-colors hover:bg-emerald-500 disabled:opacity-40"
          >
            <Plus className="size-3.5" />
          </button>
        </div>
      )}

      <div className={`flex items-center justify-between text-[11px] tabular-nums ${mutedTextClass}`}>
        <span>{totalVotes} {totalVotes === 1 ? 'vote' : 'votes'}</span>
        <span>Click an option to vote</span>
      </div>
    </div>
  );
}

/* ============================================================================
 * 3. RANDOM PICKER / GROUP ROULETTE WHEEL WIDGET
 * ========================================================================== */
function SpinnerWidgetBody({
  data,
  canEdit,
  isDarkCanvas,
  subSurfaceClass,
  inputClass,
  subtleBtnClass,
  mutedTextClass,
  onUpdate,
}: {
  data: SpinnerWidgetData;
  canEdit: boolean;
  isDarkCanvas: boolean;
  subSurfaceClass: string;
  inputClass: string;
  subtleBtnClass: string;
  mutedTextClass: string;
  onUpdate: (next: SpinnerWidgetData) => void;
}) {
  const [newEntry, setNewEntry] = useState('');
  const [showManage, setShowManage] = useState(false);
  const [editingTitle, setEditingTitle] = useState(false);
  const [editingEntryIdx, setEditingEntryIdx] = useState<number | null>(null);
  const [editingEntryValue, setEditingEntryValue] = useState('');
  const wheelStageRef = useRef<HTMLDivElement | null>(null);
  const [wheelSize, setWheelSize] = useState(160);

  useEffect(() => {
    if (showManage) return;
    const el = wheelStageRef.current;
    if (!el) return;
    const updateSize = () => {
      const availW = el.clientWidth - 8;
      const availH = el.clientHeight - 12;
      const next = Math.max(108, Math.floor(Math.min(availW, availH)));
      if (Number.isFinite(next) && next > 0) {
        setWheelSize(next);
      }
    };
    updateSize();
    const ro = new ResizeObserver(updateSize);
    ro.observe(el);
    return () => ro.disconnect();
  }, [showManage]);

  const entries = data.entries.length > 0 ? data.entries : ['Option 1', 'Option 2'];
  const sliceAngle = 360 / entries.length;
  const nonce = data.spinNonce || 0;
  const selectedIndex =
    typeof data.selectedIndex === 'number' &&
    data.selectedIndex >= 0 &&
    data.selectedIndex < entries.length
      ? data.selectedIndex
      : null;

  // Deterministic rotation angle derived from spinNonce + selectedIndex so every collaborator lands on the exact same slice
  const wheelRotation = useMemo(() => {
    if (selectedIndex === null) return 0;
    const targetSliceMid = selectedIndex * sliceAngle + sliceAngle / 2;
    const baseRotations = Math.max(1, nonce) * 1440;
    return baseRotations + (360 - targetSliceMid);
  }, [nonce, selectedIndex, sliceAngle]);

  const handleSpin = () => {
    if (!canEdit || entries.length === 0) return;
    const nextIdx = Math.floor(Math.random() * entries.length);
    onUpdate({
      ...data,
      entries,
      selectedIndex: nextIdx,
      spinNonce: nonce + 1,
    });
  };

  const handleAddEntry = () => {
    const clean = newEntry.trim();
    if (!clean || !canEdit || entries.length >= 12) return;
    onUpdate({
      ...data,
      entries: [...entries, clean.slice(0, 48)],
    });
    setNewEntry('');
  };

  const handleStartEditEntry = (idx: number) => {
    if (!canEdit) return;
    setEditingEntryIdx(idx);
    setEditingEntryValue(entries[idx] ?? '');
  };

  const handleCommitEditEntry = () => {
    if (editingEntryIdx === null || !canEdit) {
      setEditingEntryIdx(null);
      return;
    }
    const clean = editingEntryValue.trim().slice(0, 48);
    if (clean && clean !== entries[editingEntryIdx]) {
      const nextEntries = entries.map((item, i) => (i === editingEntryIdx ? clean : item));
      onUpdate({
        ...data,
        entries: nextEntries,
      });
    }
    setEditingEntryIdx(null);
    setEditingEntryValue('');
  };

  const handleCancelEditEntry = () => {
    setEditingEntryIdx(null);
    setEditingEntryValue('');
  };

  const handleRemoveEntry = (idx: number) => {
    if (!canEdit || entries.length <= 2) return;
    setEditingEntryIdx(null);
    const next = entries.filter((_, i) => i !== idx);
    onUpdate({
      ...data,
      entries: next,
      selectedIndex: null,
    });
  };

  const handleReorderEntries = (fromIdx: number, toIdx: number) => {
    if (!canEdit) return;
    setEditingEntryIdx(null);
    const nextEntries = reorderArray(entries, fromIdx, toIdx);
    let nextSelected = selectedIndex;
    if (selectedIndex !== null) {
      if (selectedIndex === fromIdx) nextSelected = toIdx;
      else if (fromIdx < selectedIndex && toIdx >= selectedIndex) nextSelected = selectedIndex - 1;
      else if (fromIdx > selectedIndex && toIdx <= selectedIndex) nextSelected = selectedIndex + 1;
    }
    onUpdate({
      ...data,
      entries: nextEntries,
      selectedIndex: nextSelected,
    });
  };

  const {
    draggingIndex: draggingEntryIdx,
    registerRowRef: registerEntryRowRef,
    startDrag: startEntryDrag,
    isEffectiveDropBefore: isEntryDropBefore,
    isEffectiveDropAfterLast: isEntryDropAfterLast,
  } = usePointerReorder({
    count: entries.length,
    enabled: canEdit && showManage && entries.length > 1,
    onReorder: handleReorderEntries,
  });

  const winnerLabel = selectedIndex !== null ? entries[selectedIndex] : null;
  const pointerScale = Math.max(1, Math.min(1.65, wheelSize / 180));
  const maxLabelChars = wheelSize >= 260 ? 13 : 9;

  return (
    <div className="flex h-full min-h-0 flex-col justify-between gap-2">
      <div className="flex shrink-0 items-center justify-between gap-2">
        {editingTitle && canEdit ? (
          <input
            type="text"
            autoFocus
            value={data.title}
            maxLength={100}
            onChange={(e) => onUpdate({ ...data, title: e.target.value })}
            onBlur={() => setEditingTitle(false)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === 'Escape') {
                e.stopPropagation();
                setEditingTitle(false);
              }
            }}
            className={`min-w-0 flex-1 rounded-lg border px-2 py-0.5 font-display text-xs font-semibold focus:outline-none select-text ${inputClass}`}
          />
        ) : (
          <button
            type="button"
            onClick={() => canEdit && setEditingTitle(true)}
            className="min-w-0 flex-1 cursor-pointer truncate text-left font-display text-xs font-semibold hover:text-amber-500"
          >
            {data.title || 'Random Picker'}
          </button>
        )}
        {canEdit && (
          <button
            type="button"
            onClick={() => setShowManage((v) => !v)}
            className={`shrink-0 cursor-pointer rounded-lg border px-2 py-0.5 text-[10px] font-semibold transition-colors ${subtleBtnClass}`}
          >
            {showManage ? 'Wheel' : `Edit (${entries.length})`}
          </button>
        )}
      </div>

      {showManage && canEdit ? (
        <div className="flex min-h-0 flex-1 flex-col gap-2">
          <div className="min-h-0 flex-1 space-y-1 overflow-y-auto pr-0.5">
            {entries.map((entry, idx) => {
              const isDragged = draggingEntryIdx === idx;
              const isEditingThis = editingEntryIdx === idx;
              return (
                <div
                  key={`spinner-entry-${idx}`}
                  ref={registerEntryRowRef(idx)}
                  className="relative"
                >
                  {isEntryDropBefore(idx) && (
                    <div className="pointer-events-none absolute -top-0.5 left-1 right-1 z-20 h-0.5 rounded-full bg-amber-500" />
                  )}
                  <div
                    className={`flex items-center justify-between gap-1.5 rounded-lg border px-2 py-1.5 text-xs transition-all ${subSurfaceClass} ${
                      isDragged ? 'scale-[0.985] opacity-45 ring-1 ring-amber-500/40' : ''
                    }`}
                  >
                    <div className="flex min-w-0 flex-1 items-center gap-1.5">
                      {entries.length > 1 && !isEditingThis && (
                        <button
                          type="button"
                          onPointerDown={(e) => startEntryDrag(e, idx)}
                          aria-label={`Drag to reorder "${entry}"`}
                          title="Drag to reorder"
                          className={`grid size-4 shrink-0 cursor-grab place-items-center opacity-45 transition-opacity hover:opacity-100 active:cursor-grabbing ${mutedTextClass}`}
                        >
                          <GripVertical className="size-3" />
                        </button>
                      )}
                      <span
                        className="size-2.5 shrink-0 rounded-full"
                        style={{ backgroundColor: WHEEL_SLICE_COLORS[idx % WHEEL_SLICE_COLORS.length] }}
                      />
                      {isEditingThis ? (
                        <input
                          type="text"
                          autoFocus
                          value={editingEntryValue}
                          maxLength={48}
                          aria-label={`Rename "${entry}"`}
                          onPointerDown={(e) => e.stopPropagation()}
                          onChange={(e) => setEditingEntryValue(e.target.value)}
                          onBlur={handleCommitEditEntry}
                          onKeyDown={(e) => {
                            e.stopPropagation();
                            if (e.key === 'Enter') {
                              e.preventDefault();
                              handleCommitEditEntry();
                            } else if (e.key === 'Escape') {
                              e.preventDefault();
                              handleCancelEditEntry();
                            }
                          }}
                          className={`min-w-0 flex-1 rounded-md border px-1.5 py-0.5 text-xs focus:outline-none select-text ${inputClass}`}
                        />
                      ) : (
                        <button
                          type="button"
                          onClick={() => handleStartEditEntry(idx)}
                          title="Click to rename"
                          className="min-w-0 flex-1 cursor-text truncate text-left hover:text-amber-500"
                        >
                          {entry}
                        </button>
                      )}
                    </div>
                    <div className="flex shrink-0 items-center gap-1">
                      {isEditingThis ? (
                        <button
                          type="button"
                          onMouseDown={(e) => e.preventDefault()}
                          onClick={handleCommitEditEntry}
                          aria-label="Save entry name"
                          title="Save"
                          className="cursor-pointer text-emerald-500 hover:text-emerald-400"
                        >
                          <Check className="size-3.5" />
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => handleStartEditEntry(idx)}
                          aria-label={`Edit "${entry}"`}
                          title="Rename"
                          className={`cursor-pointer opacity-60 transition-opacity hover:opacity-100 hover:text-amber-500 ${mutedTextClass}`}
                        >
                          <Pencil className="size-3" />
                        </button>
                      )}
                      <button
                        type="button"
                        disabled={entries.length <= 2}
                        onClick={() => handleRemoveEntry(idx)}
                        aria-label={`Remove "${entry}"`}
                        title="Remove"
                        className="cursor-pointer text-slate-400 hover:text-rose-500 disabled:opacity-30"
                      >
                        <Trash2 className="size-3" />
                      </button>
                    </div>
                  </div>
                  {idx === entries.length - 1 && isEntryDropAfterLast(entries.length) && (
                    <div className="pointer-events-none absolute -bottom-0.5 left-1 right-1 z-20 h-0.5 rounded-full bg-amber-500" />
                  )}
                </div>
              );
            })}
          </div>
          <div className="flex gap-1.5">
            <input
              type="text"
              value={newEntry}
              maxLength={48}
              onChange={(e) => setNewEntry(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  handleAddEntry();
                }
              }}
              placeholder="Add name or topic…"
              className={`min-w-0 flex-1 rounded-lg border px-2.5 py-1.5 text-xs focus:outline-none select-text ${inputClass}`}
            />
            <button
              type="button"
              onClick={handleAddEntry}
              disabled={!newEntry.trim()}
              className="grid size-7.5 shrink-0 cursor-pointer place-items-center rounded-lg bg-amber-500 text-white hover:bg-amber-600 disabled:opacity-40"
            >
              <Plus className="size-3.5" />
            </button>
          </div>
        </div>
      ) : (
        <>
          {/* Responsive Spinning Wheel Stage — scales smoothly when card is resized */}
          <div
            ref={wheelStageRef}
            className="relative flex min-h-0 w-full flex-1 items-center justify-center overflow-hidden py-1"
          >
            <div
              style={{ width: wheelSize, height: wheelSize }}
              className="relative flex shrink-0 items-center justify-center"
            >
              {/* Top Pointer */}
              <div
                className="absolute -top-1 left-1/2 z-20 -translate-x-1/2"
                style={{
                  transform: `translateX(-50%) scale(${pointerScale})`,
                  transformOrigin: 'top center',
                }}
                aria-hidden="true"
              >
                <div className="h-0 w-0 border-x-[7px] border-t-[12px] border-x-transparent border-t-rose-500 drop-shadow-sm" />
              </div>

              <svg
                viewBox="0 0 120 120"
                className="size-full drop-shadow-sm"
                style={{
                  transform: `rotate(${wheelRotation}deg)`,
                  transition: 'transform 2.2s cubic-bezier(0.18, 0.89, 0.22, 1)',
                }}
              >
                {entries.map((entry, idx) => {
                  const startRad = ((idx * sliceAngle - 90) * Math.PI) / 180;
                  const endRad = (((idx + 1) * sliceAngle - 90) * Math.PI) / 180;
                  const x1 = 60 + 56 * Math.cos(startRad);
                  const y1 = 60 + 56 * Math.sin(startRad);
                  const x2 = 60 + 56 * Math.cos(endRad);
                  const y2 = 60 + 56 * Math.sin(endRad);
                  const largeArc = sliceAngle > 180 ? 1 : 0;
                  const midAngle = idx * sliceAngle + sliceAngle / 2 - 90;
                  const textRad = (midAngle * Math.PI) / 180;
                  const tx = 60 + 35 * Math.cos(textRad);
                  const ty = 60 + 35 * Math.sin(textRad);
                  const fill = WHEEL_SLICE_COLORS[idx % WHEEL_SLICE_COLORS.length];
                  return (
                    <g key={`${entry}-${idx}`}>
                      <path
                        d={`M 60 60 L ${x1} ${y1} A 56 56 0 ${largeArc} 1 ${x2} ${y2} Z`}
                        fill={fill}
                        stroke={isDarkCanvas ? '#0f172a' : '#ffffff'}
                        strokeWidth="1.5"
                      />
                      <text
                        x={tx}
                        y={ty}
                        fill="#ffffff"
                        fontSize={entries.length > 7 ? '5.2' : '6.4'}
                        fontWeight="700"
                        textAnchor="middle"
                        dominantBaseline="central"
                        transform={`rotate(${midAngle + 90}, ${tx}, ${ty})`}
                      >
                        {entry.length > maxLabelChars
                          ? `${entry.slice(0, maxLabelChars - 1)}…`
                          : entry}
                      </text>
                    </g>
                  );
                })}
                <circle
                  cx="60"
                  cy="60"
                  r="9"
                  fill={isDarkCanvas ? '#0f172a' : '#ffffff'}
                  stroke={isDarkCanvas ? '#334155' : '#cbd5e1'}
                  strokeWidth="2"
                />
              </svg>
            </div>
          </div>

          <div className="flex shrink-0 items-center justify-between gap-2">
            <div className="min-w-0 flex-1">
              <p className={`text-[10px] font-medium uppercase tracking-wider ${mutedTextClass}`}>
                Selected
              </p>
              <p
                className={`truncate font-display font-bold text-amber-500 ${
                  wheelSize >= 260 ? 'text-base' : 'text-sm'
                }`}
              >
                {winnerLabel || 'Ready to spin'}
              </p>
            </div>
            <button
              type="button"
              disabled={!canEdit}
              onClick={handleSpin}
              className="inline-flex shrink-0 cursor-pointer items-center gap-1.5 rounded-xl bg-amber-500 px-3.5 py-2 text-xs font-semibold text-white transition-colors hover:bg-amber-600 disabled:opacity-50"
            >
              <Dices className="size-3.5" />
              <span>Spin</span>
            </button>
          </div>
        </>
      )}
    </div>
  );
}

/* ============================================================================
 * 4. SHARED GROUP CHECKLIST / AGENDA WIDGET
 * ========================================================================== */
function ChecklistWidgetBody({
  data,
  canEdit,
  isDarkCanvas,
  hoverClass,
  inputClass,
  mutedTextClass,
  onUpdate,
}: {
  data: ChecklistWidgetData;
  canEdit: boolean;
  isDarkCanvas: boolean;
  hoverClass: string;
  inputClass: string;
  mutedTextClass: string;
  onUpdate: (next: ChecklistWidgetData) => void;
}) {
  const [newTask, setNewTask] = useState('');
  const [editingTitle, setEditingTitle] = useState(false);
  const [editingTaskId, setEditingTaskId] = useState<string | null>(null);
  const [editingTaskDraft, setEditingTaskDraft] = useState('');

  const completedCount = data.items.filter((it) => it.done).length;
  const totalCount = data.items.length;
  const pct = totalCount > 0 ? Math.round((completedCount / totalCount) * 100) : 0;

  const toggleItem = (id: string) => {
    if (!canEdit) return;
    onUpdate({
      ...data,
      items: data.items.map((it) => (it.id === id ? { ...it, done: !it.done } : it)),
    });
  };

  const addTask = () => {
    const clean = newTask.trim();
    if (!clean || !canEdit || data.items.length >= 24) return;
    onUpdate({
      ...data,
      items: [...data.items, { id: createId('chk'), text: clean.slice(0, 140), done: false }],
    });
    setNewTask('');
  };

  const removeTask = (id: string) => {
    if (!canEdit) return;
    if (editingTaskId === id) setEditingTaskId(null);
    onUpdate({
      ...data,
      items: data.items.filter((it) => it.id !== id),
    });
  };

  const commitTaskRename = (id: string) => {
    const clean = editingTaskDraft.trim().slice(0, 140);
    setEditingTaskId(null);
    if (!clean || !canEdit) return;
    const current = data.items.find((it) => it.id === id);
    if (!current || current.text === clean) return;
    onUpdate({
      ...data,
      items: data.items.map((it) => (it.id === id ? { ...it, text: clean } : it)),
    });
  };

  const clearCompleted = () => {
    if (!canEdit || completedCount === 0) return;
    setEditingTaskId(null);
    onUpdate({
      ...data,
      items: data.items.filter((it) => !it.done),
    });
  };

  const handleReorderTasks = (fromIdx: number, toIdx: number) => {
    if (!canEdit) return;
    onUpdate({
      ...data,
      items: reorderArray(data.items, fromIdx, toIdx),
    });
  };

  const {
    draggingIndex,
    registerRowRef,
    startDrag,
    isEffectiveDropBefore,
    isEffectiveDropAfterLast,
  } = usePointerReorder({
    count: data.items.length,
    enabled: canEdit && data.items.length > 1 && editingTaskId === null,
    onReorder: handleReorderTasks,
  });

  return (
    <div className="flex h-full min-h-0 flex-col gap-2.5">
      <div className="flex items-center justify-between gap-2">
        {editingTitle && canEdit ? (
          <input
            type="text"
            autoFocus
            value={data.title}
            maxLength={100}
            onChange={(e) => onUpdate({ ...data, title: e.target.value })}
            onBlur={() => setEditingTitle(false)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === 'Escape') {
                e.stopPropagation();
                setEditingTitle(false);
              }
            }}
            className={`w-full rounded-lg border px-2 py-1 font-display text-xs font-semibold focus:outline-none select-text ${inputClass}`}
          />
        ) : (
          <button
            type="button"
            onClick={() => canEdit && setEditingTitle(true)}
            className="min-w-0 flex-1 cursor-pointer truncate text-left font-display text-sm font-semibold hover:text-sky-500"
          >
            {data.title || 'Workshop Agenda'}
          </button>
        )}
        <div className="flex shrink-0 items-center gap-2">
          {canEdit && completedCount > 0 && (
            <button
              type="button"
              onClick={clearCompleted}
              title="Remove all completed tasks"
              className={`cursor-pointer whitespace-nowrap text-[10px] font-medium transition-colors hover:text-rose-500 ${mutedTextClass}`}
            >
              Clear done
            </button>
          )}
          <span className={`text-[11px] font-semibold tabular-nums ${mutedTextClass}`}>
            {completedCount}/{totalCount}
          </span>
        </div>
      </div>

      <div
        className={`h-1.5 w-full overflow-hidden rounded-full ${
          isDarkCanvas ? 'bg-white/10' : 'bg-black/8'
        }`}
      >
        <div
          className="h-full rounded-full bg-sky-500 transition-all duration-300"
          style={{ width: `${pct}%` }}
        />
      </div>

      <div className="min-h-0 flex-1 space-y-1 overflow-y-auto pr-0.5">
        {data.items.map((task, idx) => {
          const isEditingTask = editingTaskId === task.id;
          const isDragged = draggingIndex === idx;

          return (
            <div
              key={task.id}
              ref={registerRowRef(idx)}
              className="relative"
            >
              {isEffectiveDropBefore(idx) && (
                <div className="pointer-events-none absolute -top-0.5 left-1 right-1 z-20 h-0.5 rounded-full bg-sky-500" />
              )}
              <div
                className={`group/row flex items-center gap-1.5 rounded-lg px-1 py-1 transition-all ${hoverClass} ${
                  isDragged ? 'scale-[0.985] opacity-45 ring-1 ring-sky-500/40' : ''
                }`}
              >
                {canEdit && data.items.length > 1 && (
                  <button
                    type="button"
                    disabled={isEditingTask}
                    onPointerDown={(e) => startDrag(e, idx)}
                    aria-label={`Drag to reorder "${task.text}"`}
                    title="Drag to reorder"
                    className={`grid size-4 shrink-0 cursor-grab place-items-center opacity-35 transition-opacity group-hover/row:opacity-80 hover:!opacity-100 active:cursor-grabbing disabled:pointer-events-none disabled:opacity-15 ${mutedTextClass}`}
                  >
                    <GripVertical className="size-3" />
                  </button>
                )}

                <button
                  type="button"
                  disabled={!canEdit}
                  onClick={() => toggleItem(task.id)}
                  aria-label={task.done ? `Mark "${task.text}" incomplete` : `Mark "${task.text}" complete`}
                  className={`grid size-4.5 shrink-0 cursor-pointer place-items-center rounded border transition-colors ${
                    task.done
                      ? 'border-sky-500 bg-sky-500 text-white'
                      : isDarkCanvas
                      ? 'border-white/25 bg-slate-900'
                      : 'border-slate-300 bg-white'
                  }`}
                >
                  {task.done && <Check className="size-3" strokeWidth={3} />}
                </button>

                {isEditingTask && canEdit ? (
                  <input
                    type="text"
                    autoFocus
                    value={editingTaskDraft}
                    maxLength={140}
                    onPointerDown={(e) => e.stopPropagation()}
                    onChange={(e) => setEditingTaskDraft(e.target.value)}
                    onBlur={() => commitTaskRename(task.id)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        e.stopPropagation();
                        commitTaskRename(task.id);
                      } else if (e.key === 'Escape') {
                        e.preventDefault();
                        e.stopPropagation();
                        setEditingTaskId(null);
                      }
                    }}
                    className={`min-w-0 flex-1 rounded-md border px-1.5 py-0.5 text-xs focus:outline-none select-text ${inputClass}`}
                  />
                ) : (
                  <button
                    type="button"
                    disabled={!canEdit}
                    onClick={() => {
                      if (!canEdit) return;
                      setEditingTaskId(task.id);
                      setEditingTaskDraft(task.text);
                    }}
                    title={canEdit ? 'Click to edit task' : undefined}
                    className={`min-w-0 flex-1 truncate text-left text-xs disabled:cursor-default ${
                      canEdit ? 'cursor-text hover:text-sky-500' : ''
                    } ${task.done ? 'line-through opacity-50' : ''}`}
                  >
                    {task.text}
                  </button>
                )}

                {canEdit && !isEditingTask && (
                  <button
                    type="button"
                    onClick={() => removeTask(task.id)}
                    aria-label={`Remove ${task.text}`}
                    className="cursor-pointer opacity-0 transition-opacity hover:text-rose-500 group-hover/row:opacity-100"
                  >
                    <Trash2 className="size-3" />
                  </button>
                )}
              </div>
              {idx === data.items.length - 1 && isEffectiveDropAfterLast(data.items.length) && (
                <div className="pointer-events-none absolute -bottom-0.5 left-1 right-1 z-20 h-0.5 rounded-full bg-sky-500" />
              )}
            </div>
          );
        })}
      </div>

      {canEdit && (
        <div className="flex items-center gap-1.5">
          <input
            type="text"
            value={newTask}
            maxLength={140}
            onChange={(e) => setNewTask(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                addTask();
              }
            }}
            placeholder="Add step…"
            className={`min-w-0 flex-1 rounded-lg border px-2.5 py-1.5 text-xs focus:outline-none select-text ${inputClass}`}
          />
          <button
            type="button"
            onClick={addTask}
            disabled={!newTask.trim()}
            aria-label="Add checklist item"
            className="grid size-7.5 shrink-0 cursor-pointer place-items-center rounded-lg bg-sky-600 text-white transition-colors hover:bg-sky-500 disabled:opacity-40"
          >
            <Plus className="size-3.5" />
          </button>
        </div>
      )}
    </div>
  );
}
