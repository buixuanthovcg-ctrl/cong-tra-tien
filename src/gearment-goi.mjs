// Goi Gearment tu phia cong: phan dung chung (khoa store, doc luong co tran) + 3 lenh cua duong y dinh: doc nhap,
// duyet nhap, tim don theo Ref. Khong nem; khong ghi nhat ky than tra loi (co the co dia chi khach).

export const GOC_GM = "https://apiv2.gearment.com/integration-handler/api/v3";
export const HAN_GOI_MS = 25_000;
export const TRA_LOI_TOI_DA = 8 * 1024 * 1024;

export function khoaStore(env, store) {
  const k = env ? env[`GM_KEY_S${store}`] : undefined;
  const s = env ? env[`GM_SECRET_S${store}`] : undefined;
  if (typeof k !== "string" || typeof s !== "string" || k.length === 0 || s.length === 0) return null;
  return { k, s };
}

export function tieuDeGm(khoa, coThan) {
  const h = new Headers({
    "X-Gearment-Client-Key": khoa.k,
    "X-Gearment-Client-Secret": khoa.s,
    accept: "application/json",
  });
  if (coThan) h.set("content-type", "application/json");
  return h;
}

// Doc luong co gioi han: dung ngay khi vuot tran (than chunked khong co content-length van khong lam day bo nho).
// Dung cho ca than gui len lan than tra loi cua nha in (soi Codex kiem lai MED S5875). Loi luong: nem.
export async function docLuongGioiHan(luong, toiDa) {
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

/** 1 lenh JSON toi Gearment. Tra { ma, json }: ma = 0 khi loi mang / het han; json = null khi than khong doc duoc. */
async function goiJson(goiRa, khoa, pt, duong, than) {
  let ma = 0;
  try {
    const tl = await goiRa(GOC_GM + duong, {
      method: pt,
      headers: tieuDeGm(khoa, than !== undefined),
      body: than === undefined ? undefined : JSON.stringify(than),
      redirect: "manual", // khong mang khoa sang host khac
      signal: AbortSignal.timeout(HAN_GOI_MS),
    });
    ma = tl.status;
    const doc = await docLuongGioiHan(tl.body, TRA_LOI_TOI_DA);
    return { ma, json: doc.ok ? JSON.parse(new TextDecoder().decode(doc.bytes)) : null };
  } catch {
    return { ma, json: null };
  }
}

function soNguyen(v) {
  if (v === undefined || v === null) return 0;
  const n = typeof v === "number" ? v : typeof v === "string" && /^\d{1,12}$/.test(v) ? Number(v) : NaN;
  return Number.isSafeInteger(n) ? n : null;
}

/**
 * Tien Gearment { units, nanos } -> cent. O Gearment `nanos` la CENT 0..99 (backend do that, gearment-money-strict.ts),
 * khong phai phan ty. Thieu `units` = null (chat hon backend: doan 0 do thi don lon lot tran); thieu `nanos` = 0. Khac USD, le, am, ngoai khoang = null (khong doan).
 */
export function docTienCent(m) {
  if (!m || typeof m !== "object" || Array.isArray(m) || m.units == null) return null;
  const te = m.currency_code;
  if (te != null && te !== "" && te !== "USD") return null;
  const u = soNguyen(m.units);
  const n = soNguyen(m.nanos);
  if (u === null || n === null || u < 0 || n < 0 || n > 99) return null;
  const c = u * 100 + n;
  return Number.isSafeInteger(c) ? c : null;
}

const TRANG_THAI_SO = { 2: "DRAFT", 3: "AWAITING_CHECKOUT", 4: "CHECKED_OUT", 5: "DELETED", 6: "ARCHIVED" };

/** Doc 1 nhap. Tra null khi khong doc duoc chac chan (khac 200, than la, sai ma nhap). */
export async function docNhap(goiRa, khoa, maNhap) {
  const { ma, json } = await goiJson(goiRa, khoa, "GET", `/orders/draft/${maNhap}`);
  const d = json && json.data;
  if (ma !== 200 || !d || typeof d !== "object" || d.order_id !== maNhap) return null;
  const chu = typeof d.status === "string" ? d.status.replace(/^VENDOR_ORDER_DRAFT_STATUS_/, "") : TRANG_THAI_SO[d.status];
  return {
    trangThai: Object.values(TRANG_THAI_SO).includes(chu) ? chu : null,
    daDuyet: typeof d.is_approved === "boolean" ? d.is_approved : null,
    tongCent: docTienCent(d.order_total),
    ref: typeof d.reference_id === "string" && d.reference_id.length <= 120 ? d.reference_id : "",
  };
}

// Ma loi ma nha in CHAC CHAN chua duyet. Moi ma khac (408, 409, 429, 3xx, 5xx, mat mang) = khong ro.
const TU_CHOI_CHAC = [400, 401, 403, 404, 412, 422];

/** Goi lenh duyet DUNG 1 lan, khong thu lai. Tra "da-duyet" | "tu-choi" | "khong-ro" + ma HTTP. */
export async function duyetNhap(goiRa, khoa, maNhap) {
  const { ma, json } = await goiJson(goiRa, khoa, "POST", `/orders/draft/${maNhap}/approve`, { order_id: maNhap });
  if (ma >= 200 && ma < 300 && json && json.is_approved === true) return { ket: "da-duyet", ma };
  return { ket: TU_CHOI_CHAC.includes(ma) ? "tu-choi" : "khong-ro", ma };
}

/** Da co DON (nhap da thanh don that) mang dung Ref nay chua: "co" | "khong" | "khong-ro" (khong doc duoc, hoac tra ve don
 * mang Ref khac = bo loc khong chay dung, khong chung minh duoc gi). */
export async function coDonTheoRef(goiRa, khoa, ref) {
  const { ma, json } = await goiJson(goiRa, khoa, "GET", `/orders?filter.reference_ids=${encodeURIComponent(ref)}&paging.limit=20`);
  if (ma !== 200 || !json || !Array.isArray(json.data)) return "khong-ro";
  return json.data.some((d) => d && d.reference_id === ref) ? "co" : json.data.length === 0 ? "khong" : "khong-ro";
}

/**
 * Tach Ref cua nhap do backend dung: `[<ma don kenh ban>-]gm-s<store>-o<id don>-l...[-r<lan>]`. Ref khac khuon = null.
 * Ma chong trung KHONG gom ma nhap, dong hang, lan gui: nhap thu 2 cua cung don (ke ca in lai -r2) van trung.
 * Lay ca 2 dau (ma don kenh ban VA id don): doi 1 trong 2 van trung.
 */
export function tachRef(ref) {
  const m = /^(?:([0-9A-Za-z]{1,32})-)?gm-s([0-9]{1,6})-o([0-9]{1,15})-l/.exec(ref);
  if (!m || ref.split(/gm-s[0-9]+-o/).length !== 2) return null;
  const store = String(Number(m[2]));
  const khoa = [`gearment|s${store}|o${Number(m[3])}`];
  if (m[1]) khoa.push(`gearment|s${store}|k${m[1].toUpperCase()}`);
  return { store, khoa };
}
