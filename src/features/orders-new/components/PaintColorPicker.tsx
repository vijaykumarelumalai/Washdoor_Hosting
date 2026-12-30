import React, { useEffect, useRef, useState } from 'react';
import {
  Box,
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  IconButton,
  Stack,
  TextField,
  Tooltip,
  Typography,
} from '@mui/material';
import AddIcon from '@mui/icons-material/Add';
import CheckIcon from '@mui/icons-material/Check';
import { GARMENT_COLOR_PRESETS } from '../utils/laundryWorkflow';

const CUSTOM_COLORS_STORAGE_KEY = 'washdoor_custom_paint_colors';
const MAX_CUSTOM_SLOTS = 12;

const PAINT_BASIC_COLORS: readonly string[] = [
  '#f08080', '#dc2626', '#7f4f4f', '#994c4c', '#450a0a', '#99f6e4', '#5eead4', '#3b82f6', '#1d4ed8', '#1e3a8a', '#1e40af', '#0f172a',
  '#fef08a', '#eab308', '#f59e0b', '#ea580c', '#78350f', '#65a30d', '#818cf8', '#7c3aed', '#2563eb', '#09093b', '#581c87', '#3b0764',
  '#86efac', '#84cc16', '#4ade80', '#22c55e', '#6ee7b7', '#57534e', '#f472b6', '#e879f9', '#d946ef', '#ec4899', '#64748b', '#7f1d1d',
  '#15803d', '#166534', '#0f766e', '#475569', '#052e16', '#134e4a', '#6b21a8', '#311068', '#000000', '#6b7280', '#d1d5db', '#ffffff',
];

function clamp(val: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, val));
}

function rgbToHex(r: number, g: number, b: number): string {
  const toHex = (n: number) => clamp(Math.round(n), 0, 255).toString(16).padStart(2, '0');
  return `#${toHex(r)}${toHex(g)}${toHex(b)}`;
}

