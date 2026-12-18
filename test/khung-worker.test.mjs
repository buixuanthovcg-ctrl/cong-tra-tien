// Test khung Worker: chay bang `node --test test/` (Node 18+, 0 npm; file .mjs nen khong can package.json).
import { test } from "node:test";
import assert from "node:assert/strict";
import worker, { xuLy } from "../src/index.mjs";

const goc = "https://cong-tra-tien.example.workers.dev";

async function goi(method, path) {
  const res = await worker.fetch(new Request(goc + path, { method }));
  const chu = await res.text();
  return { res, chu, json: chu ? JSON.parse(chu) : null };
}

test("GET /suc-khoe tra 200 ok", async () => {
  const { res, json } = await goi("GET", "/suc-khoe");
  assert.equal(res.status, 200);
  assert.deepEqual(json, { ok: true, phien_ban: "p3-proxy-gm-v1" });
  assert.equal(res.headers.get("cache-control"), "no-store");
  assert.equal(res.headers.get("x-content-type-options"), "nosniff");
});

test("HEAD /suc-khoe tra 200 khong than", async () => {
  const { res, chu } = await goi("HEAD", "/suc-khoe");
  assert.equal(res.status, 200);
  assert.equal(chu, "");
});

test("duong la bi chan mac dinh 404", async () => {
  for (const p of ["/", "/y-dinh", "/duyet/abc", "/suc-khoe/", "/SUC-KHOE", "/suc-khoe/x", "/v2/orders"]) {
    const { res, json } = await goi("GET", p);
    assert.equal(res.status, 404, p);
    assert.equal(json.ok, false, p);
  }
});

test("phuong thuc ghi bi chan 405, ke ca o /suc-khoe", async () => {
  for (const m of ["POST", "PUT", "PATCH", "DELETE", "OPTIONS"]) {
    for (const p of ["/suc-khoe", "/y-dinh"]) {
      const { res } = await goi(m, p);
      assert.equal(res.status, 405, `${m} ${p}`);
      assert.equal(res.headers.get("allow"), "GET, HEAD");
    }
  }
});

test("query string khong mo them duong", async () => {
  const { res } = await goi("GET", "/suc-khoe?x=1");
  assert.equal(res.status, 200);
  const r2 = await goi("GET", "/y-dinh?suc-khoe");
  assert.equal(r2.res.status, 404);
});

test("loi bat ngo tra 500 khong lo chi tiet", async () => {
  const hong = { url: "khong-phai-url", method: "GET" };
  await assert.rejects(() => xuLy(hong));
  const res = await worker.fetch(hong);
  assert.equal(res.status, 500);
  assert.deepEqual(await res.json(), { ok: false, loi: "loi-noi-bo" });
});

test("ma nguon 0 phu thuoc: chi import file cuc bo ./, khong goi fetch truc tiep (chi qua goiRa o proxy)", async () => {
  const { readFile, readdir } = await import("node:fs/promises");
  const thuMuc = new URL("../src/", import.meta.url);
  const ds = await readdir(thuMuc);
  assert.ok(ds.length >= 5);
  for (const ten of ds) {
    const ma = (await readFile(new URL(ten, thuMuc), "utf8")).replace(/\/\/.*$/gm, "");
    for (const m of ma.matchAll(/\bimport\b[^"';]*["']([^"']+)["']/g)) assert.ok(m[1].startsWith("./"), `${ten} import ${m[1]}`);
    assert.ok(!/\bimport\s*\(/.test(ma), `${ten} co import dong`);
    const goiFetch = ma.replace(/async fetch\(request, env\)/, "").match(/\bfetch\s*\(/g) || [];
    assert.equal(goiFetch.length, 0, `${ten} goi fetch truc tiep`);
  }
});

test("du bo tieu de an toan o moi loai phan hoi (200, HEAD, 404, 405, 500)", async () => {
  const can = {
    "content-type": "application/json; charset=utf-8",
    "cache-control": "no-store",
    "x-content-type-options": "nosniff",
    "referrer-policy": "no-referrer",
    "x-frame-options": "DENY",
    "content-security-policy": "default-src 'none'; frame-ancestors 'none'",
  };
  const ds = [
    await worker.fetch(new Request(goc + "/suc-khoe")),
    await worker.fetch(new Request(goc + "/suc-khoe", { method: "HEAD" })),
    await worker.fetch(new Request(goc + "/y-dinh")),
    await worker.fetch(new Request(goc + "/y-dinh", { method: "HEAD" })),
    await worker.fetch(new Request(goc + "/y-dinh", { method: "POST" })),
    await worker.fetch({ url: "khong-phai-url", method: "GET" }),
  ];
  for (const res of ds) {
    for (const [k, v] of Object.entries(can)) assert.equal(res.headers.get(k), v, `${res.status} ${k}`);
  }
});
