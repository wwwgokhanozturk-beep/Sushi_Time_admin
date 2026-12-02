import api from './api';

// Home page banners (backend: /api/home-banners).
//
// Videos go up in pieces: the proxy in front of the API cuts a request off
// after 60 s, and a 100 MB clip on the restaurant's line takes longer than
// that. Photos go in one request and come back as light WebP copies.
const PIECE_TIMEOUT_MS = 60000;
const RETRIES = 3;

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

// A dropped connection or a busy server is worth another try; a refused file
// (wrong type, too big) is not.
async function withRetry(send) {
  let lastError;
  for (let attempt = 0; attempt <= RETRIES; attempt += 1) {
    try {
      return await send();
    } catch (err) {
      lastError = err;
      const status = err.response?.status;
      if (status && status < 500 && status !== 409 && status !== 429) throw err;
      if (attempt < RETRIES) await sleep(1000 * 2 ** attempt);
    }
  }
  throw lastError;
}

export const homeBannerService = {
  getAll: () => api.get('/home-banners/all'),
  create: (data) => api.post('/home-banners', data),
  update: (id, data) => api.put(`/home-banners/${id}`, data),
  saveLayout: (layouts) => api.put('/home-banners/layout', layouts),
  remove: (id) => api.delete(`/home-banners/${id}`),

  // → { url, thumbUrl }
  uploadImage: async (file, onProgress) => {
    const fd = new FormData();
    fd.append('image', file);
    const res = await api.post('/upload/image', fd, {
      headers: { 'Content-Type': 'multipart/form-data' },
      timeout: 120000,
      onUploadProgress: (e) => e.total && onProgress?.(e.loaded / e.total),
    });
    return res.data.data;
  },

  // → { url } of the stored original; the server makes the light copy.
  uploadVideo: async (file, onProgress) => {
    const started = await api.post('/upload/video/start', { size: file.size, type: file.type });
    const { uploadId, chunkBytes } = started.data.data;
    let sent = 0;
    for (let index = 0; sent < file.size; index += 1) {
      const piece = file.slice(sent, sent + chunkBytes);
      await withRetry(() =>
        api.put(`/upload/video/${uploadId}/${index}`, piece, {
          headers: { 'Content-Type': 'application/octet-stream' },
          timeout: PIECE_TIMEOUT_MS,
          onUploadProgress: (e) => onProgress?.((sent + (e.loaded || 0)) / file.size),
        }),
      );
      sent += piece.size;
      onProgress?.(sent / file.size);
    }
    // `{}`, not null: the API's JSON parser refuses a bare "null" body.
    const done = await withRetry(() =>
      api.post(`/upload/video/${uploadId}/finish`, {}, { timeout: 180000 }),
    );
    return done.data.data;
  },
};
