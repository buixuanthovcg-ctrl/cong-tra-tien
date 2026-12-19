// Khoa "xin": moi ben goi cong (backend, may CSKH, may Leona) co 1 khoa rieng, owner go vao Secret cua Worker
// (KHOA_XIN_BACKEND, KHOA_XIN_CSKH, KHOA_XIN_LEONA). Khoa xin khong goi thang duoc lenh tra tien: proxy chi
// cho qua lenh doc / tao nhap giu cho duyet; muon tra phai qua /y-dinh, cong tu xet luat (tran don, tran ngay, chong trung). Thieu Secret, Secret ngan hon 32 ky tu, sai ben, sai khoa: tu choi (fail-closed).
//
// Ten tieu de chua chu "token" de Cloudflare tu che gia tri trong nhat ky loi goi (soi opus M1 S5875: workerd chi che
// tieu de co ten chua auth / jwt / key / secret / token hoac cookie).
//
// Moi ben chi duoc dung cac store owner liet ke o Secret STORE_CHO_<BEN> (vd "74,77"). Thieu = khong store nao
// (soi Codex MED S5875: khoa 1 ben lo khong duoc doc / tao nhap o store cua ben khac).

export const BEN_HOP_LE = Object.freeze(["backend", "cskh", "leona"]);
export const TIEU_DE_BEN = "x-cong-ben";
export const TIEU_DE_KHOA = "x-cong-token";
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
 * Tra ve ten ben neu tieu de ben + khoa khop Secret cua ben do; nguoc lai null.
 * Khong bao gio in khoa ra nhat ky / tra loi.
 */
export async function xacMinhBen(request, env) {
  const ben = (request.headers.get(TIEU_DE_BEN) || "").trim().toLowerCase();
  const khoa = request.headers.get(TIEU_DE_KHOA) || "";
  if (!BEN_HOP_LE.includes(ben)) return null;
  const mong = env ? env[`KHOA_XIN_${ben.toUpperCase()}`] : undefined;
  if (typeof mong !== "string" || mong.length < DO_DAI_TOI_THIEU) return null;
  if (khoa.length === 0) return null;
  return (await bangNhauThoiGianDeu(khoa, mong)) ? ben : null;
}

/** Store co nam trong danh sach STORE_CHO_<BEN> khong. Danh sach: so cach nhau bang dau phay. Thieu / rong = khong. */
export function benDuocDungStore(env, ben, store) {
  const ds = env ? env[`STORE_CHO_${String(ben).toUpperCase()}`] : undefined;
  if (typeof ds !== "string") return false;
  return ds.split(",").map((s) => s.trim()).filter((s) => /^[0-9]{1,6}$/.test(s)).includes(store);
}

// Ben goi khong duoc cam khoa Gearment hay tieu de xac thuc khac: dau hieu con giu khoa cu, bao loi de sua.
const TIEU_DE_CAM = ["x-gearment-client-key", "x-gearment-client-secret", "authorization", "cookie"];

export function coTieuDeCam(request) {
  return TIEU_DE_CAM.some((t) => request.headers.has(t));
}
