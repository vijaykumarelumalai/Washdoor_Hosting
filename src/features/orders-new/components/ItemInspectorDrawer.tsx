import React, { useState, type ReactNode } from 'react';
import {
  Box,
  Button,
  ButtonBase,
  Checkbox,
  Drawer,
  IconButton,
  TextField,
  Tooltip,
  Typography,
} from '@mui/material';
import CloseIcon from '@mui/icons-material/Close';
import ChevronLeftIcon from '@mui/icons-material/ChevronLeft';
import ChevronRightIcon from '@mui/icons-material/ChevronRight';
import type { CartPieceInspection } from '../types/orderTypes';
import {
  GARMENT_COLOR_PRESETS,
  GARMENT_DAMAGE_OPTIONS,
  GARMENT_STAIN_OPTIONS,
} from '../utils/laundryWorkflow';
import { formatMoney } from '../utils/pricingCalculator';
import { PaintColorPickerDialog } from './PaintColorPicker';
import {
  GarmentInspectionModal,
  InspectionPhotosCard,
  type GarmentInspectionMarker,
  type GarmentInspectionSavePayload,
} from './GarmentInspectionModal';

export interface ItemInspectorResult {
  price: number;
  qty: number;
  addons: string[];
  tracking: string;
  tag: string;
  pieces: CartPieceInspection[];
}

export interface ItemInspectorDrawerProps {
  open: boolean;
  name: string;
  service: string;
  startPrice: number;
  currencySymbol: string;
  photo: ReactNode;
  onClose: () => void;
  onDone: (result: ItemInspectorResult) => void;
  initial?: ItemInspectorResult;
}

const blankPiece = (): CartPieceInspection => ({
  color: '',
  stains: [],
  damages: [],
  note: '',
  photos: [],
  spots: {},
});

const flipItem = (list: string[], x: string): string[] =>
  list.includes(x) ? list.filter((v) => v !== x) : [...list, x];

const TRACKING_LIST = ['No tracking', 'Bag', 'Pieces', 'Panels', 'Components'] as const;
const TAG_LIST = ['No tags', 'Bag tag', 'Piece tags', 'Panel tags', 'Component tags'] as const;
const ADDON_LIST: ReadonlyArray<[string, number]> = [
  ['Starching', 30],
  ['Extra Softener', 20],
  ['Hypoallergenic Detergent', 50],
  ['Stain Treatment', 75],
  ['Fragrance Booster', 25],
  ['Premium Packaging', 50],
  ['Hanger (per piece)', 10],
];

const STAIN_COLORS: Record<string, string> = {
  'Food / Sauce': '#c2410c',
  'Oil / Grease': '#a16207',
  Ink: '#1d4ed8',
  Blood: '#991b1b',
  'Coffee / Tea': '#78350f',
  Wine: '#7f1d4e',
  Mud: '#5b4636',
  Paint: '#0d9488',
  Sweat: '#ca8a04',
  Grass: '#4d7c0f',
  'Cosmetic / Make-up': '#db2777',
  Deodorant: '#94a3b8',
  'Yellowing (age)': '#eab308',
  'Color Bleed': '#9333ea',
  Unknown: '#6b7280',
};

function Section({ title, children }: { title: string; children: ReactNode }) {
  const [show, setShow] = useState(true);
  return (
    <Box sx={{ flexShrink: 0, border: '1px solid #e2e8f0', borderRadius: 3, overflow: 'hidden' }}>
      <ButtonBase
        onClick={() => setShow(!show)}
        sx={{
          width: '100%',
          justifyContent: 'space-between',
          px: 2,
          py: 1.25,
          bgcolor: '#f8fafc',
          fontFamily: 'inherit',
          fontWeight: 800,
          fontSize: 12,
          letterSpacing: 0.5,
        }}
      >
        <span>{title}</span>
        <span>{show ? '\u25B2' : '\u25BC'}</span>
      </ButtonBase>
      {show && <Box sx={{ p: 1.75, display: 'flex', flexWrap: 'wrap', gap: 1 }}>{children}</Box>}
    </Box>
  );
}

