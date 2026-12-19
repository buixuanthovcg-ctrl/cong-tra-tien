// Test duong y dinh voi nha in GIA (nho trang thai nhap) + so cai chay SQLite that (node:sqlite). Khong mang, khong khoa that.
import { test } from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { SoCai, xuLy } from "../src/index.mjs";
import { docTienCent, tachRef } from "../src/gearment-goi.mjs";

const KHOA = "khoa-xin-gia-backend-0123456789abcdef";
const LUC0 = Date.parse("2026-12-18T03:00:00Z"); // 10:00 gio VN

/** Namespace Durable Object gia: 1 the hien, SQLite that, giao dich that. */
function soCaiGia() {
  const db = new DatabaseSync(":memory:");
  const storage = {
    sql: {
      exec(cau, ...ts) {
        if (ts.length === 0 && /;\s*\S/.test(cau)) { db.exec(cau); return { toArray: () => [] }; }
        const r = db.prepare(cau).all(...ts).map((x) => ({ ...x }));
        return { toArray: () => r };
      },
    },
    transactionSync(f) {
      db.exec("BEGIN");
      try { const r = f(); db.exec("COMMIT"); return r; } catch (e) { db.exec("ROLLBACK"); throw e; }
    },
  };
  const doi = new SoCai({ storage });
  return { db, idFromName: (t) => t, get: () => ({ fetch: (u, i) => doi.fetch(new Request(u, i)) }) };
}

/** Nha in gia: nhap = { ma: {ref, cent, status, is_approved} }; duyet(ma) tra Response hoac nem. */
function nhaIn(nhap, { duyet, don = [] } = {}) {
  const goi = [];
  const f = async (url, init) => {
    const u = new URL(url);
    const p = u.pathname.replace("/integration-handler/api/v3", "");
    goi.push(`${init.method} ${p}`);
    let m = /^\/orders\/draft\/([^/]+)\/approve$/.exec(p);
    if (m) {
      if (duyet) return duyet(nhap[m[1]]);
      Object.assign(nhap[m[1]], { is_approved: true, status: "VENDOR_ORDER_DRAFT_STATUS_AWAITING_CHECKOUT" });
      return Response.json({ status: "success", is_approved: true });
    }
    m = /^\/orders\/draft\/([^/]+)$/.exec(p);
    if (m) {
      const n = nhap[m[1]];
      if (!n) return Response.json({ message: "not found" }, { status: 404 });
      return Response.json({ data: {
        order_id: n.ma || m[1], reference_id: n.ref, status: n.status ?? "VENDOR_ORDER_DRAFT_STATUS_DRAFT", is_approved: n.is_approved ?? false,
        order_total: n.tien ?? { currency_code: "USD", units: String(Math.floor(n.cent / 100)), nanos: n.cent % 100 },
        addresses: [{ name: "KHACH BI MAT" }] } });
    }
    if (p === "/orders") return Response.json({ data: don.filter((d) => d.reference_id === u.searchParams.get("filter.reference_ids")) });
    throw new Error("duong la " + p);
  };
  return { goi, f, soDuyet: () => goi.filter((g) => g.endsWith("/approve")).length };
}

function dung(nhap, tuyChon = {}) {
  const env = {
    KHOA_XIN_BACKEND: KHOA, STORE_CHO_BACKEND: "74,77", KHOA_XIN_CSKH: KHOA + "cskh", STORE_CHO_CSKH: "1",
    GM_KEY_S74: "k", GM_SECRET_S74: "s", GM_KEY_S77: "k", GM_SECRET_S77: "s", TRAN_DON_CENT: "6000", TRAN_NGAY_CENT: "10000",
    SO_CAI: soCaiGia(), ...tuyChon.env,
  };
  const ni = nhaIn(nhap, tuyChon);
  const dh = { luc: LUC0 };
  const goi = async (pt, duong, than, { ben = "backend", khoa = KHOA, tieuDe = {} } = {}) => {
    const req = new Request("https://cong.example" + duong, {
      method: pt, headers: { "x-cong-ben": ben, "x-cong-token": khoa, ...tieuDe },
      body: than === undefined ? undefined : typeof than === "string" ? than : JSON.stringify(than),
    });
    const res = await xuLy(req, env, { fetch: (...a) => ni.f(...a), gio: () => dh.luc });
    return { ma: res.status, j: await res.json() };
  };
  const xin = (ma_nhap, them = {}, tc) => goi("POST", "/y-dinh", { nha_in: "gearment", store: "74", ma_nhap, ly_do: "don khach", phien: "S1", ...them }, tc);
  return { env, ni, dh, goi, xin };
}

