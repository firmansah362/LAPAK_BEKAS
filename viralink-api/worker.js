const IZIN_ASAL = "https://firmansah362.github.io";
const ADMIN_UID = "R3rzW1x8eATobfL7dczfX1fKP8F2";
const PROJECT_ID = "lapak-bekas-5e649";

function json(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      "Content-Type": "application/json",
      "Access-Control-Allow-Origin": IZIN_ASAL,
      "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
      "Access-Control-Allow-Headers": "Content-Type, Authorization",
      "Vary": "Origin"
    }
  });
}

async function verifikasiToken(request, env) {
  const authorization = request.headers.get("Authorization") || "";
  const match = authorization.match(/^Bearer\s+(.+)$/i);

  if (!match) {
    return { ok: false, status: 401, pesan: "Token login tidak ditemukan" };
  }

  if (!env.FIREBASE_API_KEY) {
    return { ok: false, status: 500, pesan: "Konfigurasi Firebase belum tersedia" };
  }

  const response = await fetch(
    `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${encodeURIComponent(env.FIREBASE_API_KEY)}`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ idToken: match[1] })
    }
  );

  if (!response.ok) {
    return { ok: false, status: 401, pesan: "Token Firebase tidak valid" };
  }

  const akun = await response.json();
  const pengguna = akun.users?.[0];

  if (!pengguna) {
    return { ok: false, status: 401, pesan: "Akun tidak ditemukan" };
  }

  return { ok: true, token: match[1], uid: pengguna.localId };
}