function Pill({
  on,
  label,
  dot,
  onClick,
}: {
  on: boolean;
  label: string;
  dot?: string;
  onClick: () => void;
}) {
  return (
    <Button
      size="small"
      variant={on ? 'contained' : 'outlined'}
      aria-pressed={on}
      onClick={onClick}
      sx={{
        borderRadius: 99,
        px: 1.5,
        py: 0.5,
        gap: 0.75,
        textTransform: 'none',
        fontWeight: 600,
        ...(on
          ? {}
          : {
              color: '#475569',
              borderColor: '#cbd5e1',
              bgcolor: '#f1f5f9',
              '&:hover': { borderColor: '#94a3b8', bgcolor: '#e2e8f0' },
            }),
      }}
    >
      {dot && (
        <Box
          component="span"
          sx={{
            width: 14,
            height: 14,
            borderRadius: '50%',
            background: dot,
            border: '1px solid #cbd5e1',
            flexShrink: 0,
          }}
        />
      )}
      {label}
    </Button>
  );
}

function MarkArt({ name, size }: { name: string; size: number }) {
  const color = STAIN_COLORS[name];
  const line = {
    fill: 'none',
    stroke: '#111827',
    strokeWidth: 2.2,
    strokeLinecap: 'round' as const,
    strokeLinejoin: 'round' as const,
  };
  const damage: Record<string, ReactNode> = {
    'Torn / Rip': <path d="M-12-10L-4-6L-7-1L2 1L-1 6L12 11" {...line} strokeWidth={3} />,
    Hole: <path d="M-9-2L-5-9L1-6L8-9L7-1L11 5L3 6L-2 11L-5 4Z" fill="#111827" stroke="#9ca3af" strokeWidth={2} />,
    'Missing Button': (
      <g {...line}>
        <circle r="9" strokeDasharray="3 3" />
        <path d="M-3-2h.1M3-2h.1M-3 3h.1M3 3Q9 8 5 13" />
      </g>
    ),
    'Broken Zipper': (
      <g {...line} strokeWidth={5} strokeDasharray="2 2" strokeLinecap="butt">
        <path d="M-2-14V0L-10 13" />
        <path d="M3-14V0L11 13" />
      </g>
    ),
    'Fraying / Loose Threads': (
      <path d="M-10-10Q-4-5-9 1T-7 12M-1-12Q5-5 0 1T3 13M8-10Q13-4 8 2T11 10" {...line} strokeWidth={1.5} />
    ),
    Faded: <circle r="12" fill="#fff" stroke="#94a3b8" strokeWidth={2} strokeDasharray="2 3" />,
    Shrunk: <path d="M-14 0H-3M-8-5L-3 0L-8 5M14 0H3M8-5L3 0L8 5" {...line} />,
    'Stretched / Out of Shape': <path d="M-3 0H-14M-9-5L-14 0L-9 5M3 0H14M9-5L14 0L9 5" {...line} />,
    'Colour Bleed': (
      <g opacity=".65">
        <circle cx="-5" cy="-3" r="8" fill="#ec4899" />
        <circle cx="5" cy="-1" r="8" fill="#3b82f6" />
        <circle cy="6" r="7" fill="#a855f7" />
      </g>
    ),
    Pilling: (
      <g fill="#6b7280" stroke="#111827">
        <circle cx="-8" cy="-5" r="2.5" />
        <circle cx="2" cy="-8" r="2" />
        <circle cx="8" r="2.5" />
        <circle cx="-3" cy="2" r="3" />
        <circle cx="-8" cy="8" r="2" />
        <circle cx="4" cy="9" r="2.5" />
      </g>
    ),
    'Sequin / Embellishment Loose': (
      <g fill="#f59e0b" stroke="#92400e">
        <circle cx="-8" cy="-6" r="3.5" />
        <circle cx="1" cy="-8" r="3.5" />
        <circle cx="9" cy="-5" r="3.5" />
        <path d="M1-4Q-5 3 2 7" fill="none" />
        <circle cx="3" cy="10" r="3.5" />
      </g>
    ),
  };

  return (
    <svg width={size} height={size} viewBox="-20 -20 40 40" aria-hidden="true">
      <circle r="18" fill="none" stroke="#dc2626" strokeWidth="2" />
      {color ? (
        <g fill={color} opacity=".85">
          <path d="M-9-3Q-10-11-2-9Q5-14 8-6Q15-2 9 3Q11 11 2 9Q-4 14-7 7Q-14 4-9-3Z" />
          <circle cx="11" cy="-9" r="2" />
          <circle cx="-11" cy="10" r="1.5" />
        </g>
      ) : (
        damage[name]
      )}
    </svg>
  );
}

