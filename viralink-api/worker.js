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

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const origin = request.headers.get("Origin");

    if (origin !== IZIN_ASAL && !(url.pathname === "/health" && request.method === "GET" && !origin)) {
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
      const authorization = request.headers.get("Authorization") || "";
      const match = authorization.match(/^Bearer\s+(.+)$/i);

      if (!match) {
        return json({
          status: "gagal",
          pesan: "Token login tidak ditemukan"
        }, 401);
      }

      const token = match[1];

      try {
        if (!env.FIREBASE_API_KEY) {
          return json({
            status: "gagal",
            pesan: "Konfigurasi autentikasi belum tersedia"
          }, 500);
        }

        const verifikasi = await fetch(
          `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${encodeURIComponent(env.FIREBASE_API_KEY)}`,
          {
            method: "POST",
            headers: {
              "Content-Type": "application/json"
            },
            body: JSON.stringify({ idToken: token })
          }
        );

        if (!verifikasi.ok) {
          return json({
            status: "gagal",
            pesan: "Token Firebase tidak valid atau sudah kedaluwarsa"
          }, 401);
        }

        const akun = await verifikasi.json();
        const pengguna = akun.users?.[0];

        if (!pengguna || pengguna.localId !== ADMIN_UID) {
          return json({
            status: "ditolak",
            pesan: "Akun bukan admin ViraLink"
          }, 403);
        }

        const firestoreUrl =
          `https://firestore.googleapis.com/v1/projects/${PROJECT_ID}/databases/(default)/documents/admins/${ADMIN_UID}`;

        const hasil = await fetch(firestoreUrl, {
          method: "GET",
          headers: {
            "Authorization": `Bearer ${token}`,
            "Accept": "application/json"
          }
        });

        if (!hasil.ok) {
          return json({
            status: "ditolak",
            pesan: "Token tidak sah atau akses Firestore ditolak"
          }, hasil.status === 401 ? 401 : 403);
        }

        const dokumen = await hasil.json();
        const aktif = dokumen.fields?.aktif?.booleanValue === true;

        if (!aktif) {
          return json({
            status: "ditolak",
            pesan: "Akun admin belum aktif"
          }, 403);
        }

        return json({
          status: "berhasil",
          pesan: "Admin terverifikasi"
        });

      } catch (error) {
        return json({
          status: "gagal",
          pesan: "Pemeriksaan admin gagal"
        }, 500);
      }
    }

    if (url.pathname === "/billing/preview" && request.method === "POST") {
      const authorization = request.headers.get("Authorization") || "";
      const match = authorization.match(/^Bearer\s+(.+)$/i);

      if (!match) {
        return json({ status: "gagal", pesan: "Token login tidak ditemukan" }, 401);
      }

      try {
        const verifikasi = await fetch(
          `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${encodeURIComponent(env.FIREBASE_API_KEY || "")}`,
          {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ idToken: match[1] })
          }
        );

        if (!verifikasi.ok) {
          return json({ status: "gagal", pesan: "Token login tidak valid" }, 401);
        }

        const akun = await verifikasi.json();
        const pengguna = akun.users?.[0];

        if (!pengguna) {
          return json({ status: "gagal", pesan: "Akun tidak ditemukan" }, 401);
        }

        const profilUrl =
          `https://firestore.googleapis.com/v1/projects/${PROJECT_ID}/databases/(default)/documents/users/${pengguna.localId}`;

        const profilResponse = await fetch(profilUrl, {
          headers: {
            "Authorization": `Bearer ${match[1]}`,
            "Accept": "application/json"
          }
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
        const totalTagihan = anggaran + biayaLayanan;

        return json({
          status: "berhasil",
          mode: "simulasi",
          anggaran,
          biayaLayanan,
          totalTagihan,
          pesan: "Simulasi tagihan berhasil. Belum ada pembayaran yang dibuat."
        });

      } catch (error) {
        return json({
          status: "gagal",
          pesan: "Simulasi tagihan tidak dapat diproses"
        }, 500);
      }
    }

    return json({
      status: "aktif",
      pesan: "ViraLink API berjalan"
    });
  }
};
