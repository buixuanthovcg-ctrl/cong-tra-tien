// So cai cua cong: 1 Durable Object duy nhat (SQLite), moi lenh chot tien xep hang qua day nen chong trung + tran ngay
// khong bi 2 lenh cung luc lach. Chi y-dinh.mjs goi (binding SO_CAI), khong co duong cong khai.
// Vi sao khong dung D1: token mac dinh cua Workers Builds khong co quyen D1; Durable Object tu tao khi deploy.
//
// May trang thai: (moi) -> da-chot -> da-gui -> da-xac-nhan | khong-ro | tu-choi
//   da-chot        : dau chong trung + tien trong ngay DA ghi, chua goi nha in.
//   da-gui         : ghi ngay truoc khi goi lenh duyet.
//   khong-ro       : khong biet nha in da nhan chua. GIU dau, KHONG BAO GIO tu gui lai; chi doi chieu len da-xac-nhan.
//   tu-choi        : chac chan chua duyet (nha in tu choi + da doc lai nhap, hoac dut TRUOC khi gui). Chinh nhap nay xin lai duoc, mien
//                    la chua co nhap khac cung don tung xin.
//   cho-owner      : ngoai luat; xin lai thi xet lai tu dau.
//   da-duyet-ngoai : nhap da duyet khong qua cong.
// Dau chong trung ghi cho MOI nhap tung xin va KHONG BAO GIO xoa: owner co the duyet tay nhap cho-owner / tu-choi ma cong
// khong biet, nen nhap thu 2 cua cung don luon phai qua owner (soi opus HIGH S10503).

const GIU_TIEN = "('da-chot','da-gui','khong-ro','da-xac-nhan')";
export const KHONG_XET_LAI = ["da-chot", "da-gui", "khong-ro", "da-xac-nhan", "da-duyet-ngoai"];
export const HAN_DANG_GUI_MS = 5 * 60_000; // 1 luot gui dai nhat khoang 1 phut; qua 5 phut = tien trinh da chet giua chung
export const HAN_CHUONG_MS = 2 * 3600_000;

/** Ngay theo gio Viet Nam (UTC+7), de cong don tran ngay. */
export function ngayVn(luc) {
  return new Date(luc + 7 * 3600_000).toISOString().slice(0, 10);
}

export class SoCai {
  constructor(ctx) {
    this.kho = ctx.storage;
    this.kho.sql.exec(`
      CREATE TABLE IF NOT EXISTS y_dinh (
        id TEXT PRIMARY KEY, ben TEXT NOT NULL, nha_in TEXT NOT NULL, store TEXT NOT NULL, ma_nhap TEXT NOT NULL,
        ref TEXT NOT NULL, tong_cent INTEGER, ly_do TEXT NOT NULL, phien TEXT NOT NULL, trang_thai TEXT NOT NULL,
        ghi_chu TEXT NOT NULL DEFAULT '', ngay TEXT, tao_luc INTEGER NOT NULL, chot_luc INTEGER, cap_nhat_luc INTEGER NOT NULL,
        luot INTEGER NOT NULL DEFAULT 1,
        UNIQUE (nha_in, store, ma_nhap));
      CREATE TABLE IF NOT EXISTS dau_tra (khoa TEXT NOT NULL, y_dinh_id TEXT NOT NULL, luc INTEGER NOT NULL, PRIMARY KEY (khoa, y_dinh_id));`);
  }

  async fetch(request) {
    const v = await request.json();
    const lam = { xem: this.xem, chot: this.chot, gui: this.gui, ket: this.ket, chuong: this.chuong }[v.lenh];
    if (!lam) return new Response(null, { status: 400 });
    return Response.json({ kq: this.kho.transactionSync(() => lam.call(this, v)) });
  }

  hang(cau, ...thamSo) {
    return this.kho.sql.exec(cau, ...thamSo).toArray();
  }

  /** Doc 1 y dinh theo id, hoac theo (nha_in, store, ma_nhap). Qua han: da-gui = khong-ro; da-chot = tu-choi (lenh duyet chi goi sau da-gui). */
  xem({ id, nha_in, store, ma_nhap, luc }) {
    for (const [tu, den, ghiChu] of [["da-gui", "khong-ro", "dut-giua-chung"], ["da-chot", "tu-choi", "dut-truoc-khi-gui"]]) {
      this.hang("UPDATE y_dinh SET trang_thai = ?, ghi_chu = ?, cap_nhat_luc = ? WHERE trang_thai = ? AND chot_luc <= ?",
        den, ghiChu, luc, tu, luc - HAN_DANG_GUI_MS);
    }
    const r = id ? this.hang("SELECT * FROM y_dinh WHERE id = ?", id)
      : this.hang("SELECT * FROM y_dinh WHERE nha_in = ? AND store = ? AND ma_nhap = ?", nha_in, store, ma_nhap);
    return r[0] || null;
  }