async function verifikasiAdmin(request, env) {
  const auth = await verifikasiToken(request, env);
  if (!auth.ok) return auth;

  if (auth.uid !== ADMIN_UID) {
    return { ok: false, status: 403, pesan: "Akses khusus admin" };
  }

  const url =
    `https://firestore.googleapis.com/v1/projects/${PROJECT_ID}/databases/(default)/documents/admins/${ADMIN_UID}`;

  const response = await fetch(url, {
    headers: { Authorization: `Bearer ${auth.token}` }
  });

  if (!response.ok) {
    return { ok: false, status: 403, pesan: "Status admin tidak dapat diverifikasi" };
  }

  const dokumen = await response.json();

  if (dokumen.fields?.aktif?.booleanValue !== true) {
    return { ok: false, status: 403, pesan: "Akun admin belum aktif" };
  }

  return auth;
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const origin = request.headers.get("Origin");

    if (
      origin !== IZIN_ASAL &&
      !(url.pathname === "/health" && request.method === "GET" && !origin)
    ) {
      return json({ status: "ditolak", pesan: "Asal tidak diizinkan" }, 403);
    }

    if (request.method === "OPTIONS") {
      return new Response(null, {
        status: 204,
        headers: {
          "Access-Control-Allow-Origin": IZIN_ASAL,
          "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
          "Access-Control-Allow-Headers": "Content-Type, Authorization",
          "Vary": "Origin"
        }
      });
    }

    if (url.pathname === "/health" && request.method === "GET") {
      return json({
        status: "aktif",
        aplikasi: "ViraLink API",
        pesan: "Backend siap"
      });
    }

    if (url.pathname === "/auth/check" && request.method === "POST") {
      try {
        const auth = await verifikasiAdmin(request, env);
        if (!auth.ok) return json(auth, auth.status);

        return json({
          status: "berhasil",
          pesan: "Admin terverifikasi"
        });
      } catch {
        return json({ status: "gagal", pesan: "Pemeriksaan admin gagal" }, 500);
      }
    }

    if (url.pathname === "/billing/preview" && request.method === "POST") {
      try {
        const auth = await verifikasiToken(request, env);
        if (!auth.ok) return json(auth, auth.status);

        const profilUrl =
          `https://firestore.googleapis.com/v1/projects/${PROJECT_ID}/databases/(default)/documents/users/${auth.uid}`;

        const profilResponse = await fetch(profilUrl, {
          headers: { Authorization: `Bearer ${auth.token}` }
        });

        if (!profilResponse.ok) {
          return json({ status: "gagal", pesan: "Profil pengguna tidak dapat diperiksa" }, 403);
        }

        const profil = await profilResponse.json();

        if (profil.fields?.role?.stringValue !== "pengiklan") {
          return json({ status: "ditolak", pesan: "Fitur ini khusus pengiklan" }, 403);
        }

        const body = await request.json();
        const anggaran = body.anggaran;

        if (!Number.isSafeInteger(anggaran) || anggaran < 10000 || anggaran % 500 !== 0) {
          return json({
            status: "gagal",
            pesan: "Anggaran minimal Rp10.000 dan harus kelipatan Rp500"
          }, 400);
        }

        const biayaLayanan = anggaran / 20;

        return json({
          status: "berhasil",
          mode: "simulasi",
          anggaran,
          biayaLayanan,
          totalTagihan: anggaran + biayaLayanan,
          pesan: "Simulasi tagihan berhasil. Belum ada pembayaran yang dibuat."
        });
      } catch {
        return json({ status: "gagal", pesan: "Simulasi tagihan tidak dapat diproses" }, 500);
      }
    }

    if (url.pathname === "/campaign/decision" && request.method === "POST") {
      try {
        const auth = await verifikasiAdmin(request, env);
        if (!auth.ok) return json(auth, auth.status);

        const body = await request.json();
        const campaignId = body.campaignId;
        const keputusan = body.keputusan;

        if (
          typeof campaignId !== "string" ||
          !campaignId.trim() ||
          !["disetujui", "ditolak"].includes(keputusan)
        ) {
          return json({
            status: "gagal",
            pesan: "ID kampanye atau keputusan tidak valid"
          }, 400);
        }

        const dokumenUrl =
          `https://firestore.googleapis.com/v1/projects/${PROJECT_ID}/databases/(default)/documents/campaigns/${encodeURIComponent(campaignId)}`;

        const cek = await fetch(dokumenUrl, {
          headers: { Authorization: `Bearer ${auth.token}` }
        });

        if (!cek.ok) {
          return json({
            status: "gagal",
            pesan: "Kampanye tidak ditemukan atau tidak dapat diperiksa"
          }, 404);
        }

        const kampanye = await cek.json();

        if (kampanye.fields?.status?.stringValue !== "menunggu_pemeriksaan") {
          return json({
            status: "ditolak",
            pesan: "Kampanye sudah diproses atau statusnya tidak sesuai"
          }, 409);
        }

        const simpan = await fetch(
          `${dokumenUrl}?updateMask.fieldPaths=status`,
          {
            method: "PATCH",
            headers: {
              Authorization: `Bearer ${auth.token}`,
              "Content-Type": "application/json"
            },
            body: JSON.stringify({
              fields: {
                status: { stringValue: keputusan }
              }
            })
          }
        );

        if (!simpan.ok) {
          return json({
            status: "gagal",
            pesan: "Firestore menolak perubahan status kampanye"
          }, 403);
        }

        return json({
          status: "berhasil",
          pesan: "Keputusan kampanye berhasil disimpan",
          campaignId,
          keputusan
        });
      } catch {
        return json({
          status: "gagal",
          pesan: "Proses keputusan kampanye gagal"
        }, 500);
      }
    }


    if (url.pathname === "/campaign/payment-confirm" && request.method === "POST") {
      try {
        const auth = await verifikasiAdmin(request, env);
        if (!auth.ok) return json(auth, auth.status);

        if (!env.DB) {
          return json({ status: "gagal", pesan: "Database D1 belum terhubung" }, 500);
        }

        const body = await request.json();
        const campaignId = body.campaignId;

        if (typeof campaignId !== "string" || !campaignId.trim()) {
          return json({ status: "gagal", pesan: "ID kampanye tidak valid" }, 400);
        }

        const dokumenUrl =
          `https://firestore.googleapis.com/v1/projects/${PROJECT_ID}/databases/(default)/documents/campaigns/${encodeURIComponent(campaignId)}`;

        const cek = await fetch(dokumenUrl, {
          headers: { Authorization: `Bearer ${auth.token}` }
        });

        if (!cek.ok) {
          return json({ status: "gagal", pesan: "Kampanye tidak ditemukan" }, 404);
        }

        const kampanye = await cek.json();
        const fields = kampanye.fields || {};

        if (fields.status?.stringValue !== "disetujui") {
          return json({ status: "gagal", pesan: "Kampanye harus disetujui terlebih dahulu" }, 409);
        }

        if (fields.paymentStatus?.stringValue === "dibayar") {
          return json({ status: "gagal", pesan: "Pembayaran kampanye sudah dicatat" }, 409);
        }

        const anggaran = fields.anggaran?.integerValue;
        const biayaLayanan = fields.biayaLayanan?.integerValue;

        if (
          !anggaran || !biayaLayanan ||
          !Number.isSafeInteger(Number(anggaran)) ||
          !Number.isSafeInteger(Number(biayaLayanan)) ||
          Number(anggaran) < 10000 ||
          Number(biayaLayanan) !== Number(anggaran) * 0.05
        ) {
          return json({ status: "gagal", pesan: "Nominal kampanye tidak valid" }, 400);
        }

        await env.DB.prepare(`
          INSERT OR IGNORE INTO finance_transactions
          (id, direction, category, amount, description, reference_id, actor_uid)
          VALUES (?, 'masuk', 'dana_kampanye', ?, ?, ?, ?)
        `).bind(
          campaignId + ":dana_kampanye",
          Number(anggaran),
          "Pembayaran anggaran kampanye " + campaignId,
          campaignId,
          auth.uid
        ).run();

        await env.DB.prepare(`
          INSERT OR IGNORE INTO finance_transactions
          (id, direction, category, amount, description, reference_id, actor_uid)
          VALUES (?, 'masuk', 'biaya_layanan', ?, ?, ?, ?)
        `).bind(
          campaignId + ":biaya_layanan",
          Number(biayaLayanan),
          "Pembayaran biaya layanan kampanye " + campaignId,
          campaignId,
          auth.uid
        ).run();

        const simpan = await fetch(
          `${dokumenUrl}?updateMask.fieldPaths=paymentStatus`,
          {
            method: "PATCH",
            headers: {
              Authorization: `Bearer ${auth.token}`,
              "Content-Type": "application/json"
            },
            body: JSON.stringify({
              fields: { paymentStatus: { stringValue: "dibayar" } }
            })
          }
        );

        if (!simpan.ok) {
          const detailGagal = await simpan.text();
          return json({
            status: "gagal",
            pesan: "Firestore gagal memperbarui pembayaran: " + detailGagal
          }, 500);
        }

        return json({
          status: "berhasil",
          pesan: "Pembayaran kampanye berhasil dicatat ke keuangan",
          campaignId
        });
      } catch {
        return json({ status: "gagal", pesan: "Konfirmasi pembayaran gagal diproses" }, 500);
      }
    }

    if (url.pathname.startsWith("/finance/")) {
      try {
        const auth = await verifikasiAdmin(request, env);
        if (!auth.ok) return json(auth, auth.status);

        if (!env.DB) {
          return json({ status: "gagal", pesan: "Database D1 belum terhubung" }, 500);
        }

        if (url.pathname === "/finance/transactions" && request.method === "POST") {
          const body = await request.json();
          const { arah, kategori, jumlah, keterangan, referensi } = body;

          const aturan = {
            biaya_layanan: "masuk",
            dana_kampanye: "masuk",
            pembayaran_promotor: "keluar",
            operasional: "keluar"
          };

          if (
            !aturan[kategori] ||
            aturan[kategori] !== arah ||
            !Number.isSafeInteger(jumlah) ||
            jumlah <= 0 ||
            typeof keterangan !== "string" ||
            !keterangan.trim()
          ) {
            return json({
              status: "gagal",
              pesan: "Data transaksi tidak valid. Periksa arah, kategori, jumlah, dan keterangan."
            }, 400);
          }

          const id = crypto.randomUUID();

          await env.DB.prepare(`
            INSERT INTO finance_transactions
            (id, direction, category, amount, description, reference_id, actor_uid)
            VALUES (?, ?, ?, ?, ?, ?, ?)
          `).bind(
            id,
            arah,
            kategori,
            jumlah,
            keterangan.trim(),
            typeof referensi === "string" ? referensi.trim() : null,
            auth.uid
          ).run();

          return json({
            status: "berhasil",
            pesan: "Transaksi berhasil dicatat",
            id
          }, 201);
        }

        if (url.pathname === "/finance/transactions" && request.method === "GET") {
          const hasil = await env.DB.prepare(`
            SELECT id, direction, category, amount, description,
                   reference_id, created_at
            FROM finance_transactions
            ORDER BY created_at DESC
            LIMIT 100
          `).all();

          return json({ status: "berhasil", transaksi: hasil.results });
        }

        if (url.pathname === "/finance/summary" && request.method === "GET") {
          const hasil = await env.DB.prepare(`
            SELECT
              COALESCE(SUM(CASE WHEN direction = 'masuk' THEN amount ELSE 0 END), 0) AS total_masuk,
              COALESCE(SUM(CASE WHEN direction = 'keluar' THEN amount ELSE 0 END), 0) AS total_keluar,
              COALESCE(SUM(CASE WHEN category = 'biaya_layanan' AND direction = 'masuk' THEN amount ELSE 0 END), 0) AS pendapatan_layanan,
              COALESCE(SUM(CASE WHEN category = 'dana_kampanye' AND direction = 'masuk' THEN amount ELSE 0 END), 0) AS dana_kampanye,
              COALESCE(SUM(CASE WHEN category = 'pembayaran_promotor' AND direction = 'keluar' THEN amount ELSE 0 END), 0) AS pembayaran_promotor,
              COALESCE(SUM(CASE WHEN category = 'operasional' AND direction = 'keluar' THEN amount ELSE 0 END), 0) AS biaya_operasional
            FROM finance_transactions
          `).first();

          const saldoKas = hasil.total_masuk - hasil.total_keluar;
          const saldoDanaTitipan = hasil.dana_kampanye - hasil.pembayaran_promotor;

          return json({
            status: "berhasil",
            keuangan: {
              ...hasil,
              saldo_kas: saldoKas,
              saldo_dana_titipan: saldoDanaTitipan,
              saldo_kas_bebas: saldoKas - saldoDanaTitipan,
              pendapatan_bersih: hasil.pendapatan_layanan - hasil.biaya_operasional
            }
          });
        }

        return json({ status: "gagal", pesan: "Alamat atau metode keuangan tidak tersedia" }, 404);
      } catch {
        return json({ status: "gagal", pesan: "Proses keuangan gagal" }, 500);
      }
    }

    return json({ status: "aktif", pesan: "ViraLink API berjalan" });
  }
};
