# cong-tra-tien

Cong tra tien (cong khai, khong chua bi mat).

## Trang thai: P3 buoc 2 (proxy Gearment danh sach trang)
- `GET` / `HEAD` `/suc-khoe` tra `{"ok":true,"phien_ban":"p3-proxy-gm-v1"}`.
- `GET` / `POST` `/gm/v3/<duong>`: proxy toi `https://apiv2.gearment.com/integration-handler/api/v3/<duong>`, chi cac cap
  (phuong thuc, duong) trong `src/gearment-danh-sach.mjs`: doc catalog / don / nhap, bao gia, kiem vung giao, tao NHAP.
  - Tao nhap `POST /orders/draft` chi cho qua khi than co `data.auto_approve === false` (Gearment mac dinh TU DUYET =
    tu tru tien khi thieu truong nay). Cong gui ban than da chuan hoa (cai da soi).
  - Lenh tra tien (`POST /orders/draft/{id}/approve`): 403 `phai-qua-y-dinh`. Chua co duong y dinh (PR sau).
  - Moi cap khac: 403 `khong-trong-danh-sach`. Phuong thuc khac GET / POST: 405.
- Ben goi gui `x-cong-ben` (backend | cskh | leona) + `x-cong-token` (khoa xin; ten co chu "token" de Cloudflare che trong nhat ky) + `x-cong-store` (so store). Cong tu gan
  khoa Gearment cua store. Ben goi cam khoa Gearment / Authorization / Cookie = 400.
- Moi duong khac: 404. Moi phuong thuc khac GET / HEAD: 405.
- 0 phu thuoc npm, khong buoc build tuy bien.

## Secret (owner go tren dashboard dien thoai, khong bao gio o repo)
| Ten | Y nghia |
|---|---|
| `KHOA_XIN_BACKEND`, `KHOA_XIN_CSKH`, `KHOA_XIN_LEONA` | khoa xin moi ben, >= 32 ky tu ngau nhien. Thieu / ngan = ben do bi tu choi |
| `STORE_CHO_BACKEND`, `STORE_CHO_CSKH`, `STORE_CHO_LEONA` | store moi ben duoc dung, so cach dau phay (vd `74,77`). Thieu = ben do khong dung store nao (403 `store-khong-thuoc-ben`) |
| `GM_KEY_S<store>`, `GM_SECRET_S<store>` | khoa Gearment cua store (vd `GM_KEY_S74`). Thieu = 503 `chua-co-khoa-store` |
Chua dat Secret nao thi moi lenh `/gm/v3` deu bi tu choi (fail-closed).
- POST co query string: 403 `post-khong-nhan-query` (bo chuyen REST cua nha in co the ghep query vao than da soi).
- Tao nhap: than chi duoc co 1 khoa cap tren `data`. Than toi da 256 KB.

## Luat repo
- Khong bao gio dua bi mat vao repo. Khoa nha in va ma 1 lan dang ky passkey: owner go vao Secret cua Worker tren dashboard dien thoai.
- Deploy chi qua Cloudflare Workers Builds khi owner merge vao `main`. Preview builds da tat.
- Moi PR phai co soi 2 hang dinh kem. Owner chi merge khi commit cuoi cua PR trung sha da soi: so 8 ky tu DAU va 8 ky tu CUOI cua sha day du 40 ky tu (mo trang commit cua PR de thay sha day du). Khong so 7 ky tu ngan: de tao commit gia trung.
- Co commit moi sau soi, hoac PR co su kien "force-pushed" sau soi = khong merge, soi lai.
- Nhanh `main`: bat ruleset bat buoc qua PR, cam force-push, cam xoa nhanh.
- Lenh deploy tren dashboard nen ghim phien ban: `npx --yes wrangler@<ban da soi> deploy`; nang ban bang tay sau khi soi changelog.
- Khong dua bi mat vao query string (Observability co the ghi URL vao nhat ky).

## Kiem cuc bo
```
node --test test/*.test.mjs    # BAT BUOC ca 2 bo (khung + proxy Gearment); chi chay 1 file = chua kiem cong tien
wrangler dev --port 8799 --env-file <file ngoai repo, khoa GIA>   # roi: curl http://127.0.0.1:8799/suc-khoe
```
