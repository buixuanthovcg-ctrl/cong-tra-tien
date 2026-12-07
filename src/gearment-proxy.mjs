// Proxy Gearment: /gm/v3/<duong> -> https://apiv2.gearment.com/integration-handler/api/v3/<duong>.
// Ben goi dua khoa xin (x-cong-ben, x-cong-khoa) + store (x-cong-store); cong tu gan khoa Gearment cua store tu Secret
// GM_KEY_S<store> / GM_SECRET_S<store> (owner go tren dashboard dien thoai). Ben goi khong bao gio cam khoa Gearment.

import { traLoi } from "./phan-hoi.mjs";
import { xacMinhBen } from "./khoa-xin.mjs";
import { phanLoaiGm, soiThanNhapGm } from "./gearment-danh-sach.mjs";

export const TIEN_TO_GM = "/gm/v3";
const GOC_GM = "https://apiv2.gearment.com/integration-handler/api/v3";
const THAN_TOI_DA = 256 * 1024;
const QUERY_TOI_DA = 2048;
const HAN_GOI_MS = 25_000;

function khoaStore(env, store) {
  const k = env ? env[`GM_KEY_S${store}`] : undefined;
  const s = env ? env[`GM_SECRET_S${store}`] : undefined;
  if (typeof k !== "string" || typeof s !== "string" || k.length === 0 || s.length === 0) return null;
  return { k, s };
}

function ghiNhatKy(dong) {
  // Chi ghi mau duong + ma trang thai, khong ghi ma don, than, khoa.
  console.log(JSON.stringify({ cong: "gm", ...dong }));
}

/** Xu ly 1 lenh duoi /gm/v3. `deps.fetch` thay duoc trong test (endpoint gia). */
export async function xuLyGm(request, env, deps = {}) {
  const goiRa = deps.fetch || fetch;
  const url = new URL(request.url);
  const pt = request.method.toUpperCase();
  const duongCon = url.pathname.slice(TIEN_TO_GM.length) || "/";

  if (pt !== "GET" && pt !== "POST") return traLoi(405, "phuong-thuc-khong-cho-phep", { allow: "GET, POST" });

  const ben = await xacMinhBen(request, env);
  if (!ben) return traLoi(401, "khoa-xin-sai");

  // Ben goi khong duoc cam khoa Gearment hay tieu de xac thuc khac: dau hieu con giu khoa cu, bao loi de sua.
  for (const t of ["x-gearment-client-key", "x-gearment-client-secret", "authorization", "cookie"]) {
    if (request.headers.has(t)) return traLoi(400, "khong-gui-khoa-nha-in-qua-cong");
  }

  const phanLoai = phanLoaiGm(pt, duongCon);
  if (phanLoai.loai === "tra-tien") {
    ghiNhatKy({ ben, pt, mau: phanLoai.mau, ket: "chan-tra-tien" });
    return traLoi(403, "phai-qua-y-dinh");
  }
  if (phanLoai.loai !== "cho-qua") {
    ghiNhatKy({ ben, pt, ket: "chan-ngoai-danh-sach" });
    return traLoi(403, "khong-trong-danh-sach");
  }
  if (url.search.length > QUERY_TOI_DA) return traLoi(414, "query-qua-dai");

  const store = (request.headers.get("x-cong-store") || "").trim();
  if (!/^[0-9]{1,6}$/.test(store)) return traLoi(400, "thieu-store");
  const khoa = khoaStore(env, store);
  if (!khoa) return traLoi(503, "chua-co-khoa-store");

  let than;
  if (pt === "POST") {
    const dai = Number(request.headers.get("content-length") || "0");
    if (dai > THAN_TOI_DA) return traLoi(413, "than-qua-lon");
    const buf = await request.arrayBuffer();
    if (buf.byteLength > THAN_TOI_DA) return traLoi(413, "than-qua-lon");
    than = new TextDecoder().decode(buf);
    if (phanLoai.soiThan === "nhap-giu-cho-duyet") {
      const kq = soiThanNhapGm(than);
      if (!kq.ok) {
        ghiNhatKy({ ben, pt, mau: phanLoai.mau, ket: "chan-than", loi: kq.loi });
        return traLoi(403, kq.loi);
      }
      than = kq.thanGui;
    }
  }

  const tieuDe = new Headers({
    "X-Gearment-Client-Key": khoa.k,
    "X-Gearment-Client-Secret": khoa.s,
    accept: "application/json",
  });
  if (pt === "POST") tieuDe.set("content-type", "application/json");

  let tl;
  try {
    tl = await goiRa(GOC_GM + duongCon + url.search, {
      method: pt,
      headers: tieuDe,
      body: pt === "POST" ? than : undefined,
      // Khong di theo chuyen huong: fetch se mang khoa Gearment sang host khac.
      redirect: "manual",
      signal: AbortSignal.timeout(HAN_GOI_MS),
    });
  } catch (e) {
    ghiNhatKy({ ben, pt, mau: phanLoai.mau, ket: "loi-mang", ten: e && e.name });
    // Lenh POST da gui ma khong co tra loi: khong biet nha in da nhan chua. Ben goi KHONG tu gui lai.
    return traLoi(504, pt === "POST" ? "khong-ro-da-gui" : "nha-in-khong-tra-loi");
  }

  if (tl.status >= 300 && tl.status < 400) {
    ghiNhatKy({ ben, pt, mau: phanLoai.mau, ket: "chuyen-huong", ma: tl.status });
    return traLoi(502, "nha-in-chuyen-huong");
  }
  ghiNhatKy({ ben, pt, mau: phanLoai.mau, ket: "da-goi", ma: tl.status });
  // Chi chuyen than + content-type. Bo moi tieu de khac cua nha in (set-cookie, ...).
  const headers = new Headers({ "cache-control": "no-store", "x-content-type-options": "nosniff" });
  const ct = tl.headers.get("content-type");
  if (ct) headers.set("content-type", ct);
  const khongThan = tl.status === 204 || tl.status === 205;
  return new Response(khongThan ? null : tl.body, { status: tl.status, headers });
}
