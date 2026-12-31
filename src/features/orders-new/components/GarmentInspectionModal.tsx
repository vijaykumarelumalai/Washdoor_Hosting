import React, { useEffect, useRef, useState, type ReactNode } from 'react';
import {
  Box,
  Button,
  Chip,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  IconButton,
  Paper,
  Stack,
  TextField,
  Tooltip,
  Typography,
} from '@mui/material';
import CloseIcon from '@mui/icons-material/Close';
import CheckroomOutlinedIcon from '@mui/icons-material/CheckroomOutlined';
import CameraAltOutlinedIcon from '@mui/icons-material/CameraAltOutlined';
import PhoneIphoneOutlinedIcon from '@mui/icons-material/PhoneIphoneOutlined';
import ZoomInIcon from '@mui/icons-material/ZoomIn';
import ZoomOutIcon from '@mui/icons-material/ZoomOut';
import UndoIcon from '@mui/icons-material/Undo';
import PushPinOutlinedIcon from '@mui/icons-material/PushPinOutlined';
import RadioButtonUncheckedIcon from '@mui/icons-material/RadioButtonUnchecked';
import NoteAddOutlinedIcon from '@mui/icons-material/NoteAddOutlined';
import CloudUploadOutlinedIcon from '@mui/icons-material/CloudUploadOutlined';
import QrCode2Icon from '@mui/icons-material/QrCode2';
import PlaceIcon from '@mui/icons-material/Place';
import CheckCircleIcon from '@mui/icons-material/CheckCircle';
import EditOutlinedIcon from '@mui/icons-material/EditOutlined';
import DeleteOutlineIcon from '@mui/icons-material/DeleteOutlined';
import AddIcon from '@mui/icons-material/Add';
import SaveOutlinedIcon from '@mui/icons-material/SaveOutlined';
import VisibilityOutlinedIcon from '@mui/icons-material/VisibilityOutlined';
import AccessTimeIcon from '@mui/icons-material/AccessTime';
import { QrCodePreview } from './QrCodePreview';

export type MarkerSeverity = 'Low' | 'Medium' | 'High';

export interface GarmentInspectionMarker {
  id: string;
  view: 'Front' | 'Back';
  x: number;
  y: number;
  category: string;
  zoneLabel: string;
  severity: MarkerSeverity;
  note: string;
  shape?: 'pin' | 'circle';
  createdAt?: string;
}

export interface GarmentInspectionSavePayload {
  spots: string[];
  markers: GarmentInspectionMarker[];
  frontPhoto?: string;
  backPhoto?: string;
  inspectorNotes: string;
}

export interface GarmentInspectionModalProps {
  open: boolean;
  issueTitle: string;
  itemName: string;
  photo: ReactNode;
  initialSpots?: string[];
  initialMarkers?: GarmentInspectionMarker[];
  initialSelectedMarkerId?: string;
  focusMarkerNote?: boolean;
  initialView?: 'Front' | 'Back';
  initialFrontPhoto?: string;
  initialBackPhoto?: string;
  initialNotes?: string;
  onClose: () => void;
  onSave: (payload: GarmentInspectionSavePayload) => void;
}

const QUICK_ZONE_PRESETS: ReadonlyArray<{
  zone: 'Top' | 'Bottom' | 'Left' | 'Right' | 'Center';
  x: number;
  y: number;
}> = [
  { zone: 'Top', x: 50, y: 24 },
  { zone: 'Bottom', x: 50, y: 78 },
  { zone: 'Left', x: 33, y: 50 },
  { zone: 'Right', x: 67, y: 50 },
  { zone: 'Center', x: 50, y: 50 },
];

const CATEGORY_PRESETS = [
  'Button',
  'Stain / Grease',
  'Tear / Hole',
  'Fraying',
  'Pilling',
  'Faded',
] as const;

const SEVERITY_CONFIG: Record<
  MarkerSeverity,
  { bg: string; color: string; border: string; detail: string }
> = {
  Low: {
    bg: '#ecfdf5',
    color: '#047857',
    border: '#a7f3d0',
    detail: 'Low (Monitor)',
  },
  Medium: {
    bg: '#fef3c7',
    color: '#b45309',
    border: '#fde68a',
    detail: 'Moderate (Replace required)',
  },
  High: {
    bg: '#fee2e2',
    color: '#b91c1c',
    border: '#fecaca',
    detail: 'High (Urgent repair)',
  },
};

const nextSeverity = (s: MarkerSeverity): MarkerSeverity =>
  s === 'Low' ? 'Medium' : s === 'Medium' ? 'High' : 'Low';

const detectZoneName = (x: number, y: number): 'Top' | 'Bottom' | 'Left' | 'Right' | 'Center' => {
  if (y <= 32) return 'Top';
  if (y >= 70) return 'Bottom';
  if (x <= 38) return 'Left';
  if (x >= 62) return 'Right';
  return 'Center';
};

const detectZoneDescription = (view: 'Front' | 'Back', x: number, y: number): string => {
  const zone = detectZoneName(x, y);
  switch (zone) {
    case 'Top':
      return `${view} - Top Center / Collar`;
    case 'Bottom':
      return `${view} - Lower Hem / Cuff`;
    case 'Left':
      return `${view} - Left Sleeve / Side`;
    case 'Right':
      return `${view} - Right Sleeve / Side`;
    default:
      return `${view} - Center Chest / Body`;
  }
};

const detectTooltipLocation = (view: 'Front' | 'Back', x: number, y: number): string => {
  const zone = detectZoneName(x, y);
  switch (zone) {
    case 'Top':
      return `Upper ${view} Chest / Collar`;
    case 'Bottom':
      return `Lower ${view} Hem / Pocket`;
    case 'Left':
      return `${view} Left Side / Sleeve`;
    case 'Right':
      return `${view} Right Side / Sleeve`;
    default:
      return `Center ${view} Panel`;
  }
};

const spotsToMarkers = (spots: string[], category: string): GarmentInspectionMarker[] =>
  spots.map((spot, idx) => {
    const isBack = spot.startsWith('Back');
    const view: 'Front' | 'Back' = isBack ? 'Back' : 'Front';
    const zoneWord = spot.replace(/^(Front|Back)\s+/, '');
    const preset = QUICK_ZONE_PRESETS.find((z) => z.zone === zoneWord) ?? QUICK_ZONE_PRESETS[4];
    return {
      id: `init-${idx}-${spot}`,
      view,
      x: preset.x,
      y: preset.y,
      category,
      zoneLabel: detectZoneDescription(view, preset.x, preset.y),
      severity: 'Medium',
      note: '',
      shape: 'pin',
    };
  });

const spotsMapToMarkers = (spotsByIssue?: Record<string, string[]>): GarmentInspectionMarker[] => {
  if (!spotsByIssue) return [];
  const list: GarmentInspectionMarker[] = [];
  Object.entries(spotsByIssue).forEach(([category, spots]) => {
    spots.forEach((spot, idx) => {
      const isBack = spot.startsWith('Back');
      const view: 'Front' | 'Back' = isBack ? 'Back' : 'Front';
      const zoneWord = spot.replace(/^(Front|Back)\s+/, '');
      const preset = QUICK_ZONE_PRESETS.find((z) => z.zone === zoneWord) ?? QUICK_ZONE_PRESETS[4];
      list.push({
        id: `spot-${category}-${idx}-${spot}`,
        view,
        x: preset.x,
        y: preset.y,
        category,
        zoneLabel: detectZoneDescription(view, preset.x, preset.y),
        severity: 'Medium',
        note: '',
        shape: 'pin',
      });
    });
  });
  return list;
};