const REF = "4259700432-gm-s74-o900-ld1s2c3z4";

test("trong luat: doc nhap, duyet dung 1 lan, da-xac-nhan; xin lai khong duyet lan 2; khong lo du lieu khach", async () => {
  const { ni, xin } = dung({ N1: { ref: REF, cent: 1349 } });
  const a = await xin("N1");
  assert.equal(a.ma, 200);
  assert.equal(a.j.y_dinh.trang_thai, "da-xac-nhan");
  assert.equal(a.j.y_dinh.tong_cent, 1349);
  assert.ok(!JSON.stringify(a.j).includes("KHACH"));
  const b = await xin("N1");
  assert.equal(b.j.y_dinh.id, a.j.y_dinh.id);
  assert.equal(ni.soDuyet(), 1);
});

test("T-c1: nhap thu 2 cung don (khac ma nhap, in lai -r2, bo ma kenh, doi id don) deu cho-owner, khong duyet", async () => {
  const { ni, xin } = dung({
    N1: { ref: REF, cent: 1349 }, N2: { ref: "4259700432-gm-s74-o900-ld9s9c9z9", cent: 1000 }, N3: { ref: REF + "-r2", cent: 1000 },
    N4: { ref: "gm-s74-o900-ld1", cent: 1000 }, N5: { ref: "4259700432-gm-s74-o901-ld1", cent: 1000 }, N6: { ref: "777-gm-s74-o902-ld1", cent: 1000 },
  });
  assert.equal((await xin("N1")).j.y_dinh.trang_thai, "da-xac-nhan");
  for (const n of ["N2", "N3", "N4", "N5"]) {
    const r = await xin(n);
    assert.equal(r.ma, 202, n);
    assert.equal(r.j.y_dinh.trang_thai, "cho-owner", n);
    assert.equal(r.j.y_dinh.ghi_chu, "don-da-co-dau-tra", n);
  }
  assert.equal(ni.soDuyet(), 1);
  assert.equal((await xin("N6")).j.y_dinh.trang_thai, "da-xac-nhan"); // doi chung: don khac van qua
});

test("T-c1b: 2 nhap cung don va 2 lenh cung nhap gui CUNG LUC: chi duyet 1 lan", async () => {
  const { ni, xin } = dung({ N1: { ref: REF, cent: 1000 }, N2: { ref: REF + "-r2", cent: 1000 } });
  await Promise.all([xin("N1"), xin("N2"), xin("N1"), xin("N2")]);
  assert.equal(ni.soDuyet(), 1);
});

test("T-c5: het han / 5xx / 409 / 200 khong is_approved = khong-ro, khong gui lai, giu dau, chuong sau 2 gio", async () => {
  const ca = [() => { throw new Error("TimeoutError"); }, () => new Response("x", { status: 502 }), () => Response.json({}, { status: 409 }),
    () => Response.json({ is_approved: false, message: "dang xac minh" }), () => new Response(null, { status: 302, headers: { location: "https://x" } })];
  for (const duyet of ca) {
    const { ni, xin, dh, goi } = dung({ N1: { ref: REF, cent: 1000 }, N2: { ref: REF + "-r2", cent: 1000 } }, { duyet });
    const a = await xin("N1");
    assert.equal(a.ma, 202);
    assert.equal(a.j.y_dinh.trang_thai, "khong-ro");
    assert.equal((await xin("N1")).j.y_dinh.trang_thai, "khong-ro");
    assert.equal((await xin("N2")).j.y_dinh.ghi_chu, "don-da-co-dau-tra");
    dh.luc = LUC0 + 2 * 3600_000 - 1;
    assert.equal((await goi("GET", "/y-dinh/chuong")).j.chuong.length, 0);
    dh.luc = LUC0 + 2 * 3600_000;
    assert.deepEqual((await goi("GET", "/y-dinh/chuong")).j.chuong.map((y) => y.ma_nhap), ["N1"]);
    assert.equal((await goi("GET", "/y-dinh/" + a.j.y_dinh.id)).j.y_dinh.chuong, true);
    assert.equal(ni.soDuyet(), 1);
  }
});