function hexToRgb(hex: string): { r: number; g: number; b: number } | null {
  const clean = hex.trim().replace(/^#/, '');
  if (!/^[0-9a-fA-F]{6}$/.test(clean)) return null;
  return {
    r: parseInt(clean.slice(0, 2), 16),
    g: parseInt(clean.slice(2, 4), 16),
    b: parseInt(clean.slice(4, 6), 16),
  };
}

function hslToRgb(h: number, s: number, l: number): { r: number; g: number; b: number } {
  const sn = clamp(s, 0, 100) / 100;
  const ln = clamp(l, 0, 100) / 100;
  const c = (1 - Math.abs(2 * ln - 1)) * sn;
  const x = c * (1 - Math.abs(((h / 60) % 2) - 1));
  const m = ln - c / 2;
  let r1 = 0;
  let g1 = 0;
  let b1 = 0;
  if (h < 60) {
    r1 = c; g1 = x;
  } else if (h < 120) {
    r1 = x; g1 = c;
  } else if (h < 180) {
    g1 = c; b1 = x;
  } else if (h < 240) {
    g1 = x; b1 = c;
  } else if (h < 300) {
    r1 = x; b1 = c;
  } else {
    r1 = c; b1 = x;
  }
  return {
    r: Math.round((r1 + m) * 255),
    g: Math.round((g1 + m) * 255),
    b: Math.round((b1 + m) * 255),
  };
}

function rgbToHsl(r: number, g: number, b: number): { h: number; s: number; l: number } {
  const rn = r / 255;
  const gn = g / 255;
  const bn = b / 255;
  const max = Math.max(rn, gn, bn);
  const min = Math.min(rn, gn, bn);
  const l = (max + min) / 2;
  let h = 0;
  let s = 0;
  if (max !== min) {
    const d = max - min;
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
    switch (max) {
      case rn:
        h = (gn - bn) / d + (gn < bn ? 6 : 0);
        break;
      case gn:
        h = (bn - rn) / d + 2;
        break;
      default:
        h = (rn - gn) / d + 4;
        break;
    }
    h *= 60;
  }
  return { h: Math.round(h), s: Math.round(s * 100), l: Math.round(l * 100) };
}

function isLightHex(hex: string): boolean {
  const rgb = hexToRgb(hex);
  if (!rgb) return false;
  const lum = (0.299 * rgb.r + 0.587 * rgb.g + 0.114 * rgb.b) / 255;
  return lum > 0.65;
}

function loadCustomColors(): string[] {
  try {
    const raw = localStorage.getItem(CUSTOM_COLORS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed)
      ? parsed.filter((x): x is string => typeof x === 'string' && /^#[0-9a-fA-F]{6}$/.test(x)).slice(0, MAX_CUSTOM_SLOTS)
      : [];
  } catch {
    return [];
  }
}

export interface PaintColorPickerDialogProps {
  open: boolean;
  initialHex?: string;
  onClose: () => void;
  onConfirm: (hex: string) => void;
}

export const PaintColorPickerDialog: React.FC<PaintColorPickerDialogProps> = ({
  open,
  initialHex = '#2563eb',
  onClose,
  onConfirm,
}) => {
  const initialRgb = hexToRgb(initialHex) ?? { r: 37, g: 99, b: 235 };
  const initialHsl = rgbToHsl(initialRgb.r, initialRgb.g, initialRgb.b);

  const [hsl, setHsl] = useState<{ h: number; s: number; l: number }>(initialHsl);
  const [hexInput, setHexInput] = useState<string>(rgbToHex(initialRgb.r, initialRgb.g, initialRgb.b));
  const [customColors, setCustomColors] = useState<string[]>(loadCustomColors);

  const spectrumRef = useRef<HTMLDivElement | null>(null);
  const sliderRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!open) return;
    const rgb = hexToRgb(initialHex) ?? { r: 37, g: 99, b: 235 };
    setHsl(rgbToHsl(rgb.r, rgb.g, rgb.b));
    setHexInput(rgbToHex(rgb.r, rgb.g, rgb.b));
  }, [open, initialHex]);

  const currentRgb = hslToRgb(hsl.h, hsl.s, hsl.l);
  const currentHex = rgbToHex(currentRgb.r, currentRgb.g, currentRgb.b);
  const midRgb = hslToRgb(hsl.h, hsl.s, 50);
  const midHex = rgbToHex(midRgb.r, midRgb.g, midRgb.b);

  const applyHsl = (next: { h: number; s: number; l: number }) => {
    setHsl(next);
    const rgb = hslToRgb(next.h, next.s, next.l);
    setHexInput(rgbToHex(rgb.r, rgb.g, rgb.b));
  };

  const applyHex = (hex: string) => {
    const rgb = hexToRgb(hex);
    if (!rgb) return;
    setHsl(rgbToHsl(rgb.r, rgb.g, rgb.b));
    setHexInput(rgbToHex(rgb.r, rgb.g, rgb.b));
  };

  const handleSpectrumPointer = (clientX: number, clientY: number) => {
    const el = spectrumRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const x = clamp((clientX - rect.left) / rect.width, 0, 1);
    const y = clamp((clientY - rect.top) / rect.height, 0, 1);
    applyHsl({ h: Math.round(x * 359), s: Math.round((1 - y) * 100), l: hsl.l === 0 || hsl.l === 100 ? 50 : hsl.l });
  };

  const handleSliderPointer = (clientY: number) => {
    const el = sliderRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const y = clamp((clientY - rect.top) / rect.height, 0, 1);
    applyHsl({ ...hsl, l: Math.round((1 - y) * 100) });
  };

  const handleAddCustomColor = () => {
    const next = [currentHex, ...customColors.filter((c) => c.toLowerCase() !== currentHex.toLowerCase())].slice(0, MAX_CUSTOM_SLOTS);
    setCustomColors(next);
    try {
      localStorage.setItem(CUSTOM_COLORS_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // Ignore storage errors
    }
  };

  const updateChannel = (channel: 'r' | 'g' | 'b', raw: string) => {
    const val = clamp(Number(raw) || 0, 0, 255);
    const nextRgb = { ...currentRgb, [channel]: val };
    setHsl(rgbToHsl(nextRgb.r, nextRgb.g, nextRgb.b));
    setHexInput(rgbToHex(nextRgb.r, nextRgb.g, nextRgb.b));
  };

  return (
    <Dialog open={open} onClose={onClose} maxWidth="sm" fullWidth>
      <DialogTitle sx={{ pb: 1, fontWeight: 700, fontSize: '1.05rem' }}>Edit colours</DialogTitle>
      <DialogContent sx={{ pt: 1 }}>
        <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2} sx={{ mb: 2.5 }}>
          {/* 2D Hue x Saturation Spectrum */}
          <Box
            ref={spectrumRef}
            onPointerDown={(e) => {
              e.currentTarget.setPointerCapture(e.pointerId);
              handleSpectrumPointer(e.clientX, e.clientY);
            }}
            onPointerMove={(e) => {
              if (e.buttons === 1) handleSpectrumPointer(e.clientX, e.clientY);
            }}
            sx={{
              position: 'relative',
              width: { xs: '100%', sm: 240 },
              height: 196,
              borderRadius: 1.5,
              cursor: 'crosshair',
              userSelect: 'none',
              touchAction: 'none',
              border: '1px solid #cbd5e1',
              background: 'linear-gradient(to bottom, rgba(128,128,128,0), rgba(128,128,128,1)), linear-gradient(to right, #ff0000 0%, #ffff00 17%, #00ff00 33%, #00ffff 50%, #0000ff 67%, #ff00ff 83%, #ff0000 100%)',
            }}
          >
            <Box
              sx={{
                position: 'absolute',
                left: `${(hsl.h / 359) * 100}%`,
                top: `${(1 - hsl.s / 100) * 100}%`,
                width: 14,
                height: 14,
                borderRadius: '50%',
                border: '2px solid #fff',
                boxShadow: '0 0 0 1.5px #0f172a',
                transform: 'translate(-50%, -50%)',
                pointerEvents: 'none',
              }}
            />
          </Box>

          {/* Preview Swatch + Vertical Lightness Slider */}
          <Stack direction="row" spacing={1.5} sx={{ alignItems: 'stretch', justifyContent: 'center' }}>
            <Box
              sx={{
                width: 38,
                height: 196,
                borderRadius: 1.5,
                bgcolor: currentHex,
                border: '1px solid #cbd5e1',
              }}
            />
            <Box
              ref={sliderRef}
              onPointerDown={(e) => {
                e.currentTarget.setPointerCapture(e.pointerId);
                handleSliderPointer(e.clientY);
              }}
              onPointerMove={(e) => {
                if (e.buttons === 1) handleSliderPointer(e.clientY);
              }}
              sx={{
                position: 'relative',
                width: 18,
                height: 196,
                borderRadius: 99,
                cursor: 'ns-resize',
                userSelect: 'none',
                touchAction: 'none',
                border: '1px solid #cbd5e1',
                background: `linear-gradient(to bottom, #ffffff 0%, ${midHex} 50%, #000000 100%)`,
              }}
            >
              <Box
                sx={{
                  position: 'absolute',
                  left: '50%',
                  top: `${(1 - hsl.l / 100) * 100}%`,
                  width: 18,
                  height: 18,
                  borderRadius: '50%',
                  bgcolor: '#fff',
                  border: '3px solid #0f172a',
                  transform: 'translate(-50%, -50%)',
                  pointerEvents: 'none',
                }}
              />
            </Box>
          </Stack>

          {/* Hex & RGB Inputs */}
          <Stack spacing={1.25} sx={{ flex: 1, minWidth: 130 }}>
            <TextField
              size="small"
              label="Hex"
              value={hexInput}
              onChange={(e) => {
                setHexInput(e.target.value);
                applyHex(e.target.value);
              }}
              inputProps={{ style: { fontFamily: 'monospace' } }}
            />
            <Stack direction="row" spacing={1} sx={{ alignItems: 'center' }}>
              <TextField
                size="small"
                type="number"
                value={currentRgb.r}
                onChange={(e) => updateChannel('r', e.target.value)}
                inputProps={{ min: 0, max: 255 }}
                sx={{ width: 82 }}
              />
              <Typography variant="body2" color="text.secondary">Red</Typography>
            </Stack>
            <Stack direction="row" spacing={1} sx={{ alignItems: 'center' }}>
              <TextField
                size="small"
                type="number"
                value={currentRgb.g}
                onChange={(e) => updateChannel('g', e.target.value)}
                inputProps={{ min: 0, max: 255 }}
                sx={{ width: 82 }}
              />
              <Typography variant="body2" color="text.secondary">Green</Typography>
            </Stack>
            <Stack direction="row" spacing={1} sx={{ alignItems: 'center' }}>
              <TextField
                size="small"
                type="number"
                value={currentRgb.b}
                onChange={(e) => updateChannel('b', e.target.value)}
                inputProps={{ min: 0, max: 255 }}
                sx={{ width: 82 }}
              />
              <Typography variant="body2" color="text.secondary">Blue</Typography>
            </Stack>
          </Stack>
        </Stack>

        {/* Basic Colours + Customised Colours */}
        <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2.5}>
          <Box sx={{ flex: 1 }}>
            <Typography variant="caption" color="text.secondary" sx={{ fontWeight: 700, display: 'block', mb: 1 }}>
              Basic colours
            </Typography>
            <Box sx={{ display: 'grid', gridTemplateColumns: 'repeat(12, 20px)', gap: 0.75 }}>
              {PAINT_BASIC_COLORS.map((hex) => {
                const selected = currentHex.toLowerCase() === hex.toLowerCase();
                return (
                  <Box
                    key={hex}
                    onClick={() => applyHex(hex)}
                    sx={{
                      width: 20,
                      height: 20,
                      borderRadius: '50%',
                      bgcolor: hex,
                      border: selected ? '2px solid #0f172a' : '1px solid #94a3b8',
                      boxShadow: selected ? '0 0 0 2px #fff inset' : 'none',
                      cursor: 'pointer',
                      transition: 'transform 0.1s',
                      '&:hover': { transform: 'scale(1.15)' },
                    }}
                  />
                );
              })}
            </Box>
          </Box>

          <Box sx={{ minWidth: 160 }}>
            <Stack direction="row" sx={{ alignItems: 'center', justifyContent: 'space-between', mb: 1 }}>
              <Typography variant="caption" color="text.secondary" sx={{ fontWeight: 700 }}>
                Customised colours
              </Typography>
              <Tooltip title="Add current color to Customised colours">
                <IconButton size="small" onClick={handleAddCustomColor} sx={{ border: '1px solid #cbd5e1', borderRadius: 1, p: 0.25 }}>
                  <AddIcon sx={{ fontSize: 16 }} />
                </IconButton>
              </Tooltip>
            </Stack>
            <Box sx={{ display: 'grid', gridTemplateColumns: 'repeat(6, 20px)', gap: 0.75 }}>
              {Array.from({ length: MAX_CUSTOM_SLOTS }).map((_, idx) => {
                const hex = customColors[idx];
                if (!hex) {
                  return (
                    <Box
                      key={idx}
                      sx={{
                        width: 20,
                        height: 20,
                        borderRadius: '50%',
                        border: '1px dashed #cbd5e1',
                      }}
                    />
                  );
                }
                const selected = currentHex.toLowerCase() === hex.toLowerCase();
                return (
                  <Box
                    key={`${hex}-${idx}`}
                    onClick={() => applyHex(hex)}
                    sx={{
                      width: 20,
                      height: 20,
                      borderRadius: '50%',
                      bgcolor: hex,
                      border: selected ? '2px solid #0f172a' : '1px solid #94a3b8',
                      cursor: 'pointer',
                      '&:hover': { transform: 'scale(1.15)' },
                    }}
                  />
                );
              })}
            </Box>
          </Box>
        </Stack>
      </DialogContent>
      <DialogActions sx={{ px: 3, pb: 2, gap: 1 }}>
        <Button
          variant="contained"
          onClick={() => {
            onConfirm(currentHex);
            onClose();
          }}
          sx={{ minWidth: 110, textTransform: 'none', fontWeight: 700 }}
        >
          OK
        </Button>
        <Button variant="outlined" onClick={onClose} sx={{ minWidth: 110, textTransform: 'none' }}>
          Cancel
        </Button>
      </DialogActions>
    </Dialog>
  );
};

