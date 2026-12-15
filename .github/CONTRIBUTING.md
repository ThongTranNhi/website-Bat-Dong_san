# Contributing

Repository này là mã nguồn độc quyền (xem [`LICENSE`](../LICENSE)). Chỉ người được chủ dự án cho phép mới đóng góp. Mọi đóng góp được đưa vào repository đều thuộc phạm vi bản quyền của dự án, trừ khi có thỏa thuận khác bằng văn bản.

## Nguyên tắc chung

1. Mọi đóng góp phải tuân thủ các quy tắc làm việc với AI trong `AGENTS.md` (tài liệu nội bộ, chỉ có trên máy của thành viên dự án).
2. Giữ đúng ranh giới module (Modular Monolith) và hợp đồng API trong `packages/contracts`.
3. Phải vượt qua các bước kiểm tra lint, typecheck và test trước khi tạo Pull Request.
4. Không thay đổi nghiệp vụ đã thống nhất (Phương án B) khi chưa có xác nhận của chủ dự án. Đặc biệt: không công khai số điện thoại, email, Zalo, QR code hay giấy tờ của chủ nhà.
5. Backend là nơi kiểm soát quyền hạn, trạng thái và dữ liệu riêng tư; ẩn nút trên giao diện không phải là biện pháp bảo mật.

## Quy trình

```text
Nhánh mới từ main → code + test → kiểm tra local → commit → push → Pull Request → review → merge
```

### Nhánh

Tạo từ `main`, đặt tên theo loại thay đổi:

| Tiền tố | Dùng cho |
|---|---|
| `feature/` | Tính năng mới |
| `fix/` | Sửa lỗi |
| `hotfix/` | Sửa lỗi khẩn trên production |
| `refactor/` | Tái cấu trúc, không đổi hành vi |
| `docs/` | Tài liệu |
| `test/` | Bổ sung test |
| `chore/` | Cấu hình, công cụ, cấu trúc repository |

Khi nhiều người hoặc nhiều AI agent làm song song: mỗi người / agent một Git Worktree và một nhánh riêng.

```bash
git worktree add ../<tên-thư-mục> -b feature/<tên-ngắn>
```

### Kiểm tra trước khi commit

Chạy trong `apps/api`:

```bash
pnpm run lint
pnpm run typecheck
pnpm test
pnpm run build      # khi thay đổi ảnh hưởng tới build
```

Ngoài ra:

```bash
git status --short          # chỉ commit thay đổi của mình
git diff --check            # không có lỗi khoảng trắng
```

Rà phần đã stage để chắc chắn không có API key, token, mật khẩu, chuỗi kết nối database hay dữ liệu cá nhân. Không commit `.env`, `apps/api/certs/`.

Khi đổi `schema.prisma`, controller hoặc thư mục module, chạy lại `node tools/architecture-docs.mjs` từ thư mục gốc để cập nhật sơ đồ. Lệnh này báo lỗi nếu sơ đồ không còn khớp code.

### Commit

Theo [Conventional Commits](https://www.conventionalcommits.org/):

```text
type(scope): mô tả ngắn

type: feat | fix | refactor | docs | style | test | chore | perf | build | ci
scope: api | web | admin | repo | architecture | …
```

- Mỗi commit một thay đổi có nghĩa; không trộn thay đổi không liên quan.
- Stage từng file cụ thể, tránh `git add -A` hoặc `git add .`.

### Pull Request

Nội dung PR gồm: Summary · Changes · Motivation · Testing · Screenshots (nếu đổi giao diện) · Risks · Breaking changes · Deployment notes (migration, biến môi trường, thứ tự deploy).

Trước khi merge:
- Review được duyệt bởi người trong [`CODEOWNERS`](CODEOWNERS).
- Không có conflict, không có secret, không có thay đổi ngoài phạm vi chưa được xem.
- CI xanh (khi đã thiết lập CI).

### Database

- Không sửa migration đã áp dụng; thay đổi schema bằng migration mới.
- Migration chạy trước khi bật API mới.
- Mỗi lần migrate hoặc seed trên database production cần chủ dự án duyệt.

## Điều cấm

- `git push --force`, `--force-with-lease`, `--mirror`.
- Push thẳng vào `main`.
- Tắt rule, bỏ qua test hoặc dùng `--no-verify` để qua kiểm tra.
- Viết lại lịch sử Git của nhánh dùng chung.
