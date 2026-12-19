// Danh sach trang Gearment (API v3, dac ta https://developers.gearment.com/openapi.json doc 07/12/2026).
// Moi cap (phuong thuc, duong) khong co o day = chan mac dinh.
//
//   cho-qua   : doc, bao gia, tao NHAP giu cho duyet. Khong tru tien.
//   tra-tien  : lenh lam tru tien. Khoa xin KHONG BAO GIO goi duoc; chi di qua duong "y dinh" (src/y-dinh.mjs).
//
// Bay da biet (soi doi khang S5875): POST /orders/draft ma thieu `auto_approve:false` thi Gearment TU DUYET sau khi
// xac minh dia chi ("Omitted = true") = tu tru tien. Nen tao nhap chi cho qua khi than co data.auto_approve === false.

const MA = "[A-Za-z0-9_-]{1,64}"; // ma don / ma nhap: chu, so, gach. Khong cho "%", ".", "/".

const DANH_SACH = [
  { pt: "GET", mau: "/catalog", loai: "cho-qua" },
  { pt: "GET", mau: "/catalog/variants", loai: "cho-qua" },
  { pt: "GET", mau: "/catalog/variants/stock", loai: "cho-qua" },
  { pt: "GET", mau: "/catalog/variants/shipping-fee", loai: "cho-qua" },
  { pt: "GET", mau: "/orders", loai: "cho-qua" },
  { pt: "GET", mau: "/orders/draft", loai: "cho-qua" },
  { pt: "GET", mau: `/orders/draft/${MA}`, loai: "cho-qua" },
  { pt: "GET", mau: `/orders/${MA}`, loai: "cho-qua" },
  { pt: "POST", mau: "/orders/price", loai: "cho-qua" },
  { pt: "POST", mau: "/shipping/economy/coverage/check", loai: "cho-qua" },
  { pt: "POST", mau: "/orders/draft", loai: "cho-qua", soiThan: "nhap-giu-cho-duyet" },
  { pt: "POST", mau: `/orders/draft/${MA}/approve`, loai: "tra-tien" },
].map((d) => ({ ...d, re: new RegExp(`^${d.mau}$`), hien: d.mau.split(MA).join("{ma}") }));

/**
 * Phan loai 1 lenh theo (phuong thuc, duong con sau /gm/v3). Thuan, khong nem.
 * Duong co ky tu ngoai [A-Za-z0-9_/-] (vd "%", ".", "\\", ":") hoac "//" = chan, de khong lach bang ma hoa / dau cham.
 * Tra { loai: "cho-qua" | "tra-tien" | "chan", soiThan?, mau? }.
 */
export function phanLoaiGm(phuongThuc, duongCon) {
  if (typeof duongCon !== "string" || !/^\/[A-Za-z0-9_\/-]*$/.test(duongCon) || duongCon.includes("//")) {
    return { loai: "chan" };
  }
  const pt = String(phuongThuc || "").toUpperCase();
  // Lenh tra tien xet TRUOC, khong phu thuoc thu tu danh sach.
  for (const d of DANH_SACH) {
    if (d.loai === "tra-tien" && d.pt === pt && d.re.test(duongCon)) return { loai: "tra-tien", mau: d.hien };
  }
  for (const d of DANH_SACH) {
    if (d.loai === "cho-qua" && d.pt === pt && d.re.test(duongCon)) return { loai: "cho-qua", soiThan: d.soiThan, mau: d.hien };
  }
  return { loai: "chan" };
}

/**
 * Soi than lenh tao nhap Gearment. Chi cho qua khi than la JSON object, co `data` la object, va
 * data.auto_approve === false (boolean that). Khoa ten khac cua cung truong (vd "autoApprove", protojson nhan ca 2 ten)
 * = chan, de khong co 2 gia tri mau thuan. Tra { ok: true, thanGui } (than chuan hoa lai bang JSON.stringify, dung
 * cai cong da soi, khong gui chuoi goc co the chua khoa trung) hoac { ok: false, loi }.
 * Gioi han da biet: so nguyen > 2^53 trong than mat chinh xac khi chuan hoa (than nhap cua backend khong co so nhu vay:
 * ma bien the, so luong la so nho; ma don / store la chuoi).
 */
export function soiThanNhapGm(chu) {
  let than;
  try {
    than = JSON.parse(chu);
  } catch {
    return { ok: false, loi: "than-khong-phai-json" };
  }
  if (!than || typeof than !== "object" || Array.isArray(than)) return { ok: false, loi: "than-khong-hop-le" };
  // Cap tren chi duoc dung 1 khoa "data" (dac ta VendorCreateOrderDraftRequest), de "Data" / "DATA" khong ghi de
  // duoc o bo giai ma khong phan biet hoa thuong (soi opus LOW-1 S5875).
  const khoaTren = Object.keys(than);
  if (khoaTren.length !== 1 || khoaTren[0] !== "data") return { ok: false, loi: "than-chi-duoc-co-data" };
  const data = than.data;
  if (!data || typeof data !== "object" || Array.isArray(data)) return { ok: false, loi: "than-thieu-data" };
  for (const k of Object.keys(data)) {
    if (k !== "auto_approve" && k.replace(/[^a-z]/gi, "").toLowerCase() === "autoapprove") {
      return { ok: false, loi: "than-co-ten-khac-cua-auto-approve" };
    }
  }
  if (data.auto_approve !== false) return { ok: false, loi: "nhap-phai-co-auto-approve-false" };
  return { ok: true, thanGui: JSON.stringify(than) };
}
