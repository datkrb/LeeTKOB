# PA5 — Kế hoạch đạt 100/100

Baseline `pa4` (`e10e4d4`). Hạn nộp **22:00 ngày 23/12/2026**. Giữ deployment public chạy đúng
commit gắn tag `pa5` từ ngày 24/12 đến **22:00 ngày 30/12/2026**.

| Phase | Mốc dự kiến | Tiêu chí rubric | Điểm |
| --- | --- | --- | ---: |
| 0 | 16/12 | FAQ và contract | |
| 1 | 16–18/12 | Công bố điểm, appeals và kết quả real-time | 20 |
| 2 | 18–20/12 | Logs, metrics, traces và SLO | 20 |
| 3 | 19–20/12 | Public deploy, version và rollback | 10 |
| 4 | 20–22/12 | Load test 80 submissions | 20 |
| 5 | Ghi từ đầu, hoàn tất 22/12 | Post-mortem và AI log | 30 |
| 6 | 22–23/12 | Tag, walkthrough và gói nộp | |
| | | **Tổng** | **100** |

Tên file mới là đề xuất. Mỗi mục được đánh dấu sau khi đã kiểm tra kết quả và lưu bằng chứng.
Cập nhật ngày 16/12. [Bản chạy và hướng dẫn](PA5.md), [số liệu đo](load/RESULT.md),
[bằng chứng](docs/evidence/pa5/) và [tự đánh giá tạm tính](SELF_ASSESSMENT_REPORT.md).
CI từ xa đã xanh ở PR #19–#22 và `main` ngày 23/12. Phần tag và video còn để trống. Kiểm tra rollback đã dùng Docker local.
Phần tải sau tối ưu dùng model giả lập trên EC2, có ghi nhãn trong báo cáo.

## Phase 0 · FAQ và contract

### File dự kiến

- `docs/contract/labs.md`, `docs/contract/publish.md` cho thời điểm được Publish, dữ liệu sinh viên
  thấy trước và sau Publish, và quy tắc sửa quyết định sau công bố.
- `docs/contract/appeals.md` cho đối tượng được appeal, trạng thái, điều kiện reopen, quyền theo
  vai trò và mã lỗi.

### Checklist

- [x] Lấy FAQ chính thức và ghi đúng mục về hiển thị trước Publish và reopen appeal.
- [x] Chốt contract cho appeal trước Publish, appeal bài người khác và TA xử lý appeal sai lớp.
  Chốt dữ liệu phải giữ nguyên khi API từ chối.
- [x] Chốt contract cho Publish khi judge đã Accepted nhưng constraint check còn chạy, và cho
  review thường sau khi lab đã công bố.
- [x] Lưu kết quả tái hiện hai lỗi trên baseline để test hồi quy ở Phase 1.
- [ ] Có link FAQ và diff contract được người trong nhóm review. Giữ thứ tự contract, test,
  implementation theo quy ước repo.

## Phase 1 · Điểm công bố, appeals và walkthrough — 20 điểm

### File dự kiến

- Sửa `src/app.js`, `src/http.js`, `src/db.js`, `src/worker.js`, `src/grades.js`, `public/app.html`.
- Thêm `src/appeals.js` cho luồng appeal và lịch sử quyết định.
- Sửa `test/contract/publish.contract.test.js`, `test/unit/worker.test.js`,
  `test/unit/grades.test.js`, `test/unit/lab-flow.test.js`.
- Thêm `test/contract/appeals.contract.test.js`, `e2e/pa5-walkthrough.spec.js`.

### Checklist

- [x] Mở được DB từ PA4 và giữ dữ liệu cũ khi thêm cấu trúc cho appeals.
- [x] Test giữ model stub ở trạng thái đang xử lý và kiểm tra Publish trả `409`. Sau khi lưu verdict,
  Publish vẫn chờ TA duyệt hết mục bắt buộc. Publish lặp lại giữ `publishedAt` ban đầu.
- [x] Test điểm công bố và khoản trừ thực tế. Review thường sau Publish tuân theo contract.
  Accept appeal cập nhật điểm và lưu người quyết định, thời điểm, lý do trong cùng giao dịch.
- [x] E2E bước 1. TA tạo lab có tests, một hard rule, một constraint cho model và mức trừ cho mỗi rule.
- [x] E2E bước 2. Hai sinh viên nộp một bài hợp lệ và một bài vi phạm. Kết quả judge cập nhật tự
  động. Sinh viên thứ hai thử appeal trước Publish và nhận lỗi theo contract.
- [x] E2E bước 3. TA xử lý review queue rồi Publish.
- [x] E2E bước 4. Hai sinh viên xem điểm công bố và khoản trừ thực tế.
- [x] E2E bước 5. Sinh viên thứ hai appeal, TA reject có lý do và sinh viên đọc được lý do. FAQ 14
  chốt quyết định cuối cùng. Test riêng cho accept và chỉnh điểm có lịch sử.
