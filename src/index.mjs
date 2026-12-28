// Cong tra tien: Worker (P3).
//
// Duong:
//   GET / HEAD /suc-khoe          : do song.
//   GET / POST /gm/v3/<duong>     : proxy Gearment theo danh sach trang (src/gearment-danh-sach.mjs). Lenh tra tien bi
//                                   chan 403 "phai-qua-y-dinh".
//   POST /y-dinh, GET /y-dinh/<id>, GET /y-dinh/chuong : duong y dinh tra tien (src/y-dinh.mjs), cua duy nhat toi lenh duyet.
//   Con lai                       : 404 (GET / HEAD) hoac 405.
// 0 phu thuoc npm: chi dung API co san cua Workers runtime.

import { traJson, traLoi } from "./phan-hoi.mjs";
import { TIEN_TO_GM, xuLyGm } from "./gearment-proxy.mjs";
import { xuLyYDinh } from "./y-dinh.mjs";

// Durable Object so cai: wrangler.jsonc tro class_name toi ten nay.
export { SoCai } from "./so-cai.mjs";

const PHIEN_BAN = "p3-y-dinh-v1";

export async function xuLy(request, env, deps) {
  const url = new URL(request.url);
  const phuongThuc = request.method.toUpperCase();

  if (url.pathname.startsWith(TIEN_TO_GM + "/")) return xuLyGm(request, env, deps);
  if (url.pathname === "/y-dinh" || url.pathname.startsWith("/y-dinh/")) return xuLyYDinh(request, env, deps);

  if (phuongThuc !== "GET" && phuongThuc !== "HEAD") {
    return traLoi(405, "phuong-thuc-khong-cho-phep", { allow: "GET, HEAD" });
  }

  if (url.pathname === "/suc-khoe") {
    const res = traJson(200, { ok: true, phien_ban: PHIEN_BAN });
    if (phuongThuc === "HEAD") return new Response(null, { status: 200, headers: res.headers });
    return res;
  }

  return traLoi(404, "khong-co-duong-nay");
}

export default {
  async fetch(request, env, ctx) {
    try {
      return await xuLy(request, env, { ctx });
    } catch (e) {
      // Chi ghi ten loi, khong ghi du lieu request.
      console.error("loi-noi-bo", e && e.name);
      return traLoi(500, "loi-noi-bo");
    }
  },
};
