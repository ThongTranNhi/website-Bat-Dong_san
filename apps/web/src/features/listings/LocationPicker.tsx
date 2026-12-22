'use client';

import 'leaflet/dist/leaflet.css';
import type { Circle, Map as LeafletMap, Marker } from 'leaflet';
import { useEffect, useRef, useState } from 'react';
import { errorMessage, type ListingsApi } from './listings-api';
import type { GeocodeResult, LocationVisibility } from './types';

/** Trung tâm mặc định khi chưa có vị trí: TP. Hồ Chí Minh. */
const DEFAULT_CENTER: [number, number] = [10.7769, 106.7009];
/** Bán kính minh họa vùng gần đúng (khớp độ lệch 150–350 m của API). */
const APPROXIMATE_RADIUS_M = 350;

export interface Pin {
  lat: number;
  lng: number;
}

const round6 = (value: number) => Math.round(value * 1e6) / 1e6;

/**
 * Chọn vị trí bằng 4 cách: tìm địa chỉ (bấm "Tìm"), bấm lên bản đồ, kéo ghim, dùng vị trí hiện tại.
 * Tọa độ chính xác chỉ thành viên và nhân viên thấy; trang công khai hiện theo mức hiển thị đã chọn.
 */
export function LocationPicker({
  api,
  value,
  visibility,
  onChange,
  onVisibilityChange,
  error,
}: {
  api: ListingsApi;
  value: Pin | null;
  visibility: LocationVisibility;
  onChange: (pin: Pin) => void;
  onVisibilityChange: (visibility: LocationVisibility) => void;
  error?: string | null;
}) {
  const container = useRef<HTMLDivElement>(null);
  const map = useRef<LeafletMap | null>(null);
  const marker = useRef<Marker | null>(null);
  const circle = useRef<Circle | null>(null);
  const onChangeRef = useRef(onChange);
  onChangeRef.current = onChange;
  // Vị trí lúc mở form: chỉ dùng để đặt khung nhìn ban đầu (bản đồ khởi tạo một lần).
  const initialValue = useRef(value);
  const [ready, setReady] = useState(false);

  const [query, setQuery] = useState('');
  const [results, setResults] = useState<GeocodeResult[] | null>(null);
  const [searching, setSearching] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  // Leaflet dùng window nên chỉ nạp ở trình duyệt.
  useEffect(() => {
    let cancelled = false;
    void import('leaflet').then((L) => {
      if (cancelled || !container.current || map.current) return;
      const start = initialValue.current;
      const instance = L.map(container.current, { scrollWheelZoom: false }).setView(
        start ? [start.lat, start.lng] : DEFAULT_CENTER,
        start ? 16 : 12,
      );
      L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
        maxZoom: 19,
        attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
      }).addTo(instance);
      instance.on('click', (event) => onChangeRef.current({ lat: round6(event.latlng.lat), lng: round6(event.latlng.lng) }));
      map.current = instance;
      setReady(true);
    });
    return () => {
      cancelled = true;
      map.current?.remove();
      map.current = null;
      marker.current = null;
      circle.current = null;
    };
    // Chỉ khởi tạo một lần; vị trí được đồng bộ ở effect bên dưới.
  }, []);

  // Đồng bộ ghim và vòng gần đúng với giá trị hiện tại.
  useEffect(() => {
    if (!ready || !map.current) return;
    void import('leaflet').then((L) => {
      const instance = map.current;
      if (!instance) return;
      if (!value) {
        marker.current?.remove();
        circle.current?.remove();
        marker.current = null;
        circle.current = null;
        return;
      }
      const position: [number, number] = [value.lat, value.lng];
      if (!marker.current) {
        marker.current = L.marker(position, {
          draggable: true,
          keyboard: true,
          title: 'Kéo để chỉnh vị trí',
          icon: L.divIcon({
            className: '',
            html: '<span class="listing-pin" aria-hidden="true"></span>',
            iconSize: [28, 40],
            iconAnchor: [14, 40],
          }),
        }).addTo(instance);
        marker.current.on('dragend', () => {
          const next = marker.current?.getLatLng();
          if (next) onChangeRef.current({ lat: round6(next.lat), lng: round6(next.lng) });
        });
      } else {
        marker.current.setLatLng(position);
      }
      if (visibility === 'APPROXIMATE') {
        if (!circle.current)
          circle.current = L.circle(position, {
            radius: APPROXIMATE_RADIUS_M,
            color: '#b39264',
            weight: 1,
            fillOpacity: 0.12,
            interactive: false,
          }).addTo(instance);
        else circle.current.setLatLng(position);
      } else {
        circle.current?.remove();
        circle.current = null;
      }
    });
  }, [ready, value, visibility]);

  function moveTo(pin: Pin, zoom = 17) {
    onChange(pin);
    map.current?.setView([pin.lat, pin.lng], zoom);
  }

  async function search(event: React.FormEvent) {
    event.preventDefault();
    if (query.trim().length < 3) {
      setMessage('Nhập ít nhất 3 ký tự để tìm.');
      return;
    }
    setSearching(true);
    setMessage(null);
    try {
      const found = await api.geocode(query.trim());
      setResults(found);
      if (found.length === 0) setMessage('Không tìm thấy địa chỉ. Hãy thử tên đường, phường hoặc bấm trực tiếp lên bản đồ.');
    } catch (caught) {
      setResults(null);
      setMessage(errorMessage(caught));
    } finally {
      setSearching(false);
    }
  }

  function useMyLocation() {
    if (!('geolocation' in navigator)) {
      setMessage('Trình duyệt không hỗ trợ lấy vị trí.');
      return;
    }
    setMessage('Đang lấy vị trí của bạn…');
    navigator.geolocation.getCurrentPosition(
      (position) => {
        setMessage(null);
        moveTo({ lat: round6(position.coords.latitude), lng: round6(position.coords.longitude) });
      },
      () => setMessage('Không lấy được vị trí. Hãy cho phép quyền vị trí hoặc chọn trên bản đồ.'),
      { enableHighAccuracy: true, timeout: 10_000 },
    );
  }

  return (
    <div className="space-y-4">
      {/* Form riêng (không lồng trong form của bước) để phím Enter chỉ chạy tìm kiếm. */}
      <form onSubmit={search} className="flex flex-col gap-2 sm:flex-row" role="search">
        <label htmlFor="map-search" className="sr-only">
          Tìm địa chỉ trên bản đồ
        </label>
        <input
          id="map-search"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Ví dụ: 12 Lê Lợi, Bến Nghé, Quận 1"
          maxLength={200}
          className="block min-h-[48px] w-full rounded-lg border border-slate-300 bg-white px-4 text-base focus:border-[#b39264] focus:outline-none focus:ring-2 focus:ring-[#c5a880]"
        />
        <button
          type="submit"
          disabled={searching}
          className="min-h-[48px] shrink-0 rounded-lg bg-[#0d1927] px-6 text-base font-semibold text-white hover:bg-[#142232] disabled:opacity-60"
        >
          {searching ? 'Đang tìm…' : 'Tìm'}
        </button>
        <button
          type="button"
          onClick={useMyLocation}
          className="min-h-[48px] shrink-0 rounded-lg border border-slate-300 px-4 text-base font-semibold text-[#0f172a] hover:bg-slate-50"
        >
          Vị trí của tôi
        </button>
      </form>

      {results && results.length > 0 ? (
        <p className="text-sm text-slate-600">Chọn một kết quả để đặt ghim, sau đó kéo ghim tới đúng vị trí nhà:</p>
      ) : null}
      {results && results.length > 0 ? (
        <ul className="divide-y divide-slate-100 rounded-lg border border-slate-200" aria-label="Kết quả tìm kiếm">
          {results.map((result) => (
            <li key={`${result.lat},${result.lng}`}>
              <button
                type="button"
                onClick={() => {
                  moveTo({ lat: round6(result.lat), lng: round6(result.lng) });
                  setResults(null);
                }}
                className="block min-h-[44px] w-full px-4 py-2 text-left text-sm text-slate-700 hover:bg-[#faf6f0]"
              >
                {result.label}
              </button>
            </li>
          ))}
        </ul>
      ) : null}
      {message ? (
        <p className="text-sm text-slate-600" role="status">
          {message}
        </p>
      ) : null}

      <div
        ref={container}
        className={`h-[360px] w-full overflow-hidden rounded-xl border ${error ? 'border-red-600' : 'border-slate-200'}`}
        aria-label="Bản đồ chọn vị trí: bấm để đặt ghim, kéo ghim để chỉnh"
        role="application"
      />
      <p className="text-sm text-slate-500">
        {value
          ? `Đã chọn: ${value.lat.toFixed(6)}, ${value.lng.toFixed(6)} — bấm nơi khác hoặc kéo ghim để chỉnh.`
          : 'Bấm lên bản đồ để đặt ghim, hoặc tìm địa chỉ ở trên.'}
      </p>
      {error ? (
        <p className="text-sm text-red-700" role="alert">
          {error}
        </p>
      ) : null}

      <fieldset>
        <legend className="mb-2 text-sm font-semibold text-[#0f172a]">Hiển thị vị trí trên trang công khai</legend>
        <div className="grid gap-3 sm:grid-cols-2">
          {(
            [
              ['APPROXIMATE', 'Gần đúng (khuyến nghị)', 'Ghim lệch khoảng 150–350 m, không lộ số nhà.'],
              ['EXACT', 'Chính xác', 'Ghim đúng vị trí đã chọn.'],
            ] as const
          ).map(([option, label, hint]) => (
            <label
              key={option}
              className={`flex min-h-[44px] cursor-pointer gap-3 rounded-lg border p-4 ${
                visibility === option ? 'border-[#b39264] bg-[#faf6f0]' : 'border-slate-200'
              }`}
            >
              <input
                type="radio"
                name="location-visibility"
                value={option}
                checked={visibility === option}
                onChange={() => onVisibilityChange(option)}
                className="mt-1 h-5 w-5 accent-[#0d1927]"
              />
              <span>
                <span className="block text-base font-semibold text-[#0f172a]">{label}</span>
                <span className="block text-sm text-slate-600">{hint}</span>
              </span>
            </label>
          ))}
        </div>
      </fieldset>
    </div>
  );
}
