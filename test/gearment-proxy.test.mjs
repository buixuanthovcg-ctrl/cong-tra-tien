// Test proxy Gearment voi endpoint GIA (fetch thay the ghi nhan request). Khong goi mang that, khong co khoa that.
// Chay: node --test test/
import { test } from "node:test";
import assert from "node:assert/strict";
import { xuLy } from "../src/index.mjs";
import { phanLoaiGm, soiThanNhapGm } from "../src/gearment-danh-sach.mjs";

const goc = "https://cong-tra-tien.example.workers.dev";
const KHOA_BACKEND = "khoa-xin-gia-backend-0123456789abcdef";
const ENV = {
  KHOA_XIN_BACKEND: KHOA_BACKEND,
  KHOA_XIN_CSKH: "ngan", // ngan hon 32 ky tu: coi nhu chua dat
  GM_KEY_S74: "gm-key-gia-74",
  GM_SECRET_S74: "gm-secret-gia-74",
};

function endpointGia(traLoi = () => new Response('{"ok":1}', { status: 200, headers: { "content-type": "application/json", "set-cookie": "a=b" } })) {
  const goi = [];
  const f = async (url, init) => {
    goi.push({ url, init, than: init.body });
    return traLoi(url, init);
  };
  return { goi, f };
}

function yeuCau(pt, duong, { than, tieuDe = {}, ben = "backend", khoa = KHOA_BACKEND, store = "74" } = {}) {
  const h = { ...tieuDe };
  if (ben !== null) h["x-cong-ben"] = ben;
  if (khoa !== null) h["x-cong-khoa"] = khoa;
  if (store !== null) h["x-cong-store"] = store;
  return new Request(goc + duong, { method: pt, headers: h, body: than });
}

async function chay(req, env = ENV, ep = endpointGia()) {
  const res = await xuLy(req, env, { fetch: ep.f });
  const chu = await res.text();
  let json = null;
  try { json = JSON.parse(chu); } catch {}
  return { res, json, goi: ep.goi };
}

const NHAP_DUNG = JSON.stringify({ data: { reference_id: "x-gm-s74-o1", auto_approve: false, line_items: [] } });

test("khoa xin: thieu / sai / ben la / Secret ngan / thieu Secret = 401, khong goi nha in", async () => {
  const ca = [
    yeuCau("GET", "/gm/v3/catalog", { khoa: null }),
    yeuCau("GET", "/gm/v3/catalog", { khoa: KHOA_BACKEND + "x" }),
    yeuCau("GET", "/gm/v3/catalog", { ben: "admin" }),
    yeuCau("GET", "/gm/v3/catalog", { ben: null }),
    yeuCau("GET", "/gm/v3/catalog", { ben: "cskh", khoa: "ngan" }),
    yeuCau("GET", "/gm/v3/catalog", { ben: "leona", khoa: "" }),
  ];
  for (const r of ca) {
    const { res, json, goi } = await chay(r);
    assert.equal(res.status, 401);
    assert.equal(json.loi, "khoa-xin-sai");
    assert.equal(goi.length, 0);
  }
  // env rong hoan toan cung tu choi
  const { res } = await chay(yeuCau("GET", "/gm/v3/catalog"), {});
  assert.equal(res.status, 401);
});

test("T-c6 Gearment: khoa xin goi lenh duyet (tra tien) bi chan 403 phai-qua-y-dinh, khong toi nha in", async () => {
  const { res, json, goi } = await chay(yeuCau("POST", "/gm/v3/orders/draft/ABC123/approve", { than: '{"order_id":"ABC123"}' }));
  assert.equal(res.status, 403);
  assert.equal(json.loi, "phai-qua-y-dinh");
  assert.equal(goi.length, 0);
});

test("T-c6 Gearment: tao nhap thieu auto_approve:false (Gearment mac dinh TU DUYET) bi chan", async () => {
  const thanSai = [
    { data: { reference_id: "r" } },
    { data: { auto_approve: true } },
    { data: { auto_approve: "false" } },
    { data: { auto_approve: 0 } },
    { data: { auto_approve: null } },
    { data: { auto_approve: false, autoApprove: true } },
    { data: { auto_approve: false, AUTO_APPROVE: true } },
    { auto_approve: false },
    { data: [{ auto_approve: false }] },
    [{ data: { auto_approve: false } }],
  ].map((o) => JSON.stringify(o));
  thanSai.push("khong phai json", "");
  for (const t of thanSai) {
    const { res, goi } = await chay(yeuCau("POST", "/gm/v3/orders/draft", { than: t }));
    assert.equal(res.status, 403, t);
    assert.equal(goi.length, 0, t);
  }
});

