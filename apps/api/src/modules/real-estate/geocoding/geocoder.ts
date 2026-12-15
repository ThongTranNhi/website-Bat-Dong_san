import { RealEstateError } from '../shared/real-estate-error.js';

export interface GeocodeResult {
  label: string;
  lat: number;
  lng: number;
}

/** Tìm tọa độ từ địa chỉ và ngược lại. Chỉ gọi từ server (proxy), không lộ dịch vụ bên thứ ba cho client. */
export abstract class Geocoder {
  abstract search(query: string): Promise<GeocodeResult[]>;
  abstract reverse(lat: number, lng: number): Promise<GeocodeResult | null>;
}

/** GEOCODING_PROVIDER=none: tắt tìm địa chỉ; thành viên vẫn chọn vị trí bằng cách bấm/kéo ghim. */
export class UnavailableGeocoder extends Geocoder {
  async search(): Promise<GeocodeResult[]> {
    throw new RealEstateError('GEOCODING_UNAVAILABLE');
  }

  async reverse(): Promise<GeocodeResult | null> {
    throw new RealEstateError('GEOCODING_UNAVAILABLE');
  }
}