export function SpotPicker({
  title,
  itemName = 'Garment #1',
  photo,
  chosen,
  initialMarkers,
  initialPhotos,
  initialNotes,
  onPick,
  onSaveInspection,
  children,
}: {
  title: string;
  itemName?: string;
  photo: ReactNode;
  chosen: string[];
  initialMarkers?: GarmentInspectionMarker[];
  initialPhotos?: string[];
  initialNotes?: string;
  onPick: (spot: string) => void;
  onSaveInspection?: (payload: GarmentInspectionSavePayload) => void;
  children: ReactNode;
}) {
  const [modalOpen, setModalOpen] = useState(false);

  const tooltipContent = (
    <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.25, py: 0.25 }}>
      <MarkArt name={title} size={28} />
      <Box>
        <Typography sx={{ fontWeight: 800, fontSize: 12, color: '#0f172a' }}>
          {title} {chosen.length > 0 ? `(${chosen.length} marked)` : ''}
        </Typography>
        <Typography sx={{ fontSize: 11, color: '#64748b' }}>
          Upload photo &amp; pin exact issue locations
        </Typography>
      </Box>
      <Button
        size="small"
        variant="contained"
        onClick={(e) => {
          e.stopPropagation();
          setModalOpen(true);
        }}
        sx={{
          textTransform: 'none',
          fontWeight: 700,
          fontSize: 11,
          px: 1.25,
          py: 0.4,
          borderRadius: 1.5,
          bgcolor: '#1a56db',
          flexShrink: 0,
        }}
      >
        Inspect
      </Button>
    </Box>
  );

  return (
    <>
      <Tooltip
        title={tooltipContent}
        placement="top"
        enterTouchDelay={0}
        leaveTouchDelay={3000}
        leaveDelay={150}
        PopperProps={{
          modifiers: [
            { name: 'preventOverflow', options: { boundary: 'viewport', padding: 8 } },
            { name: 'flip', options: { fallbackPlacements: ['bottom', 'left', 'right'] } },
          ],
        }}
        slotProps={{
          tooltip: {
            sx: {
              maxWidth: 'calc(100vw - 24px)',
              p: 1,
              bgcolor: '#fff',
              color: '#0f172a',
              border: '1px solid #cbd5e1',
              boxShadow: 4,
              borderRadius: 2,
            },
          },
        }}
      >
        <span onDoubleClick={() => setModalOpen(true)}>{children}</span>
      </Tooltip>
      <GarmentInspectionModal
        open={modalOpen}
        issueTitle={title}
        itemName={itemName}
        photo={photo}
        initialSpots={chosen}
        initialMarkers={initialMarkers}
        initialFrontPhoto={initialPhotos?.[0]}
        initialBackPhoto={initialPhotos?.[1]}
        initialNotes={initialNotes}
        onClose={() => setModalOpen(false)}
        onSave={(payload) => {
          if (onSaveInspection) {
            onSaveInspection(payload);
          } else {
            const added = payload.spots.filter((s) => !chosen.includes(s));
            const removed = chosen.filter((s) => !payload.spots.includes(s));
            [...added, ...removed].forEach((s) => onPick(s));
          }
          setModalOpen(false);
        }}
      />
    </>
  );
}

