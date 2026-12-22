'use client';

import { useMemo } from 'react';
import { API_BASE, ApiError, apiRequest, toApiError } from '../auth/api';
import { useSession } from '../auth/session-context';
import type {
  Category,
  GeocodeResult,
  ListingPatch,
  LocationOption,
  MediaView,
  MemberListingDetail,
  MemberListingStatus,
  MemberListingSummary,
  Page,
  TransactionType,
} from './types';

/** Danh mục và địa giới là dữ liệu công khai (không cần đăng nhập). */
export const catalogApi = {
  categories: () => apiRequest<{ categories: Category[] }>('/categories').then((data) => data.categories),
  locations: (parentId?: string) =>
    apiRequest<{ locations: LocationOption[] }>(parentId ? `/locations?parentId=${parentId}` : '/locations').then(
      (data) => data.locations,
    ),
};

/** Tải một ảnh bằng XMLHttpRequest để báo tiến độ. */
function uploadWithProgress(
  path: string,
  token: string,
  file: File,
  onProgress: (percent: number) => void,
): Promise<MediaView> {
  return new Promise((resolve, reject) => {
    const request = new XMLHttpRequest();
    request.open('POST', `${API_BASE}${path}`);
    request.setRequestHeader('authorization', `Bearer ${token}`);
    request.upload.onprogress = (event) => {
      if (event.lengthComputable) onProgress(Math.round((event.loaded / event.total) * 100));
    };
    request.onerror = () => reject(new ApiError(0, 'NETWORK', 'Không kết nối được máy chủ. Kiểm tra mạng và thử lại.'));
    request.onload = async () => {
      const response = new Response(request.responseText || null, {
        status: request.status,
        headers: { 'content-type': request.getResponseHeader('content-type') ?? 'application/json' },
      });
      if (response.ok) resolve((await response.json()) as MediaView);
      else reject(await toApiError(response));
    };
    const form = new FormData();
    form.append('file', file);
    request.send(form);
  });
}

/** API tin đăng của thành viên đang đăng nhập. */
export function useListingsApi() {
  const { authorized, withAccessToken } = useSession();
  return useMemo(
    () => ({
      list: (status: MemberListingStatus | undefined, page: number) =>
        authorized<Page<MemberListingSummary>>(
          `/me/listings?page=${page}&pageSize=10${status ? `&status=${status}` : ''}`,
        ),
      /** Số tin ở một trạng thái (undefined = tất cả): đọc totalItems của trang đầu, 1 phần tử. */
      count: async (status: MemberListingStatus | undefined) =>
        (await authorized<Page<MemberListingSummary>>(`/me/listings?page=1&pageSize=1${status ? `&status=${status}` : ''}`)).totalItems,
      get: (id: string) => authorized<MemberListingDetail>(`/me/listings/${id}`),
      create: (body: ListingPatch & { transactionType: TransactionType; categoryId: string; locationId: string }) =>
        authorized<MemberListingDetail>('/me/listings', { method: 'POST', body }),
      update: (id: string, body: ListingPatch) =>
        authorized<MemberListingDetail>(`/me/listings/${id}`, { method: 'PATCH', body }),
      action: (id: string, action: 'submit' | 'archive' | 'hide' | 'unhide' | 'renew') =>
        authorized<MemberListingDetail>(`/me/listings/${id}/${action}`, { method: 'POST' }),
      upload: (id: string, file: File, onProgress: (percent: number) => void) =>
        withAccessToken((token) => uploadWithProgress(`/me/listings/${id}/media`, token, file, onProgress)),
      removeMedia: (id: string, mediaId: string) =>
        authorized<void>(`/me/listings/${id}/media/${mediaId}`, { method: 'DELETE' }),
      geocode: (query: string) => authorized<GeocodeResult[]>(`/geocoding/search?q=${encodeURIComponent(query)}`),
      reverseGeocode: (lat: number, lng: number) =>
        authorized<{ result: GeocodeResult | null }>(`/geocoding/reverse?lat=${lat}&lng=${lng}`).then(
          (data) => data.result,
        ),
    }),
    [authorized, withAccessToken],
  );
}

export type ListingsApi = ReturnType<typeof useListingsApi>;

export function errorMessage(caught: unknown): string {
  return caught instanceof ApiError ? caught.message : 'Đã có lỗi xảy ra. Vui lòng thử lại.';
}
