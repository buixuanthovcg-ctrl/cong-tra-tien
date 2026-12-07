// Tra loi JSON voi tieu de an toan (dung chung cho moi duong cua cong).

export const TIEU_DE_AN_TOAN = {
  "content-type": "application/json; charset=utf-8",
  "cache-control": "no-store",
  "x-content-type-options": "nosniff",
  "referrer-policy": "no-referrer",
  "x-frame-options": "DENY",
  "content-security-policy": "default-src 'none'; frame-ancestors 'none'",
};

export function traJson(trangThai, than, tieuDeThem) {
  const headers = new Headers(TIEU_DE_AN_TOAN);
  if (tieuDeThem) {
    for (const [k, v] of Object.entries(tieuDeThem)) headers.set(k, v);
  }
  return new Response(JSON.stringify(than), { status: trangThai, headers });
}

export function traLoi(trangThai, loi, tieuDeThem) {
  return traJson(trangThai, { ok: false, loi }, tieuDeThem);
}