export const GarmentInspectionModal: React.FC<GarmentInspectionModalProps> = ({
  open,
  issueTitle,
  itemName,
  photo,
  initialSpots = [],
  initialMarkers,
  initialSelectedMarkerId,
  focusMarkerNote = false,
  initialView = 'Front',
  initialFrontPhoto,
  initialBackPhoto,
  initialNotes = '',
  onClose,
  onSave,
}) => {
  const [activeView, setActiveView] = useState<'Front' | 'Back'>('Front');
  const [zoom, setZoom] = useState<number>(1);
  const [activeTool, setActiveTool] = useState<'pin' | 'circle'>('pin');
  const [activeCategory, setActiveCategory] = useState<string>(issueTitle || 'Missing Button');
  const [markers, setMarkers] = useState<GarmentInspectionMarker[]>([]);
  const [history, setHistory] = useState<GarmentInspectionMarker[][]>([]);
  const [hoveredMarkerId, setHoveredMarkerId] = useState<string | null>(null);
  const [selectedMarkerId, setSelectedMarkerId] = useState<string | null>(null);
  const [frontPhoto, setFrontPhoto] = useState<string | undefined>(initialFrontPhoto);
  const [backPhoto, setBackPhoto] = useState<string | undefined>(initialBackPhoto);
  const [inspectorNotes, setInspectorNotes] = useState<string>(initialNotes);
  const [qrOpen, setQrOpen] = useState(false);

  const canvasRef = useRef<HTMLDivElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const cameraInputRef = useRef<HTMLInputElement | null>(null);
  const uploadTargetViewRef = useRef<'Front' | 'Back'>('Front');
  const draggingRef = useRef<{ id: string; moved: boolean } | null>(null);
  const noteInputRefs = useRef<Record<string, HTMLInputElement | null>>({});
  const inspectorNotesRef = useRef<HTMLInputElement | HTMLTextAreaElement | null>(null);
  const wasOpenRef = useRef(false);

  useEffect(() => {
    if (!open) {
      wasOpenRef.current = false;
      return;
    }
    if (wasOpenRef.current) return;
    wasOpenRef.current = true;

    setActiveView(initialView);
    setZoom(1);
    setActiveTool('pin');
    setActiveCategory(issueTitle || 'Missing Button');
    const seeded =
      initialMarkers && initialMarkers.length > 0
        ? initialMarkers
        : spotsToMarkers(initialSpots, issueTitle || 'Missing Button');
    setMarkers(seeded);
    setHistory([]);
    setHoveredMarkerId(null);
    const targetId =
      initialSelectedMarkerId && seeded.some((m) => m.id === initialSelectedMarkerId)
        ? initialSelectedMarkerId
        : seeded[0]?.id ?? null;
    setSelectedMarkerId(targetId);
    setFrontPhoto(initialFrontPhoto);
    setBackPhoto(initialBackPhoto);
    setInspectorNotes(initialNotes);
    setQrOpen(false);

    if (focusMarkerNote && targetId) {
      setTimeout(() => {
        noteInputRefs.current[targetId]?.focus();
      }, 80);
    }
  }, [open, issueTitle, initialView, initialSpots, initialMarkers, initialSelectedMarkerId, focusMarkerNote, initialFrontPhoto, initialBackPhoto, initialNotes]);

  const pushHistory = (prev: GarmentInspectionMarker[]) => {
    setHistory((h) => [...h.slice(-19), prev]);
  };

  const handleUndo = () => {
    setHistory((h) => {
      if (h.length === 0) return h;
      const previous = h[h.length - 1];
      setMarkers(previous);
      return h.slice(0, -1);
    });
  };

  const addMarkerAt = (xPercent: number, yPercent: number, viewOverride?: 'Front' | 'Back') => {
    const view = viewOverride ?? activeView;
    const clampedX = Math.max(4, Math.min(96, Math.round(xPercent * 10) / 10));
    const clampedY = Math.max(4, Math.min(96, Math.round(yPercent * 10) / 10));
    const timeLabel = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    const newMarker: GarmentInspectionMarker = {
      id: `m-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      view,
      x: clampedX,
      y: clampedY,
      category: activeCategory || issueTitle,
      zoneLabel: detectZoneDescription(view, clampedX, clampedY),
      severity: 'Medium',
      note: '',
      shape: activeTool,
      createdAt: timeLabel,
    };
    setMarkers((prev) => {
      pushHistory(prev);
      return [...prev, newMarker];
    });
    setSelectedMarkerId(newMarker.id);
    setHoveredMarkerId(newMarker.id);
  };

  const getCanvasCoords = (clientX: number, clientY: number) => {
    const rect = canvasRef.current?.getBoundingClientRect();
    if (!rect || rect.width === 0 || rect.height === 0) return null;
    const x = ((clientX - rect.left) / rect.width) * 100;
    const y = ((clientY - rect.top) / rect.height) * 100;
    return { x, y };
  };

  const handleCanvasClick = (e: React.MouseEvent<HTMLDivElement>) => {
    if (draggingRef.current?.moved) {
      draggingRef.current = null;
      return;
    }
    const coords = getCanvasCoords(e.clientX, e.clientY);
    if (!coords) return;
    addMarkerAt(coords.x, coords.y);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const drag = draggingRef.current;
    if (!drag) return;
    const coords = getCanvasCoords(e.clientX, e.clientY);
    if (!coords) return;
    drag.moved = true;
    const clampedX = Math.max(4, Math.min(96, Math.round(coords.x * 10) / 10));
    const clampedY = Math.max(4, Math.min(96, Math.round(coords.y * 10) / 10));
    setMarkers((prev) =>
      prev.map((m) =>
        m.id === drag.id
          ? {
              ...m,
              x: clampedX,
              y: clampedY,
              zoneLabel: detectZoneDescription(m.view, clampedX, clampedY),
            }
          : m
      )
    );
  };

  const handlePointerUp = () => {
    if (draggingRef.current) {
      setTimeout(() => {
        draggingRef.current = null;
      }, 0);
    }
  };

  const handleFileUpload = (file: File | undefined, targetView: 'Front' | 'Back') => {
    if (!file || !file.type.startsWith('image/')) return;
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = typeof reader.result === 'string' ? reader.result : undefined;
      if (!dataUrl) return;
      if (targetView === 'Front') setFrontPhoto(dataUrl);
      else setBackPhoto(dataUrl);
      setActiveView(targetView);
    };
    reader.readAsDataURL(file);
  };

  const triggerUploadFor = (targetView: 'Front' | 'Back', useCamera = false) => {
    uploadTargetViewRef.current = targetView;
    if (useCamera) cameraInputRef.current?.click();
    else fileInputRef.current?.click();
  };

  const viewMarkers = markers.filter((m) => m.view === activeView);
  const currentUploadedPhoto = activeView === 'Front' ? frontPhoto : backPhoto;

  const handleSave = () => {
    const derivedSpots = Array.from(
      new Set(markers.map((m) => `${m.view} ${detectZoneName(m.x, m.y)}`))
    );
    onSave({
      spots: derivedSpots,
      markers,
      frontPhoto,
      backPhoto,
      inspectorNotes: inspectorNotes.trim(),
    });
  };

  return (
    <Dialog
      open={open}
      onClose={onClose}
      maxWidth="lg"
      fullWidth
      sx={{ zIndex: 1450 }}
      slotProps={{
        paper: {
          sx: {
            m: { xs: 1, sm: 2 },
            width: { xs: 'calc(100% - 16px)', sm: '100%' },
            maxHeight: { xs: '94vh', sm: '92vh' },
            borderRadius: { xs: 2, sm: 3 },
            overflow: 'hidden',
            bgcolor: '#ffffff',
            border: '1px solid #e2e8f0',
          },
        },
      }}
    >
      {/* Hidden file inputs */}
      <input
        ref={fileInputRef}
        type="file"
        accept="image/*"
        style={{ display: 'none' }}
        onChange={(e) => {
          handleFileUpload(e.target.files?.[0], uploadTargetViewRef.current);
          e.target.value = '';
        }}
      />
      <input
        ref={cameraInputRef}
        type="file"
        accept="image/*"
        capture="environment"
        style={{ display: 'none' }}
        onChange={(e) => {
          handleFileUpload(e.target.files?.[0], uploadTargetViewRef.current);
          e.target.value = '';
        }}
      />

      {/* Modal Header */}
      <DialogTitle
        sx={{
          px: { xs: 1.75, sm: 2.5 },
          py: { xs: 1.25, sm: 1.75 },
          borderBottom: '1px solid #e2e8f0',
          display: 'flex',
          flexDirection: 'column',
          gap: 1,
          flexShrink: 0,
        }}
      >
        <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 1 }}>
          <Stack direction="row" spacing={1.25} sx={{ alignItems: 'center', minWidth: 0, flex: 1 }}>
            <Box
              sx={{
                width: { xs: 32, sm: 38 },
                height: { xs: 32, sm: 38 },
                borderRadius: 2,
                bgcolor: '#eff6ff',
                color: '#1d4ed8',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                flexShrink: 0,
              }}
            >
              <CheckroomOutlinedIcon sx={{ fontSize: { xs: 18, sm: 22 } }} />
            </Box>
            <Box sx={{ minWidth: 0, flex: 1 }}>
              <Typography
                variant="subtitle1"
                sx={{
                  fontWeight: 800,
                  color: '#0f172a',
                  lineHeight: 1.25,
                  fontSize: { xs: '0.92rem', sm: '1rem' },
                  overflow: 'hidden',
                  textOverflow: 'ellipsis',
                  whiteSpace: 'nowrap',
                }}
              >
                {issueTitle.includes('Damage') ? `${issueTitle} Inspection: ${itemName}` : `${issueTitle} & Damage Inspection: ${itemName}`}
              </Typography>
              <Typography variant="caption" color="text.secondary" sx={{ display: { xs: 'none', sm: 'block' } }}>
                Upload garment photo or take live shot, then click anywhere to mark exact issue locations
              </Typography>
            </Box>
          </Stack>

          <IconButton size="small" aria-label="Close inspection modal" onClick={onClose} sx={{ flexShrink: 0 }}>
            <CloseIcon fontSize="small" />
          </IconButton>
        </Box>

        <Stack direction="row" spacing={0.75} sx={{ alignItems: 'center', flexWrap: 'wrap' }} useFlexGap>
          <Chip
            size="small"
            icon={
              <Box
                component="span"
                sx={{ width: 8, height: 8, borderRadius: '50%', bgcolor: '#16a34a', ml: 1 }}
              />
            }
            label="Live Upload Active"
            sx={{
              bgcolor: '#dcfce7',
              color: '#166534',
              fontWeight: 700,
              fontSize: '0.72rem',
              borderRadius: 99,
            }}
          />
          <Chip
            size="small"
            icon={<PhoneIphoneOutlinedIcon sx={{ fontSize: '14px !important', color: '#1d4ed8 !important' }} />}
            label="Phone Camera Linked"
            sx={{
              bgcolor: '#eff6ff',
              color: '#1d4ed8',
              fontWeight: 700,
              fontSize: '0.72rem',
              borderRadius: 99,
            }}
          />
        </Stack>
      </DialogTitle>

      {/* Two-Column Layout */}
      <DialogContent
        sx={{
          p: 0,
          display: 'grid',
          gridTemplateColumns: { xs: '1fr', md: '1.35fr 1fr' },
          bgcolor: '#f8fafc',
          flex: '1 1 auto',
          minHeight: 0,
          overflowY: 'auto',
          scrollbarWidth: 'thin',
          scrollbarColor: '#94a3b8 #f1f5f9',
          '&::-webkit-scrollbar': { width: '7px' },
          '&::-webkit-scrollbar-track': { background: '#f1f5f9', borderRadius: '999px' },
          '&::-webkit-scrollbar-thumb': { background: '#94a3b8', borderRadius: '999px' },
          '&::-webkit-scrollbar-thumb:hover': { background: '#64748b' },
        }}
      >
        {/* Left Panel: Image Canvas & Marking Tools */}
        <Box
          sx={{
            p: 2,
            borderRight: { md: '1px solid #e2e8f0' },
            borderBottom: { xs: '1px solid #e2e8f0', md: 'none' },
            display: 'flex',
            flexDirection: 'column',
            gap: 1.25,
            bgcolor: '#ffffff',
          }}
        >
          {/* 1. View Tabs */}
          <Stack direction="row" spacing={1} sx={{ alignItems: 'center' }}>
            <Box
              sx={{
                display: 'inline-flex',
                p: 0.4,
                borderRadius: 2,
                bgcolor: '#f1f5f9',
                border: '1px solid #e2e8f0',
                gap: 0.5,
              }}
            >
              {(['Front', 'Back'] as const).map((view) => {
                const active = activeView === view;
                return (
                  <Button
                    key={view}
                    size="small"
                    startIcon={view === 'Front' ? <CameraAltOutlinedIcon sx={{ fontSize: 15 }} /> : undefined}
                    onClick={() => setActiveView(view)}
                    sx={{
                      textTransform: 'none',
                      fontWeight: active ? 700 : 600,
                      fontSize: '0.78rem',
                      px: 1.5,
                      py: 0.45,
                      borderRadius: 1.5,
                      bgcolor: active ? '#ffffff' : 'transparent',
                      color: active ? '#0f172a' : '#64748b',
                      boxShadow: active ? '0 1px 2px rgba(15,23,42,0.08)' : 'none',
                    }}
                  >
                    {view} View
                  </Button>
                );
              })}
            </Box>
          </Stack>

          {/* 2. Annotation Toolbar */}
          <Stack direction="row" spacing={0.75} sx={{ flexWrap: 'wrap', useFlexGap: true }}>
            {[
              { label: 'Zoom In', icon: <ZoomInIcon sx={{ fontSize: 15 }} />, onClick: () => setZoom((z) => Math.min(2.4, Number((z + 0.25).toFixed(2)))) },
              { label: 'Zoom Out', icon: <ZoomOutIcon sx={{ fontSize: 15 }} />, onClick: () => setZoom((z) => Math.max(0.75, Number((z - 0.25).toFixed(2)))) },
              { label: 'Undo', icon: <UndoIcon sx={{ fontSize: 15 }} />, onClick: handleUndo, disabled: history.length === 0 },
              { label: 'Pin Tool', icon: <PushPinOutlinedIcon sx={{ fontSize: 15 }} />, active: activeTool === 'pin', onClick: () => setActiveTool('pin') },
              { label: 'Circle Tool', icon: <RadioButtonUncheckedIcon sx={{ fontSize: 15 }} />, active: activeTool === 'circle', onClick: () => setActiveTool('circle') },
              {
                label: 'Add Note',
                icon: <NoteAddOutlinedIcon sx={{ fontSize: 15 }} />,
                onClick: () => {
                  if (selectedMarkerId && noteInputRefs.current[selectedMarkerId]) {
                    noteInputRefs.current[selectedMarkerId]?.focus();
                  } else {
                    inspectorNotesRef.current?.focus();
                  }
                },
              },
            ].map((tool) => (
              <Button
                key={tool.label}
                size="small"
                variant={tool.active ? 'contained' : 'outlined'}
                disabled={tool.disabled}
                startIcon={tool.icon}
                onClick={tool.onClick}
                sx={{
                  textTransform: 'none',
                  fontSize: '0.74rem',
                  fontWeight: 600,
                  py: 0.4,
                  px: 1.1,
                  borderRadius: 1.75,
                  ...(tool.active
                    ? { bgcolor: '#1a56db' }
                    : { borderColor: '#cbd5e1', color: '#334155', bgcolor: '#ffffff' }),
                }}
              >
                {tool.label}
              </Button>
            ))}
          </Stack>

          {/* 3. Upload Controls */}
          <Stack direction="row" spacing={0.75} sx={{ flexWrap: 'wrap', useFlexGap: true }}>
            <Button
              size="small"
              variant="outlined"
              startIcon={<CloudUploadOutlinedIcon sx={{ fontSize: 15 }} />}
              onClick={() => triggerUploadFor(activeView, false)}
              sx={{ textTransform: 'none', fontSize: '0.74rem', fontWeight: 600, borderColor: '#cbd5e1', color: '#334155', borderRadius: 1.75 }}
            >
              Upload Photo (Drag &amp; Drop)
            </Button>
            <Button
              size="small"
              variant="outlined"
              startIcon={<CameraAltOutlinedIcon sx={{ fontSize: 15 }} />}
              onClick={() => triggerUploadFor(activeView, true)}
              sx={{ textTransform: 'none', fontSize: '0.74rem', fontWeight: 600, borderColor: '#cbd5e1', color: '#334155', borderRadius: 1.75 }}
            >
              Webcam / Camera
            </Button>
            <Button
              size="small"
              variant={qrOpen ? 'contained' : 'outlined'}
              startIcon={<QrCode2Icon sx={{ fontSize: 15 }} />}
              onClick={() => setQrOpen((v) => !v)}
              sx={{ textTransform: 'none', fontSize: '0.74rem', fontWeight: 600, borderColor: '#cbd5e1', borderRadius: 1.75 }}
            >
              Scan QR to Upload from Mobile
            </Button>
          </Stack>

          {qrOpen && (
            <Paper variant="outlined" sx={{ p: 1.25, borderRadius: 2, bgcolor: '#f8fafc', display: 'flex', alignItems: 'center', gap: 1.5 }}>
              <QrCodePreview value={`WASHDOOR|INSPECT|${itemName}|${activeView}`} size={68} />
              <Box>
                <Typography variant="caption" sx={{ fontWeight: 700, display: 'block' }}>
                  Scan with Phone Camera to Upload {activeView} View
                </Typography>
                <Typography variant="caption" color="text.secondary">
                  Or drag &amp; drop a photo directly onto the garment canvas below.
                </Typography>
              </Box>
            </Paper>
          )}

          {/* 4. Interactive Garment Canvas */}
          <Box
            onDragOver={(e) => e.preventDefault()}
            onDrop={(e) => {
              e.preventDefault();
              handleFileUpload(e.dataTransfer.files?.[0], activeView);
            }}
            sx={{
              position: 'relative',
              flex: 1,
              minHeight: 330,
              borderRadius: 2.5,
              border: '1px solid #e2e8f0',
              bgcolor: '#ffffff',
              overflow: 'hidden',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              userSelect: 'none',
            }}
          >
            {/* Helper hint near empty space */}
            <Stack
              direction="row"
              spacing={0.5}
              sx={{
                position: 'absolute',
                top: 10,
                right: 12,
                zIndex: 4,
                alignItems: 'center',
                bgcolor: 'rgba(255,255,255,0.9)',
                px: 1,
                py: 0.4,
                borderRadius: 99,
                border: '1px solid #e2e8f0',
                pointerEvents: 'none',
              }}
            >
              <AddIcon sx={{ fontSize: 14, color: '#1d4ed8' }} />
              <Typography variant="caption" color="text.secondary" sx={{ fontSize: '0.7rem', fontWeight: 600 }}>
                Click anywhere to place another marker (+)
              </Typography>
            </Stack>

            {/* Zoomable interactive image area */}
            <Box
              ref={canvasRef}
              onClick={handleCanvasClick}
              onPointerMove={handlePointerMove}
              onPointerUp={handlePointerUp}
              sx={{
                position: 'relative',
                width: 280,
                height: 290,
                maxWidth: '100%',
                transform: `scale(${zoom})`,
                transformOrigin: 'center center',
                transition: draggingRef.current ? 'none' : 'transform 0.15s ease',
                cursor: 'crosshair',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              {currentUploadedPhoto ? (
                <Box
                  component="img"
                  src={currentUploadedPhoto}
                  alt={`${itemName} ${activeView}`}
                  sx={{ width: '100%', height: '100%', objectFit: 'contain', pointerEvents: 'none' }}
                />
              ) : (
                <Box
                  sx={{
                    filter: activeView === 'Back' ? 'grayscale(0.75) opacity(0.75)' : 'none',
                    '& img, & div': { width: '260px !important', height: '270px !important', objectFit: 'contain', bgcolor: 'transparent !important' },
                    pointerEvents: 'none',
                  }}
                >
                  {photo}
                </Box>
              )}

              {/* Placed Marker Pins */}
              {viewMarkers.map((marker, idx) => {
                const isHovered = hoveredMarkerId === marker.id;
                const isSelected = selectedMarkerId === marker.id;
                const sev = SEVERITY_CONFIG[marker.severity];
                return (
                  <Box
                    key={marker.id}
                    onPointerDown={(e) => {
                      e.stopPropagation();
                      (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
                      draggingRef.current = { id: marker.id, moved: false };
                      pushHistory(markers);
                      setSelectedMarkerId(marker.id);
                    }}
                    onMouseEnter={() => setHoveredMarkerId(marker.id)}
                    onMouseLeave={() => setHoveredMarkerId((curr) => (curr === marker.id ? null : curr))}
                    onClick={(e) => {
                      e.stopPropagation();
                      setSelectedMarkerId(marker.id);
                    }}
                    sx={{
                      position: 'absolute',
                      left: `${marker.x}%`,
                      top: `${marker.y}%`,
                      transform: 'translate(-50%, -50%)',
                      zIndex: isHovered || isSelected ? 12 : 6,
                      cursor: 'grab',
                      '&:active': { cursor: 'grabbing' },
                    }}
                  >
                    {/* Target Pin / Circle */}
                    <Box
                      sx={{
                        width: marker.shape === 'circle' ? 28 : 22,
                        height: marker.shape === 'circle' ? 28 : 22,
                        borderRadius: '50%',
                        bgcolor: marker.shape === 'circle' ? 'rgba(239,68,68,0.18)' : '#ef4444',
                        border: '3px solid #ffffff',
                        boxShadow: '0 2px 8px rgba(239,68,68,0.55)',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        outline: isSelected ? '2px solid #f97316' : 'none',
                      }}
                    >
                      <Box sx={{ width: 6, height: 6, borderRadius: '50%', bgcolor: '#ffffff' }} />
                    </Box>

                    {/* Floating Tag Label */}
                    <Box
                      sx={{
                        position: 'absolute',
                        left: 26,
                        top: '50%',
                        transform: 'translateY(-50%)',
                        bgcolor: '#ffffff',
                        border: '1px solid #fecaca',
                        borderRadius: 1.5,
                        px: 0.85,
                        py: 0.2,
                        boxShadow: 2,
                        whiteSpace: 'nowrap',
                        display: 'flex',
                        alignItems: 'center',
                        gap: 0.5,
                        pointerEvents: 'none',
                      }}
                    >
                      <Typography variant="caption" sx={{ fontWeight: 800, color: '#dc2626', fontSize: '0.7rem' }}>
                        {idx + 1} | {marker.category}
                      </Typography>
                    </Box>

                    {/* Hover Tooltip Card */}
                    {isHovered && (
                      <Paper
                        elevation={6}
                        sx={{
                          position: 'absolute',
                          left: '50%',
                          top: 28,
                          transform: 'translateX(-50%)',
                          width: 225,
                          p: 1.25,
                          borderRadius: 2,
                          bgcolor: '#ffffff',
                          border: '1px solid #cbd5e1',
                          zIndex: 20,
                          pointerEvents: 'none',
                        }}
                      >
                        <Stack direction="row" spacing={0.5} sx={{ alignItems: 'center', mb: 0.5 }}>
                          <PlaceIcon sx={{ fontSize: 15, color: '#ef4444' }} />
                          <Typography variant="caption" sx={{ fontWeight: 800, color: '#0f172a' }}>
                            {marker.category} #{idx + 1}
                          </Typography>
                        </Stack>
                        <Typography variant="caption" color="text.secondary" sx={{ display: 'block', fontSize: '0.7rem' }}>
                          • Location: <strong>{detectTooltipLocation(marker.view, marker.x, marker.y)}</strong>
                        </Typography>
                        <Typography variant="caption" color="text.secondary" sx={{ display: 'block', fontSize: '0.7rem' }}>
                          • Severity: <strong>{sev.detail}</strong>
                        </Typography>
                        {marker.createdAt && (
                          <Typography variant="caption" color="text.secondary" sx={{ display: 'block', fontSize: '0.7rem' }}>
                            • Marked: <strong>{marker.createdAt}</strong>
                          </Typography>
                        )}
                        <Typography variant="caption" color="text.secondary" sx={{ display: 'block', fontSize: '0.68rem', mt: 0.35 }}>
                          • [Drag to adjust | Hovered]
                        </Typography>
                      </Paper>
                    )}
                  </Box>
                );
              })}
            </Box>
          </Box>

          {/* 5. Canvas Helper Bar */}
          <Typography variant="caption" color="text.secondary" sx={{ textAlign: 'center', fontWeight: 600 }}>
            Double-click or click to mark issue location &nbsp;|&nbsp; Drag pin to reposition &nbsp;|&nbsp;{' '}
            {markers.length} {markers.length === 1 ? 'marker' : 'markers'} placed
          </Typography>
        </Box>

        {/* Right Panel: Photos, Issues List & Notes */}
        <Box
          sx={{
            p: 2,
            display: 'flex',
            flexDirection: 'column',
            gap: 1.75,
            overflowY: 'scroll',
            maxHeight: { md: '70vh' },
            scrollbarWidth: 'thin',
            scrollbarColor: '#94a3b8 #f1f5f9',
            '&::-webkit-scrollbar': { width: 8 },
            '&::-webkit-scrollbar-track': { bgcolor: '#f1f5f9', borderRadius: 4 },
            '&::-webkit-scrollbar-thumb': { bgcolor: '#94a3b8', borderRadius: 4 },
            '&::-webkit-scrollbar-thumb:hover': { bgcolor: '#64748b' },
          }}
        >
          {/* 1. Garment Photos Section */}
          <Box>
            <Typography variant="caption" sx={{ fontWeight: 800, color: '#0f172a', display: 'block', mb: 0.75 }}>
              Garment Photos
            </Typography>
            <Box sx={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 1 }}>
              {(['Front', 'Back'] as const).map((view) => {
                const uploaded = view === 'Front' ? frontPhoto : backPhoto;
                const active = activeView === view;
                const hasPreview = Boolean(uploaded) || view === 'Front';
                return (
                  <Paper
                    key={view}
                    variant="outlined"
                    onClick={() => {
                      if (hasPreview) setActiveView(view);
                      else triggerUploadFor(view, false);
                    }}
                    sx={{
                      p: 1,
                      borderRadius: 2,
                      cursor: 'pointer',
                      position: 'relative',
                      borderColor: active ? '#1d4ed8' : '#cbd5e1',
                      borderStyle: hasPreview ? 'solid' : 'dashed',
                      borderWidth: active ? 2 : 1,
                      bgcolor: '#ffffff',
                      display: 'flex',
                      flexDirection: 'column',
                      alignItems: 'center',
                      justifyContent: 'center',
                      minHeight: 88,
                      gap: 0.5,
                    }}
                  >
                    {uploaded && (
                      <Tooltip title={`Remove ${view} photo`}>
                        <IconButton
                          size="small"
                          aria-label={`Remove ${view} photo`}
                          onClick={(e) => {
                            e.stopPropagation();
                            if (view === 'Front') setFrontPhoto(undefined);
                            else setBackPhoto(undefined);
                          }}
                          sx={{
                            position: 'absolute',
                            top: 4,
                            left: 4,
                            width: 20,
                            height: 20,
                            bgcolor: 'rgba(255,255,255,0.92)',
                            color: 'error.main',
                            border: '1px solid #fecaca',
                            '&:hover': { bgcolor: '#fee2e2' },
                          }}
                        >
                          <CloseIcon sx={{ fontSize: 12 }} />
                        </IconButton>
                      </Tooltip>
                    )}
                    {active && (
                      <CheckCircleIcon
                        sx={{ position: 'absolute', top: 6, right: 6, fontSize: 16, color: '#1d4ed8' }}
                      />
                    )}
                    {uploaded ? (
                      <Box
                        component="img"
                        src={uploaded}
                        alt={`${view} thumbnail`}
                        sx={{ height: 52, width: '100%', objectFit: 'contain' }}
                      />
                    ) : view === 'Front' ? (
                      <Box
                        sx={{
                          '& img, & div': { width: '52px !important', height: '52px !important', objectFit: 'contain', bgcolor: 'transparent !important' },
                        }}
                      >
                        {photo}
                      </Box>
                    ) : (
                      <CameraAltOutlinedIcon sx={{ fontSize: 24, color: '#94a3b8' }} />
                    )}
                    <Typography
                      variant="caption"
                      sx={{ fontWeight: 700, fontSize: '0.68rem', color: active ? '#1d4ed8' : '#64748b' }}
                    >
                      {uploaded
                        ? `${view} (Uploaded${active ? ' - Active' : ''})`
                        : view === 'Front'
                        ? `Front (${active ? 'Uploaded - Active' : 'Active'})`
                        : '+ Upload Back View'}
                    </Typography>
                  </Paper>
                );
              })}
            </Box>
          </Box>

          {/* 2. Marked Issues List */}
          <Box>
            <Stack direction="row" sx={{ justifyContent: 'space-between', alignItems: 'center', mb: 0.75 }}>
              <Typography variant="caption" sx={{ fontWeight: 800, color: '#0f172a' }}>
                Marked Issues List ({markers.length})
              </Typography>
              <Chip
                size="small"
                label={`${markers.length} Active`}
                sx={{ height: 20, fontSize: '0.68rem', fontWeight: 700, bgcolor: '#eff6ff', color: '#1d4ed8' }}
              />
            </Stack>
            <Stack spacing={1}>
              {markers.map((marker, idx) => {
                const sev = SEVERITY_CONFIG[marker.severity];
                return (
                  <Paper
                    key={marker.id}
                    variant="outlined"
                    onClick={() => {
                      setSelectedMarkerId(marker.id);
                      setActiveView(marker.view);
                    }}
                    sx={{
                      p: 1.25,
                      borderRadius: 2,
                      bgcolor: '#ffffff',
                      borderColor: selectedMarkerId === marker.id ? '#93c5fd' : '#e2e8f0',
                    }}
                  >
                    <Stack direction="row" sx={{ justifyContent: 'space-between', alignItems: 'flex-start', mb: 0.75, gap: 1 }}>
                      <Stack direction="row" spacing={0.75} sx={{ alignItems: 'flex-start', minWidth: 0 }}>
                        <PlaceIcon sx={{ fontSize: 17, color: '#ef4444', mt: 0.2 }} />
                        <Box sx={{ minWidth: 0 }}>
                          <Typography variant="caption" sx={{ fontWeight: 800, color: '#0f172a', display: 'block' }}>
                            Marker #{idx + 1}: {marker.category}
                          </Typography>
                          <Typography variant="caption" color="text.secondary" sx={{ fontSize: '0.7rem' }}>
                            {marker.zoneLabel}
                          </Typography>
                        </Box>
                      </Stack>
                      <Stack direction="row" spacing={0.5} sx={{ alignItems: 'center', flexWrap: 'wrap', justifyContent: 'flex-end' }}>
                        {marker.createdAt && (
                          <Chip
                            size="small"
                            icon={<AccessTimeIcon sx={{ fontSize: '12px !important', color: '#1d4ed8 !important' }} />}
                            label={`Added: ${marker.createdAt}`}
                            sx={{ height: 22, fontSize: '0.66rem', fontWeight: 600, bgcolor: '#eff6ff', color: '#1d4ed8' }}
                          />
                        )}
                        <Tooltip title="Click to cycle severity">
                          <Chip
                            size="small"
                            label={`Severity: ${marker.severity}`}
                            onClick={(e) => {
                              e.stopPropagation();
                              setMarkers((prev) =>
                                prev.map((m) => (m.id === marker.id ? { ...m, severity: nextSeverity(m.severity) } : m))
                              );
                            }}
                            sx={{
                              height: 22,
                              fontSize: '0.68rem',
                              fontWeight: 700,
                              bgcolor: sev.bg,
                              color: sev.color,
                              border: `1px solid ${sev.border}`,
                              cursor: 'pointer',
                            }}
                          />
                        </Tooltip>
                      </Stack>
                    </Stack>

                    <Stack direction="row" spacing={0.75} sx={{ alignItems: 'center' }}>
                      <TextField
                        size="small"
                        fullWidth
                        placeholder="Add short issue note (e.g., Missing 1st top button)"
                        value={marker.note}
                        inputRef={(el) => {
                          noteInputRefs.current[marker.id] = el;
                        }}
                        onClick={(e) => e.stopPropagation()}
                        onChange={(e) => {
                          const val = e.target.value;
                          setMarkers((prev) => prev.map((m) => (m.id === marker.id ? { ...m, note: val } : m)));
                        }}
                        sx={{ '& .MuiInputBase-input': { py: 0.55, fontSize: '0.75rem' } }}
                      />
                      <Button
                        size="small"
                        variant="outlined"
                        startIcon={<EditOutlinedIcon sx={{ fontSize: 14 }} />}
                        onClick={(e) => {
                          e.stopPropagation();
                          noteInputRefs.current[marker.id]?.focus();
                        }}
                        sx={{ textTransform: 'none', fontSize: '0.72rem', minWidth: 0, px: 1, py: 0.4, borderColor: '#cbd5e1', color: '#334155' }}
                      >
                        Edit
                      </Button>
                      <Button
                        size="small"
                        variant="outlined"
                        color="error"
                        startIcon={<DeleteOutlineIcon sx={{ fontSize: 14 }} />}
                        onClick={(e) => {
                          e.stopPropagation();
                          setMarkers((prev) => {
                            pushHistory(prev);
                            return prev.filter((m) => m.id !== marker.id);
                          });
                        }}
                        sx={{ textTransform: 'none', fontSize: '0.72rem', minWidth: 0, px: 1, py: 0.4, borderColor: '#fecaca' }}
                      >
                        Delete
                      </Button>
                    </Stack>
                  </Paper>
                );
              })}

              <Button
                fullWidth
                size="small"
                variant="outlined"
                startIcon={<AddIcon />}
                onClick={() => addMarkerAt(50, 50)}
                sx={{
                  textTransform: 'none',
                  fontWeight: 700,
                  fontSize: '0.76rem',
                  borderRadius: 2,
                  borderColor: '#cbd5e1',
                  color: '#334155',
                  bgcolor: '#ffffff',
                }}
              >
                Add Another Issue / Stain Marker
              </Button>
            </Stack>
          </Box>

          {/* 3. Issue Category Quick Presets */}
          <Box>
            <Typography variant="caption" sx={{ fontWeight: 800, color: '#0f172a', display: 'block', mb: 0.75 }}>
              Issue Category Quick Presets
            </Typography>
            <Stack direction="row" spacing={0.65} sx={{ flexWrap: 'wrap', useFlexGap: true }}>
              {CATEGORY_PRESETS.map((cat) => {
                const active = activeCategory === cat;
                return (
                  <Chip
                    key={cat}
                    size="small"
                    label={cat}
                    onClick={() => {
                      setActiveCategory(cat);
                      if (selectedMarkerId) {
                        setMarkers((prev) =>
                          prev.map((m) => (m.id === selectedMarkerId ? { ...m, category: cat } : m))
                        );
                      }
                    }}
                    sx={{
                      fontSize: '0.72rem',
                      fontWeight: active ? 700 : 600,
                      bgcolor: active ? '#eff6ff' : '#ffffff',
                      color: active ? '#1d4ed8' : '#334155',
                      border: `1px solid ${active ? '#93c5fd' : '#cbd5e1'}`,
                    }}
                  />
                );
              })}
            </Stack>
          </Box>

          {/* 4. Quick Zone Reference */}
          <Box>
            <Typography variant="caption" sx={{ fontWeight: 800, color: '#0f172a', display: 'block', mb: 0.75 }}>
              Quick Zone Reference
            </Typography>
            <Box sx={{ display: 'grid', gridTemplateColumns: 'repeat(5, 1fr)', gap: 0.75 }}>
              {QUICK_ZONE_PRESETS.map((preset) => (
                <Paper
                  key={preset.zone}
                  variant="outlined"
                  onClick={() => addMarkerAt(preset.x, preset.y)}
                  sx={{
                    p: 0.5,
                    borderRadius: 1.75,
                    cursor: 'pointer',
                    bgcolor: '#ffffff',
                    display: 'flex',
                    flexDirection: 'column',
                    alignItems: 'center',
                    '&:hover': { borderColor: '#1d4ed8', bgcolor: '#f8fafc' },
                  }}
                >
                  <Box sx={{ position: 'relative', width: 42, height: 42 }}>
                    <Box
                      sx={{
                        filter: activeView === 'Back' ? 'grayscale(0.8) opacity(0.7)' : 'none',
                        '& img, & div': { width: '42px !important', height: '42px !important', objectFit: 'contain', bgcolor: 'transparent !important' },
                      }}
                    >
                      {photo}
                    </Box>
                    <Box
                      sx={{
                        position: 'absolute',
                        left: `${preset.x}%`,
                        top: `${preset.y}%`,
                        transform: 'translate(-50%, -50%)',
                        width: 12,
                        height: 12,
                        borderRadius: '50%',
                        border: '2px solid #dc2626',
                        bgcolor: 'rgba(220,38,38,0.2)',
                      }}
                    />
                  </Box>
                  <Typography variant="caption" sx={{ fontSize: '0.65rem', fontWeight: 700, color: '#334155' }}>
                    {preset.zone}
                  </Typography>
                </Paper>
              ))}
            </Box>
          </Box>

          {/* 5. Notes & Actions */}
          <Box>
            <Typography variant="caption" sx={{ fontWeight: 800, color: '#0f172a', display: 'block', mb: 0.75 }}>
              Notes &amp; Actions
            </Typography>
            <TextField
              fullWidth
              multiline
              rows={2}
              size="small"
              label="Inspector Notes"
              placeholder="Top button missing, fabric intact. Customer notified."
              value={inspectorNotes}
              inputRef={inspectorNotesRef}
              onChange={(e) => setInspectorNotes(e.target.value)}
              sx={{ bgcolor: '#ffffff' }}
            />
          </Box>
        </Box>
      </DialogContent>

      {/* Modal Footer */}
      <DialogActions
        sx={{
          px: { xs: 1.75, sm: 2.5 },
          py: 1.5,
          borderTop: '1px solid #e2e8f0',
          flexDirection: { xs: 'column-reverse', sm: 'row' },
          justifyContent: 'space-between',
          alignItems: { xs: 'stretch', sm: 'center' },
          gap: { xs: 1, sm: 1.5 },
          bgcolor: '#ffffff',
          flexShrink: 0,
        }}
      >
        <Button
          variant="outlined"
          color="error"
          startIcon={<DeleteOutlineIcon />}
          disabled={markers.length === 0}
          onClick={() => {
            pushHistory(markers);
            setMarkers([]);
            setSelectedMarkerId(null);
          }}
          sx={{
            textTransform: 'none',
            fontWeight: 700,
            borderRadius: 2,
            whiteSpace: 'nowrap',
            width: { xs: '100%', sm: 'auto' },
          }}
        >
          Clear All Markers
        </Button>

        <Stack direction="row" spacing={1.25} sx={{ width: { xs: '100%', sm: 'auto' } }}>
          <Button
            variant="outlined"
            onClick={onClose}
            sx={{
              textTransform: 'none',
              fontWeight: 700,
              borderRadius: 2,
              borderColor: '#cbd5e1',
              color: '#334155',
              whiteSpace: 'nowrap',
              flex: { xs: 1, sm: 'none' },
            }}
          >
            Cancel
          </Button>
          <Button
            variant="contained"
            startIcon={<SaveOutlinedIcon />}
            onClick={handleSave}
            sx={{
              textTransform: 'none',
              fontWeight: 700,
              borderRadius: 2,
              bgcolor: '#1a56db',
              whiteSpace: 'nowrap',
              flex: { xs: 2, sm: 'none' },
            }}
          >
            Save &amp; Update Card
          </Button>
        </Stack>
      </DialogActions>
    </Dialog>
  );
};

export interface InspectionPhotosCardProps {
  itemName: string;
  photo: ReactNode;
  photos: string[];
  markers?: GarmentInspectionMarker[];
  spotsByIssue?: Record<string, string[]>;
  stains?: string[];
  damages?: string[];
  notes?: string;
  onUpdatePhotos: (nextPhotos: string[]) => void;
  onSaveInspection: (payload: GarmentInspectionSavePayload) => void;
}

export const InspectionPhotosCard: React.FC<InspectionPhotosCardProps> = ({
  itemName,
  photo,
  photos,
  markers = [],
  spotsByIssue,
  stains = [],
  damages = [],
  notes = '',
  onUpdatePhotos,
  onSaveInspection,
}) => {
  const [modalOpen, setModalOpen] = useState(false);
  const [modalIssueTitle, setModalIssueTitle] = useState<string>('Stain & Damage');
  const [modalInitialView, setModalInitialView] = useState<'Front' | 'Back'>('Front');
  const [modalSelectedMarkerId, setModalSelectedMarkerId] = useState<string | undefined>(undefined);
  const [modalFocusNote, setModalFocusNote] = useState(false);

  const effectiveMarkers = markers.length > 0 ? markers : spotsMapToMarkers(spotsByIssue);

  const openInspection = (
    title?: string,
    view: 'Front' | 'Back' = 'Front',
    selectedId?: string,
    focusNote = false
  ) => {
    setModalIssueTitle(
      title ||
        effectiveMarkers[0]?.category ||
        stains[0] ||
        damages.find((d) => d !== 'No Visible Damage') ||
        'Stain & Damage'
    );
    setModalInitialView(view);
    setModalSelectedMarkerId(selectedId);
    setModalFocusNote(focusNote);
    setModalOpen(true);
  };

  return (
    <>
      <Box sx={{ width: '100%', display: 'flex', flexDirection: 'column', gap: 1.25 }}>
        {/* Photo Thumbnails Row */}
        <Stack direction="row" spacing={1} sx={{ flexWrap: 'wrap', alignItems: 'center', useFlexGap: true }}>
          {photos.map((src, idx) => {
            const viewSide: 'Front' | 'Back' = idx === 1 ? 'Back' : 'Front';
            const viewMarkers = effectiveMarkers.filter((m) => m.view === viewSide);
            return (
              <Box
                key={`${idx}-${src.slice(0, 24)}`}
                sx={{
                  position: 'relative',
                  width: 72,
                  height: 72,
                  borderRadius: 2,
                  overflow: 'hidden',
                  border: '1px solid #cbd5e1',
                  bgcolor: '#f8fafc',
                  cursor: 'pointer',
                  '&:hover': { borderColor: '#1d4ed8' },
                }}
                onClick={() => openInspection(undefined, viewSide)}
              >
                <Box component="img" src={src} alt={`Garment ${viewSide}`} sx={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                {viewMarkers.map((m) => (
                  <Box
                    key={m.id}
                    sx={{
                      position: 'absolute',
                      left: `${m.x}%`,
                      top: `${m.y}%`,
                      transform: 'translate(-50%, -50%)',
                      width: 10,
                      height: 10,
                      borderRadius: '50%',
                      bgcolor: '#ef4444',
                      border: '1.5px solid #ffffff',
                      boxShadow: 1,
                    }}
                  />
                ))}
                <Stack
                  direction="row"
                  spacing={0.25}
                  sx={{ position: 'absolute', bottom: 2, left: 2 }}
                  onClick={(e) => e.stopPropagation()}
                >
                  <Tooltip title="View inspection">
                    <IconButton
                      size="small"
                      aria-label="View photo inspection"
                      onClick={() => openInspection(undefined, viewSide)}
                      sx={{
                        width: 20,
                        height: 20,
                        bgcolor: 'rgba(255,255,255,0.92)',
                        color: '#0f172a',
                        '&:hover': { bgcolor: '#ffffff', color: '#1d4ed8' },
                      }}
                    >
                      <VisibilityOutlinedIcon sx={{ fontSize: 12 }} />
                    </IconButton>
                  </Tooltip>
                  <Tooltip title="Edit markers & photo">
                    <IconButton
                      size="small"
                      aria-label="Edit photo inspection"
                      onClick={() => openInspection(undefined, viewSide)}
                      sx={{
                        width: 20,
                        height: 20,
                        bgcolor: 'rgba(255,255,255,0.92)',
                        color: '#1d4ed8',
                        '&:hover': { bgcolor: '#ffffff' },
                      }}
                    >
                      <EditOutlinedIcon sx={{ fontSize: 12 }} />
                    </IconButton>
                  </Tooltip>
                </Stack>
                <IconButton
                  size="small"
                  aria-label="Delete photo"
                  onClick={(e) => {
                    e.stopPropagation();
                    onUpdatePhotos(photos.filter((_, i) => i !== idx));
                  }}
                  sx={{
                    position: 'absolute',
                    top: 2,
                    right: 2,
                    width: 20,
                    height: 20,
                    bgcolor: 'rgba(255,255,255,0.92)',
                    color: 'error.main',
                    '&:hover': { bgcolor: '#fee2e2' },
                  }}
                >
                  <CloseIcon sx={{ fontSize: 12 }} />
                </IconButton>
              </Box>
            );
          })}

          <Button
            component="label"
            variant="outlined"
            sx={{ width: 72, height: 72, textTransform: 'none', fontWeight: 700, borderRadius: 2, borderStyle: 'dashed' }}
          >
            + Add
            <input
              hidden
              type="file"
              accept="image/*"
              multiple
              onChange={(e) => {
                const files = Array.from(e.target.files ?? []);
                if (files.length === 0) return;
                Promise.all(
                  files.map(
                    (file) =>
                      new Promise<string>((resolve) => {
                        const reader = new FileReader();
                        reader.onload = () => resolve(typeof reader.result === 'string' ? reader.result : '');
                        reader.readAsDataURL(file);
                      })
                  )
                ).then((urls) => {
                  const valid = urls.filter(Boolean);
                  if (valid.length > 0) onUpdatePhotos([...photos, ...valid]);
                });
                e.target.value = '';
              }}
            />
          </Button>
        </Stack>

        {/* Marked Stain & Damage Details List */}
        {effectiveMarkers.length > 0 && (
          <Box
            sx={{
              maxHeight: 165,
              overflowY: 'auto',
              pr: 0.5,
              scrollbarWidth: 'thin',
              scrollbarColor: '#94a3b8 #f1f5f9',
              '&::-webkit-scrollbar': { width: 6 },
              '&::-webkit-scrollbar-track': { bgcolor: '#f1f5f9', borderRadius: 3 },
              '&::-webkit-scrollbar-thumb': { bgcolor: '#94a3b8', borderRadius: 3 },
              display: 'flex',
              flexDirection: 'column',
              gap: 0.75,
            }}
          >
            {effectiveMarkers.map((marker, idx) => {
              const sev = SEVERITY_CONFIG[marker.severity];
              return (
                <Paper
                  key={marker.id}
                  variant="outlined"
                  sx={{
                    p: 1,
                    borderRadius: 1.75,
                    bgcolor: '#f8fafc',
                    borderColor: '#e2e8f0',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: 1,
                  }}
                >
                  <Box sx={{ minWidth: 0, flex: 1 }}>
                    <Stack direction="row" spacing={0.5} sx={{ alignItems: 'center', flexWrap: 'wrap' }}>
                      <PlaceIcon sx={{ fontSize: 14, color: '#ef4444' }} />
                      <Typography variant="caption" sx={{ fontWeight: 800, color: '#0f172a' }}>
                        #{idx + 1} {marker.category}
                      </Typography>
                      <Chip
                        size="small"
                        label={marker.severity}
                        sx={{
                          height: 18,
                          fontSize: '0.62rem',
                          fontWeight: 700,
                          bgcolor: sev.bg,
                          color: sev.color,
                          border: `1px solid ${sev.border}`,
                        }}
                      />
                      {marker.createdAt && (
                        <Typography variant="caption" color="text.secondary" sx={{ fontSize: '0.64rem' }}>
                          · {marker.createdAt}
                        </Typography>
                      )}
                    </Stack>
                    <Typography variant="caption" color="text.secondary" noWrap sx={{ display: 'block', fontSize: '0.68rem' }}>
                      {marker.zoneLabel}
                      {marker.note ? ` · "${marker.note}"` : ''}
                    </Typography>
                  </Box>
                  <Stack direction="row" spacing={0.5} sx={{ flexShrink: 0 }}>
                    <Button
                      size="small"
                      variant="outlined"
                      startIcon={<VisibilityOutlinedIcon sx={{ fontSize: 13 }} />}
                      onClick={() => openInspection(marker.category, marker.view, marker.id, false)}
                      sx={{ textTransform: 'none', fontSize: '0.68rem', minWidth: 0, px: 0.85, py: 0.25, borderColor: '#cbd5e1', color: '#334155' }}
                    >
                      View
                    </Button>
                    <Button
                      size="small"
                      variant="outlined"
                      startIcon={<EditOutlinedIcon sx={{ fontSize: 13 }} />}
                      onClick={() => openInspection(marker.category, marker.view, marker.id, true)}
                      sx={{ textTransform: 'none', fontSize: '0.68rem', minWidth: 0, px: 0.85, py: 0.25, borderColor: '#93c5fd', color: '#1d4ed8' }}
                    >
                      Edit
                    </Button>
                    <Button
                      size="small"
                      variant="outlined"
                      color="error"
                      startIcon={<DeleteOutlineIcon sx={{ fontSize: 13 }} />}
                      onClick={() => {
                        const remaining = effectiveMarkers.filter((m) => m.id !== marker.id);
                        const derivedSpots = Array.from(
                          new Set(remaining.map((m) => `${m.view} ${detectZoneName(m.x, m.y)}`))
                        );
                        onSaveInspection({
                          spots: derivedSpots,
                          markers: remaining,
                          frontPhoto: photos[0],
                          backPhoto: photos[1],
                          inspectorNotes: notes,
                        });
                      }}
                      sx={{ textTransform: 'none', fontSize: '0.68rem', minWidth: 0, px: 0.85, py: 0.25, borderColor: '#fecaca' }}
                    >
                      Remove
                    </Button>
                  </Stack>
                </Paper>
              );
            })}
          </Box>
        )}

        <Button
          size="small"
          variant="outlined"
          startIcon={<VisibilityOutlinedIcon sx={{ fontSize: 15 }} />}
          onClick={() => openInspection()}
          sx={{
            alignSelf: 'flex-start',
            textTransform: 'none',
            fontWeight: 700,
            fontSize: '0.72rem',
            borderRadius: 1.75,
            borderColor: '#cbd5e1',
            color: '#1d4ed8',
          }}
        >
          {effectiveMarkers.length > 0 ? `View / Edit Marked Inspection (${effectiveMarkers.length})` : 'Open Photo Inspection'}
        </Button>
      </Box>

      <GarmentInspectionModal
        open={modalOpen}
        issueTitle={modalIssueTitle}
        itemName={itemName}
        photo={photo}
        initialMarkers={effectiveMarkers}
        initialSelectedMarkerId={modalSelectedMarkerId}
        focusMarkerNote={modalFocusNote}
        initialView={modalInitialView}
        initialFrontPhoto={photos[0]}
        initialBackPhoto={photos[1]}
        initialNotes={notes}
        onClose={() => setModalOpen(false)}
        onSave={(payload) => {
          onSaveInspection(payload);
          setModalOpen(false);
        }}
      />
    </>
  );
};
