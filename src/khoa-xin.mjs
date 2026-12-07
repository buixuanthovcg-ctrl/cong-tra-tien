// Khoa "xin": moi ben goi cong (backend, may CSKH, may Leona) co 1 khoa rieng, owner go vao Secret cua Worker
// (KHOA_XIN_BACKEND, KHOA_XIN_CSKH, KHOA_XIN_LEONA). Khoa xin KHONG tra duoc tien: cong chi cho qua lenh doc /
// tao nhap giu cho duyet. Thieu Secret, Secret ngan hon 32 ky tu, sai ben, sai khoa: tu choi (fail-closed).

export const BEN_HOP_LE = Object.freeze(["backend", "cskh", "leona"]);
const DO_DAI_TOI_THIEU = 32;

async function bam(chu) {
  return new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(chu)));
}

// So 2 chuoi theo thoi gian co dinh: so 2 ban bam SHA-256 (cung do dai 32 byte), khong dung so som.
export async function bangNhauThoiGianDeu(a, b) {
  const [x, y] = await Promise.all([bam(a), bam(b)]);
  let khac = 0;
  for (let i = 0; i < x.length; i++) khac |= x[i] ^ y[i];
  return khac === 0;
}

/**
 * Tra ve ten ben neu tieu de `x-cong-ben` + `x-cong-khoa` khop Secret cua ben do; nguoc lai null.
 * Khong bao gio in khoa ra nhat ky / tra loi.
 */
export async function xacMinhBen(request, env) {
  const ben = (request.headers.get("x-cong-ben") || "").trim().toLowerCase();
  const khoa = request.headers.get("x-cong-khoa") || "";
  if (!BEN_HOP_LE.includes(ben)) return null;
  const mong = env ? env[`KHOA_XIN_${ben.toUpperCase()}`] : undefined;
  if (typeof mong !== "string" || mong.length < DO_DAI_TOI_THIEU) return null;
  if (khoa.length === 0) return null;
  return (await bangNhauThoiGianDeu(khoa, mong)) ? ben : null;
}
