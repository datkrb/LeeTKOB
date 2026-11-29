# PA#3 — việc còn lại cho nhóm (hạn 22:00, 29/11/2026)

Code đã xong và CI xanh trên PR #13 (`gates`, `e2e`, `secrets`, `sandbox`). Còn lại là những việc
cần tài khoản, key hoặc máy của nhóm. Làm theo thứ tự:

1. **Merge PR #13** vào `main` (CI đã xanh). PR này đã gồm cả nhánh `feat/sandbox-runner`.
2. **Deploy** (người có VM Linux, IP public, mở cổng 80/443) — xem [`deploy/README.md`](../deploy/README.md):
   ```bash
   curl -fsSL https://get.docker.com | sh
   git clone https://github.com/datkrb/LeeTKOB.git && cd LeeTKOB
   cp deploy/env.example .env   # điền DOMAIN (<ip>.sslip.io), LLM_API_KEY, TOKEN_ADMIN=$(openssl rand -hex 24)
   sh deploy/deploy.sh
   ```
   Kiểm tra: mở `https://<DOMAIN>/app`, đăng nhập `tok-ta-a`.
3. **Chạy dev set bằng model thật** (máy có `.env` chứa `LLM_API_KEY`, trong thư mục repo):
   ```bash
   node --env-file=.env src/checker-cli.js --data leetkob-eval \
     --out eval-runs/dev-run/predictions.jsonl --call-log eval-runs/dev-run/call-log.jsonl --delay-ms 4500
   node leetkob-eval/eval.mjs --data leetkob-eval --predictions eval-runs/dev-run/predictions.jsonl \
     > eval-runs/dev-run/eval-report.txt
   ```
   Commit cả thư mục `eval-runs/dev-run/` (không sửa tay file nào trong đó).
4. **Điền `PA3.md`**: URL, token admin, 3 số trong `eval-report.txt`, chi phí 1 lab (lấy trung bình
   token/lần gọi trong `call-log.jsonl` × giá × 80), link CI run của tag, link video.
5. **Quay video ≤ 5 phút** trên deployment: TA tạo lab sort-merge → stu1 nộp s01, s04, s09 →
   review queue → `ta_b` bị 404.
6. **Sửa `SELF_ASSESSMENT_REPORT.md`**: nâng dòng 1, 4, 6 nếu bước 2–3 đã xong, kèm bằng chứng;
   tổng điểm mới = số trong tên zip. Thêm mục AI-LOG cho phần nhóm tự làm.
7. **Tag và nộp**: `git tag pa3 && git push origin pa3` trên commit cuối của `main`, rồi
   `powershell -File scripts/package-pa3.ps1 -Total <tổng>` → nộp file zip qua tài khoản
   `<MSSV>@student.hcmus.edu.vn`.

Giữ deployment chạy đến khi có điểm PA#4.