test("tao nhap co auto_approve:false: cho qua, cong tu gan khoa store, than gui = than da soi", async () => {
  // Khoa trung: JSON.parse lay gia tri SAU (false) -> cong gui ban chuan hoa, khong gui chuoi goc co 2 gia tri.
  const thanTrung = '{"data":{"auto_approve":true,"auto_approve":false,"reference_id":"r"}}';
  for (const t of [NHAP_DUNG, thanTrung]) {
    const { res, goi } = await chay(yeuCau("POST", "/gm/v3/orders/draft", { than: t, tieuDe: { "content-type": "application/json" } }));
    assert.equal(res.status, 200);
    assert.equal(goi.length, 1);
    const g = goi[0];
    assert.equal(g.url, "https://apiv2.gearment.com/integration-handler/api/v3/orders/draft");
    assert.equal(g.init.method, "POST");
    assert.equal(g.init.redirect, "manual");
    assert.equal(g.init.headers.get("X-Gearment-Client-Key"), "gm-key-gia-74");
    assert.equal(g.init.headers.get("X-Gearment-Client-Secret"), "gm-secret-gia-74");
    assert.equal(JSON.parse(g.than).data.auto_approve, false);
    assert.ok(!g.than.includes("true"), "than gui con gia tri true");
    // khong chuyen khoa xin sang nha in
    assert.equal(g.init.headers.get("x-cong-khoa"), null);
  }
});

test("danh sach trang: doc + bao gia cho qua, giu query, bo tieu de nha in (set-cookie)", async () => {
  const ca = [
    ["GET", "/gm/v3/catalog?filter.product_ids=12&paging.limit=300"],
    ["GET", "/gm/v3/catalog/variants/stock?filter.product_ids=1"],
    ["GET", "/gm/v3/orders?reference_id=x-gm-s74-o1"],
    ["GET", "/gm/v3/orders/draft"],
    ["GET", "/gm/v3/orders/draft/ABC_1-2"],
    ["GET", "/gm/v3/orders/ABC123"],
    ["POST", "/gm/v3/orders/price"],
    ["POST", "/gm/v3/shipping/economy/coverage/check"],
  ];
  for (const [pt, d] of ca) {
    const { res, goi } = await chay(yeuCau(pt, d, { than: pt === "POST" ? "{}" : undefined }));
    assert.equal(res.status, 200, d);
    assert.equal(goi.length, 1, d);
    assert.equal(goi[0].url, "https://apiv2.gearment.com/integration-handler/api/v3" + d.slice("/gm/v3".length));
    assert.equal(res.headers.get("set-cookie"), null);
    assert.equal(res.headers.get("cache-control"), "no-store");
  }
});

test("lach danh sach: ma hoa, dau cham, //, chu hoa, gach cuoi, duong la, phuong thuc la = chan, khong toi nha in", async () => {
  const ca = [
    ["POST", "/gm/v3/orders/draft/ABC%2Fapprove"],
    ["POST", "/gm/v3/orders/draft/ABC/approve/"],
    ["POST", "/gm/v3/orders/draft/ABC/APPROVE"],
    ["POST", "/gm/v3/orders/draft/A.B/approve"],
    ["POST", "/gm/v3/orders/draft/%41BC/approve"],
    ["POST", "/gm/v3//orders/draft/ABC/approve"],
    ["POST", "/gm/v3/orders/draft/labeled"],
    ["POST", "/gm/v3/orders/draft;x"],
    ["POST", "/gm/v3/orders"],
    ["POST", "/gm/v3/webhooks"],
    ["GET", "/gm/v3/webhooks"],
    ["GET", "/gm/v3/support/requests"],
    ["GET", "/gm/v3/orders/draft/ABC/approve"],
    ["GET", "/gm/v3/"],
    ["GET", "/gm/v3/orders/"],
    ["GET", "/gm/v3/Orders"],
  ];
  for (const [pt, d] of ca) {
    const { res, goi } = await chay(yeuCau(pt, d, { than: pt === "POST" ? NHAP_DUNG : undefined }));
    assert.equal(res.status, 403, `${pt} ${d}`);
    assert.equal(goi.length, 0, `${pt} ${d}`);
  }
  // Dau cham ".." duoc URL chuan hoa TRUOC khi phan loai: "/x/../draft/ABC/approve" thanh lenh duyet -> van chan.
  const { res, json, goi } = await chay(yeuCau("POST", "/gm/v3/orders/x/../draft/ABC/approve", { than: "{}" }));
  assert.equal(res.status, 403);
  assert.equal(json.loi, "phai-qua-y-dinh");
  assert.equal(goi.length, 0);
  for (const pt of ["PUT", "PATCH", "DELETE", "HEAD", "OPTIONS"]) {
    const r = await chay(yeuCau(pt, "/gm/v3/orders/ABC/address"));
    assert.equal(r.res.status, 405, pt);
    assert.equal(r.goi.length, 0);
  }
});