test("khong-ro doi chieu: nhap bao da duyet, hoac da co don mang dung Ref = da-xac-nhan, khong duyet lai", async () => {
  const nhap = { N1: { ref: REF, cent: 1000 } };
  const a = dung(nhap, { duyet: () => { throw new Error("het han"); } });
  const r = await a.xin("N1");
  nhap.N1.is_approved = true;
  assert.equal((await a.goi("GET", "/y-dinh/" + r.j.y_dinh.id)).j.y_dinh.trang_thai, "da-xac-nhan");
  assert.equal(a.ni.soDuyet(), 1);

  const don = [];
  const b = dung({ N1: { ref: REF, cent: 1000 } }, { duyet: () => { throw new Error("het han"); }, don });
  assert.equal((await b.xin("N1")).j.y_dinh.trang_thai, "khong-ro");
  don.push({ reference_id: REF });
  assert.equal((await b.xin("N1")).j.y_dinh.trang_thai, "da-xac-nhan");
  assert.equal(b.ni.soDuyet(), 1);
});

test("het han nhung nha in DA duyet: doc lai thay ngay = da-xac-nhan", async () => {
  const { xin } = dung({ N1: { ref: REF, cent: 1000 } }, { duyet: (n) => { n.is_approved = true; throw new Error("het han"); } });
  assert.equal((await xin("N1")).j.y_dinh.trang_thai, "da-xac-nhan");
});

test("tu-choi chac chan (403) nha tien ngay, chinh nhap do xin lai duoc; 403 ma khong doc lai duoc nhap = khong-ro", async () => {
  let ma = 403;
  const a = dung({ N1: { ref: REF, cent: 6000 } }, { duyet: () => Response.json({ is_approved: ma === 200 }, { status: ma }) });
  const r = await a.xin("N1");
  assert.equal(r.ma, 409);
  assert.equal(r.j.y_dinh.trang_thai, "tu-choi");
  ma = 200;
  assert.equal((await a.xin("N1")).j.y_dinh.trang_thai, "da-xac-nhan");

  const nhap = { N1: { ref: REF, cent: 1000 } };
  const b = dung(nhap, { duyet: () => { delete nhap.N1; return Response.json({}, { status: 403 }); } });
  assert.equal((await b.xin("N1")).j.y_dinh.trang_thai, "khong-ro");
});

test("tran don / tran ngay / chua dat tran / Ref khac khuon = cho-owner, khong duyet", async () => {
  const don = (i, cent) => ({ ref: `gm-s74-o${i}-ld1`, cent });
  const a = dung({ A: don(1, 6000), B: don(2, 4001), C: don(3, 4000), D: don(4, 6001), E: don(5, 1), M: { ref: "#manual-1", cent: 100 } });
  assert.equal((await a.xin("D")).j.y_dinh.ghi_chu, "vuot-tran-don");
  assert.equal((await a.xin("M")).j.y_dinh.ghi_chu, "ref-khac-khuon");
  assert.equal((await a.xin("A")).j.y_dinh.trang_thai, "da-xac-nhan"); // dung bang tran don
  assert.equal((await a.xin("B")).j.y_dinh.ghi_chu, "vuot-tran-ngay");
  assert.equal((await a.xin("C")).j.y_dinh.trang_thai, "da-xac-nhan"); // dung bang tran ngay
  assert.equal((await a.xin("E")).j.y_dinh.ghi_chu, "vuot-tran-ngay");
  assert.equal(a.ni.soDuyet(), 2);
  a.dh.luc = Date.parse("2026-12-18T16:59:59Z"); // 23:59:59 gio VN, van ngay 18
  assert.equal((await a.xin("E")).j.y_dinh.trang_thai, "cho-owner");
  a.dh.luc += 1000; // sang ngay 19 gio VN
  assert.equal((await a.xin("E")).j.y_dinh.trang_thai, "da-xac-nhan");
  for (const env of [{ TRAN_DON_CENT: undefined }, { TRAN_NGAY_CENT: undefined }, { TRAN_DON_CENT: "60.00" }, { TRAN_NGAY_CENT: "-1" }, { TRAN_NGAY_CENT: 10000 }]) {
    const b = dung({ A: don(1, 100) }, { env });
    assert.equal((await b.xin("A")).j.y_dinh.ghi_chu, "chua-dat-tran");
    assert.equal(b.ni.soDuyet(), 0);
  }
});

