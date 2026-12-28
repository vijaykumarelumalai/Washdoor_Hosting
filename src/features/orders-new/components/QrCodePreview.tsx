import React, { useMemo } from 'react';
import { BrowserQRCodeSvgWriter } from '@zxing/library';
import { Box, Button, Paper, Stack, Typography } from '@mui/material';
import PrintIcon from '@mui/icons-material/Print';

export interface QrCodePreviewProps {
  value: string;
  title: string;
  subtitle?: string;
  size?: number;
  onPrint?: () => void;
}

export function renderQrSvgMarkup(value: string, size = 128): string {
  try {
    const writer = new BrowserQRCodeSvgWriter();
    const svg = writer.write(value, size, size);
    svg.setAttribute('width', String(size));
    svg.setAttribute('height', String(size));
    svg.style.display = 'block';
    return svg.outerHTML;
  } catch {
    return '';
  }
}

export function printQrLabels(
  labels: Array<{ title: string; subtitle?: string; value: string }>
): void {
  const win = window.open('', '_blank', 'width=720,height=640');
  if (!win) return;
  const cardsHtml = labels
    .map((label) => {
      const svg = renderQrSvgMarkup(label.value, 140);
      return `
        <div class="qr-card">
          <div class="qr-svg">${svg}</div>
          <div class="qr-title">${escapeHtml(label.title)}</div>
          ${label.subtitle ? `<div class="qr-sub">${escapeHtml(label.subtitle)}</div>` : ''}
          <div class="qr-code">${escapeHtml(label.value)}</div>
        </div>
      `;
    })
    .join('');

  win.document.write(`
    <!doctype html>
    <html>
      <head>
        <title>Washdoor QR Labels</title>
        <style>
          body { font-family: Arial, sans-serif; margin: 16px; color: #0f172a; }
          .grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(190px, 1fr)); gap: 14px; }
          .qr-card { border: 1px solid #cbd5e1; border-radius: 10px; padding: 12px; text-align: center; page-break-inside: avoid; }
          .qr-svg { display: flex; justify-content: center; margin-bottom: 8px; }
          .qr-title { font-weight: 700; font-size: 13px; margin-bottom: 2px; }
          .qr-sub { font-size: 11px; color: #475569; margin-bottom: 4px; }
          .qr-code { font-size: 9px; color: #64748b; word-break: break-all; }
          @media print { body { margin: 8px; } }
        </style>
      </head>
      <body>
        <div class="grid">${cardsHtml}</div>
        <script>window.onload = function() { window.print(); };</script>
      </body>
    </html>
  `);
  win.document.close();
}

function escapeHtml(raw: string): string {
  return raw
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export const QrCodePreview: React.FC<QrCodePreviewProps> = ({
  value,
  title,
  subtitle,
  size = 112,
  onPrint,
}) => {
  const svgHtml = useMemo(() => renderQrSvgMarkup(value, size), [value, size]);

  return (
    <Paper
      variant="outlined"
      sx={{
        p: 1.5,
        borderRadius: 2,
        display: 'flex',
        alignItems: 'center',
        gap: 1.5,
        bgcolor: 'background.paper',
      }}
    >
      <Box
        sx={{
          p: 0.75,
          borderRadius: 1.5,
          border: '1px solid',
          borderColor: 'divider',
          bgcolor: '#ffffff',
          flexShrink: 0,
        }}
        dangerouslySetInnerHTML={{ __html: svgHtml }}
      />
      <Stack spacing={0.5} sx={{ minWidth: 0, flex: 1 }}>
        <Typography variant="subtitle2" fontWeight={700} noWrap>
          {title}
        </Typography>
        {subtitle && (
          <Typography variant="caption" color="text.secondary" noWrap>
            {subtitle}
          </Typography>
        )}
        <Typography
          variant="caption"
          color="text.secondary"
          sx={{ fontSize: '0.68rem', wordBreak: 'break-all' }}
        >
          {value}
        </Typography>
        <Box sx={{ pt: 0.25 }}>
          <Button
            size="small"
            variant="outlined"
            startIcon={<PrintIcon fontSize="small" />}
            onClick={
              onPrint ??
              (() => printQrLabels([{ title, subtitle, value }]))
            }
            sx={{ textTransform: 'none', fontWeight: 600 }}
          >
            Print QR
          </Button>
        </Box>
      </Stack>
    </Paper>
  );
};
