import type { WhiteboardTheme } from '../types/whiteboard.js';

export interface CanvasThemePreset {
  id: WhiteboardTheme;
  label: string;
  shortLabel: string;
  mode: 'light' | 'dark';
  bgColor: string;
  bgImage?: string;
  dotColor: string;
  previewBorder: string;
  islandClass: string;
  popoverClass: string;
  hoverClass: string;
  subSurfaceClass: string;
  mutedTextClass: string;
  borderClass: string;
  dividerClass: string;
  activeClass: string;
  activeSurfaceClass: string;
  ringOffsetClass: string;
  inputClass: string;
  cardSurfaceClass: string;
  cardHeaderClass: string;
  minimapMask: string;
}

export const CANVAS_THEME_PRESETS: CanvasThemePreset[] = [
  {
    id: 'paper',
    label: 'Pure White',
    shortLabel: 'White',
    mode: 'light',
    bgColor: '#FFFFFF',
    dotColor: '#E2E8F0',
    previewBorder: '#CBD5E1',
    islandClass:
      'bg-white/95 text-slate-800 border-slate-200/90 shadow-[0_10px_30px_rgba(15,23,42,0.07)]',
    popoverClass:
      'bg-white/98 text-slate-800 border-slate-200 shadow-[0_18px_42px_rgba(15,23,42,0.12)]',
    hoverClass: 'hover:bg-slate-100 hover:text-slate-900',
    subSurfaceClass: 'bg-slate-50 border-slate-200/90 text-slate-800',
    mutedTextClass: 'text-slate-500',
    borderClass: 'border-slate-200/90',
    dividerClass: 'bg-slate-200',
    activeClass: 'bg-dashboard-primary/12 text-dashboard-primary',
    activeSurfaceClass: 'bg-white text-dashboard-primary shadow-xs',
    ringOffsetClass: 'ring-offset-white',
    inputClass:
      'border-slate-200/90 bg-slate-50 text-slate-900 placeholder:text-slate-400 focus:border-dashboard-primary',
    cardSurfaceClass:
      'border-slate-200/95 bg-white text-slate-900 shadow-[0_12px_28px_rgba(15,23,42,0.09)]',
    cardHeaderClass: 'border-slate-200/80 bg-slate-50/90 text-slate-700',
    minimapMask: 'rgba(248, 250, 252, 0.72)',
  },
  {
    id: 'sand',
    label: 'Warm Ivory',
    shortLabel: 'Ivory',
    mode: 'light',
    bgColor: '#FAF6EE',
    dotColor: '#E5DCCB',
    previewBorder: '#D6C8B0',
    islandClass:
      'bg-[#FFFDF9]/95 text-stone-800 border-[#E7DEC9] shadow-[0_10px_30px_rgba(41,37,36,0.06)]',
    popoverClass:
      'bg-[#FFFDF9]/98 text-stone-800 border-[#E5DAC2] shadow-[0_18px_42px_rgba(41,37,36,0.11)]',
    hoverClass: 'hover:bg-[#EFE7D6]/75 hover:text-stone-900',
    subSurfaceClass: 'bg-[#F5EFE2] border-[#E5DAC2] text-stone-800',
    mutedTextClass: 'text-stone-500',
    borderClass: 'border-[#E5DAC2]',
    dividerClass: 'bg-[#E5DAC2]',
    activeClass: 'bg-dashboard-primary/12 text-dashboard-primary',
    activeSurfaceClass: 'bg-[#FFFDF9] text-dashboard-primary shadow-xs',
    ringOffsetClass: 'ring-offset-[#FFFDF9]',
    inputClass:
      'border-[#E5DAC2] bg-[#F5EFE2] text-stone-900 placeholder:text-stone-400 focus:border-dashboard-primary',
    cardSurfaceClass:
      'border-[#E5DAC2] bg-[#FFFDF9] text-stone-900 shadow-[0_12px_28px_rgba(41,37,36,0.08)]',
    cardHeaderClass: 'border-[#E5DAC2] bg-[#F5EFE2]/90 text-stone-700',
    minimapMask: 'rgba(250, 246, 238, 0.72)',
  },
  {
    id: 'ice',
    label: 'Soft Breeze',
    shortLabel: 'Breeze',
    mode: 'light',
    bgColor: '#F5F9FF',
    bgImage:
      'radial-gradient(circle at 50% 0%, rgba(73, 75, 214, 0.07), transparent 62%)',
    dotColor: '#D6E2F5',
    previewBorder: '#C7D2FE',
    islandClass:
      'bg-white/92 text-slate-800 border-indigo-100/90 shadow-[0_10px_30px_rgba(30,41,105,0.07)]',
    popoverClass:
      'bg-white/98 text-slate-800 border-indigo-100 shadow-[0_18px_42px_rgba(30,41,105,0.12)]',
    hoverClass: 'hover:bg-indigo-50/75 hover:text-slate-900',
    subSurfaceClass: 'bg-[#F0F4FF]/85 border-indigo-100 text-slate-800',
    mutedTextClass: 'text-slate-500',
    borderClass: 'border-indigo-100',
    dividerClass: 'bg-indigo-200/70',
    activeClass: 'bg-dashboard-primary/12 text-dashboard-primary',
    activeSurfaceClass: 'bg-white text-dashboard-primary shadow-xs',
    ringOffsetClass: 'ring-offset-white',
    inputClass:
      'border-indigo-100 bg-[#F0F4FF]/80 text-slate-900 placeholder:text-slate-400 focus:border-dashboard-primary',
    cardSurfaceClass:
      'border-indigo-100 bg-white text-slate-900 shadow-[0_12px_28px_rgba(30,41,105,0.08)]',
    cardHeaderClass: 'border-indigo-100 bg-[#F0F4FF]/85 text-slate-700',
    minimapMask: 'rgba(245, 249, 255, 0.72)',
  },
  {
    id: 'slate',
    label: 'Deep Slate',
    shortLabel: 'Slate',
    mode: 'dark',
    bgColor: '#090E1A',
    dotColor: '#1E293B',
    previewBorder: '#334155',
    islandClass: 'bg-slate-900/86 text-slate-100 border-white/12 shadow-xl',
    popoverClass: 'bg-slate-900/95 text-slate-100 border-white/15 shadow-2xl',
    hoverClass: 'hover:bg-white/10 hover:text-white',
    subSurfaceClass: 'bg-slate-950/75 border-white/10 text-slate-100',
    mutedTextClass: 'text-slate-400',
    borderClass: 'border-white/12',
    dividerClass: 'bg-white/12',
    activeClass: 'bg-indigo-500/22 text-indigo-300',
    activeSurfaceClass: 'bg-slate-800 text-indigo-300 shadow-xs',
    ringOffsetClass: 'ring-offset-slate-900',
    inputClass:
      'border-white/12 bg-slate-950/80 text-slate-100 placeholder:text-slate-500 focus:border-indigo-400',
    cardSurfaceClass:
      'border-white/14 bg-slate-900/95 text-slate-100 shadow-[0_14px_34px_rgba(2,6,23,0.48)]',
    cardHeaderClass: 'border-white/10 bg-slate-950/65 text-slate-200',
    minimapMask: 'rgba(2, 6, 23, 0.65)',
  },
  {
    id: 'midnight',
    label: 'Midnight',
    shortLabel: 'Midnight',
    mode: 'dark',
    bgColor: '#050814',
    bgImage:
      'radial-gradient(circle at 50% 15%, rgba(99, 102, 241, 0.14), transparent 60%)',
    dotColor: '#182442',
    previewBorder: '#312E81',
    islandClass: 'bg-[#0B1224]/88 text-slate-100 border-indigo-400/20 shadow-xl',
    popoverClass: 'bg-[#0B1224]/96 text-slate-100 border-indigo-400/22 shadow-2xl',
    hoverClass: 'hover:bg-indigo-500/15 hover:text-white',
    subSurfaceClass: 'bg-[#060B18]/85 border-indigo-400/16 text-slate-100',
    mutedTextClass: 'text-slate-400',
    borderClass: 'border-indigo-400/18',
    dividerClass: 'bg-indigo-400/18',
    activeClass: 'bg-indigo-500/24 text-indigo-300',
    activeSurfaceClass: 'bg-[#161F42] text-indigo-300 shadow-xs',
    ringOffsetClass: 'ring-offset-[#0B1224]',
    inputClass:
      'border-indigo-400/20 bg-[#060B18]/85 text-slate-100 placeholder:text-slate-500 focus:border-indigo-400',
    cardSurfaceClass:
      'border-indigo-400/20 bg-[#0B1224]/95 text-slate-100 shadow-[0_14px_34px_rgba(2,6,23,0.55)]',
    cardHeaderClass: 'border-indigo-400/16 bg-[#060B18]/75 text-slate-200',
    minimapMask: 'rgba(5, 8, 20, 0.68)',
  },
  {
    id: 'charcoal',
    label: 'Pure Carbon',
    shortLabel: 'Carbon',
    mode: 'dark',
    bgColor: '#111215',
    dotColor: '#25272D',
    previewBorder: '#3F3F46',
    islandClass: 'bg-zinc-900/88 text-zinc-100 border-white/12 shadow-xl',
    popoverClass: 'bg-zinc-900/96 text-zinc-100 border-white/15 shadow-2xl',
    hoverClass: 'hover:bg-white/10 hover:text-white',
    subSurfaceClass: 'bg-zinc-950/80 border-white/10 text-zinc-100',
    mutedTextClass: 'text-zinc-400',
    borderClass: 'border-white/12',
    dividerClass: 'bg-white/12',
    activeClass: 'bg-indigo-500/22 text-indigo-300',
    activeSurfaceClass: 'bg-zinc-800 text-indigo-300 shadow-xs',
    ringOffsetClass: 'ring-offset-zinc-900',
    inputClass:
      'border-white/12 bg-zinc-950/85 text-zinc-100 placeholder:text-zinc-500 focus:border-indigo-400',
    cardSurfaceClass:
      'border-white/14 bg-zinc-900/95 text-zinc-100 shadow-[0_14px_34px_rgba(0,0,0,0.52)]',
    cardHeaderClass: 'border-white/10 bg-zinc-950/70 text-zinc-200',
    minimapMask: 'rgba(17, 18, 21, 0.68)',
  },
];

export function getCanvasThemePreset(theme?: WhiteboardTheme | string): CanvasThemePreset {
  return (
    CANVAS_THEME_PRESETS.find((p) => p.id === theme) || CANVAS_THEME_PRESETS[3]
  );
}