test("ben goi cam khoa Gearment / Authorization / Cookie = 400, khong toi nha in", async () => {
  for (const t of ["X-Gearment-Client-Key", "X-Gearment-Client-Secret", "Authorization", "Cookie"]) {
    const { res, json, goi } = await chay(yeuCau("GET", "/gm/v3/catalog", { tieuDe: { [t]: "x" } }));
    assert.equal(res.status, 400, t);
    assert.equal(json.loi, "khong-gui-khoa-nha-in-qua-cong");
    assert.equal(goi.length, 0);
  }
});

test("store: thieu / sai dang = 400; chua co Secret store = 503", async () => {
  for (const s of [null, "", "7a", "1234567", "-1"]) {
    const { res, goi } = await chay(yeuCau("GET", "/gm/v3/catalog", { store: s }));
    assert.equal(res.status, 400, String(s));
    assert.equal(goi.length, 0);
  }
  const { res, json, goi } = await chay(yeuCau("GET", "/gm/v3/catalog", { store: "77" }));
  assert.equal(res.status, 503);
  assert.equal(json.loi, "chua-co-khoa-store");
  assert.equal(goi.length, 0);
});

test("nha in chuyen huong 3xx: khong di theo, tra 502", async () => {
  const ep = endpointGia(() => new Response(null, { status: 302, headers: { location: "https://evil.example/" } }));
  const { res, json, goi } = await chay(yeuCau("GET", "/gm/v3/catalog"), ENV, ep);
  assert.equal(res.status, 502);
  assert.equal(json.loi, "nha-in-chuyen-huong");
  assert.equal(goi.length, 1);
  assert.equal(goi[0].init.redirect, "manual");
});

test("T-c5 mot phan: POST het gio / loi mang = 504 khong-ro-da-gui (ben goi khong tu gui lai); GET = nha-in-khong-tra-loi", async () => {
  const ep = endpointGia(() => { throw new DOMException("het gio", "TimeoutError"); });
  const r1 = await chay(yeuCau("POST", "/gm/v3/orders/draft", { than: NHAP_DUNG }), ENV, ep);
  assert.equal(r1.res.status, 504);
  assert.equal(r1.json.loi, "khong-ro-da-gui");
  const r2 = await chay(yeuCau("GET", "/gm/v3/catalog"), ENV, ep);
  assert.equal(r2.json.loi, "nha-in-khong-tra-loi");
});

test("than qua lon = 413; query qua dai = 414; nha in 204 khong than", async () => {
  const lon = JSON.stringify({ data: { auto_approve: false, x: "a".repeat(300 * 1024) } });
  const r1 = await chay(yeuCau("POST", "/gm/v3/orders/draft", { than: lon }));
  assert.equal(r1.res.status, 413);
  assert.equal(r1.goi.length, 0);
  const r2 = await chay(yeuCau("GET", "/gm/v3/catalog?q=" + "a".repeat(3000)));
  assert.equal(r2.res.status, 414);
  const ep = endpointGia(() => new Response(null, { status: 204 }));
  const r3 = await chay(yeuCau("GET", "/gm/v3/catalog"), ENV, ep);
  assert.equal(r3.res.status, 204);
});

test("phanLoaiGm / soiThanNhapGm thuan: lenh duyet luon la tra-tien", () => {
  assert.equal(phanLoaiGm("POST", "/orders/draft/X/approve").loai, "tra-tien");
  assert.equal(phanLoaiGm("post", "/orders/draft/X/approve").loai, "tra-tien");
  assert.equal(phanLoaiGm("POST", "/orders/draft").soiThan, "nhap-giu-cho-duyet");
  assert.equal(phanLoaiGm("GET", "/orders/draft/X/approve").loai, "chan");
  assert.equal(phanLoaiGm("POST", undefined).loai, "chan");
  assert.equal(soiThanNhapGm('{"data":{"auto_approve":false}}').ok, true);
  assert.equal(soiThanNhapGm('{"data":{"auto_approve":false,"auto-approve":true}}').ok, false);
});
