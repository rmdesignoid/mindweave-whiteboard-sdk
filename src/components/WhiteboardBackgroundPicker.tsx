import { useEffect, useId, useRef } from 'react';
import { Palette } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { CANVAS_THEME_PRESETS, type CanvasThemePreset } from '../lib/canvasThemes.js';
import type { WhiteboardTheme } from '../types/whiteboard.js';
import { Tooltip } from './Tooltip.js';

const PRESET_GROUPS = [
  { label: 'Light', presets: CANVAS_THEME_PRESETS.filter((preset) => preset.mode === 'light') },
  { label: 'Dark', presets: CANVAS_THEME_PRESETS.filter((preset) => preset.mode === 'dark') },
];

interface WhiteboardBackgroundPickerProps {
  themePreset: CanvasThemePreset;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSelectTheme: (theme: WhiteboardTheme) => void;
}

export function WhiteboardBackgroundPicker({ themePreset, open, onOpenChange, onSelectTheme }: WhiteboardBackgroundPickerProps) {
  const menuId = useId();
  const pickerRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    const picker = pickerRef.current;
    if (!open || !picker) return;

    const dismissOnOutsideClick = (event: PointerEvent) => {
      if (!event.composedPath().includes(picker)) onOpenChange(false);
    };
    const ownerDocument = picker.ownerDocument;
    ownerDocument.addEventListener('pointerdown', dismissOnOutsideClick, true);
    return () => ownerDocument.removeEventListener('pointerdown', dismissOnOutsideClick, true);
  }, [open, onOpenChange]);

  return (
    <div
      ref={pickerRef}
      className="relative flex items-center"
      onKeyDownCapture={(event) => {
        if (!open || event.key !== 'Escape') return;
        event.stopPropagation();
        onOpenChange(false);
        triggerRef.current?.focus();
      }}
    >
      <Tooltip
        content="Canvas background"
        description={`Current: ${themePreset.label}`}
        side="bottom"
        tone={themePreset.mode === 'dark' ? 'canvas-dark' : 'canvas-light'}
      >
        <button
          ref={triggerRef}
          type="button"
          onClick={() => onOpenChange(!open)}
          aria-label="Canvas background options"
          aria-expanded={open}
          aria-controls={open ? menuId : undefined}
          className={`inline-flex cursor-pointer items-center gap-1.5 rounded-xl px-2 py-2 transition-colors ${
            open ? themePreset.activeClass : themePreset.hoverClass
          }`}
        >
          <Palette className="size-4" aria-hidden="true" />
          <span
            className="size-3 shrink-0 rounded-full border"
            style={{ backgroundColor: themePreset.bgColor, borderColor: themePreset.previewBorder }}
          />
        </button>
      </Tooltip>

      <AnimatePresence>
        {open && (
          <motion.div
            id={menuId}
            role="group"
            aria-label="Canvas Background"
            initial={{ opacity: 0, y: -4, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -4, scale: 0.97 }}
            transition={{ duration: 0.14 }}
            className={`absolute right-0 top-full z-40 mt-2.5 w-64 max-w-[calc(100cqw-1rem)] space-y-3 rounded-2xl border p-3.5 backdrop-blur-xl ${themePreset.popoverClass}`}
          >
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold">Canvas Background</span>
              <span className="text-[11px] opacity-65">{themePreset.label}</span>
            </div>

            {PRESET_GROUPS.map(({ label, presets }) => (
              <div key={label} role="group" aria-label={label}>
                <div className="mb-1.5 text-[11px] font-semibold opacity-60">{label}</div>
                <div className="grid grid-cols-3 gap-2">
                  {presets.map((preset) => {
                    const selected = preset.id === themePreset.id;
                    const dark = preset.mode === 'dark';
                    const selectedClass = dark
                      ? 'border-dashboard-primary ring-2 ring-dashboard-primary/25'
                      : 'border-dashboard-primary ring-2 ring-dashboard-primary/20';
                    const hoverClass = dark
                      ? 'border-transparent hover:border-white/20'
                      : 'border-transparent hover:border-slate-300/70';
                    return (
                      <button
                        key={preset.id}
                        type="button"
                        aria-pressed={selected}
                        onClick={() => {
                          onSelectTheme(preset.id);
                          onOpenChange(false);
                          triggerRef.current?.focus();
                        }}
                        className={`group flex cursor-pointer flex-col items-center gap-1.5 rounded-xl border p-1.5 transition-all ${selected ? selectedClass : hoverClass}`}
                      >
                        <div
                          className="relative flex h-10 w-full items-center justify-center overflow-hidden rounded-lg border shadow-xs"
                          style={{
                            backgroundColor: preset.bgColor,
                            backgroundImage: preset.bgImage,
                            borderColor: preset.previewBorder,
                          }}
                        >
                          <div
                            className={`size-2.5 rounded-full ${dark ? 'opacity-90' : 'opacity-80'}`}
                            style={{ backgroundColor: preset.dotColor }}
                          />
                        </div>
                        <span className="w-full truncate text-center text-[10px] font-medium">
                          {preset.shortLabel}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            ))}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
