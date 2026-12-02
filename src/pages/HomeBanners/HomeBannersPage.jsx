import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import {
  Box, Button, Stack, Typography, ToggleButtonGroup, ToggleButton, Chip, IconButton,
  Alert, CircularProgress, Card, CardContent, GlobalStyles, Tooltip,
} from '@mui/material';
import AddIcon from '@mui/icons-material/Add';
import EditIcon from '@mui/icons-material/Edit';
import SaveIcon from '@mui/icons-material/Save';
import UndoIcon from '@mui/icons-material/Undo';
import AutoFixHighIcon from '@mui/icons-material/AutoFixHigh';
import ComputerIcon from '@mui/icons-material/Computer';
import SmartphoneIcon from '@mui/icons-material/Smartphone';
import VisibilityIcon from '@mui/icons-material/Visibility';
import GridLayout from 'react-grid-layout';
import 'react-grid-layout/css/styles.css';
import 'react-resizable/css/styles.css';
import PageLayout from '@/components/layout/PageLayout';
import BannerMedia from '@/components/BannerMedia';
import HomeBannerDialog from './HomeBannerDialog';
import { useHomeBanners, useSaveHomeBannerLayout, useUpdateHomeBanner } from '@/hooks/useHomeBanners';
import {
  FALLBACK_GRID, DEVICES, MAX_ROWS, GAP, DESKTOP_MAX_WIDTH, PHONE_WIDTH, STATUS, cellSize, phoneLayoutFrom,
} from '@/utils/homeBannerGrid';

const sameCell = (a, b) => a && b && a.x === b.x && a.y === b.y && a.w === b.w && a.h === b.h;

// The grid editor's own look: a clear corner handle to resize by, the drop
// place in the brand red.
const gridStyles = (
  <GlobalStyles
    styles={{
      // A dark corner tab, visible on white dish photos as well as on video.
      '.hb-grid .react-grid-item > .react-resizable-handle': {
        width: 30,
        height: 30,
        right: 4,
        bottom: 4,
        backgroundImage: 'none',
        backgroundColor: 'rgba(0,0,0,.62)',
        borderRadius: 8,
        zIndex: 3,
        cursor: 'se-resize',
      },
      '.hb-grid .react-grid-item > .react-resizable-handle::after': {
        right: 8,
        bottom: 8,
        width: 10,
        height: 10,
        borderRight: '3px solid #fff',
        borderBottom: '3px solid #fff',
      },
      '.hb-grid .react-grid-item.react-grid-placeholder': {
        background: '#e53935',
        opacity: 0.2,
        borderRadius: 12,
      },
      '.hb-grid .react-grid-item.react-draggable-dragging, .hb-grid .react-grid-item.resizing': {
        zIndex: 10,
        boxShadow: '0 12px 32px rgba(0,0,0,.25)',
      },
    }}
  />
);

function Tile({ banner, cell, device, onEdit }) {
  const status = STATUS[banner.status] || STATUS.live;
  const hiddenNow = banner.status !== 'live';
  return (
    <Box sx={{ position: 'absolute', inset: 0, borderRadius: '12px', overflow: 'hidden', bgcolor: 'grey.200', cursor: 'grab', boxShadow: 1 }}>
      <BannerMedia
        url={banner.mediaUrl}
        thumbUrl={banner.thumbUrl}
        type={banner.mediaType}
        fit={banner.fit?.[device]}
        alt={banner.name}
      />
      {hiddenNow && (
        <Box sx={{ position: 'absolute', inset: 0, bgcolor: 'rgba(255,255,255,.55)', backdropFilter: 'grayscale(1)' }} />
      )}
      <Stack direction="row" alignItems="flex-start" justifyContent="space-between" sx={{ position: 'absolute', top: 6, left: 6, right: 6, gap: 0.5 }}>
        <Stack direction="row" spacing={0.5} flexWrap="wrap" useFlexGap>
          <Chip size="small" label={`${cell.w}×${cell.h}`} sx={{ bgcolor: 'rgba(0,0,0,.6)', color: '#fff', fontWeight: 700 }} />
          {hiddenNow && <Chip size="small" color={status.color} label={status.label} />}
        </Stack>
        <Tooltip title="Düzenle">
          <IconButton
            className="no-drag"
            size="small"
            onClick={() => onEdit(banner)}
            sx={{ bgcolor: '#fff', boxShadow: '0 1px 4px rgba(0,0,0,.35)', '&:hover': { bgcolor: 'grey.100' } }}
          >
            <EditIcon fontSize="small" />
          </IconButton>
        </Tooltip>
      </Stack>
      {banner.name && (
        <Typography
          variant="caption"
          noWrap
          sx={{
            position: 'absolute',
            left: 6,
            bottom: 6,
            maxWidth: 'calc(100% - 48px)',
            px: 0.75,
            py: 0.25,
            borderRadius: 1,
            bgcolor: 'rgba(0,0,0,.6)',
            color: '#fff',
            fontWeight: 600,
          }}
        >
          {banner.name}
        </Typography>
      )}
    </Box>
  );
}