export interface PaintColorPaletteProps {
  color: string;
  customColorHex?: string;
  onSelectPreset: (colorName: string) => void;
  onSelectCustomHex: (hex: string) => void;
}

export const PaintColorPalette: React.FC<PaintColorPaletteProps> = ({
  color,
  customColorHex,
  onSelectPreset,
  onSelectCustomHex,
}) => {
  const [pickerOpen, setPickerOpen] = useState(false);

  const selectedPreset = GARMENT_COLOR_PRESETS.find((c) => c.name === color);
  const activeHex = color === 'Custom' ? (customColorHex || '#2563eb') : selectedPreset?.hex;

  return (
    <Box>
      <Stack direction="row" sx={{ alignItems: 'center', justifyContent: 'space-between', mb: 0.75 }}>
        <Typography variant="caption" sx={{ fontWeight: 700, color: color ? 'text.secondary' : 'error.main' }}>
          Color * {color ? `— ${color}${color === 'Custom' && customColorHex ? ` (${customColorHex.toUpperCase()})` : ''}` : '(Select a color)'}
        </Typography>
      </Stack>

      <Stack direction="row" sx={{ flexWrap: 'wrap', gap: 0.85, alignItems: 'center' }}>
        {GARMENT_COLOR_PRESETS.map((preset) => {
          const isSelected = color === preset.name;
          const isMulti = preset.name === 'Multi-color';
          const bg = isMulti
            ? 'conic-gradient(#ef4444, #eab308, #22c55e, #3b82f6, #a855f7, #ef4444)'
            : preset.hex;

          return (
            <Tooltip key={preset.name} title={preset.name} arrow>
              <Box
                onClick={() => onSelectPreset(preset.name)}
                sx={{
                  width: 26,
                  height: 26,
                  borderRadius: '50%',
                  background: bg,
                  border: isSelected ? '2.5px solid #1d4ed8' : '1px solid #94a3b8',
                  boxShadow: isSelected ? '0 0 0 2px #fff inset' : 'none',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  cursor: 'pointer',
                  transition: 'transform 0.12s',
                  '&:hover': { transform: 'scale(1.14)' },
                }}
              >
                {isSelected && (
                  <CheckIcon
                    sx={{
                      fontSize: 14,
                      color: isMulti ? '#fff' : isLightHex(preset.hex) ? '#0f172a' : '#fff',
                      filter: isMulti ? 'drop-shadow(0 1px 1px rgba(0,0,0,0.7))' : 'none',
                    }}
                  />
                )}
              </Box>
            </Tooltip>
          );
        })}

        {/* Custom Color Indicator if Custom is active */}
        {color === 'Custom' && customColorHex && (
          <Tooltip title={`Custom (${customColorHex.toUpperCase()})`} arrow>
            <Box
              onClick={() => setPickerOpen(true)}
              sx={{
                width: 26,
                height: 26,
                borderRadius: '50%',
                bgcolor: customColorHex,
                border: '2.5px solid #1d4ed8',
                boxShadow: '0 0 0 2px #fff inset',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                cursor: 'pointer',
              }}
            >
              <CheckIcon sx={{ fontSize: 14, color: isLightHex(customColorHex) ? '#0f172a' : '#fff' }} />
            </Box>
          </Tooltip>
        )}

        {/* MS Paint Rainbow "Edit colours" Button */}
        <Tooltip title="Edit colours (Custom Paint Picker)" arrow>
          <Box
            onClick={() => setPickerOpen(true)}
            sx={{
              position: 'relative',
              width: 28,
              height: 28,
              borderRadius: '50%',
              background: 'conic-gradient(#ff0000, #ffff00, #00ff00, #00ffff, #0000ff, #ff00ff, #ff0000)',
              border: '1.5px solid #64748b',
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              ml: 0.5,
              transition: 'transform 0.12s',
              '&:hover': { transform: 'scale(1.12)' },
            }}
          >
            <Box
              sx={{
                position: 'absolute',
                right: -3,
                top: -3,
                width: 14,
                height: 14,
                borderRadius: '50%',
                bgcolor: '#fff',
                border: '1px solid #64748b',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <AddIcon sx={{ fontSize: 11, color: '#0f172a' }} />
            </Box>
          </Box>
        </Tooltip>
      </Stack>

      <PaintColorPickerDialog
        open={pickerOpen}
        initialHex={activeHex || '#2563eb'}
        onClose={() => setPickerOpen(false)}
        onConfirm={(hex) => {
          const matched = GARMENT_COLOR_PRESETS.find((c) => c.hex.toLowerCase() === hex.toLowerCase());
          if (matched) {
            onSelectPreset(matched.name);
          } else {
            onSelectCustomHex(hex);
          }
        }}
      />
    </Box>
  );
};
