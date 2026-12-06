// Test khung Worker: chay bang `node --test test/` (Node 18+, 0 npm).
import { test } from "node:test";
import assert from "node:assert/strict";
import worker, { xuLy } from "../src/index.js";

const goc = "https://cong-tra-tien.example.workers.dev";

async function goi(method, path) {
  const res = await worker.fetch(new Request(goc + path, { method }));
  const chu = await res.text();
  return { res, chu, json: chu ? JSON.parse(chu) : null };
}

test("GET /suc-khoe tra 200 ok", async () => {
  const { res, json } = await goi("GET", "/suc-khoe");
  assert.equal(res.status, 200);
  assert.deepEqual(json, { ok: true, phien_ban: "khung-p3-v1" });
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
  assert.throws(() => xuLy(hong));
  const res = await worker.fetch(hong);
  assert.equal(res.status, 500);
  assert.deepEqual(await res.json(), { ok: false, loi: "loi-noi-bo" });
});

test("ma nguon khong goi fetch ra ngoai, khong doc env", async () => {
  const { readFile } = await import("node:fs/promises");
  const ma = await readFile(new URL("../src/index.js", import.meta.url), "utf8");
  const bo = ma.replace(/\/\/.*$/gm, "");
  assert.ok(!/\bfetch\s*\(/.test(bo.replace(/async fetch\(request\)/, "")), "co goi fetch ra ngoai");
  assert.ok(!/\benv\b/.test(bo), "co doc env / bi mat");
  assert.ok(!/\bimport\b/.test(bo), "co import (phai 0 phu thuoc)");
});
