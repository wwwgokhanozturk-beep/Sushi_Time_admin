import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import toast from 'react-hot-toast';
import { homeBannerService } from '@/services/homeBannerService';

const KEY = ['home-banners'];

// { grid, banners }. While a fresh video is being converted on the server,
// asks again every 15 s, so its "Video hazırlanıyor" turns into "Yayında".
export function useHomeBanners() {
  return useQuery({
    queryKey: KEY,
    queryFn: () => homeBannerService.getAll().then((r) => r.data.data),
    refetchInterval: (query) =>
      query.state.data?.banners?.some((b) => b.status === 'processing') ? 15000 : false,
  });
}

const failed = (fallback) => (err) => toast.error(err.response?.data?.message || fallback);

export function useCreateHomeBanner() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (data) => homeBannerService.create(data).then((r) => r.data.data.banner),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: KEY });
      toast.success('Banner eklendi');
    },
    onError: failed('Banner eklenemedi'),
  });
}

export function useUpdateHomeBanner() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, data }) => homeBannerService.update(id, data).then((r) => r.data.data.banner),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: KEY });
      toast.success('Banner güncellendi');
    },
    onError: failed('Banner güncellenemedi'),
  });
}

export function useSaveHomeBannerLayout() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (layouts) => homeBannerService.saveLayout(layouts).then((r) => r.data.data),
    onSuccess: (data) => {
      qc.setQueryData(KEY, data);
      toast.success('Düzen kaydedildi');
    },
    onError: failed('Düzen kaydedilemedi'),
  });
}

export function useDeleteHomeBanner() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id) => homeBannerService.remove(id),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: KEY });
      toast.success('Banner silindi');
    },
    onError: failed('Banner silinemedi'),
  });
}
