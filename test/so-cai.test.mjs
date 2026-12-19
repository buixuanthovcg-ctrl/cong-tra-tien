// Test rieng so cai (so-cai.mjs, SQLite that) + ham thuan cua gearment-goi.mjs.
import { test } from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { SoCai, ngayVn } from "../src/so-cai.mjs";
import { docTienCent, duyetNhap, tachRef } from "../src/gearment-goi.mjs";

const LUC0 = Date.parse("2026-12-18T03:00:00Z");
function so() {
  const db = new DatabaseSync(":memory:");
  const storage = {
    sql: { exec(c, ...ts) {
      if (ts.length === 0 && /;\s*\S/.test(c)) { db.exec(c); return { toArray: () => [] }; }
      const r = db.prepare(c).all(...ts).map((x) => ({ ...x }));
      return { toArray: () => r };
    } },
    transactionSync(f) { db.exec("BEGIN"); try { const r = f(); db.exec("COMMIT"); return r; } catch (e) { db.exec("ROLLBACK"); throw e; } },
  };
  const d = new SoCai({ storage });
  return async (lenh) => (await (await d.fetch(new Request("https://x/", { method: "POST", body: JSON.stringify({ luc: LUC0, luot: 1, ...lenh }) }))).json()).kq;
}
const chot = (n, khoa, cent, them = {}) => ({ lenh: "chot", id_moi: "id-" + n, ben: "backend", nha_in: "gearment", store: "74", ma_nhap: n, ref: "r",
  ly_do: "x", phien: "S1", khoa, tong_cent: cent, da_duyet: false, them: [], tran_don: 6000, tran_ngay: 10000, ...them });

test("chong trung theo don, khong theo ma nhap; tu-choi GIU dau: chi chinh nhap do xin lai duoc", async () => {
  const s = so();
  assert.equal((await s(chot("A", ["o1", "k1"], 1000))).gui, true);
  assert.equal((await s(chot("A", ["o1", "k1"], 1000))).gui, false);
  for (const k of [["o1"], ["o9", "k1"]]) assert.equal((await s(chot("B", k, 1))).y_dinh.ghi_chu, "don-da-co-dau-tra");
  assert.equal(await s({ lenh: "gui", id: "id-A" }), true);
  assert.equal(await s({ lenh: "gui", id: "id-A" }), false);
  assert.equal((await s({ lenh: "ket", id: "id-A", den: "tu-choi", ghi_chu: "" })).trang_thai, "tu-choi");
  assert.equal((await s(chot("C", ["o1"], 1))).y_dinh.ghi_chu, "don-da-co-dau-tra");
  const t = so();
  await t(chot("A", ["o1"], 1000));
  await t({ lenh: "gui", id: "id-A" });
  await t({ lenh: "ket", id: "id-A", den: "tu-choi", ghi_chu: "" });
  assert.equal((await t(chot("A", ["o1"], 1000))).gui, true);
});

test("nhap B duyet ngoai cong giu dau RIENG: nhap A cung don bi tu-choi khong xoa dau cua B, A xin lai khong duoc tra", async () => {
  const s = so();
  assert.equal((await s(chot("A", ["o1", "k1"], 1000))).gui, true);
  await s({ lenh: "gui", id: "id-A" });
  const b = await s(chot("B", ["o1", "k1"], 1000, { da_duyet: true }));
  assert.equal(b.y_dinh.trang_thai, "da-duyet-ngoai");
  assert.equal((await s({ lenh: "ket", id: "id-A", den: "tu-choi", ghi_chu: "" })).trang_thai, "tu-choi");
  const lai = await s(chot("A", ["o1", "k1"], 1000));
  assert.equal(lai.gui, false);
  assert.equal(lai.y_dinh.ghi_chu, "don-da-co-dau-tra");
});

test("lenh cu ghi tre tu-choi / khong-ro khong de len luot moi dang gui; luot moi van ghi duoc da-xac-nhan", async () => {
  for (const den of ["tu-choi", "khong-ro"]) {
    const s = so();
    await s(chot("A", ["o1"], 1000));
    await s({ lenh: "gui", id: "id-A" });
    await s({ lenh: "ket", id: "id-A", den: "tu-choi", ghi_chu: "" });
    assert.equal((await s(chot("A", ["o1"], 1000))).y_dinh.luot, 2);
    assert.equal(await s({ lenh: "gui", id: "id-A", luot: 2 }), true);
    assert.equal((await s({ lenh: "ket", id: "id-A", den, ghi_chu: "" })).trang_thai, "da-gui");
    assert.equal((await s({ lenh: "ket", id: "id-A", luot: 2, den: "da-xac-nhan", ghi_chu: "" })).trang_thai, "da-xac-nhan");
  }
});

