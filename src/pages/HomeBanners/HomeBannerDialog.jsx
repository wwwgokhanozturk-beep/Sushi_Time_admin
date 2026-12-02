import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Dialog, DialogTitle, DialogContent, DialogActions, Button, TextField, Stack, Box,
  Typography, LinearProgress, ToggleButtonGroup, ToggleButton, MenuItem, Switch,
  FormControlLabel, Autocomplete, Alert, IconButton,
} from '@mui/material';
import CloudUploadIcon from '@mui/icons-material/CloudUpload';
import LinkIcon from '@mui/icons-material/Link';
import DeleteIcon from '@mui/icons-material/Delete';
import CloseIcon from '@mui/icons-material/Close';
import toast from 'react-hot-toast';
import FitEditor from './FitEditor';
import { homeBannerService } from '@/services/homeBannerService';
import { menuService } from '@/services/menuService';
import { settingsService } from '@/services/settingsService';
import { useMenuItems } from '@/hooks/useMenu';
import { useCreateHomeBanner, useUpdateHomeBanner, useDeleteHomeBanner } from '@/hooks/useHomeBanners';
import {
  DEVICE_LABEL, desktopSizeFor, mobileSizeFor, frameAspect, FALLBACK_GRID,
} from '@/utils/homeBannerGrid';

const MAX_IMAGE_MB = 25;
const MAX_VIDEO_MB = 120;
const CENTER = { x: 50, y: 50, zoom: 1 };

const LINK_KINDS = [
  { kind: 'none', label: 'Hiçbir şey' },
  { kind: 'menu', label: 'Menüyü aç' },
  { kind: 'category', label: 'Bir kategoriyi aç' },
  { kind: 'item', label: 'Bir ürünü aç' },
  { kind: 'url', label: 'Web bağlantısı' },
];

const pretty = (c) => (c || '').replace(/_/g, ' ').replace(/\b\w/g, (m) => m.toUpperCase());

// datetime-local works in the browser's own time — the restaurant's.
const toLocalInput = (iso) => {
  if (!iso) return '';
  const d = new Date(iso);
  const pad = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
};
const fromLocalInput = (v) => (v ? new Date(v).toISOString() : null);

// Pixel size of a photo or video; 0×0 when the browser can't read it (an
// iPhone HEVC clip in Chrome on Windows, for one).
function readSize(url, type) {
  return new Promise((resolve) => {
    const done = (w, h) => resolve({ width: w || 0, height: h || 0 });
    setTimeout(() => done(0, 0), 10000);
    if (type === 'video') {
      const v = document.createElement('video');
      v.preload = 'metadata';
      v.muted = true;
      v.onloadedmetadata = () => done(v.videoWidth, v.videoHeight);
      v.onerror = () => done(0, 0);
      v.src = url;
    } else {
      const img = new Image();
      img.onload = () => done(img.naturalWidth, img.naturalHeight);
      img.onerror = () => done(0, 0);
      img.src = url;
    }
  });
}

// A pasted link has no extension to trust (UploadThing): try it as a photo,
// then as a video.
async function probeLink(url) {
  const asImage = await readSize(url, 'image');
  if (asImage.width) return { type: 'image', ...asImage };
  const asVideo = await readSize(url, 'video');
  if (asVideo.width) return { type: 'video', ...asVideo };
  return null;
}

const emptyForm = () => ({
  name: '',
  mediaUrl: '',
  thumbUrl: '',
  mediaType: 'image',
  mediaWidth: 0,
  mediaHeight: 0,
  fit: { desktop: { ...CENTER }, mobile: { ...CENTER } },
  link: { kind: 'none', value: '' },
  isActive: true,
  validFrom: '',
  validTo: '',
});

const formOf = (b) =>
  b
    ? {
        name: b.name || '',
        mediaUrl: b.mediaUrl,
        thumbUrl: b.thumbUrl || '',
        mediaType: b.mediaType || 'image',
        mediaWidth: b.mediaWidth || 0,
        mediaHeight: b.mediaHeight || 0,
        fit: { desktop: { ...CENTER, ...b.fit?.desktop }, mobile: { ...CENTER, ...b.fit?.mobile } },
        link: { kind: b.link?.kind || 'none', value: b.link?.value || '' },
        isActive: b.isActive !== false,
        validFrom: toLocalInput(b.validFrom),
        validTo: toLocalInput(b.validTo),
      }
    : emptyForm();

/**
 * Add or edit one home page banner: the photo or video, what part of it is
 * seen on a computer and on a phone, where a tap leads, and when it is shown.
 *
 * props: open, banner (null for a new one), grid, onClose
 */
