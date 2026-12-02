import React, { useState, useEffect } from 'react';
import { Box, Typography } from '@mui/material';
import { coverStyle } from '@/utils/homeBannerGrid';

/**
 * A home page banner's photo or video filling its frame the way the site
 * shows it. The parent gives the frame its size (position: relative).
 *
 * props: url, thumbUrl, type ('image' | 'video'), fit ({ x, y, zoom }), alt
 */
export default function BannerMedia({ url, thumbUrl, type, fit, alt = '' }) {
  const [broken, setBroken] = useState(false);
  useEffect(() => setBroken(false), [url]);

  if (!url) return null;
  if (broken) {
    return (
      <Box sx={{ position: 'absolute', inset: 0, display: 'grid', placeItems: 'center', bgcolor: 'grey.300', p: 1 }}>
        <Typography variant="caption" color="text.secondary" align="center">
          {type === 'video' ? 'Bu tarayıcı videoyu oynatamıyor — sitede hazır kopyası oynar' : 'Fotoğraf açılmadı'}
        </Typography>
      </Box>
    );
  }
  if (type === 'video') {
    return (
      <video
        key={url}
        src={url}
        poster={thumbUrl || undefined}
        muted
        loop
        autoPlay
        playsInline
        onError={() => setBroken(true)}
        style={coverStyle(fit)}
      />
    );
  }
  return (
    <img src={thumbUrl || url} alt={alt} draggable={false} onError={() => setBroken(true)} style={coverStyle(fit)} />
  );
}