export const ItemInspectorDrawer: React.FC<ItemInspectorDrawerProps> = ({
  open,
  name,
  service,
  startPrice,
  currencySymbol,
  photo,
  onClose,
  onDone,
  initial,
}) => {
  const first = initial
    ? initial.price - ADDON_LIST.filter(([a]) => initial.addons.includes(a)).reduce((s, [, v]) => s + v, 0)
    : startPrice;

  const [draft, setDraft] = useState(String(first));
  const [base, setBase] = useState(first);
  const [tracking, setTracking] = useState(initial?.tracking ?? 'Pieces');
  const [tag, setTag] = useState(initial?.tag ?? 'Piece tags');
  const [addons, setAddons] = useState<string[]>(initial?.addons ?? []);
  const [pieces, setPieces] = useState<CartPieceInspection[]>(() =>
    initial ? Array.from({ length: initial.qty }, (_, i) => initial.pieces[i] ?? blankPiece()) : [blankPiece()]
  );
  const [editIdx, setEditIdx] = useState<number | null>(null);
  const [paintPickerOpen, setPaintPickerOpen] = useState(false);

  const qty = pieces.length;
  const unit = base + ADDON_LIST.filter(([a]) => addons.includes(a)).reduce((s, [, p]) => s + p, 0);
  const piece = editIdx === null ? null : pieces[editIdx];

  const updatePiece = (change: Partial<CartPieceInspection>) =>
    setPieces((all) => all.map((p, i) => (i === editIdx ? { ...p, ...change } : p)));

  const markSpot = (field: 'stains' | 'damages', x: string, spot: string) => {
    if (!piece) return;
    const list = piece[field].includes(x)
      ? piece[field]
      : [...piece[field].filter((v) => v !== 'No Visible Damage'), x];
    const spots = { ...piece.spots, [x]: flipItem(piece.spots[x] ?? [], spot) };
    updatePiece(field === 'stains' ? { stains: list, spots } : { damages: list, spots });
  };

  const summary = (p: CartPieceInspection) =>
    [
      p.color,
      ...[...p.stains, ...p.damages].map((x) => (p.spots[x]?.length ? `${x} (${p.spots[x].join(', ')})` : x)),
      p.note,
      p.photos.length ? `${p.photos.length} photo(s)` : '',
    ]
      .filter(Boolean)
      .join(', ') || 'No options set';

  return (
    <Drawer
      anchor="right"
      open={open}
      disableEnforceFocus
      onClose={() => (editIdx === null ? onClose() : setEditIdx(null))}
      slotProps={{
        paper: { sx: { width: 460, maxWidth: '100%', fontFamily: 'Inter, "Segoe UI", sans-serif' } },
      }}
    >
      {piece && editIdx !== null ? (
        <>
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, p: 2, borderBottom: '1px solid #e2e8f0' }}>
            <IconButton aria-label="Previous piece" disabled={editIdx === 0} onClick={() => setEditIdx(editIdx - 1)}>
              <ChevronLeftIcon />
            </IconButton>
            <Box sx={{ flex: 1 }}>
              <Typography sx={{ fontWeight: 800 }}>
                {name} #{editIdx + 1}
              </Typography>
              <Typography sx={{ fontSize: 12, color: '#64748b' }}>
                {service} · Piece {editIdx + 1} of {qty}
              </Typography>
            </Box>
            <IconButton aria-label="Next piece" disabled={editIdx === qty - 1} onClick={() => setEditIdx(editIdx + 1)}>
              <ChevronRightIcon />
            </IconButton>
            <IconButton aria-label="Back to item" onClick={() => setEditIdx(null)}>
              <CloseIcon fontSize="small" />
            </IconButton>
          </Box>
          <Box
            key={editIdx}
            className="orders-new-scroll"
            sx={{
              flex: 1,
              overflowY: 'scroll',
              scrollbarWidth: 'thin',
              scrollbarColor: '#94a3b8 #f1f5f9',
              '&::-webkit-scrollbar': { width: 7 },
              '&::-webkit-scrollbar-track': { bgcolor: '#f1f5f9' },
              '&::-webkit-scrollbar-thumb': { bgcolor: '#94a3b8', borderRadius: 4 },
              display: 'flex',
              flexDirection: 'column',
              gap: 2,
              p: 2,
            }}
          >
            <Section title="COLOR">
              {GARMENT_COLOR_PRESETS.map((c) => {
                const isMulti = c.name === 'Multi-color';
                const dot = isMulti
                  ? 'conic-gradient(red, yellow, green, blue, purple, red)'
                  : c.hex;
                return (
                  <Pill
                    key={c.name}
                    label={c.name}
                    dot={dot}
                    on={piece.color === c.name}
                    onClick={() => {
                      if (isMulti) {
                        updatePiece({ color: 'Multi-color', customColorHex: undefined });
                        setPaintPickerOpen(true);
                      } else {
                        updatePiece({ color: piece.color === c.name ? '' : c.name, customColorHex: undefined });
                      }
                    }}
                  />
                );
              })}
              {piece.color === 'Custom' && piece.customColorHex && (
                <Pill
                  label={`Custom (${piece.customColorHex.toUpperCase()})`}
                  dot={piece.customColorHex}
                  on
                  onClick={() => setPaintPickerOpen(true)}
                />
              )}
            </Section>
            <Section title="STAINS">
              {GARMENT_STAIN_OPTIONS.map((x) => (
                <SpotPicker
                  key={x}
                  title={x}
                  itemName={`${name} #${(editIdx ?? 0) + 1}`}
                  photo={photo}
                  chosen={piece.stains.includes(x) ? piece.spots[x] ?? [] : []}
                  initialMarkers={piece.inspectionMarkers}
                  initialPhotos={piece.photos}
                  initialNotes={piece.note}
                  onPick={(s) => markSpot('stains', x, s)}
                  onSaveInspection={(payload) => {
                    const nextPhotos = [payload.frontPhoto, payload.backPhoto].filter((v): v is string => Boolean(v));
                    updatePiece({
                      stains: piece.stains.includes(x) ? piece.stains : [...piece.stains, x],
                      spots: { ...piece.spots, [x]: payload.spots },
                      inspectionMarkers: payload.markers,
                      ...(nextPhotos.length > 0 ? { photos: nextPhotos } : {}),
                      ...(payload.inspectorNotes ? { note: payload.inspectorNotes } : {}),
                    });
                  }}
                >
                  <Pill
                    label={x}
                    on={piece.stains.includes(x)}
                    onClick={() =>
                      updatePiece({
                        stains: flipItem(piece.stains, x),
                        spots: { ...piece.spots, [x]: [] },
                      })
                    }
                  />
                </SpotPicker>
              ))}
            </Section>
            <Section title="DAMAGES">
              {GARMENT_DAMAGE_OPTIONS.map((x) => {
                const pill = (
                  <Pill
                    key={x}
                    label={x}
                    on={piece.damages.includes(x)}
                    onClick={() =>
                      updatePiece({
                        damages:
                          x === 'No Visible Damage'
                            ? flipItem(
                                piece.damages.filter((v) => v === x),
                                x
                              )
                            : flipItem(
                                piece.damages.filter((v) => v !== 'No Visible Damage'),
                                x
                              ),
                        spots: { ...piece.spots, [x]: [] },
                      })
                    }
                  />
                );
                if (x === 'No Visible Damage') return pill;
                return (
                  <SpotPicker
                    key={x}
                    title={x}
                    itemName={`${name} #${(editIdx ?? 0) + 1}`}
                    photo={photo}
                    chosen={piece.damages.includes(x) ? piece.spots[x] ?? [] : []}
                    initialMarkers={piece.inspectionMarkers}
                    initialPhotos={piece.photos}
                    initialNotes={piece.note}
                    onPick={(s) => markSpot('damages', x, s)}
                    onSaveInspection={(payload) => {
                      const nextPhotos = [payload.frontPhoto, payload.backPhoto].filter((v): v is string => Boolean(v));
                      updatePiece({
                        damages: piece.damages.includes(x)
                          ? piece.damages
                          : [...piece.damages.filter((v) => v !== 'No Visible Damage'), x],
                        spots: { ...piece.spots, [x]: payload.spots },
                        inspectionMarkers: payload.markers,
                        ...(nextPhotos.length > 0 ? { photos: nextPhotos } : {}),
                        ...(payload.inspectorNotes ? { note: payload.inspectorNotes } : {}),
                      });
                    }}
                  >
                    {pill}
                  </SpotPicker>
                );
              })}
              {qty > 1 && (
                <Button
                  size="small"
                  onClick={() =>
                    setPieces((all) =>
                      all.map((p) => ({
                        ...p,
                        damages: [...piece.damages],
                        spots: {
                          ...p.spots,
                          ...Object.fromEntries(piece.damages.map((x) => [x, piece.spots[x] ?? []])),
                        },
                      }))
                    )
                  }
                >
                  Apply to all {qty}
                </Button>
              )}
            </Section>
            {/* <TextField
              fullWidth
              multiline
              rows={3}
              label="Comments / Notes"
              placeholder="Per-piece comment (shows in order Comments)"
              value={piece.note}
              onChange={(e) => updatePiece({ note: e.target.value })}
              sx={{ flexShrink: 0 }}
            /> */}
            <Section title={`PHOTOS (${piece.photos.length})${piece.inspectionMarkers?.length ? ` · ${piece.inspectionMarkers.length} MARKED` : ''}`}>
              <InspectionPhotosCard
                itemName={`${name} #${(editIdx ?? 0) + 1}`}
                photo={photo}
                photos={piece.photos}
                markers={piece.inspectionMarkers}
                spotsByIssue={piece.spots}
                stains={piece.stains}
                damages={piece.damages}
                notes={piece.note}
                onUpdatePhotos={(nextPhotos) => updatePiece({ photos: nextPhotos })}
                onSaveInspection={(payload) => {
                  const nextPhotos = [payload.frontPhoto, payload.backPhoto].filter((v): v is string => Boolean(v));
                  const nextSpots = { ...piece.spots };
                  const nextStains = new Set(piece.stains);
                  const nextDamages = new Set(piece.damages);

                  payload.markers.forEach((m) => {
                    const zoneWord = m.y <= 32 ? 'Top' : m.y >= 70 ? 'Bottom' : m.x <= 38 ? 'Left' : m.x >= 62 ? 'Right' : 'Center';
                    const spot = `${m.view} ${zoneWord}`;
                    if (GARMENT_STAIN_OPTIONS.includes(m.category as (typeof GARMENT_STAIN_OPTIONS)[number])) {
                      nextStains.add(m.category);
                    } else if (GARMENT_DAMAGE_OPTIONS.includes(m.category as (typeof GARMENT_DAMAGE_OPTIONS)[number])) {
                      nextDamages.delete('No Visible Damage');
                      nextDamages.add(m.category);
                    }
                    const arr = nextSpots[m.category] ?? [];
                    if (!arr.includes(spot)) nextSpots[m.category] = [...arr, spot];
                  });

                  updatePiece({
                    stains: Array.from(nextStains),
                    damages: Array.from(nextDamages),
                    spots: nextSpots,
                    inspectionMarkers: payload.markers,
                    photos: nextPhotos,
                    note: payload.inspectorNotes,
                  });
                }}
              />
            </Section>
          </Box>
          <Box sx={{ display: 'flex', justifyContent: 'flex-end', p: 2, borderTop: '1px solid #e2e8f0' }}>
            <Button variant="contained" onClick={() => setEditIdx(null)} sx={{ textTransform: 'none', fontWeight: 700 }}>
              Done
            </Button>
          </Box>
        </>
      ) : (
        <>
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5, p: 2, borderBottom: '1px solid #e2e8f0' }}>
            <Box sx={{ width: 52, height: 52, borderRadius: 2, overflow: 'hidden', bgcolor: '#f1f5f9', flexShrink: 0 }}>
              {photo}
            </Box>
            <Box sx={{ flex: 1 }}>
              <Typography sx={{ fontWeight: 800 }}>{name}</Typography>
              <Typography sx={{ fontSize: 12, color: '#64748b' }}>{service}</Typography>
              <Typography sx={{ fontSize: 13, fontWeight: 700, color: 'primary.main' }}>
                {formatMoney(base, currencySymbol)}
              </Typography>
            </Box>
            <IconButton aria-label="Close" onClick={onClose}>
              <CloseIcon fontSize="small" />
            </IconButton>
          </Box>
          <Box
            className="orders-new-scroll"
            sx={{
              flex: 1,
              overflowY: 'scroll',
              scrollbarWidth: 'thin',
              scrollbarColor: '#94a3b8 #f1f5f9',
              '&::-webkit-scrollbar': { width: 7 },
              '&::-webkit-scrollbar-track': { bgcolor: '#f1f5f9' },
              '&::-webkit-scrollbar-thumb': { bgcolor: '#94a3b8', borderRadius: 4 },
              display: 'flex',
              flexDirection: 'column',
              gap: 2,
              p: 2,
            }}
          >
            <Box sx={{ display: 'flex', gap: 1.5, flexShrink: 0 }}>
              <TextField
                size="small"
                fullWidth
                type="number"
                label="Custom price"
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
              />
              <Button
                variant="contained"
                disabled={!(Number(draft) > 0)}
                onClick={() => setBase(Number(draft))}
                sx={{ textTransform: 'none', fontWeight: 700 }}
              >
                Apply
              </Button>
            </Box>
            <Section title="TRACKING">
              {TRACKING_LIST.map((x) => (
                <Pill key={x} label={x} on={tracking === x} onClick={() => setTracking(x)} />
              ))}
            </Section>
            <Section title="TAGS">
              {TAG_LIST.map((x) => (
                <Pill key={x} label={x} on={tag === x} onClick={() => setTag(x)} />
              ))}
            </Section>
            <Section title="ADD-ONS">
              {ADDON_LIST.map(([a, p]) => (
                <Pill
                  key={a}
                  label={`${a} ${formatMoney(p, currencySymbol)}`}
                  on={addons.includes(a)}
                  onClick={() => setAddons(flipItem(addons, a))}
                />
              ))}
            </Section>
            {tracking === 'Pieces' && (
              <Section title="PIECES">
                {pieces.map((p, i) => (
                  <ButtonBase
                    key={i}
                    onClick={() => setEditIdx(i)}
                    sx={{
                      width: '100%',
                      gap: 1.5,
                      p: 1.25,
                      border: '1px solid #e2e8f0',
                      borderRadius: 2,
                      fontFamily: 'inherit',
                      fontSize: 13.5,
                      textAlign: 'left',
                    }}
                  >
                    <b>
                      {name} #{i + 1}
                    </b>
                    <Box component="span" sx={{ flex: 1, color: '#64748b' }}>
                      {summary(p)}
                    </Box>
                    <Box component="span" sx={{ color: '#1a56db', fontWeight: 700 }}>
                      Set
                    </Box>
                  </ButtonBase>
                ))}
              </Section>
            )}
          </Box>
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.25, p: 2, borderTop: '1px solid #e2e8f0' }}>
            <Button
              variant="outlined"
              size="small"
              disabled={qty === 1}
              onClick={() => setPieces(pieces.slice(0, -1))}
              sx={{ minWidth: 36 }}
            >
              -
            </Button>
            <b>{qty}</b>
            <Button
              variant="outlined"
              size="small"
              onClick={() => setPieces([...pieces, blankPiece()])}
              sx={{ minWidth: 36 }}
            >
              +
            </Button>
            <Typography sx={{ flex: 1, textAlign: 'right', fontSize: 19, fontWeight: 800 }}>
              {formatMoney(unit * qty, currencySymbol)}
            </Typography>
            <Button
              variant="contained"
              onClick={() =>
                onDone({
                  price: unit,
                  qty,
                  addons,
                  tracking,
                  tag,
                  pieces: tracking === 'Pieces' ? pieces : [],
                })
              }
              sx={{ textTransform: 'none', fontWeight: 700 }}
            >
              Done
            </Button>
          </Box>
        </>
      )}

      <PaintColorPickerDialog
        open={paintPickerOpen}
        initialHex={piece?.customColorHex || '#2563eb'}
        onClose={() => setPaintPickerOpen(false)}
        onConfirm={(hex) => {
          const matched = GARMENT_COLOR_PRESETS.find((c) => c.hex.toLowerCase() === hex.toLowerCase());
          if (matched) {
            updatePiece({ color: matched.name, customColorHex: undefined });
          } else {
            updatePiece({ color: 'Custom', customColorHex: hex });
          }
        }}
      />
    </Drawer>
  );
};