test("khong-ro van tinh vao tran ngay", async () => {
  const { xin } = dung({ A: { ref: "gm-s74-o1-l", cent: 6000 }, B: { ref: "gm-s74-o2-l", cent: 4001 } }, { duyet: () => { throw new Error("x"); } });
  assert.equal((await xin("A")).j.y_dinh.trang_thai, "khong-ro");
  assert.equal((await xin("B")).j.y_dinh.ghi_chu, "vuot-tran-ngay");
});

test("tong doi giua luc doc va luc duyet: ghi tong that vao tran ngay", async () => {
  const { xin } = dung({ A: { ref: "gm-s74-o1-l", cent: 1000 }, B: { ref: "gm-s74-o2-l", cent: 1000 } },
    { duyet: (n) => { n.cent = 9500; n.is_approved = true; return Response.json({ is_approved: true }); } });
  const a = await xin("A");
  assert.equal(a.j.y_dinh.tong_cent, 9500);
  assert.equal(a.j.y_dinh.ghi_chu, "tong-doi-tu-1000");
  assert.equal((await xin("B")).j.y_dinh.ghi_chu, "vuot-tran-ngay");
});

test("nhap la: sai ma, khac store, da xoa / luu tru = loi, khong ghi so", async () => {
  const ca = [
    [{ ma: "KHAC", ref: REF, cent: 1 }, 502, "khong-doc-duoc-nhap"], [{ ref: "gm-s77-o1-ld1", cent: 1 }, 409, "ref-khac-store"],
    [{ ref: REF, cent: 1, status: 5 }, 409, "nhap-khong-duyet-duoc"], [{ ref: REF, cent: 1, status: 6 }, 409, "nhap-khong-duyet-duoc"],
  ];
  for (const [n, ma, loi] of ca) {
    const { ni, xin, env } = dung({ N1: n });
    const r = await xin("N1");
    assert.equal(r.ma, ma, loi);
    assert.equal(r.j.loi, loi);
    assert.equal(ni.soDuyet(), 0);
    assert.equal(env.SO_CAI.db.prepare("SELECT COUNT(*) AS n FROM y_dinh").get().n, 0);
  }
});

test("nhap mau thuan / chua co gia / tien la = cho-owner, khong duyet, CO giu dau: nhap 2 cung don khong tu tra; het loi thi nhap 1 xin lai duoc", async () => {
  const ca = [
    [{ status: "LA" }, "nhap-khong-duyet-duoc"], [{ status: 3 }, "nhap-khong-duyet-duoc"], [{ is_approved: "false" }, "nhap-khong-duyet-duoc"],
    [{ cent: 0 }, "nhap-chua-dinh-gia"], [{ tien: { currency_code: "VND", units: 5 } }, "nhap-chua-dinh-gia"], [{ tien: { nanos: 5 } }, "nhap-chua-dinh-gia"],
  ];
  for (const [hong, ghiChu] of ca) {
    const tot = { ref: REF, cent: 100 };
    const nhap = { N1: { ...tot, ...hong } };
    const { ni, xin } = dung(nhap);
    const r = await xin("N1");
    assert.equal(r.ma, 202, JSON.stringify(hong));
    assert.equal(r.j.y_dinh.trang_thai, "cho-owner");
    assert.equal(r.j.y_dinh.ghi_chu, ghiChu);
    nhap.N1 = { ...tot };
    if (hong.status === 3) { // doi chung: nhap 1 het loi, chua co nhap khac xen vao thi tu tra duoc
      assert.equal((await xin("N1")).j.y_dinh.trang_thai, "da-xac-nhan");
      continue;
    }
    nhap.N2 = { ref: REF + "-r2", cent: 100 };
    assert.equal((await xin("N2")).j.y_dinh.ghi_chu, "don-da-co-dau-tra");
    assert.equal(ni.soDuyet(), 0);
  }
});

test("nhap da duyet ngoai cong: ghi dau, khong goi duyet, nhap thu 2 cua don do bi chan", async () => {
  const { ni, xin } = dung({ N1: { ref: REF, cent: 1000, status: 4, is_approved: true }, N2: { ref: REF + "-r2", cent: 1000 } });
  const a = await xin("N1");
  assert.equal(a.ma, 200);
  assert.equal(a.j.y_dinh.trang_thai, "da-duyet-ngoai");
  assert.equal((await xin("N2")).j.y_dinh.ghi_chu, "don-da-co-dau-tra");
  assert.equal(ni.soDuyet(), 0);
});