  /**
   * Xet luat + ghi dau trong 1 giao dich. Tra { gui, y_dinh }: gui = true CHI khi lenh nay vua chot va duoc goi nha in.
   * khoa = [] khi Ref khac khuon (khong chong trung duoc) = ngoai luat. them = ly do ngoai luat y-dinh.mjs thay o nha in.
   */
  chot(v) {
    const cu = this.xem(v);
    if (cu && KHONG_XET_LAI.includes(cu.trang_thai)) return { gui: false, y_dinh: cu };
    const id = cu ? cu.id : v.id_moi;
    const trung = v.khoa.some((k) => this.hang("SELECT 1 FROM dau_tra WHERE khoa = ? AND y_dinh_id <> ?", k, id).length > 0);
    const ngay = ngayVn(v.luc);
    const daChi = this.hang(`SELECT COALESCE(SUM(tong_cent), 0) AS t FROM y_dinh WHERE ngay = ? AND trang_thai IN ${GIU_TIEN}`, ngay)[0].t;
    const ngoai = [...v.them];
    if (v.khoa.length === 0) ngoai.push("ref-khac-khuon");
    if (trung) ngoai.push("don-da-co-dau-tra");
    if (v.tran_don === null || v.tran_ngay === null) ngoai.push("chua-dat-tran");
    else {
      if (!(v.tong_cent <= v.tran_don)) ngoai.push("vuot-tran-don");
      if (!(daChi + v.tong_cent <= v.tran_ngay)) ngoai.push("vuot-tran-ngay");
    }
    const tt = v.da_duyet ? "da-duyet-ngoai" : ngoai.length ? "cho-owner" : "da-chot";
    const chot = tt === "da-chot";
    const ghiChu = v.da_duyet ? (trung ? "don-da-co-dau-tra" : "") : ngoai.join(",");
    this.hang(`INSERT INTO y_dinh (id, ben, nha_in, store, ma_nhap, ref, tong_cent, ly_do, phien, trang_thai, ghi_chu, ngay, tao_luc, chot_luc, cap_nhat_luc)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT (id) DO UPDATE SET ben = excluded.ben, ref = excluded.ref, tong_cent = excluded.tong_cent, ly_do = excluded.ly_do,
        phien = excluded.phien, trang_thai = excluded.trang_thai, ghi_chu = excluded.ghi_chu, ngay = excluded.ngay,
        chot_luc = excluded.chot_luc, cap_nhat_luc = excluded.cap_nhat_luc, luot = y_dinh.luot + 1`,
    id, v.ben, v.nha_in, v.store, v.ma_nhap, v.ref, v.tong_cent, v.ly_do, v.phien, tt, ghiChu,
    chot ? ngay : null, v.luc, chot ? v.luc : null, v.luc);
    for (const k of v.khoa) this.hang("INSERT OR IGNORE INTO dau_tra (khoa, y_dinh_id, luc) VALUES (?, ?, ?)", k, id, v.luc);
    return { gui: chot, y_dinh: this.xem({ id, luc: v.luc }) };
  }

  /** da-chot -> da-gui. false = khong con o da-chot (qua han, lenh khac), hoac so da sang luot chot moi: KHONG duoc goi nha in. */
  gui({ id, luot, luc }) {
    const y = this.xem({ id, luc });
    if (!y || y.trang_thai !== "da-chot" || y.luot !== luot) return false;
    this.hang("UPDATE y_dinh SET trang_thai = 'da-gui', cap_nhat_luc = ? WHERE id = ?", luc, id);
    return true;
  }

  /** Ghi ket qua goi nha in. tu-choi (nha tien trong ngay) chi tu da-gui; da-xac-nhan tu da-gui / khong-ro.
   *  tu-choi / khong-ro phai dung LUOT chot da gui: lenh cu ghi tre khong duoc de len luot moi dang tra (soi opus MED S10503). */
  ket({ id, luot, den, ghi_chu, tong_sau, luc }) {
    const tu = { "da-xac-nhan": ["da-gui", "khong-ro"], "khong-ro": ["da-gui"], "tu-choi": ["da-gui"] }[den];
    const y = this.xem({ id, luc });
    if (!tu || !y || !tu.includes(y.trang_thai)) return y;
    if (den !== "da-xac-nhan" && y.luot !== luot) return y;
    this.hang("UPDATE y_dinh SET trang_thai = ?, ghi_chu = ?, tong_cent = COALESCE(?, tong_cent), cap_nhat_luc = ? WHERE id = ?",
      den, ghi_chu, tong_sau ?? null, luc, id);
    return this.xem({ id, luc });
  }

  /** Y dinh ket qua 2 gio chua ro ket qua: ben goi hoi dinh ky de bao dong. */
  chuong({ luc }) {
    return this.hang("SELECT * FROM y_dinh WHERE trang_thai IN ('da-chot','da-gui','khong-ro') AND chot_luc <= ? ORDER BY chot_luc", luc - HAN_CHUONG_MS);
  }
}
