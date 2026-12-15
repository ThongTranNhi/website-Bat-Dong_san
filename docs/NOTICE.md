# Notice: thư viện và tài nguyên bên thứ ba

Repository này dùng các thư viện và tài nguyên của bên thứ ba. Chúng **không** thuộc phạm vi giấy phép độc quyền của dự án và vẫn theo giấy phép, điều khoản riêng của từng bên.

Danh sách được lập từ `package.json` của từng ứng dụng và từ các liên kết ngoài trong `dist/`. Phiên bản chính xác của toàn bộ cây phụ thuộc nằm trong `pnpm-lock.yaml`. Giấy phép đầy đủ của từng gói được kèm trong gói đó sau khi cài (`node_modules/<gói>/LICENSE`).

## Thư viện npm (trực tiếp)

| Gói | Dùng ở | Giấy phép công bố |
|---|---|---|
| `@nestjs/*` (common, core, platform-express, jwt, swagger, throttler, cli, schematics, testing) | apps/api | MIT |
| `@prisma/client`, `@prisma/adapter-pg`, `prisma` | apps/api | Apache-2.0 |
| `@node-rs/argon2` | apps/api | MIT |
| `zod` | apps/api | MIT |
| `rxjs` | apps/api | Apache-2.0 |
| `reflect-metadata` | apps/api | Apache-2.0 |
| `vitest`, `@vitest/coverage-v8`, `vite` | apps/api, apps/admin | MIT |
| `oxlint`, `oxlint-tsgolint` | apps/api | MIT |
| `prettier` | apps/api | MIT |
| `typescript` | toàn repo | Apache-2.0 |
| `source-map-support` | apps/api | MIT |
| `turbo` | gốc | MIT |
| `next` | apps/web | MIT |
| `react`, `react-dom` | apps/web, apps/admin | MIT |
| `react-router-dom` | apps/admin | MIT |
| `tailwindcss`, `postcss`, `autoprefixer` | apps/web | MIT |
| `@vitejs/plugin-react` | apps/admin | MIT |
| `@types/*` | toàn repo | MIT |

Cột "Giấy phép công bố" ghi theo giấy phép mà gói khai báo tại thời điểm lập danh sách. Trước khi phát hành thương mại, cần chạy công cụ kiểm tra giấy phép trên toàn bộ cây phụ thuộc (gồm phụ thuộc gián tiếp).

## Tài nguyên website tải từ CDN

| Tài nguyên | Nguồn | Giấy phép / điều khoản |
|---|---|---|
| Leaflet 1.9.4 | unpkg.com | BSD-2-Clause |
| Leaflet.markercluster 1.5.3 | unpkg.com | MIT |
| Font Manrope, Playfair Display, Roboto | Google Fonts | SIL Open Font License 1.1 (Manrope, Playfair Display); Roboto: theo giấy phép ghi trên Google Fonts (Apache-2.0 với bản cũ, SIL OFL 1.1 với bản mới) |
| Ảnh minh họa | images.unsplash.com | Unsplash License |
| Lớp bản đồ nền | mt1.google.com (Google Maps tiles) | Điều khoản dịch vụ Google Maps Platform |
| Liên kết bản đồ | maps.google.com | Điều khoản dịch vụ Google |

## Hạ tầng

| Thành phần | Nguồn | Giấy phép |
|---|---|---|
| Node.js (ảnh `node:20-alpine`) | Docker Hub | MIT (Node.js) |
| Nginx (ảnh `nginx:alpine`) | Docker Hub | BSD-2-Clause |
| PostgreSQL 16 (ảnh `postgres:16-alpine`) | Docker Hub | PostgreSQL License |
| Redis 7 (ảnh `redis:7-alpine`) | Docker Hub | BSD-3-Clause (Redis 7.0–7.2); kiểm tra lại nếu dùng phiên bản mới hơn |
| Supabase (PostgreSQL được quản lý) | supabase.com | Điều khoản dịch vụ Supabase |

## Tài nguyên cần xác minh nguồn

Các mục dưới đây có trong website nhưng chưa xác minh được quyền sử dụng. Cần xử lý trước khi đưa website vào sử dụng thương mại.

| Mục | Vị trí | Vấn đề |
|---|---|---|
| Ảnh tin tức lấy từ `cdn.24h.com.vn`, `icdn.24h.com.vn` | `dist/news-data.js`, `dist/news.html` | Ảnh báo chí có bản quyền của bên thứ ba; cần thay bằng ảnh có giấy phép hoặc xin phép |
| Ảnh từ `images.squarespace-cdn.com`, `img.zumpercdn.com` | `dist/district-data.js` | Chưa rõ giấy phép |
| Lớp bản đồ gọi trực tiếp `mt1.google.com` | `dist/category.html` | Gọi thẳng máy chủ tile của Google không qua Maps API có thể vi phạm điều khoản Google Maps Platform; cân nhắc dùng API chính thức hoặc nhà cung cấp tile khác |
| Ảnh trong `dist/assets/` và `apps/web/public/assets/` (ảnh chuyên viên, căn hộ, đất, văn phòng, banner) | `dist/assets/`, `apps/web/public/assets/` | Chưa ghi nhận nguồn; ảnh chân dung "chuyên viên" cần có quyền sử dụng hình ảnh của người trong ảnh |
| Logo các hiệp hội / mạng xã hội được liên kết (ibanet.org, facebook.com, linkedin.com, youtube.com, zalo.me) | `dist/index.html` | Nhãn hiệu thuộc chủ sở hữu tương ứng; chỉ dùng để liên kết |

Thương hiệu "Asteria Property" trên website là thương hiệu mô phỏng của dự án.