test("chet giua chung qua 5 phut: da-gui = khong-ro, khong gui lai; da-chot = chua gui, xin lai duoc duyet 1 lan", async () => {
  for (const [tt, sau, soLan] of [["da-gui", "khong-ro", 0], ["da-chot", "da-xac-nhan", 1]]) {
    const { xin, env } = dung({ N1: { ref: REF, cent: 1000 } });
    await xin("N1");
    env.SO_CAI.db.prepare("UPDATE y_dinh SET trang_thai = ?").run(tt);
    const nhapLai = dung({ N1: { ref: REF, cent: 1000 } }, { env: { SO_CAI: env.SO_CAI } });
    nhapLai.dh.luc = LUC0 + 5 * 60_000 - 1;
    assert.equal((await nhapLai.xin("N1")).j.y_dinh.trang_thai, tt);
    assert.equal(nhapLai.ni.soDuyet(), 0);
    nhapLai.dh.luc = LUC0 + 5 * 60_000;
    assert.equal((await nhapLai.xin("N1")).j.y_dinh.trang_thai, sau);
    assert.equal(nhapLai.ni.soDuyet(), soLan);
  }
});

test("H1: nhap dau cho-owner / tu-choi roi owner duyet tay, nhap thu 2 cung don KHONG duoc tu tra", async () => {
  const nhap = { A: { ref: "gm-s74-o12-l1", cent: 7000 }, B: { ref: "gm-s74-o12-l1-r2", cent: 5000 } };
  const a = dung(nhap);
  assert.equal((await a.xin("A")).j.y_dinh.ghi_chu, "vuot-tran-don");
  nhap.A.is_approved = true;
  assert.equal((await a.xin("B")).j.y_dinh.ghi_chu, "don-da-co-dau-tra");
  assert.equal(a.ni.soDuyet(), 0);
  assert.equal((await a.xin("A")).j.y_dinh.trang_thai, "da-duyet-ngoai");

  const b = dung({ A: { ref: "gm-s74-o12-l1", cent: 100 }, B: { ref: "gm-s74-o12-l1-r2", cent: 100 } }, { duyet: () => Response.json({}, { status: 403 }) });
  assert.equal((await b.xin("A")).j.y_dinh.trang_thai, "tu-choi");
  assert.equal((await b.xin("B")).j.y_dinh.ghi_chu, "don-da-co-dau-tra");
  assert.equal(b.ni.soDuyet(), 1);
});

test("H1b: da co don mang dung Ref, hoac khong doc duoc danh sach don (500, thieu data, bo loc tra don khac) = cho-owner + giu dau, khong duyet", async () => {
  const a = dung({ A: { ref: REF, cent: 100 } }, { don: [{ reference_id: REF }] });
  assert.equal((await a.xin("A")).j.y_dinh.ghi_chu, "da-co-don-cung-ref");
  assert.equal(a.ni.soDuyet(), 0);
  for (const hong of [() => new Response("x", { status: 500 }), () => Response.json({ paging: {} }), () => Response.json({ data: [{ reference_id: "khac" }] })]) {
    const b = dung({ A: { ref: REF, cent: 100 }, B: { ref: REF + "-r2", cent: 100 } });
    const f = b.ni.f;
    b.ni.f = async (url, init) => (new URL(url).pathname.endsWith("/orders") ? hong() : f(url, init));
    assert.equal((await b.xin("A")).j.y_dinh.ghi_chu, "khong-doc-duoc-don");
    b.ni.f = f;
    assert.equal((await b.xin("B")).j.y_dinh.ghi_chu, "don-da-co-dau-tra");
    assert.equal(b.ni.soDuyet(), 0);
  }
});