- [x] E2E bước 6. Sinh viên thứ nhất thử appeal bài người thứ hai và nhận lỗi theo contract.
- [ ] Có link PR/CI xanh, kết quả hai test hồi quy trước và sau khi sửa, và E2E đủ sáu bước trên
  `/app`. Video chính thức quay ở Phase 6.

## Phase 2 · Logs, metrics, traces và SLO — 20 điểm

### File dự kiến

- Thêm `src/ops/telemetry.js`, `src/ops/metrics.js`, `test/unit/telemetry.test.js`, `docs/observability.md`, dashboard tại
  `public/ops.js` và bộ đánh giá SLO chạy từ `src/server.js`.
- Sửa `src/app.js`, `src/server.js`, `src/queue.js`, `src/db.js`, `src/worker.js`, `src/checker.js`,
  `src/llm-limits.js`, `src/llm-log.js`, `docker-compose.yml`.

### Checklist

- [x] Lưu ngữ cảnh trace cùng job để worker nối trace sau khi claim. Test một submission đi qua
  HTTP, queue, worker, sandbox, hard rules, từng model call và lưu verdict.
- [x] Tra được mọi log liên quan bằng một submission ID. Log có level, thời gian, service và ID.
  Trace có thời lượng từng bước. Span model có tên model cùng tokens hoặc chi phí.
- [x] Test thành công, timeout, lỗi model và chạm cap bằng stub. Dashboard có request rate, lỗi,
  queue depth, tuổi job cũ nhất, judge time, model count/latency/errors/timeouts, tỷ lệ `unsure`
  và spend so với cap.
- [x] Kiểm tra tài khoản chấm có quyền chỉ đọc. Dùng dữ liệu đánh dấu để kiểm tra API key, tên và mã
  số sinh viên không xuất hiện trong log hoặc trace người chấm đọc được.
- [x] Chốt SLO từ baseline với mốc bắt đầu, kết thúc và cửa sổ đo. Diễn tập trong Docker riêng và đối chiếu trên EC2 và kiểm tra
  alert chuyển qua `fired` rồi `resolved`.
- [x] Lưu truy vấn log, link trace, link dashboard, cấu hình alert và lịch sử alert khớp timestamp
  trong log. Thử tự tra lại bằng quyền người chấm.

## Phase 3 · Public deploy, version và rollback — 10 điểm

### File dự kiến

- Sửa `src/app.js` hoặc `src/server.js` cho `/version`, cùng `Dockerfile`, `docker-compose.yml`,
  `deploy/deploy.sh`, `deploy/env.example`, `deploy/README.md` và `.gitignore`.
- Thêm `test/unit/telemetry.test.js` cho `/version`. Chuẩn bị `ACCESS.md` trong bản đóng gói và đưa tên file vào
  `.gitignore`.

### Checklist

- [x] Test `/version` trả full SHA của image đang chạy. Đối chiếu endpoint với commit deploy.
- [x] Thử HTTPS từ ngoài VM, đăng nhập bằng admin, TA và hai sinh viên. Thử quyền observability
  chỉ đọc bằng tài khoản dành cho người chấm.
- [ ] Deploy trên staging với volume có dữ liệu từ PA4, rollback về bản trước và kiểm tra dữ liệu.
- [ ] Ghi lệnh deploy/rollback, nơi đặt cấu hình từng môi trường, output `/version` và log deploy,
  rollback thực tế. Lặp lại smoke test trên public sau khi release.
- [x] Chuẩn bị tài khoản riêng cho đợt chấm trong `ACCESS.md` và xác nhận Git ignore file này.

## Phase 4 · Load test 80 submissions — 20 điểm

### File dự kiến

- Thêm `load/Dockerfile`, `load/run.mjs`, `load/fixtures/`, `load/RESULT.md`.
- Sửa `src/db.js` hoặc thêm `src/provision.js` để cấp tài khoản trên DB hiện có.
- Sửa `src/app.js` và `src/queue.js` nếu bổ sung idempotency khi retry. Tách commit tối ưu worker
  hoặc sandbox theo điểm nghẽn đã đo.

### Checklist

- [x] Chuẩn bị 80 tài khoản riêng trong cùng lớp, một lab và fixture C++ trong image. Cấp base URL
  và credentials lúc chạy. Kiểm tra container chạy chỉ với mạng và không mount.
- [x] Test 80 yêu cầu được gửi trong 10 giây vào cùng một lab, mỗi tài khoản nộp một lần. Giữ đủ các
  giới hạn sandbox trong cả lần đo baseline và lần chạy lại.
- [x] Nếu có retry, test `429` và trường hợp mất phản hồi sau lúc server đã nhận bài. Đối chiếu số
  bản ghi phía server để phát hiện bài tạo trùng.
- [x] Chạy baseline, chụp dashboard trong lúc tải, xác định phần bão hòa đầu tiên và liên kết commit
  sửa. Chạy lại cùng cấu hình. Mục tiêu 80/80 có judge result trong 15 phút, 0 trùng, 0 lỗi `5xx`.
