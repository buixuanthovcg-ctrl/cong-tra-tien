// Duong y dinh tra tien: cua DUY NHAT cua cong toi lenh duyet nhap Gearment.
//   POST /y-dinh {nha_in, store, ma_nhap, ly_do, phien} : cong TU doc nhap o nha in, xet luat, trong luat thi duyet.
//   GET  /y-dinh/<id>                                   : xem 1 y dinh (khong-ro thi doi chieu lai voi nha in, chi doc).
//   GET  /y-dinh/chuong                                 : cac y dinh qua 2 gio chua ro ket qua.
// Tien, Ref, trang thai lay tu nha in, khong tin ben goi. Khong luu / ghi nhat ky du lieu khach.

import { traJson, traLoi } from "./phan-hoi.mjs";
import { xacMinhBen, benDuocDungStore, coTieuDeCam } from "./khoa-xin.mjs";
import { coDonTheoRef, docLuongGioiHan, docNhap, duyetNhap, khoaStore, tachRef } from "./gearment-goi.mjs";
import { HAN_CHUONG_MS, KHONG_XET_LAI } from "./so-cai.mjs";

const THAN_TOI_DA = 4096;
const TRUONG = ["nha_in", "store", "ma_nhap", "ly_do", "phien"];

// Tran do owner dat o Secret (cent, vd 6000 = 60 USD). Thieu / sai khuon = null = khong tu tra don nao.
function docTran(env, ten) {
  const v = env[ten];
  return typeof v === "string" && /^[1-9][0-9]{0,7}$/.test(v) ? Number(v) : null;
}

async function goiSo(env, lenh) {
  const tl = await env.SO_CAI.get(env.SO_CAI.idFromName("so-cai")).fetch("https://so-cai/", { method: "POST", body: JSON.stringify(lenh) });
  if (!tl.ok) throw new Error("so-cai-loi");
  return (await tl.json()).kq;
}

function traYDinh(y, luc) {
  const dangCho = ["da-chot", "da-gui", "khong-ro"].includes(y.trang_thai);
  const { id, nha_in, store, ma_nhap, ref, tong_cent, trang_thai, ghi_chu, tao_luc, chot_luc, cap_nhat_luc } = y;
  const ma = ["da-xac-nhan", "da-duyet-ngoai"].includes(trang_thai) ? 200 : trang_thai === "tu-choi" ? 409 : 202;
  return traJson(ma, {
    ok: ma === 200,
    y_dinh: { id, nha_in, store, ma_nhap, ref, tong_cent, trang_thai, ghi_chu, tao_luc, chot_luc, cap_nhat_luc, chuong: dangCho && chot_luc <= luc - HAN_CHUONG_MS },
  });
}

function soiThan(chu) {
  let t;
  try {
    t = JSON.parse(chu);
  } catch {
    return null;
  }
  if (!t || typeof t !== "object" || Array.isArray(t)) return null;
  if (Object.keys(t).length !== TRUONG.length || !TRUONG.every((x) => typeof t[x] === "string")) return null;
  if (!/^[1-9][0-9]{0,5}$/.test(t.store) || !/^[A-Za-z0-9_-]{1,64}$/.test(t.ma_nhap) || !/^[A-Za-z0-9_-]{1,64}$/.test(t.phien)) return null;
  const lyDo = t.ly_do.replace(/[\u0000-\u001f\u007f]/g, " ").trim();
  return lyDo.length >= 1 && lyDo.length <= 300 ? { ...t, ly_do: lyDo } : null;
}

/** da-gui / khong-ro: hoi lai nha in (nhap, roi don theo Ref). Chac chan da duyet thi len da-xac-nhan; con lai GIU nguyen, khong gui lai. */
async function doiChieu(goiRa, env, y, gio) {
  const khoa = khoaStore(env, y.store);
  if (!["da-gui", "khong-ro"].includes(y.trang_thai) || !khoa) return y;
  const n = await docNhap(goiRa, khoa, y.ma_nhap);
  if ((n && n.daDuyet === true) || (await coDonTheoRef(goiRa, khoa, y.ref)) === "co") {
    return goiSo(env, { lenh: "ket", id: y.id, den: "da-xac-nhan", ghi_chu: "doi-chieu", tong_sau: n ? n.tongCent : null, luc: gio() });
  }
  return y;
}