test("G3: gia / Ref / trang thai nhap doi sau luc xet luat: KHONG gui lenh duyet; xin lai thi xet theo gia moi", async () => {
  const ca = [
    [(n) => { n.cent = 50000; }, "tu-choi", "vuot-tran-don,vuot-tran-ngay"], [(n) => { n.ref = "gm-s74-o5-l1"; }, "tu-choi", null],
    [(n) => { n.status = "VENDOR_ORDER_DRAFT_STATUS_DELETED"; }, "tu-choi", null], [(n) => { n.ma = "KHAC"; }, "tu-choi", null],
    [(n) => { n.is_approved = true; n.cent = 1200; }, "da-xac-nhan", null],
  ];
  for (const [doi, mong, sau] of ca) {
    const nhap = { N1: { ref: REF, cent: 1000 } };
    const { ni, xin } = dung(nhap);
    const f = ni.f;
    ni.f = async (url, init) => { const r = await f(url, init); if (new URL(url).pathname.endsWith("/orders")) doi(nhap.N1); return r; };
    const r = await xin("N1");
    assert.equal(r.j.y_dinh.trang_thai, mong, String(doi));
    assert.equal(r.j.y_dinh.ghi_chu, mong === "tu-choi" ? "nhap-doi-truoc-khi-gui" : "duyet-ngoai-truoc-khi-gui");
    if (mong === "da-xac-nhan") assert.equal(r.j.y_dinh.tong_cent, 1200);
    ni.f = f;
    if (sau) assert.equal((await xin("N1")).j.y_dinh.ghi_chu, sau);
    assert.equal(ni.soDuyet(), 0);
  }
});

test("G4: da duyet ma ghi so loi: 1 lan thi tu ghi lai; loi han thi xin lai ra da-xac-nhan ngay, khong duyet lan 2", async () => {
  for (const soLoi of [1, 2]) {
    const { ni, xin, env } = dung({ N1: { ref: REF, cent: 1000 } });
    const that = env.SO_CAI.get;
    let con = soLoi;
    env.SO_CAI.get = () => ({ fetch: async (u, i) => { if (JSON.parse(i.body).lenh === "ket" && con-- > 0) throw new Error("dut"); return that().fetch(u, i); } });
    if (soLoi === 1) assert.equal((await xin("N1")).j.y_dinh.trang_thai, "da-xac-nhan");
    else await assert.rejects(() => xin("N1"));
    assert.equal((await xin("N1")).j.y_dinh.trang_thai, "da-xac-nhan");
    assert.equal(ni.soDuyet(), 1);
  }
});

test("M1: da tra roi ma nhap bi luu tru / mat o nha in: xin lai van bao da-xac-nhan, khong thanh loi", async () => {
  const nhap = { N1: { ref: REF, cent: 1000 } };
  const { xin, ni } = dung(nhap);
  await xin("N1");
  Object.assign(nhap.N1, { status: "VENDOR_ORDER_DRAFT_STATUS_ARCHIVED", is_approved: false });
  assert.equal((await xin("N1")).j.y_dinh.trang_thai, "da-xac-nhan");
  delete nhap.N1;
  assert.equal((await xin("N1")).ma, 200);
  assert.equal(ni.soDuyet(), 1);
});

test("L1: nhap da duyet o trang thai luu tru cung ghi dau; lenh duyet duoc giu bang waitUntil", async () => {
  const a = dung({ N1: { ref: REF, cent: 1000, status: "VENDOR_ORDER_DRAFT_STATUS_ARCHIVED", is_approved: true }, N2: { ref: REF + "-r2", cent: 1 } });
  assert.equal((await a.xin("N1")).j.y_dinh.trang_thai, "da-duyet-ngoai");
  assert.equal((await a.xin("N2")).j.y_dinh.ghi_chu, "don-da-co-dau-tra");
  const b = dung({ N1: { ref: REF, cent: 1000 } });
  const giu = [];
  const req = new Request("https://cong.example/y-dinh", { method: "POST", headers: { "x-cong-ben": "backend", "x-cong-token": KHOA },
    body: JSON.stringify({ nha_in: "gearment", store: "74", ma_nhap: "N1", ly_do: "x", phien: "S1" }) });
  await xuLy(req, b.env, { fetch: b.ni.f, gio: () => LUC0, ctx: { waitUntil: (p) => giu.push(p) } });
  assert.equal(giu.length, 1);
  assert.equal((await giu[0]).trang_thai, "da-xac-nhan");
});

