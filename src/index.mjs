// Cong tra tien: khung Worker (P3, ban khung).
//
// Ban nay CHUA co ma tra tien, CHUA goi API nha in nao, CHUA doc bi mat nao.
// Chi co 1 duong: GET (hoac HEAD) /suc-khoe tra {"ok":true,...} de do lan deploy dau.
// Moi duong khac: chan mac dinh (404). Moi phuong thuc khac GET / HEAD: 405.
// 0 phu thuoc npm: chi dung API co san cua Workers runtime.

const PHIEN_BAN = "khung-p3-v1";

const TIEU_DE_AN_TOAN = {
  "content-type": "application/json; charset=utf-8",
  "cache-control": "no-store",
  "x-content-type-options": "nosniff",
  "referrer-policy": "no-referrer",
  "x-frame-options": "DENY",
  "content-security-policy": "default-src 'none'; frame-ancestors 'none'",
};

function traJson(trangThai, than, tieuDeThem) {
  const headers = new Headers(TIEU_DE_AN_TOAN);
  if (tieuDeThem) {
    for (const [k, v] of Object.entries(tieuDeThem)) headers.set(k, v);
  }
  return new Response(JSON.stringify(than), { status: trangThai, headers });
}

export function xuLy(request) {
  const url = new URL(request.url);
  const phuongThuc = request.method.toUpperCase();

  if (phuongThuc !== "GET" && phuongThuc !== "HEAD") {
    return traJson(405, { ok: false, loi: "phuong-thuc-khong-cho-phep" }, { allow: "GET, HEAD" });
  }

  if (url.pathname === "/suc-khoe") {
    const res = traJson(200, { ok: true, phien_ban: PHIEN_BAN });
    if (phuongThuc === "HEAD") return new Response(null, { status: 200, headers: res.headers });
    return res;
  }

  return traJson(404, { ok: false, loi: "khong-co-duong-nay" });
}

export default {
  async fetch(request) {
    try {
      // await: khi xuLy thanh async, loi trong promise van roi vao catch.
      return await xuLy(request);
    } catch (e) {
      // Chi ghi ten loi, khong ghi du lieu request.
      console.error("loi-noi-bo", e && e.name);
      return traJson(500, { ok: false, loi: "loi-noi-bo" });
    }
  },
};