- [x] Lưu lệnh Docker và output gốc trong `load/RESULT.md` cùng ngày giờ, URL, SHA, số accepted/final,
  lỗi theo status, số trùng, p50/p95, thời gian tháo hết queue, số submission tới model và chi phí.
- [x] Ghi cấu hình VM, lab, cap và ảnh dashboard. Giải thích tác động nếu cap đưa verdict về `unsure`
  và ghi các điều kiện có thể ảnh hưởng p95 khi người chấm chạy lại.

## Phase 5 · Post-mortem và AI log — 30 điểm

### File dự kiến

- Thêm `docs/postmortem/YYYY-MM-DD-<slug>.md`.
- Cập nhật `AI-LOG.md` trong lúc làm các phase.

### Checklist post-mortem · 20 điểm

- [x] Chọn sự kiện thật có bằng chứng hoặc dùng một buổi diễn tập và ghi rõ ngay dòng đầu.
- [x] Viết đủ Summary, Impact, Timeline, Detection, Root cause, Fix và Follow-up.
- [x] Ghi số người bị ảnh hưởng, thời lượng và điểm có sai hay không. Mỗi mốc timeline có múi giờ
  và link tới log, alert, CI, commit hoặc ghi nhận sự kiện.
- [x] Giải thích độ trễ phát hiện, alert hiện tại có bắt được sự kiện hay không, và cơ chế gây lỗi.
  Link commit sửa cùng lần kiểm tra xác nhận.
- [x] Mỗi follow-up có owner và trạng thái. Có ít nhất một việc đã hoàn thành có link và một việc
  cải thiện phát hiện sự cố.

### Checklist AI log · 10 điểm

- [x] Ghi các mục về deploy, dashboard/alert, load script và post-mortem.
- [x] Ghi `Changed` / `Rejected` cụ thể. Dẫn test hoặc dòng log đã phát hiện ít nhất một sai sót
  thực tế của trợ lý.
- [x] Ghi model production và chi phí một lab đo từ metrics, kèm link dashboard hoặc output gốc.

## Phase 6 · Chốt tag, walkthrough và gói nộp

### File dự kiến

- Thêm `PA5.md`, cập nhật `SELF_ASSESSMENT_REPORT.md`, đưa `ACCESS.md` vào ZIP.
- `PA5.md` có URL public, version endpoint, deploy/rollback, mục FAQ, observability, SLO và alert,
  lệnh load test, link `load/RESULT.md`, post-mortem và video. Chuẩn bị link chia sẻ ổn định trước
  khi tag để có thể đưa bản ghi vào đó sau khi quay.

### Checklist

- [x] Kiểm tra hai lỗi appeal qua UI public, duyệt appeal riêng, đối chiếu điểm và audit.
- [x] Kiểm tra responsive, đăng xuất, trace, lịch sử alert và quyền 80 tài khoản tải.
- [x] Viết [hướng dẫn tự chạy, kiểm tra và đóng gói thử](PA5_GUIDE.md).
- [x] Chạy các bộ kiểm thử local, soát lịch sử bằng Gitleaks và lập bảng tự đánh giá có bằng chứng.
- [ ] Lint, format, typecheck, unit, contract, E2E, sandbox và các gate CI hiện có đều qua. Đối
  chiếu sáu hàng tự đánh giá với bằng chứng gốc và ghi phần chưa đạt nếu có.
- [ ] Tag và push `pa5`, deploy đúng tag, đối chiếu full SHA qua HTTPS. Chạy smoke test, kiểm tra
  quyền chấm và kiểm tra lệnh load từ container trên public.
- [ ] Theo dõi HTTPS trong kỳ chấm 24–30/12. Giảng viên thử hai ngày khác nhau, cách nhau ít nhất sáu giờ.
- [ ] Sau khi tag, quay một video liên tục tối đa 10 phút trên URL public, đủ sáu bước. Kiểm tra
  link bằng quyền người xem.
- [ ] Kiểm tra ZIP có `.git`, tag `pa5`, tài liệu, bằng chứng và `ACCESS.md`. Xác nhận `ACCESS.md`
  không được commit và kiểm tra các tệp cấu hình thật đã bị loại khỏi ZIP.
- [ ] Đối chiếu điểm tự chấm với hậu tố tên ZIP. Dùng `23120225-23120226-23120229_100.zip` khi roster
  giữ nguyên và đủ bằng chứng cho cả 100 điểm. Một thành viên nộp từ tài khoản trường.
- [ ] Giữ đúng commit `pa5` trên deployment public suốt kỳ chấm đến 22:00 ngày 30/12.

**Đường găng** là FAQ → contract → walkthrough → telemetry → baseline tải → tối ưu và chạy lại →
tag → video. Có thể chuẩn bị VM/rollback và tài khoản/fixture load song song. Dành ngày 23/12 cho
lỗi release, kiểm tra bằng quyền người chấm và đóng gói.