/** Ghi ket qua vao so; so loi thoang qua thi ghi lai 1 lan (ghi trung vo hai: `ket` doi dung luot chot). */
async function ghiKet(env, v) {
  try {
    return await goiSo(env, { lenh: "ket", ...v });
  } catch {
    return goiSo(env, { lenh: "ket", ...v });
  }
}

async function guiDuyet(goiRa, env, khoa, y, gio) {
  if (!(await goiSo(env, { lenh: "gui", id: y.id, luot: y.luot, luc: gio() }))) return goiSo(env, { lenh: "xem", id: y.id, luc: gio() });
  // Doc lai SAT truoc lenh duyet: gia / Ref / trang thai doi sau luc xet luat thi khong gui (soi Grok HIGH S10503).
  const truoc = await docNhap(goiRa, khoa, y.ma_nhap);
  if (truoc && truoc.daDuyet === true) {
    return ghiKet(env, { id: y.id, luot: y.luot, den: "da-xac-nhan", ghi_chu: "duyet-ngoai-truoc-khi-gui", tong_sau: truoc.tongCent, luc: gio() });
  }
  if (!truoc || truoc.trangThai !== "DRAFT" || truoc.daDuyet !== false || truoc.tongCent !== y.tong_cent || truoc.ref !== y.ref) {
    return ghiKet(env, { id: y.id, luot: y.luot, den: "tu-choi", ghi_chu: "nhap-doi-truoc-khi-gui", tong_sau: null, luc: gio() });
  }
  const kq = await duyetNhap(goiRa, khoa, y.ma_nhap);
  // Doc lai sau khi goi: lay tong that da duyet, va chi nha dau khi nha in noi ro nhap van CHUA duyet.
  const n = await docNhap(goiRa, khoa, y.ma_nhap);
  let den = "khong-ro";
  let ghiChu = `http-${kq.ma}`;
  if (kq.ket === "da-duyet" || (n && n.daDuyet === true)) {
    den = "da-xac-nhan";
    if (n && n.tongCent !== null && n.tongCent !== y.tong_cent) ghiChu = `tong-doi-tu-${y.tong_cent}`;
  } else if (kq.ket === "tu-choi" && n && n.trangThai === "DRAFT" && n.daDuyet === false) {
    den = "tu-choi";
  }
  return ghiKet(env, { id: y.id, luot: y.luot, den, ghi_chu: ghiChu, tong_sau: den === "da-xac-nhan" && n ? n.tongCent : null, luc: gio() });
}