export default function HomeBannersPage() {
  const { data, isLoading, isError, refetch } = useHomeBanners();
  const grid = data?.grid || FALLBACK_GRID;
  const banners = useMemo(() => data?.banners || [], [data]);
  const saveLayout = useSaveHomeBannerLayout();
  const update = useUpdateHomeBanner();

  const [device, setDevice] = useState('desktop');
  const [draft, setDraft] = useState({ desktop: {}, mobile: {} });
  const [dirty, setDirty] = useState({ desktop: false, mobile: false });
  const [dialog, setDialog] = useState(null); // { banner } — null banner = new
  const anyDirty = dirty.desktop || dirty.mobile;

  // Fresh server data becomes the draft, except for a device being edited.
  useEffect(() => {
    if (!data) return;
    setDraft((prev) => {
      const next = { desktop: {}, mobile: {} };
      for (const d of DEVICES) {
        for (const b of data.banners) next[d][b._id] = (dirty[d] && prev[d][b._id]) || b.layout[d];
      }
      return next;
    });
  }, [data]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!anyDirty) return undefined;
    const warn = (e) => {
      e.preventDefault();
      e.returnValue = '';
    };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [anyDirty]);

  // Banners switched off are not on the site, so not on the grid either.
  const onGrid = banners.filter((b) => b.status !== 'off');
  const off = banners.filter((b) => b.status === 'off');

  const wrapRef = useRef(null);
  const [wrapWidth, setWrapWidth] = useState(0);
  useLayoutEffect(() => {
    if (!wrapRef.current) return undefined;
    const ro = new ResizeObserver(([entry]) => setWrapWidth(Math.floor(entry.contentRect.width)));
    ro.observe(wrapRef.current);
    return () => ro.disconnect();
  }, [isLoading]);

  const width = device === 'desktop' ? Math.min(wrapWidth, DESKTOP_MAX_WIDTH) : PHONE_WIDTH;
  const cols = grid[device].cols;
  const { row } = cellSize(width, device, grid);
  const cellOf = (b) => draft[device][b._id] || b.layout[device];

  const layout = onGrid.map((b) => ({
    i: b._id,
    ...cellOf(b),
    minW: 1,
    minH: 1,
    maxW: cols,
    maxH: MAX_ROWS,
  }));

  const onLayoutChange = (next) => {
    setDraft((prev) => {
      const cells = { ...prev[device] };
      for (const { i, x, y, w, h } of next) cells[i] = { x, y, w, h };
      return { ...prev, [device]: cells };
    });
  };
  const touched = () => setDirty((d) => ({ ...d, [device]: true }));

  const save = () => {
    const body = {};
    for (const d of DEVICES) {
      if (dirty[d]) body[d] = onGrid.map((b) => ({ id: b._id, ...(draft[d][b._id] || b.layout[d]) }));
    }
    saveLayout.mutate(body, { onSuccess: () => setDirty({ desktop: false, mobile: false }) });
  };

  const discard = () => {
    const next = { desktop: {}, mobile: {} };
    for (const d of DEVICES) for (const b of banners) next[d][b._id] = b.layout[d];
    setDraft(next);
    setDirty({ desktop: false, mobile: false });
  };

  const rebuildPhone = () => {
    const withDesktop = onGrid.map((b) => ({ ...b, layout: { ...b.layout, desktop: draft.desktop[b._id] || b.layout.desktop } }));
    setDraft((prev) => ({ ...prev, mobile: { ...prev.mobile, ...phoneLayoutFrom(withDesktop, grid) } }));
    setDirty((d) => ({ ...d, mobile: true }));
    setDevice('mobile');
  };

  const changed = (d) => onGrid.some((b) => !sameCell(draft[d][b._id], b.layout[d]));

  return (
    <PageLayout title="Ana Sayfa Bannerları">
      {gridStyles}
      <Stack spacing={2.5}>
        <Alert severity="info" icon={<VisibilityIcon />}>
          Bu bannerlar sitenin ve uygulamanın ana sayfasında, kampanyaların altında görünür. Bannerı sürükleyerek
          taşıyın, sağ alt köşesinden çekerek büyütün veya küçültün. Telefon ve bilgisayar düzeni ayrıdır.
          Yayında hiç banner yoksa ana sayfa eskisi gibi menüyü gösterir.
        </Alert>

        <Stack direction={{ xs: 'column', md: 'row' }} spacing={1.5} alignItems={{ md: 'center' }} justifyContent="space-between">
          <ToggleButtonGroup
            exclusive
            size="small"
            value={device}
            onChange={(_, d) => d && setDevice(d)}
            sx={{ '& .MuiToggleButton-root': { textTransform: 'none', fontWeight: 600, px: 2 } }}
          >
            <ToggleButton value="desktop"><ComputerIcon fontSize="small" sx={{ mr: 1 }} />Bilgisayar{dirty.desktop && changed('desktop') ? ' •' : ''}</ToggleButton>
            <ToggleButton value="mobile"><SmartphoneIcon fontSize="small" sx={{ mr: 1 }} />Telefon{dirty.mobile && changed('mobile') ? ' •' : ''}</ToggleButton>
          </ToggleButtonGroup>
          <Stack direction="row" spacing={1} flexWrap="wrap" useFlexGap>
            {device === 'mobile' && onGrid.length > 0 && (
              <Tooltip title="Telefon düzenini bilgisayardaki sıraya göre baştan dizer">
                <Button variant="outlined" startIcon={<AutoFixHighIcon />} onClick={rebuildPhone}>
                  Bilgisayardan oluştur
                </Button>
              </Tooltip>
            )}
            {anyDirty && (
              <>
                <Button startIcon={<UndoIcon />} onClick={discard} disabled={saveLayout.isPending}>Vazgeç</Button>
                <Button variant="contained" color="success" startIcon={<SaveIcon />} onClick={save} disabled={saveLayout.isPending}>
                  Düzeni kaydet
                </Button>
              </>
            )}
            <Button variant="contained" startIcon={<AddIcon />} onClick={() => setDialog({ banner: null })}>
              Banner ekle
            </Button>
          </Stack>
        </Stack>

        {anyDirty && (
          <Alert severity="warning">Düzende kaydedilmemiş değişiklikler var — sitede görünmeleri için “Düzeni kaydet”e basın.</Alert>
        )}

        {isLoading && <Box sx={{ display: 'grid', placeItems: 'center', py: 8 }}><CircularProgress /></Box>}
        {isError && (
          <Alert severity="error" action={<Button onClick={() => refetch()}>Tekrar dene</Button>}>
            Bannerlar yüklenemedi.
          </Alert>
        )}

        {!isLoading && !isError && (
          <Box ref={wrapRef} sx={{ width: '100%' }}>
            {onGrid.length === 0 ? (
              <Card variant="outlined">
                <CardContent sx={{ textAlign: 'center', py: 6 }}>
                  <Typography variant="h6" gutterBottom>Henüz yayında banner yok</Typography>
                  <Typography color="text.secondary" sx={{ mb: 2 }}>
                    İlk bannerı ekleyin: ana sayfa o andan itibaren menü yerine bannerları gösterir.
                  </Typography>
                  <Button variant="contained" startIcon={<AddIcon />} onClick={() => setDialog({ banner: null })}>
                    Banner ekle
                  </Button>
                </CardContent>
              </Card>
            ) : (
              width > 0 && (
                <Box
                  sx={
                    device === 'mobile'
                      ? { width: PHONE_WIDTH + 32, mx: 'auto', p: 2, pt: 3, pb: 4, borderRadius: '36px', border: '10px solid #1f1f1f', bgcolor: '#f6f6f6' }
                      : { width, mx: 'auto' }
                  }
                >
                  <GridLayout
                    key={device}
                    className="hb-grid"
                    layout={layout}
                    cols={cols}
                    width={width}
                    rowHeight={row}
                    margin={[GAP[device], GAP[device]]}
                    containerPadding={[0, 0]}
                    compactType="vertical"
                    isBounded
                    resizeHandles={['se']}
                    draggableCancel=".no-drag"
                    onLayoutChange={onLayoutChange}
                    onDragStop={touched}
                    onResizeStop={touched}
                  >
                    {onGrid.map((b) => (
                      <div key={b._id}>
                        <Tile banner={b} cell={cellOf(b)} device={device} onEdit={(banner) => setDialog({ banner })} />
                      </div>
                    ))}
                  </GridLayout>
                </Box>
              )
            )}
          </Box>
        )}

        {off.length > 0 && (
          <Stack spacing={1}>
            <Typography variant="subtitle2" color="text.secondary">Kapalı bannerlar (sitede görünmez)</Typography>
            <Stack direction="row" spacing={1.5} flexWrap="wrap" useFlexGap>
              {off.map((b) => (
                <Card key={b._id} variant="outlined" sx={{ width: 200 }}>
                  <Box sx={{ position: 'relative', height: 100, bgcolor: 'grey.200' }}>
                    <BannerMedia url={b.mediaUrl} thumbUrl={b.thumbUrl} type={b.mediaType} fit={b.fit?.desktop} alt={b.name} />
                  </Box>
                  <CardContent sx={{ p: 1.25, '&:last-child': { pb: 1.25 } }}>
                    <Typography variant="body2" noWrap sx={{ mb: 1 }}>{b.name || 'Adsız banner'}</Typography>
                    <Stack direction="row" spacing={1}>
                      <Button size="small" onClick={() => setDialog({ banner: b })}>Düzenle</Button>
                      <Button
                        size="small"
                        variant="outlined"
                        disabled={update.isPending}
                        onClick={() => update.mutate({ id: b._id, data: { isActive: true } })}
                      >
                        Yayına al
                      </Button>
                    </Stack>
                  </CardContent>
                </Card>
              ))}
            </Stack>
          </Stack>
        )}
      </Stack>

      <HomeBannerDialog
        open={Boolean(dialog)}
        banner={dialog?.banner || null}
        grid={grid}
        onClose={() => setDialog(null)}
      />
    </PageLayout>
  );
}
