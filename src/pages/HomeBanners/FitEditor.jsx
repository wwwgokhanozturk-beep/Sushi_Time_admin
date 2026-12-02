import React, { useRef } from 'react';
import { Box, Slider, Stack, Typography, Button } from '@mui/material';
import ZoomInIcon from '@mui/icons-material/ZoomIn';
import CenterFocusStrongIcon from '@mui/icons-material/CenterFocusStrong';
import BannerMedia from '@/components/BannerMedia';

const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const round1 = (v) => Math.round(v * 10) / 10;
const MAX_FRAME_HEIGHT = 420;

/**
 * The banner's frame at its size on one device. Dragging the picture picks
 * the part that stays in view; the slider zooms in on it.
 *
 * props: media { url, thumbUrl, type }, aspect (frame width / height),
 *        fit { x, y, zoom }, onChange(fit), maxWidth
 */
export default function FitEditor({ media, aspect, fit, onChange, maxWidth = 520 }) {
  const frameRef = useRef(null);
  const drag = useRef(null);
  const f = { x: 50, y: 50, zoom: 1, ...fit };

  // How far the picture sticks out of the frame on each axis, in px: the
  // focus point moves by 100 % over that distance, so the picture follows
  // the finger exactly.
  const overflow = (rect) => {
    const el = frameRef.current?.querySelector('img,video');
    const mw = el?.naturalWidth || el?.videoWidth || 0;
    const mh = el?.naturalHeight || el?.videoHeight || 0;
    if (!mw || !mh) return { x: rect.width, y: rect.height };
    const scale = Math.max(rect.width / mw, rect.height / mh) * f.zoom;
    return { x: mw * scale - rect.width, y: mh * scale - rect.height };
  };

  const onPointerDown = (e) => {
    const rect = frameRef.current.getBoundingClientRect();
    drag.current = { px: e.clientX, py: e.clientY, x: f.x, y: f.y, over: overflow(rect) };
    e.currentTarget.setPointerCapture(e.pointerId);
  };
  const onPointerMove = (e) => {
    const d = drag.current;
    if (!d) return;
    // Dragging the picture right brings its left side into view.
    const x = d.over.x > 0.5 ? clamp(d.x - ((e.clientX - d.px) / d.over.x) * 100, 0, 100) : d.x;
    const y = d.over.y > 0.5 ? clamp(d.y - ((e.clientY - d.py) / d.over.y) * 100, 0, 100) : d.y;
    onChange({ ...f, x: round1(x), y: round1(y) });
  };
  const onPointerUp = () => {
    drag.current = null;
  };

  return (
    <Stack spacing={1.5} sx={{ width: '100%', maxWidth }}>
      <Box
        ref={frameRef}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
        sx={{
          position: 'relative',
          width: '100%',
          // a tall banner keeps its real shape: narrower, never taller than 420 px
          maxWidth: Math.round(MAX_FRAME_HEIGHT * aspect),
          aspectRatio: String(aspect),
          mx: 'auto',
          borderRadius: 2,
          overflow: 'hidden',
          bgcolor: 'grey.200',
          cursor: 'grab',
          touchAction: 'none',
          '&:active': { cursor: 'grabbing' },
        }}
      >
        <BannerMedia url={media.url} thumbUrl={media.thumbUrl} type={media.type} fit={f} />
      </Box>
      <Typography variant="caption" color="text.secondary">
        Resmi sürükleyerek görünecek kısmı seçin.
      </Typography>
      <Stack direction="row" spacing={2} alignItems="center">
        <ZoomInIcon fontSize="small" color="action" />
        <Slider
          size="small"
          min={1}
          max={3}
          step={0.05}
          value={f.zoom}
          onChange={(_, zoom) => onChange({ ...f, zoom })}
          aria-label="Yakınlaştır"
        />
        <Button
          size="small"
          startIcon={<CenterFocusStrongIcon />}
          onClick={() => onChange({ x: 50, y: 50, zoom: 1 })}
          sx={{ flexShrink: 0 }}
        >
          Ortala
        </Button>
      </Stack>
    </Stack>
  );
}
