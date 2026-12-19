# cong-tra-tien

Cong tra tien (cong khai, khong chua bi mat).

## Trang thai: P3 buoc 3 (proxy Gearment danh sach trang + duong y dinh tra tien)
- `GET` / `HEAD` `/suc-khoe` tra `{"ok":true,"phien_ban":"p3-y-dinh-v1"}`.
- `GET` / `POST` `/gm/v3/<duong>`: proxy toi `https://apiv2.gearment.com/integration-handler/api/v3/<duong>`, chi cac cap
  (phuong thuc, duong) trong `src/gearment-danh-sach.mjs`: doc catalog / don / nhap, bao gia, kiem vung giao, tao NHAP.
  - Tao nhap `POST /orders/draft` chi cho qua khi than co `data.auto_approve === false` (Gearment mac dinh TU DUYET =
    tu tru tien khi thieu truong nay). Cong gui ban than da chuan hoa (cai da soi).
  - Lenh tra tien (`POST /orders/draft/{id}/approve`): 403 `phai-qua-y-dinh`.
  - Moi cap khac: 403 `khong-trong-danh-sach`. Phuong thuc khac GET / POST: 405.
- Ben goi gui `x-cong-ben` (backend | cskh | leona) + `x-cong-token` (khoa xin; ten co chu "token" de Cloudflare che trong nhat ky) + `x-cong-store` (so store). Cong tu gan
  khoa Gearment cua store. Ben goi cam khoa Gearment / Authorization / Cookie = 400.
- Moi duong khac: 404. Moi phuong thuc khac GET / HEAD: 405.
- 0 phu thuoc npm, khong buoc build tuy bien.

### Duong y dinh (cua duy nhat toi lenh duyet nhap)
- `POST /y-dinh` than `{"nha_in":"gearment","store":"74","ma_nhap":"...","ly_do":"...","phien":"..."}` (dung 5 truong, deu la chuoi).
  Cong TU doc nhap o nha in (tien, Ref, trang thai lay tu nha in, khong tin ben goi), xet luat, trong luat thi doc lai nhap sat truoc khi gui
  (gia / Ref / trang thai doi, hoac khong doc duoc = khong gui, `tu-choi`; da duyet tay = khong gui, `da-xac-nhan`), roi goi lenh duyet DUNG 1 lan.
- `GET /y-dinh/<id>`: xem 1 y dinh (`da-gui` / `khong-ro` thi doi chieu lai voi nha in, chi doc). `GET /y-dinh/chuong`: cac y dinh qua 2 gio chua ro
  ket qua; ben goi phai hoi dinh ky, cong chua tu day tin.
- Ngoai luat = `cho-owner`, KHONG tra: Ref khac khuon, don da co dau tra, vuot tran don, vuot tran ngay (gio Viet Nam), chua dat tran.
  Chua co buoc owner bam duyet (passkey, PR sau): y dinh `cho-owner` nam yen, xin lai thi xet lai tu dau.
- `khong-ro` (het han, 5xx, 409...): giu dau + tinh vao tran ngay, KHONG BAO GIO tu gui lai.
- Chong trung theo DON (id don + ma don kenh ban trong Ref), khong theo ma nhap: nhap thu 2, in lai `-r2` cua cung don deu `cho-owner`,
  ke ca khi nhap dau chi moi `cho-owner` / `tu-choi` (owner co the da duyet tay). Dau khong bao gio tu xoa. Truoc khi duyet con hoi
  `/orders` theo Ref: da co don that, hoac khong doc duoc = `cho-owner`. Nhap chua co gia / trang thai mau thuan cung `cho-owner` + giu dau.
- So cai la 1 Durable Object SQLite (`SoCai`, binding `SO_CAI`), tu tao khi deploy qua muc `migrations` trong `wrangler.jsonc`.
- Gioi han da biet (doi chieu code backend 20/12/2026):
  - Don da duyet TRUOC khi co cong khong co dau chong trung: phai nap dau ban dau truoc khi dat tran.
  - Ref du phong `gm-h<ma bam>` (don tay ma dai) khong tach duoc store / don: `cho-owner`.
  - 2 lan gui cac dong khac nhau cua CUNG 1 don bi coi la trung: lan 2 `cho-owner` (chu y, thien ve khong tra 2 lan).
  - Don con "in lai" cua backend co id don + ma kenh RIENG nen khong trung don goc: chi bi chan boi tran don / tran ngay.
  - Nhap duyet tay ma CHUA TUNG xin qua cong: cong khong biet, nhap thu 2 cua don do van co the duoc tra.
  - Tran ngay khong tinh nhap `da-duyet-ngoai` (duyet tay, khong phai tien cong chi).
  - 2 nhap cung don da cung xin qua cong ma chua nhap nao tra: ca 2 nam `cho-owner`, owner chon 1.
  - Ref do ben goi dat luc tao nhap: lo khoa xin thi ke gian bia duoc id don moi, chi con 2 tran chan. Tran ngay dung chung moi ben.
  - `khong-ro` ma nha in mai khong bao da duyet (ke ca khi dut ngay truoc lenh duyet): nam yen, chua co lenh go tay (can buoc owner, PR sau).
| HTTP | Trang thai |
|---|---|
| 200 | `da-xac-nhan`, `da-duyet-ngoai` |
| 202 | `cho-owner`, `da-chot`, `da-gui`, `khong-ro` (chua chac da tra) |
| 409 | than co `y_dinh`: `tu-choi` (chua tra TAI LUC XET; POST lai de biet hien tai, owner co the da duyet tay). Than co `loi`: nhap da xoa / luu tru hoac khac store, cong chua goi lenh duyet |
| 502 | khong doc duoc nhap o nha in, cong chua goi lenh duyet, chua giu dau; thu lai DUNG nhap do |
| 500 | KHONG RO, co the DA tra: xin lai dung nhap do, KHONG tao nhap moi |

## Secret (owner go tren dashboard dien thoai, khong bao gio o repo)
| Ten | Y nghia |
|---|---|
| `KHOA_XIN_BACKEND`, `KHOA_XIN_CSKH`, `KHOA_XIN_LEONA` | khoa xin moi ben, >= 32 ky tu ngau nhien. Thieu / ngan = ben do bi tu choi |
| `STORE_CHO_BACKEND`, `STORE_CHO_CSKH`, `STORE_CHO_LEONA` | store moi ben duoc dung, so cach dau phay (vd `74,77`). Thieu = ben do khong dung store nao (403 `store-khong-thuoc-ben`) |
| `GM_KEY_S<store>`, `GM_SECRET_S<store>` | khoa Gearment cua store (vd `GM_KEY_S74`). Thieu = 503 `chua-co-khoa-store` |
| `TRAN_DON_CENT`, `TRAN_NGAY_CENT` | tran 1 don / 1 ngay tinh bang cent (vd `6000` = 60 USD). Thieu / sai khuon 1 trong 2 = KHONG tu tra don nao (`cho-owner`) |
Chua dat Secret nao thi moi lenh `/gm/v3`, `/y-dinh` deu bi tu choi (fail-closed).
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
node --test test/*.test.mjs    # BAT BUOC du 4 bo (khung, proxy Gearment, so cai, y dinh); chi chay 1 file = chua kiem cong tien
wrangler dev --port 8799 --env-file <file ngoai repo, khoa GIA>   # roi: curl http://127.0.0.1:8799/suc-khoe
```