export default function HomeBannerDialog({ open, banner, grid = FALLBACK_GRID, onClose }) {
  const isNew = !banner;
  const [form, setForm] = useState(formOf(banner));
  const [device, setDevice] = useState('mobile');
  const [progress, setProgress] = useState(null); // 0..1 while uploading
  const [linkDraft, setLinkDraft] = useState('');
  const [showLinkField, setShowLinkField] = useState(false);
  const [preview, setPreview] = useState(null); // local copy of a picked file
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [cats, setCats] = useState([]);
  const [catNames, setCatNames] = useState({});
  const fileRef = useRef(null);

  const create = useCreateHomeBanner();
  const update = useUpdateHomeBanner();
  const remove = useDeleteHomeBanner();
  const { data: items = [] } = useMenuItems();

  useEffect(() => {
    if (!open) return;
    setForm(formOf(banner));
    setDevice('mobile');
    setProgress(null);
    setShowLinkField(false);
    setLinkDraft('');
    setConfirmDelete(false);
    setPreview(null);
  }, [open, banner]);

  useEffect(() => () => preview && URL.revokeObjectURL(preview.url), [preview]);

  useEffect(() => {
    if (!open) return;
    Promise.all([menuService.categories(), settingsService.getCategoryNames()])
      .then(([cRes, nRes]) => {
        setCats([...new Set((cRes.data?.data?.categories || []).map((c) => c.toLowerCase()))]);
        setCatNames(nRes.data?.data?.categoryNames || {});
      })
      .catch(() => {});
  }, [open]);

  const set = (patch) => setForm((f) => ({ ...f, ...patch }));
  const uploading = progress !== null;

  // Frame shapes: an existing banner keeps its place in the grid; a new one
  // gets the size the server will give it.
  const sizes = useMemo(() => {
    if (banner) return banner.layout;
    const desktop = desktopSizeFor(form.mediaWidth, form.mediaHeight);
    return { desktop, mobile: mobileSizeFor(desktop, grid.mobile.cols) };
  }, [banner, form.mediaWidth, form.mediaHeight, grid]);

  const media = preview
    ? { url: preview.url, thumbUrl: '', type: preview.type }
    : { url: form.mediaUrl, thumbUrl: form.thumbUrl, type: form.mediaType };

  const pickFile = async (file) => {
    if (!file) return;
    const type = file.type.startsWith('video/') ? 'video' : file.type.startsWith('image/') ? 'image' : null;
    if (!type) return toast.error('Sadece fotoğraf veya video yüklenebilir');
    const limit = type === 'video' ? MAX_VIDEO_MB : MAX_IMAGE_MB;
    if (file.size > limit * 1024 * 1024) {
      return toast.error(`Dosya çok büyük: en fazla ${limit} MB`);
    }
    const local = URL.createObjectURL(file);
    setPreview({ url: local, type });
    const size = await readSize(local, type);
    setProgress(0);
    try {
      const res = type === 'video'
        ? await homeBannerService.uploadVideo(file, setProgress)
        : await homeBannerService.uploadImage(file, setProgress);
      set({
        mediaUrl: res.url,
        thumbUrl: res.thumbUrl || '',
        mediaType: type,
        mediaWidth: size.width,
        mediaHeight: size.height,
        fit: { desktop: { ...CENTER }, mobile: { ...CENTER } },
      });
      if (type === 'image') setPreview(null); // the light copy is there already
    } catch (err) {
      toast.error(err.response?.data?.message || 'Yükleme başarısız, tekrar deneyin');
      setPreview(null);
    } finally {
      setProgress(null);
    }
  };

  const useLink = async () => {
    const url = linkDraft.trim();
    if (!/^https?:\/\/\S+$/i.test(url)) return toast.error('Bağlantı https:// ile başlamalı');
    const found = await probeLink(url);
    if (!found) return toast.error('Bu bağlantıda fotoğraf veya video bulunamadı');
    setPreview(null);
    set({
      mediaUrl: url,
      thumbUrl: '',
      mediaType: found.type,
      mediaWidth: found.width,
      mediaHeight: found.height,
      fit: { desktop: { ...CENTER }, mobile: { ...CENTER } },
    });
    setShowLinkField(false);
  };

  const linkError = (() => {
    const { kind, value } = form.link;
    if (kind === 'category' && !value) return 'Bir kategori seçin';
    if (kind === 'item' && !value) return 'Bir ürün seçin';
    if (kind === 'url' && !/^https?:\/\/\S+$/i.test(value)) return 'Bağlantı https:// ile başlamalı';
    return '';
  })();
  const dateError = form.validFrom && form.validTo && form.validFrom > form.validTo
    ? 'Bitiş, başlangıçtan sonra olmalı'
    : '';
  const busy = create.isPending || update.isPending || remove.isPending;
  const canSave = Boolean(form.mediaUrl) && !uploading && !linkError && !dateError && !busy;

  const submit = async () => {
    const data = {
      name: form.name.trim(),
      fit: form.fit,
      link: form.link,
      isActive: form.isActive,
      validFrom: fromLocalInput(form.validFrom),
      validTo: fromLocalInput(form.validTo),
    };
    if (isNew || form.mediaUrl !== banner.mediaUrl) {
      Object.assign(data, {
        mediaUrl: form.mediaUrl,
        mediaType: form.mediaType,
        mediaWidth: form.mediaWidth,
        mediaHeight: form.mediaHeight,
      });
    }
    try {
      if (isNew) await create.mutateAsync(data);
      else await update.mutateAsync({ id: banner._id, data });
      onClose();
    } catch {
      // the hook has shown the error
    }
  };

  const doDelete = async () => {
    try {
      await remove.mutateAsync(banner._id);
      onClose();
    } catch {
      // the hook has shown the error
    }
  };

  const itemLabel = (it) => it?.name_tr || it?.name || '';
  const pickedItem = form.link.kind === 'item' ? items.find((it) => it._id === form.link.value) || null : null;

  return (
    <Dialog open={open} onClose={busy || uploading ? undefined : onClose} fullWidth maxWidth="md">
      <DialogTitle sx={{ pr: 6 }}>
        {isNew ? 'Yeni banner' : 'Bannerı düzenle'}
        <IconButton onClick={onClose} disabled={busy || uploading} sx={{ position: 'absolute', right: 12, top: 12 }}>
          <CloseIcon />
        </IconButton>
      </DialogTitle>

      <DialogContent dividers>
        <Stack spacing={3}>
          {/* ── Photo or video ─────────────────────────── */}
          <Stack spacing={1.5}>
            <Typography variant="subtitle2">Fotoğraf veya video</Typography>
            <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1}>
              <Button
                variant={form.mediaUrl ? 'outlined' : 'contained'}
                startIcon={<CloudUploadIcon />}
                onClick={() => fileRef.current?.click()}
                disabled={uploading || busy}
              >
                {form.mediaUrl ? 'Başka dosya yükle' : 'Fotoğraf veya video yükle'}
              </Button>
              <Button startIcon={<LinkIcon />} onClick={() => setShowLinkField((v) => !v)} disabled={uploading || busy}>
                Bağlantı yapıştır
              </Button>
              <input
                ref={fileRef}
                type="file"
                accept="image/*,video/*"
                hidden
                onChange={(e) => {
                  pickFile(e.target.files?.[0]);
                  e.target.value = '';
                }}
              />
            </Stack>
            <Typography variant="caption" color="text.secondary">
              Fotoğraf en fazla {MAX_IMAGE_MB} MB, video en fazla {MAX_VIDEO_MB} MB. Sunucu dosyaları hafifletir;
              video sitede birkaç dakika içinde görünür.
            </Typography>
            {showLinkField && (
              <Stack direction="row" spacing={1}>
                <TextField
                  size="small"
                  fullWidth
                  placeholder="https://…"
                  value={linkDraft}
                  onChange={(e) => setLinkDraft(e.target.value)}
                />
                <Button variant="outlined" onClick={useLink}>Kullan</Button>
              </Stack>
            )}
            {uploading && (
              <Box>
                <LinearProgress variant="determinate" value={Math.round(progress * 100)} />
                <Typography variant="caption" color="text.secondary">
                  Yükleniyor… %{Math.round(progress * 100)}
                </Typography>
              </Box>
            )}
          </Stack>

          {/* ── What part is seen, per device ─────────── */}
          {media.url && (
            <Stack spacing={1.5}>
              <Stack direction="row" alignItems="center" justifyContent="space-between" flexWrap="wrap" gap={1}>
                <Typography variant="subtitle2">Görünen kısım</Typography>
                <ToggleButtonGroup
                  size="small"
                  exclusive
                  value={device}
                  onChange={(_, d) => d && setDevice(d)}
                  sx={{ '& .MuiToggleButton-root': { textTransform: 'none', fontWeight: 600 } }}
                >
                  {['mobile', 'desktop'].map((d) => (
                    <ToggleButton key={d} value={d}>
                      {DEVICE_LABEL[d]} · {sizes[d].w}×{sizes[d].h}
                    </ToggleButton>
                  ))}
                </ToggleButtonGroup>
              </Stack>
              <FitEditor
                key={device}
                media={media}
                aspect={frameAspect(sizes[device], device, grid)}
                fit={form.fit[device]}
                onChange={(fit) => set({ fit: { ...form.fit, [device]: fit } })}
                maxWidth={device === 'mobile' ? 360 : 640}
              />
              {isNew && (
                <Typography variant="caption" color="text.secondary">
                  Boyut, dosyanın şekline göre seçildi. Kaydettikten sonra ızgarada köşesinden çekerek değiştirebilirsiniz.
                </Typography>
              )}
            </Stack>
          )}

          {/* ── Name ───────────────────────────────────── */}
          <TextField
            label="Ad (sadece sizin için)"
            size="small"
            value={form.name}
            inputProps={{ maxLength: 80 }}
            onChange={(e) => set({ name: e.target.value })}
            placeholder="ör. Yılbaşı videosu"
          />

          {/* ── Tap ────────────────────────────────────── */}
          <Stack spacing={1.5}>
            <TextField
              select
              size="small"
              label="Tıklanınca"
              value={form.link.kind}
              onChange={(e) => set({ link: { kind: e.target.value, value: '' } })}
            >
              {LINK_KINDS.map((k) => (
                <MenuItem key={k.kind} value={k.kind}>{k.label}</MenuItem>
              ))}
            </TextField>
            {form.link.kind === 'category' && (
              <TextField
                select
                size="small"
                label="Kategori"
                value={form.link.value}
                error={Boolean(linkError)}
                onChange={(e) => set({ link: { kind: 'category', value: e.target.value } })}
              >
                {/* the saved category stays selectable while the list loads */}
                {(form.link.value && !cats.includes(form.link.value) ? [form.link.value, ...cats] : cats).map((c) => (
                  <MenuItem key={c} value={c}>{catNames[c]?.tr || catNames[c]?.en || pretty(c)}</MenuItem>
                ))}
              </TextField>
            )}
            {form.link.kind === 'item' && (
              <Autocomplete
                size="small"
                options={items}
                value={pickedItem}
                getOptionLabel={itemLabel}
                isOptionEqualToValue={(a, b) => a._id === b._id}
                onChange={(_, it) => set({ link: { kind: 'item', value: it?._id || '' } })}
                renderInput={(params) => <TextField {...params} label="Ürün" error={Boolean(linkError)} />}
              />
            )}
            {form.link.kind === 'url' && (
              <TextField
                size="small"
                label="Bağlantı"
                placeholder="https://instagram.com/…"
                value={form.link.value}
                error={Boolean(form.link.value) && Boolean(linkError)}
                helperText={form.link.value && linkError ? linkError : ' '}
                onChange={(e) => set({ link: { kind: 'url', value: e.target.value } })}
              />
            )}
          </Stack>

          {/* ── When ───────────────────────────────────── */}
          <Stack spacing={1.5}>
            <FormControlLabel
              control={<Switch checked={form.isActive} onChange={(e) => set({ isActive: e.target.checked })} />}
              label={form.isActive ? 'Yayında' : 'Kapalı (sitede görünmez)'}
            />
            <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2}>
              <TextField
                type="datetime-local"
                size="small"
                label="Başlangıç (isteğe bağlı)"
                InputLabelProps={{ shrink: true }}
                value={form.validFrom}
                onChange={(e) => set({ validFrom: e.target.value })}
                fullWidth
              />
              <TextField
                type="datetime-local"
                size="small"
                label="Bitiş (isteğe bağlı)"
                InputLabelProps={{ shrink: true }}
                value={form.validTo}
                error={Boolean(dateError)}
                helperText={dateError || ' '}
                onChange={(e) => set({ validTo: e.target.value })}
                fullWidth
              />
            </Stack>
          </Stack>

          {banner?.status === 'processing' && (
            <Alert severity="info">Video sunucuda hazırlanıyor — hazır olunca sitede kendiliğinden görünür.</Alert>
          )}
          {banner?.mediaState === 'failed' && (
            <Alert severity="warning">Bu video sunucuda işlenemedi. Başka bir dosya yüklemeyi deneyin.</Alert>
          )}
        </Stack>
      </DialogContent>

      <DialogActions sx={{ px: 3, py: 2, justifyContent: 'space-between' }}>
        <Box>
          {!isNew && !confirmDelete && (
            <Button color="error" startIcon={<DeleteIcon />} onClick={() => setConfirmDelete(true)} disabled={busy}>
              Sil
            </Button>
          )}
          {!isNew && confirmDelete && (
            <Stack direction="row" spacing={1} alignItems="center">
              <Typography variant="body2">Bu banner silinsin mi?</Typography>
              <Button color="error" variant="contained" size="small" onClick={doDelete} disabled={busy}>Evet, sil</Button>
              <Button size="small" onClick={() => setConfirmDelete(false)}>Hayır</Button>
            </Stack>
          )}
        </Box>
        <Stack direction="row" spacing={1}>
          <Button onClick={onClose} disabled={busy || uploading}>İptal</Button>
          <Button variant="contained" onClick={submit} disabled={!canSave}>
            {isNew ? 'Ekle' : 'Kaydet'}
          </Button>
        </Stack>
      </DialogActions>
    </Dialog>
  );
}
