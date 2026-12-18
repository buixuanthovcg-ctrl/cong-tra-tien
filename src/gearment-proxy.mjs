// Proxy Gearment: /gm/v3/<duong> -> https://apiv2.gearment.com/integration-handler/api/v3/<duong>.
// Ben goi dua khoa xin (x-cong-ben, x-cong-token) + store (x-cong-store); cong tu gan khoa Gearment cua store tu Secret
// GM_KEY_S<store> / GM_SECRET_S<store> (owner go tren dashboard dien thoai). Ben goi khong bao gio cam khoa Gearment.

import { traLoi } from "./phan-hoi.mjs";
import { xacMinhBen, benDuocDungStore } from "./khoa-xin.mjs";
import { phanLoaiGm, soiThanNhapGm } from "./gearment-danh-sach.mjs";

export const TIEN_TO_GM = "/gm/v3";
const GOC_GM = "https://apiv2.gearment.com/integration-handler/api/v3";
const THAN_TOI_DA = 256 * 1024;
const TRA_LOI_TOI_DA = 8 * 1024 * 1024;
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

// Doc luong co gioi han: dung ngay khi vuot tran (than chunked khong co content-length van khong lam day bo nho).
// Dung cho ca than gui len (256 KB) lan than tra loi cua nha in (8 MB, soi Codex kiem lai MED S5875). Loi luong: nem.
async function docLuongGioiHan(luong, toiDa) {
  if (!luong) return { ok: true, bytes: new Uint8Array(0) };
  const doc = luong.getReader();
  const manh = [];
  let tong = 0;
  for (;;) {
    const { done, value } = await doc.read();
    if (done) break;
    tong += value.byteLength;
    if (tong > toiDa) {
      await doc.cancel().catch(() => {});
      return { ok: false };
    }
    manh.push(value);
  }
  const gop = new Uint8Array(tong);
  let o = 0;
  for (const m of manh) {
    gop.set(m, o);
    o += m.byteLength;
  }
  return { ok: true, bytes: gop };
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
  // POST khong nhan query: bo chuyen REST -> gRPC phia nha in co the ghep query vao truong cua than (vd
  // ?data.auto_approve=true de len auto_approve:false da soi). Soi opus HIGH-1 S5875. Ap cho MOI POST.
  if (pt === "POST" && url.search !== "") {
    ghiNhatKy({ ben, pt, mau: phanLoai.mau, ket: "chan-post-co-query" });
    return traLoi(403, "post-khong-nhan-query");
  }
  if (url.search.length > QUERY_TOI_DA) return traLoi(414, "query-qua-dai");

  const store = (request.headers.get("x-cong-store") || "").trim();
  if (!/^[0-9]{1,6}$/.test(store)) return traLoi(400, "thieu-store");
  if (!benDuocDungStore(env, ben, store)) {
    ghiNhatKy({ ben, pt, mau: phanLoai.mau, ket: "chan-store-ngoai-ben" });
    return traLoi(403, "store-khong-thuoc-ben");
  }
  const khoa = khoaStore(env, store);
  if (!khoa) return traLoi(503, "chua-co-khoa-store");

  let than;
  if (pt === "POST") {
    const dai = request.headers.get("content-length");
    if (dai !== null && (!/^[0-9]{1,9}$/.test(dai) || Number(dai) > THAN_TOI_DA)) return traLoi(413, "than-qua-lon");
    let doc;
    try {
      doc = await docLuongGioiHan(request.body, THAN_TOI_DA);
    } catch {
      // Ben goi ngat luong giua chung: loi cua ben goi, chua gui gi sang nha in.
      return traLoi(400, "than-dut-giua-chung");
    }
    if (!doc.ok) return traLoi(413, "than-qua-lon");
    than = new TextDecoder().decode(doc.bytes);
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

  // Doc HET than tra loi trong cung han: khong tra 200 roi de than bi cat giua chung khi het han (soi opus LOW-3).
  let tl;
  let thanTl;
  try {
    tl = await goiRa(GOC_GM + duongCon + url.search, {
      method: pt,
      headers: tieuDe,
      body: pt === "POST" ? than : undefined,
      // Khong di theo chuyen huong: fetch se mang khoa Gearment sang host khac.
      redirect: "manual",
      signal: AbortSignal.timeout(HAN_GOI_MS),
    });
    if (tl.status >= 300 && tl.status < 400) {
      await tl.body?.cancel().catch(() => {});
      ghiNhatKy({ ben, pt, mau: phanLoai.mau, ket: "chuyen-huong", ma: tl.status });
      return traLoi(502, "nha-in-chuyen-huong");
    }
    if (tl.status === 204 || tl.status === 205) {
      thanTl = null;
    } else {
      const docTl = await docLuongGioiHan(tl.body, TRA_LOI_TOI_DA);
      if (!docTl.ok) {
        ghiNhatKy({ ben, pt, mau: phanLoai.mau, ket: "tra-loi-qua-lon", ma: tl.status });
        // POST: nha in DA tra loi (co the da tao nhap) ma cong khong chuyen duoc: ben goi tra lai theo Ref, KHONG gui lai.
        return traLoi(502, pt === "POST" ? "tra-loi-qua-lon-khong-ro-da-tao" : "tra-loi-qua-lon");
      }
      thanTl = docTl.bytes;
    }
  } catch (e) {
    ghiNhatKy({ ben, pt, mau: phanLoai.mau, ket: "loi-mang", ten: e && e.name });
    // Lenh POST da gui ma khong co / khong doc het tra loi: khong biet nha in da nhan chua. Ben goi KHONG tu gui lai.
    return traLoi(504, pt === "POST" ? "khong-ro-da-gui" : "nha-in-khong-tra-loi");
  }

  ghiNhatKy({ ben, pt, mau: phanLoai.mau, ket: "da-goi", ma: tl.status });
  // Chi chuyen than + content-type. Bo moi tieu de khac cua nha in (set-cookie, ...).
  const headers = new Headers({ "cache-control": "no-store", "x-content-type-options": "nosniff" });
  const ct = tl.headers.get("content-type");
  if (ct) headers.set("content-type", ct);
  return new Response(thanTl, { status: tl.status, headers });
}