test("may trang thai: gui chi tu da-chot; tu-choi khong nha dau khi da khong-ro / da-xac-nhan", async () => {
  const { env, xin } = dung({ N1: { ref: REF, cent: 1000 } });
  const id = (await xin("N1")).j.y_dinh.id;
  const so = async (lenh) => (await (await env.SO_CAI.get().fetch("https://x/", { method: "POST", body: JSON.stringify({ luc: LUC0, id, ...lenh }) })).json()).kq;
  const soDau = () => env.SO_CAI.db.prepare("SELECT COUNT(*) AS n FROM dau_tra").get().n;
  for (const tt of ["da-xac-nhan", "khong-ro"]) {
    env.SO_CAI.db.prepare("UPDATE y_dinh SET trang_thai = ?").run(tt);
    assert.equal(await so({ lenh: "gui" }), false);
    assert.equal((await so({ lenh: "ket", den: "tu-choi", ghi_chu: "" })).trang_thai, tt);
    assert.equal(soDau(), 2);
  }
});

test("quyen: khoa sai, store ngoai ben, xem y dinh cua store khac, tieu de cam, query, than la, phuong thuc", async () => {
  const { ni, xin, goi } = dung({ N1: { ref: REF, cent: 1000 } });
  const id = (await xin("N1")).j.y_dinh.id;
  const cskh = { ben: "cskh", khoa: KHOA + "cskh" };
  const n0 = ni.goi.length;
  assert.equal((await xin("N1", {}, { khoa: "sai" })).ma, 401);
  assert.equal((await xin("N1", {}, cskh)).j.loi, "store-khong-thuoc-ben");
  assert.equal((await goi("GET", "/y-dinh/" + id, undefined, cskh)).ma, 404);
  assert.equal((await goi("GET", "/y-dinh/khong-phai-id")).ma, 404);
  assert.equal((await xin("N1", {}, { tieuDe: { authorization: "x" } })).ma, 400);
  assert.equal((await goi("POST", "/y-dinh?a=1", {})).ma, 400);
  assert.equal((await goi("GET", "/y-dinh")).ma, 405);
  assert.equal((await goi("POST", "/y-dinh/" + id, {})).ma, 405);
  for (const t of [{ ma_nhap: "../x" }, { ma_nhap: "A/approve" }, { store: "074" }, { store: 74 }, { ly_do: " " }, { ly_do: "x".repeat(301) }, { them: "1" }, { tong_cent: "1" }]) {
    assert.equal((await xin("N1", t)).j.loi, "than-khong-hop-le", JSON.stringify(t));
  }
  assert.equal((await goi("POST", "/y-dinh", "[]")).ma, 400);
  assert.equal((await goi("POST", "/y-dinh", "x".repeat(5000))).ma, 413);
  assert.equal((await xin("N1", { nha_in: "printify" })).j.loi, "nha-in-chua-ho-tro");
  assert.equal(ni.goi.length, n0);
});

test("thieu so cai / thieu khoa store = 503, khong goi nha in", async () => {
  const a = dung({ N1: { ref: REF, cent: 1 } }, { env: { SO_CAI: undefined } });
  assert.equal((await a.xin("N1")).j.loi, "chua-co-so-cai");
  const b = dung({ N1: { ref: REF, cent: 1 } }, { env: { GM_KEY_S74: undefined } });
  assert.equal((await b.xin("N1")).j.loi, "chua-co-khoa-store");
  assert.equal(a.ni.goi.length + b.ni.goi.length, 0);
});

test("tachRef + docTienCent", () => {
  assert.deepEqual(tachRef("OR1268-gm-s1-o22-lh0123456789ab"), { store: "1", khoa: ["gearment|s1|o22", "gearment|s1|kOR1268"] });
  for (const r of ["", "#manual", "x gm-s1-o2-l", "a-b-gm-s1-o2-l", "gm-s1-o2-l-gm-s1-o3-l", "ds-s1-o2-l", "gm-s1-o2"]) assert.equal(tachRef(r), null, r);
  assert.equal(docTienCent({ units: "13", nanos: 49 }), 1349);
  assert.equal(docTienCent({ units: 0, nanos: 5 }), 5);
  assert.equal(docTienCent({ units: 7 }), 700);
  for (const m of [null, {}, { nanos: 5 }, { units: null, nanos: 5 }, { units: 1.5 }, { units: "-1" }, { units: 1, nanos: 100 }, { units: 1, nanos: -1 }, { units: 1, currency_code: "EUR" }, { amount: "1" }, [1]]) {
    assert.equal(docTienCent(m), null, JSON.stringify(m));
  }
});
