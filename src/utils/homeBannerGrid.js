// The home page banner grid as the site and the app draw it (backend:
// utils/homeBannerLayout). The API sends `grid` ({ cols, cellRatio } per
// device); FALLBACK_GRID only covers the first render.
export const FALLBACK_GRID = {
  desktop: { cols: 4, cellRatio: 1 },
  mobile: { cols: 2, cellRatio: 1 },
};
export const DEVICES = ['desktop', 'mobile'];
export const MAX_ROWS = 4;

// Gap between banners, px — the same on the site.
export const GAP = { desktop: 16, mobile: 10 };
// The site's banner area is at most this wide on a computer…
export const DESKTOP_MAX_WIDTH = 1280;
// …and on a typical phone (390 px screen minus the 16 px side gutters).
export const PHONE_WIDTH = 358;

export const DEVICE_LABEL = { desktop: 'Bilgisayar', mobile: 'Telefon' };

export const STATUS = {
  live: { label: 'Yayında', color: 'success' },
  off: { label: 'Kapalı', color: 'default' },
  scheduled: { label: 'Planlandı', color: 'info' },
  expired: { label: 'Süresi doldu', color: 'warning' },
  processing: { label: 'Video hazırlanıyor', color: 'secondary' },
};

const clamp = (n, lo, hi) => Math.min(hi, Math.max(lo, n));

// Same rules as the server uses for a new banner.
export function desktopSizeFor(mediaWidth, mediaHeight) {
  const ratio = mediaWidth > 0 && mediaHeight > 0 ? mediaWidth / mediaHeight : 2;
  if (ratio >= 3) return { w: 4, h: 1 };
  if (ratio >= 1.5) return { w: 2, h: 1 };
  if (ratio > 0.8) return { w: 2, h: 2 };
  return { w: 1, h: 2 };
}

export function mobileSizeFor({ w, h }, cols = 2) {
  const mw = w >= 2 ? cols : 1;
  return { w: mw, h: clamp(Math.round((h * mw) / w), 1, MAX_ROWS) };
}

// Width of one column and the height of one row for a grid this wide.
export function cellSize(width, device, grid = FALLBACK_GRID) {
  const { cols, cellRatio } = grid[device];
  const col = (width - GAP[device] * (cols - 1)) / cols;
  return { col, row: col * cellRatio };
}

// Shape (width / height) of a w×h banner on the given device, gaps included.
export function frameAspect({ w, h }, device, grid = FALLBACK_GRID) {
  const width = device === 'desktop' ? DESKTOP_MAX_WIDTH : PHONE_WIDTH;
  const { col, row } = cellSize(width, device, grid);
  const gap = GAP[device];
  return (w * col + (w - 1) * gap) / (h * row + (h - 1) * gap);
}

// Phone layout made again from the computer one: banners in the computer
// order, each at its phone size, every one in the first place it fits — so
// two narrow banners end up side by side.
export function phoneLayoutFrom(banners, grid = FALLBACK_GRID) {
  const cols = grid.mobile.cols;
  const ordered = [...banners].sort(
    (a, b) => a.layout.desktop.y - b.layout.desktop.y || a.layout.desktop.x - b.layout.desktop.x,
  );
  const taken = []; // taken[row][col]
  const free = (x, y, w, h) => {
    for (let r = y; r < y + h; r += 1) for (let c = x; c < x + w; c += 1) if (taken[r]?.[c]) return false;
    return true;
  };
  const out = {};
  for (const b of ordered) {
    const { w, h } = mobileSizeFor(b.layout.desktop, cols);
    let placed = null;
    for (let y = 0; !placed; y += 1) {
      for (let x = 0; x + w <= cols; x += 1) {
        if (free(x, y, w, h)) {
          placed = { x, y, w, h };
          break;
        }
      }
    }
    for (let r = placed.y; r < placed.y + h; r += 1) {
      taken[r] = taken[r] || [];
      for (let c = placed.x; c < placed.x + w; c += 1) taken[r][c] = true;
    }
    out[b._id] = placed;
  }
  return out;
}

// CSS that shows the chosen part of a photo or video in any frame: "cover",
// then the focus point (as object-position) and the zoom around it. The site
// draws banners with the same rule.
export function coverStyle(fit) {
  const x = fit?.x ?? 50;
  const y = fit?.y ?? 50;
  const zoom = fit?.zoom ?? 1;
  return {
    position: 'absolute',
    inset: 0,
    width: '100%',
    height: '100%',
    objectFit: 'cover',
    objectPosition: `${x}% ${y}%`,
    transform: zoom !== 1 ? `scale(${zoom})` : undefined,
    transformOrigin: `${x}% ${y}%`,
    pointerEvents: 'none',
    userSelect: 'none',
  };
}