test("so cai tu chan: da gui / khong-ro / da-xac-nhan / da-duyet-ngoai thi chot lai khong bao gio duoc gui", async () => {
  for (const den of [null, "khong-ro", "da-xac-nhan"]) {
    const s = so();
    await s(chot("A", ["o1"], 1000));
    await s({ lenh: "gui", id: "id-A" });
    if (den) await s({ lenh: "ket", id: "id-A", den, ghi_chu: "" });
    const lai = await s(chot("A", ["o1"], 1000));
    assert.equal(lai.gui, false, String(den));
    assert.equal(lai.y_dinh.trang_thai, den || "da-gui");
  }
  const s = so();
  await s(chot("B", ["o1"], 1000, { da_duyet: true }));
  const lai = await s(chot("B", ["o1"], 1000));
  assert.equal(lai.gui, false);
  assert.equal(lai.y_dinh.trang_thai, "da-duyet-ngoai");
});

test("tran don, tran ngay tinh ca khong-ro, sang ngay VN moi; thieu tran; Ref la", async () => {
  const s = so();
  assert.equal((await s(chot("D", ["d"], 6001))).y_dinh.ghi_chu, "vuot-tran-don");
  assert.equal((await s(chot("A", ["a"], 6000))).gui, true);
  await s({ lenh: "gui", id: "id-A" });
  await s({ lenh: "ket", id: "id-A", den: "khong-ro", ghi_chu: "http-0" });
  assert.equal((await s({ lenh: "ket", id: "id-A", den: "tu-choi", ghi_chu: "" })).trang_thai, "khong-ro");
  assert.equal((await s(chot("B", ["b"], 4001))).y_dinh.ghi_chu, "vuot-tran-ngay");
  assert.equal((await s(chot("C", ["c"], 4000))).gui, true);
  assert.equal((await s(chot("B", ["b"], 4001, { luc: Date.parse("2026-12-18T17:00:00Z") }))).gui, true);
  assert.equal((await s(chot("E", ["e"], 1, { tran_don: null }))).y_dinh.ghi_chu, "chua-dat-tran");
  assert.equal((await s(chot("F", [], 1, { luc: Date.parse("2026-12-20T00:00:00Z") }))).y_dinh.ghi_chu, "ref-khac-khuon");
  assert.equal(ngayVn(Date.parse("2026-12-18T16:59:59Z")), "2026-12-18");
});

test("chet giua chung qua 5 phut: da-chot = tu-choi (chua gui), da-gui = khong-ro; chuong dung 2 gio", async () => {
  const s = so();
  await s(chot("A", ["a"], 1));
  assert.equal(await s({ lenh: "gui", id: "id-A", luc: LUC0 + 300_000 }), false);
  assert.equal((await s({ lenh: "xem", id: "id-A" })).trang_thai, "tu-choi");
  assert.equal((await s(chot("A", ["a"], 1))).y_dinh.luot, 2);
  assert.equal(await s({ lenh: "gui", id: "id-A", luc: LUC0 + 299_999 }), false); // lenh cu (luot 1) tinh lai khong duoc gui thay luot 2
  assert.equal(await s({ lenh: "gui", id: "id-A", luot: 2, luc: LUC0 + 299_999 }), true);
  assert.equal((await s({ lenh: "xem", id: "id-A", luc: LUC0 + 300_000 })).trang_thai, "khong-ro");
  assert.equal((await s({ lenh: "chuong", luc: LUC0 + 7_199_999 })).length, 0);
  assert.equal((await s({ lenh: "chuong", luc: LUC0 + 7_200_000 })).length, 1);
});

test("ham thuan: tachRef, docTienCent, phan loai tra loi lenh duyet", async () => {
  assert.deepEqual(tachRef("OR1268-gm-s1-o22-lh01"), { store: "1", khoa: ["gearment|s1|o22", "gearment|s1|kOR1268"] });
  for (const r of ["", "#manual", "a-b-gm-s1-o2-l", "gm-s1-o2-l-gm-s1-o3-l", "gm-s1-o2"]) assert.equal(tachRef(r), null, r);
  assert.equal(docTienCent({ units: "13", nanos: 49 }), 1349);
  for (const m of [null, {}, { units: 1.5 }, { units: "-1" }, { units: 1, nanos: 100 }, { units: 1, currency_code: "EUR" }]) assert.equal(docTienCent(m), null);
  const g = (ma, than) => duyetNhap(async () => Response.json(than, { status: ma }), { k: "k", s: "s" }, "N");
  assert.equal((await g(200, { is_approved: true })).ket, "da-duyet");
  for (const [ma, t] of [[200, { is_approved: false }], [409, {}], [429, {}], [500, { is_approved: true }]]) assert.equal((await g(ma, t)).ket, "khong-ro", ma);
  for (const ma of [400, 403, 404]) assert.equal((await g(ma, {})).ket, "tu-choi");
  assert.equal((await duyetNhap(async () => { throw new Error("x"); }, { k: "k", s: "s" }, "N")).ket, "khong-ro");
});