export async function xuLyYDinh(request, env, deps = {}) {
  const goiRa = deps.fetch || fetch;
  const gio = deps.gio || Date.now;
  const url = new URL(request.url);
  const pt = request.method.toUpperCase();
  const taoMoi = url.pathname === "/y-dinh";
  if (pt !== (taoMoi ? "POST" : "GET")) return traLoi(405, "phuong-thuc-khong-cho-phep", { allow: taoMoi ? "POST" : "GET" });

  const ben = await xacMinhBen(request, env);
  if (!ben) return traLoi(401, "khoa-xin-sai");
  if (coTieuDeCam(request)) return traLoi(400, "khong-gui-khoa-nha-in-qua-cong");
  if (url.search !== "") return traLoi(400, "khong-nhan-query");
  if (!env.SO_CAI) return traLoi(503, "chua-co-so-cai");

  if (!taoMoi) {
    const id = url.pathname.slice("/y-dinh/".length);
    if (id === "chuong") {
      const ds = await goiSo(env, { lenh: "chuong", luc: gio() });
      const cuaBen = ds.filter((y) => benDuocDungStore(env, ben, y.store));
      return traJson(200, { ok: true, chuong: cuaBen.map((y) => ({ id: y.id, store: y.store, ma_nhap: y.ma_nhap, tong_cent: y.tong_cent, chot_luc: y.chot_luc })) });
    }
    if (!/^[0-9a-f-]{36}$/.test(id)) return traLoi(404, "khong-co-y-dinh");
    const y = await goiSo(env, { lenh: "xem", id, luc: gio() });
    if (!y || !benDuocDungStore(env, ben, y.store)) return traLoi(404, "khong-co-y-dinh");
    return traYDinh(await doiChieu(goiRa, env, y, gio), gio());
  }

  let doc;
  try {
    doc = await docLuongGioiHan(request.body, THAN_TOI_DA);
  } catch {
    return traLoi(400, "than-dut-giua-chung");
  }
  if (!doc.ok) return traLoi(413, "than-qua-lon");
  const t = soiThan(new TextDecoder().decode(doc.bytes));
  if (!t) return traLoi(400, "than-khong-hop-le");
  if (t.nha_in !== "gearment") return traLoi(400, "nha-in-chua-ho-tro");
  if (!benDuocDungStore(env, ben, t.store)) return traLoi(403, "store-khong-thuoc-ben");
  const khoa = khoaStore(env, t.store);
  if (!khoa) return traLoi(503, "chua-co-khoa-store");

  const ket = (y) => {
    console.log(JSON.stringify({ cong: "y-dinh", ben, store: t.store, id: y.id, trang_thai: y.trang_thai, ghi_chu: y.ghi_chu }));
    return traYDinh(y, gio());
  };
  const cu = await goiSo(env, { lenh: "xem", nha_in: t.nha_in, store: t.store, ma_nhap: t.ma_nhap, luc: gio() });
  // Da chot / da tra thi tra theo so ngay: nhap da luu tru hay mat o nha in khong duoc bien thanh loi "chua tra" (soi opus MED).
  if (cu && KHONG_XET_LAI.includes(cu.trang_thai)) return ket(await doiChieu(goiRa, env, cu, gio));

  const n = await docNhap(goiRa, khoa, t.ma_nhap);
  if (!n) return traLoi(502, "khong-doc-duoc-nhap");
  const r = tachRef(n.ref);
  if (r && r.store !== t.store) return traLoi(409, "ref-khac-store");
  const daDuyet = n.daDuyet === true; // trang thai nao cung ghi so, de nhap khac cung don khong tu tra
  const them = []; // ly do ngoai luat thay o nha in: van ghi so + giu dau, vi owner co the duyet tay nhap nay (soi opus MED)
  if (!daDuyet) {
    if (n.daDuyet === false && ["DELETED", "ARCHIVED"].includes(n.trangThai)) return traLoi(409, "nhap-khong-duyet-duoc");
    if (n.trangThai !== "DRAFT" || n.daDuyet !== false) them.push("nhap-khong-duyet-duoc");
    if (n.tongCent === null || n.tongCent <= 0) them.push("nhap-chua-dinh-gia");
    const coDon = r && them.length === 0 ? await coDonTheoRef(goiRa, khoa, n.ref) : "khong";
    if (coDon !== "khong") them.push(coDon === "co" ? "da-co-don-cung-ref" : "khong-doc-duoc-don");
  }
  const kq = await goiSo(env, {
    lenh: "chot", id_moi: crypto.randomUUID(), ben, ...t, ref: n.ref, khoa: r ? r.khoa : [], tong_cent: n.tongCent, da_duyet: daDuyet, them,
    tran_don: docTran(env, "TRAN_DON_CENT"), tran_ngay: docTran(env, "TRAN_NGAY_CENT"), luc: gio(),
  });
  if (!kq.gui) return ket(kq.y_dinh);
  const viec = guiDuyet(goiRa, env, khoa, kq.y_dinh, gio);
  // Ben goi ngat ket noi giua chung: van lam not lenh duyet + ghi so.
  if (deps.ctx) deps.ctx.waitUntil(viec.catch(() => {}));
  return ket(await viec);
}
