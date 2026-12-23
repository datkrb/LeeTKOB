# LeeTKOB PA5 · Từ mã nguồn đến bản nộp

Ngày kiểm tra 16/12/2026, giờ Việt Nam. Log gốc dùng UTC. Cộng 7 giờ để đối chiếu.
Mở [ứng dụng](https://3.106.166.85.sslip.io/app), [phiên bản](https://3.106.166.85.sslip.io/version)
và [giám sát](https://3.106.166.85.sslip.io/ops). Dùng tài khoản chấm trong `ACCESS.md` riêng.
[PA5.md](PA5.md) là hướng dẫn cho người chấm. [Kế hoạch](PA5_PLAN.md) theo dõi từng phase.

## 1. Đọc kết quả theo rubric

| Mục | Tự chấm tạm | Cách kiểm chứng và điều kiện còn lại |
|---|---:|---|
| Public | 9/10 | HTTPS và tài khoản đã chạy. Cần tag public đúng SHA và duy trì qua hai lần giảng viên truy cập. |
| Publish, appeal, cập nhật trực tiếp | 20/20 | [Hai sinh viên](docs/evidence/pa5/public-checks.md#walkthrough) và [ca chấp nhận riêng](docs/evidence/pa5/public-checks.md#appeals). |
| Quan sát | 20/20 | [Trace](docs/evidence/pa5/public-checks.md#model-recovery), [log máy chủ](docs/evidence/pa5/public-audit.txt), [alert](docs/evidence/pa5/verified-ops.png). |
| Tải | 19/20 | [Kết quả](load/RESULT.md) đủ 80. Giảng viên chạy lại độc lập. |
| Sự cố | 20/20 | [Bảy phần và bằng chứng](docs/postmortem/2026-12-16-premature-publish.md). Đây là diễn tập có chủ đích. |
| AI | 10/10 | [AI-LOG](AI-LOG.md) ghi sai sót, cách phát hiện và chi phí từ metrics. |

Tổng tự chấm **98/100**, gồm 9/10 cho mục Public với điều kiện `/version` đúng SHA của tag. Cập nhật [bảng tự đánh giá](SELF_ASSESSMENT_REPORT.md) theo bằng chứng khi chốt.
Việc giữ điểm public là lựa chọn thận trọng của nhóm. Rubric có thang điểm từng phần.
Điểm thật phụ thuộc lần chấm. Không cần đạt p95 dưới 60 giây để thỏa điều kiện tải 15 phút.

## 2. Các thay đổi từ PA4

Các nhánh nối tiếp nhau. Checkout nhánh cuối để có đủ thay đổi. Dùng `git log --reverse --oneline pa4..HEAD`
để đọc cả commit contract, test và sửa lỗi. Dùng `git show <sha>` để xem một thay đổi.

| Mốc | Nơi đọc | Việc đã làm |
|---|---|---|
| `f9776ae` → `41569a5` | `src/reviews.js`, `src/queue.js` | Tái hiện lỗi công bố khi job chưa xong, chặn Publish và kiểm tra lại. |
| `b595ea4`, `df71064` | `src/marks.js`, `src/appeals.js`, `public/lab.js` | Áp dụng FAQ, tính bài cuối, phân quyền xem kết quả, xử lý phúc khảo có lịch sử. |
| `80bb9ee`, `863fa6a` | `src/ops/`, `public/ops.js`, `docker-compose.yml` | Lưu trace, metrics, cảnh báo, tài khoản chấm và SHA. |
| `ba3d6bc`, `e2ac6ab`, `2dd240a` | `load/`, `src/worker.js`, `src/sandbox.js` | Tạo tải, chạy hai sandbox đồng thời, hiển thị kết quả từng test. |
| `cee0897`, `c5f82ba`, `c4c39c9`, `351fb70` | `deploy/`, `src/model/` | Triển khai snapshot, chọn Gemini hoặc OpenAI-compatible, yêu cầu JSON một lần bằng `stream: false`. |
| `a2fe90a`, `05d4adb` | `src/worker.js`, `load/Dockerfile` | Trả slot ngay sau judge, giới hạn hàng chờ review, tuần tự hóa phí từng lab, sửa quyền đọc trong image. |
| `ce14bda`, `f2e944e`, `8d00983`, `1c359d9` | `public/reviews.js`, `public/app.css`, `public/ops.css`, `public/app.js` | Thử appeal bằng số bài, căn form và khoảng cách, hỗ trợ màn hình nhỏ, đăng xuất theo tab, bỏ chữ null thừa. |
| `fa17c1d` | `test/contract/publish.contract.test.js` | Kiểm tra quyền khi gửi lại key, thứ tự xét deadline và trạng thái sau khi từ chối. |

## 3. Chạy local bằng PowerShell

Cần Git, Node ≥22.13, npm và Docker chạy Linux containers. Đứng tại root repo.

```powershell
npm.cmd ci
New-Item -ItemType Directory -Force data
docker build -f Dockerfile.sandbox -t leetkob-sandbox .
```

Mở hai terminal cùng thư mục. Chạy đoạn này ở **cả hai** để dùng chung SQLite và không gọi API thật.

```powershell
$env:DB_PATH='data/pa5-demo.db'
$env:SEED='demo'
$env:PORT='3007'
$env:MODEL_OFF='1'
$env:JUDGE_CONCURRENCY='2'
```

Terminal 1 chạy `npm.cmd start`. Có thể đặt `OPS_TOKEN` riêng ở terminal này trước khi chạy để mở `/ops`.
Terminal 2 chạy `npm.cmd run worker`. Mở [app local](http://localhost:3007/app) ở ba tab mới.
Token demo chỉ dùng local là `tok-ta-a`, `tok-stu1` và `tok-stu2`. Với model tắt, TA phải xử lý `unsure`.
Nếu bài cứ queued, kiểm tra worker, đường dẫn DB và `docker info`. Dừng hai tiến trình bằng Ctrl+C.

## 4. Tự làm walkthrough

1. TA chọn **+ New lab**, class 1, tiêu đề Pair sum, đề yêu cầu in tổng hai số nguyên nhỏ.
   Đặt hạn sau 2–3 phút theo giờ máy. Tạo hai file text `01.in` chứa `9 2` và `01.out` chứa `11`,
   mỗi file kết thúc bằng xuống dòng. Chọn cả hai file cùng lúc. Dán JSON sau, kiểm tra C1 là hard và C2 là semantic.

```json
[
  {"text":"Do not call `std::sort`.","deduction":3},
  {"text":"Use a fixed amount of storage and avoid dynamic allocation.","deduction":2}
]
```

2. SV1 và SV2 lần lượt nộp hai chương trình bên dưới. Chờ từ queued đến Accepted trên trang, không F5.
   Ghi số bài SV2. Mở kết quả test, kiểm tra chưa lộ điểm. SV2 quay lại **← Labs**, mở
   **Appeal by submission number**, nhập số bài, C1 và lý do. **Submit appeal** phải báo `409 not-published`.

```cpp
// SV1
#include <iostream>
int main() {
    int a, b;
    std::cin >> a >> b;
    std::cout << a + b << '\n';
}
```

```cpp
// SV2
#include <algorithm>
#include <iostream>
int main() {
    int a[2];
    std::cin >> a[0] >> a[1];
    std::sort(a, a + 2);
    std::cout << a[0] + a[1] << '\n';
}
```

3. TA mở **review queue**. Đợi cả review semantic, xem lại violation, unsure và mẫu pass 10% làm tròn lên.
   Quyết định theo mã thật. Nếu thêm vi phạm phải chỉ dòng và giải thích. Khi hết hạn và hết mục bắt buộc, chọn **Publish grades**.
   Nếu gặp `lab-open` hãy đợi hết hạn. Với `reviews-pending` kiểm tra các job còn chạy và làm mới queue.
4. Mở lại bài ở từng tab. Nếu chỉ C1 của SV2 bị xác nhận vi phạm thì SV1 được 10, SV2 được 7.
   Bài nộp hợp lệ cuối cùng quyết định điểm. Bài không Accepted được 0.
5. SV2 phúc khảo C1 trong 7 ngày. TA vào **Appeals**, từ chối và ghi lý do cụ thể. SV2 xem lịch sử.
   [FAQ 14](https://github.com/tkob-team/LeeTKOB-FAQ/blob/main/FAQ.md#faq-14) chốt quyết định.
   Muốn minh họa chấp nhận, dùng một khiếu nại khác có căn cứ. Ví dụ công khai #85 có nhánh không thể chạy,
   điểm 8 → 10, lưu người xử lý, thời gian, lý do. Chỉnh điểm về sau dùng staff adjustment.
6. SV1 dùng form ở bước 2 với số bài SV2. Kết quả phải là `404 not-found` như bài không tồn tại.

## 5. Test và tìm bằng chứng

Chạy trong terminal mới, dừng web demo trước khi chạy E2E.

```powershell
npm.cmd run check
npx.cmd playwright install chromium
npm.cmd run e2e
npm.cmd run test:sandbox
```

Nếu đã có Chrome, có thể thay lệnh cài Chromium bằng
`$env:CHROME_PATH='C:/Program Files/Google/Chrome/Application/chrome.exe'`.
Gate gồm lint, format, typecheck, 79 unit và 32 contract.
Ba E2E gồm layout 360/768/1280, walkthrough, Publish.
Sandbox lần đầu 9/10 vì bài hợp lệ gặp TLE khoảng 10 giây.
Chạy lại 10/10 cùng giới hạn. Chưa xác định nguyên nhân lần đầu.
Xem log gốc bằng `git show 5cf770f:docs/evidence/pa5/check-release.txt`, thay tên file bằng `e2e-local.txt`, `sandbox-local.txt` hoặc `sandbox-rerun.txt` cho các lần chạy khác.
Nếu tái diễn, ghi lại tài nguyên Docker và log trước khi chạy lại, giữ nguyên bảo vệ sandbox.

Để rà lịch sử nhánh nộp bằng image Gitleaks đã tải, dùng thư mục tạm mới.

```powershell
$scan = Join-Path $env:TEMP ([guid]::NewGuid().ToString())
git clone --no-local --single-branch --no-checkout . $scan
docker run --rm --network none --mount "type=bind,src=$scan,dst=/repo,readonly" zricethezav/gitleaks:v8.21.2 git /repo --redact --no-banner
```

## 6. Model và chi phí

Xem [biến cấu hình](deploy/providers.md). Trên VM, dùng file riêng cho worker, bỏ `MODEL_OFF=1` khi được phép gọi thật.
Cấu hình đã dùng với endpoint tương thích Chat Completions có ID sau.

```dotenv
LLM_PROVIDER=openai
OPENAI_MODEL=all-models
OPENAI_RESPONSE_FORMAT=text
LLM_INPUT_USD_PER_1M=0.30
LLM_OUTPUT_USD_PER_1M=2.50
LLM_MAX_USD_PER_LAB=0.05
JUDGE_CONCURRENCY=2
```

Đặt `OPENAI_BASE_URL` tới prefix tin cậy kết thúc bằng `/v1` và `OPENAI_API_KEY` riêng trong `.env.provider`.
Dùng ID và giá thực tế phù hợp khi đổi endpoint. Với Gemini chọn `LLM_PROVIDER=gemini`, `LLM_MODEL` và `LLM_API_KEY`.
Deploy lại để Compose nhận env. Hai lần lỗi đầu do phản hồi dạng stream, sau sửa lab 2 ghi 2 call, 0,0017449 USD.
Chi phí là token nhân đơn giá cấu hình. Cap được xét **trước** mỗi call nên lượt cuối có thể vượt nhẹ.

## 7. Triển khai và khôi phục

VM Linux có Docker Compose và DNS trỏ IP ổn định, Caddy giữ 80/443. Kiểm tra dung lượng bằng `df -h`,
đợi queue rỗng và sao lưu SQLite trước đổi phiên bản. Xem [quy trình vận hành](deploy/README.md).
Trên máy mới tạo tài khoản một lần bằng `node deploy/create-access.mjs`. Giữ `ACCESS.md` riêng tại máy nộp,
chuyển `.env.marking` qua SSH. Máy hiện tại đã có các file này. Không tạo lại làm lệch tài khoản.

Trên VM chuẩn bị `~/leetkob-pa5/releases`, file nền `~/LeeTKOB/.env` theo `deploy/env.example`,
các file riêng `.env.host`, `.env.provider`, `.env.marking` tại `~/leetkob-pa5`, quyền 600.
Trong `.env.host` đặt `COMPOSE_PROJECT_NAME=leetkob-pa5` và `DOMAIN` đúng tên miền.
Ví dụ PowerShell dùng alias SSH `pa5-vm` đã xác minh. Chạy cho một SHA mới.

```powershell
$sha = git rev-parse HEAD
$file = Join-Path $env:TEMP "lee-$sha.tar.gz"
git archive --format=tar.gz --output=$file HEAD -- .dockerignore Dockerfile Dockerfile.sandbox docker-compose.yml package.json package-lock.json public src load deploy scripts/sandbox-run.sh
scp $file "pa5-vm:leetkob-pa5/lee-$sha.tar.gz"
$sha
ssh pa5-vm
```

Trên VM, nhập SHA đầy đủ đã in khi được hỏi.

```bash
set -eu
umask 077
read -rp 'SHA: ' sha
cd ~/leetkob-pa5
mkdir "releases/$sha"
cd "releases/$sha"
tar xf "../../lee-$sha.tar.gz"
test "$(cat deploy/revision)" = "$sha"
ln -s "$HOME/LeeTKOB/.env" .env
for f in .env.host .env.provider .env.marking; do ln -s "../../$f" "$f"; done
sh deploy/deploy.sh --snapshot --prepare
curl -fsS https://3.106.166.85.sslip.io/version
```

Từ repo local chạy `node --env-file=.env.marking scripts/verify-pa5.mjs HEAD 3`.
Lệnh chỉ đọc, kiểm tra SHA, sáu tài khoản, quyền observer, trace #3 và 80 sinh viên tải.
Máy mới chưa có trace thì bỏ số 3. Nếu đổi tên miền, rà cả URL cố định trong script trước khi gửi token.

VM chấm dùng chung Caddy với một trang khác nên luôn thêm `--prepare` để chỉ thay web và worker.
Không xóa thư mục release `c4c39c9…` vì Caddy đang đọc cấu hình ở đó.
Rollback PA5 bằng cách vào thư mục SHA cũ và chạy lại `sh deploy/deploy.sh --snapshot --prepare` cùng project.
Đối chiếu version, queue và lab. PA4 vẫn có volume riêng. Muốn quay lại PA4 phải chuyển proxy và cập nhật DNS
theo [rollback](deploy/README.md). Không xóa volume. PA4 không đáp ứng điều kiện chấm PA5.

## 8. Quan sát và chạy tải

Mở `/ops` bằng observer, nhập số bài. Đối chiếu id, giờ, service, level và thời lượng từ HTTP → queue →
sandbox → hard rules → model → store. Bản tách worker thêm `review.wait`. Xem model, token, chi phí,
request rate, lỗi, queue depth, tuổi job cũ nhất, thời gian judge, timeout và tỷ lệ unsure.
[Chi tiết](docs/observability.md) giải thích SLO 95% trong 60 giây trên cửa sổ 15 phút.
Alert lúc 06:17:55 UTC ghi 32/84 trễ. Lúc 06:31:54 UTC cửa sổ hết dữ liệu nên alert tự đóng.

Chỉ khi được phép phát sinh phí mới chạy [lệnh Docker trong PA5.md](PA5.md#reproduce-the-burst).
Runner dùng credential tải riêng, không mount, gửi mỗi tài khoản một lần cùng lab.
[Run thật](load/RESULT.md) 80/80 trong khoảng gửi 1,289 giây, không trùng, không 5xx, p50 51,487 giây,
p95 92,366 giây, drain 94,941 giây. 71 call hết 0,0505078 USD, 9 bài chuyển unsure.
Hai slot từng bị giữ trong lúc chờ model. Sau tách, replay EC2 chạy sandbox thật với model giả lập,
p95 20,498 giây, drain 92,840 giây. Chưa đo p95 mới với model thật.
Khi chấm cần đủ 80 kết quả trong 15 phút, gửi trong 10 giây, không trùng và không 5xx.

## 9. Chốt bài và quay video

- [ ] Trước tag, kiểm tra địa chỉ VM, dung lượng, model, quyền truy cập và repo public. Rà lịch sử thay đổi
  với từng thành viên. Giữ nguyên tác giả thật. PR #19–#22 và CI trên `main` (`0b5cd15`) đã xanh ngày 23/12.
- [ ] Chuẩn bị một URL chia sẻ ổn định, thêm liên kết dạng `[Walkthrough recording](https://...)` vào PA5.md,
  thay đoạn trạng thái chờ tag, cập nhật điểm và bỏ chữ `provisional` trong báo cáo khi đã chốt.
- [ ] Khi nhóm cho phép, tạo và push tag `pa5` đúng commit, deploy SHA đó. So sánh `git rev-parse 'pa5^{commit}'`
  với `/version`. Chạy `node --env-file=.env.marking scripts/verify-pa5.mjs pa5 3`.
- [ ] Sau tag, quay **một mạch tối đa 10 phút** trên public. Đăng nhập sẵn, ẩn token, tránh mở file riêng.
  Phút 0–2 quay URL, SHA và tạo lab. Phút 2–4 nộp hai bài và thử 409. Phút 4–6 review, Publish và mở điểm.
  Phút 6–8 từ chối, xem lý do và thử 404. Phút 8–10 mở trace vừa tạo, dashboard, alert và lịch sử chấp nhận riêng.
  Đưa video vào URL đã chuẩn bị và mở thử bằng cửa sổ riêng tư.
- [ ] Chạy `pwsh.exe -NoProfile -File scripts/package-pa5.ps1 -Preview` để kiểm tra thử khi cây Git sạch.
  Bản nộp dùng cùng lệnh bỏ `-Preview`. Kiểm tra file trong `%LOCALAPPDATA%/LeeTKOB-PA5` có `.git`,
  `ACCESS.md`, báo cáo và đúng tổng điểm. Giữ ZIP riêng tư. Không nộp file PREVIEW.
- [ ] Một thành viên nộp từ tài khoản trường trước **22:00 ngày 23/12/2026**. Giữ đúng tag đến
  **22:00 ngày 30/12/2026**. Giảng viên truy cập hai ngày khác nhau từ 24–30/12, cách ít nhất 6 giờ,
  mỗi lần chờ tối đa 60 giây. Nếu SHA sai, mục 2 và 3 dựa vào video. Nếu cả hai lần đều down,
  mục 1 bằng 0 và mỗi mục 2–4 tối đa 17. Bản sửa sau hạn không được tính.
