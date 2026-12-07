# cong-tra-tien

Cong tra tien (cong khai, khong chua bi mat).

## Trang thai: khung P3 (ban khung)
- Chi co `GET` / `HEAD` `/suc-khoe` tra `{"ok":true,"phien_ban":"khung-p3-v1"}`.
- Moi duong khac: 404. Moi phuong thuc khac GET / HEAD: 405.
- CHUA co ma tra tien, CHUA goi API nha in, CHUA doc bi mat / binding nao.
- 0 phu thuoc npm, khong buoc build tuy bien.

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
node --test test/khung-worker.test.mjs
wrangler dev --port 8799   # roi: curl http://127.0.0.1:8799/suc-khoe
```
