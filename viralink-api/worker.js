const IZIN_ASAL = ["https://firmansah362.github.io", "https://lapak-bekas.pages.dev", "https://viralink-21z.pages.dev"];
const ADMIN_UID = "R3rzW1x8eATobfL7dczfX1fKP8F2";
const PROJECT_ID = "lapak-bekas-5e649";

function jsonResponse(data, status = 200, origin = null) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      "Content-Type": "application/json",
      "Access-Control-Allow-Origin": origin && IZIN_ASAL.includes(origin) ? origin : "",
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


async function verifikasiPromotor(request, env) {
  const auth = await verifikasiToken(request, env);
  if (!auth.ok) return auth;

  const profilUrl =
    `https://firestore.googleapis.com/v1/projects/${PROJECT_ID}/databases/(default)/documents/users/${auth.uid}`;

  const response = await fetch(profilUrl, {
    headers: { Authorization: `Bearer ${auth.token}` }
  });

  if (!response.ok) {
    return { ok: false, status: 403, pesan: "Profil promotor tidak dapat diperiksa" };
  }

  const profil = await response.json();

  if (profil.fields?.role?.stringValue !== "promotor") {
    return { ok: false, status: 403, pesan: "Fitur ini khusus promotor" };
  }

  return auth;
}


async function verifikasiPengiklan(request, env) {
  const auth = await verifikasiToken(request, env);
  if (!auth.ok) return auth;

  if (auth.uid === ADMIN_UID) {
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

  const profilUrl =
    `https://firestore.googleapis.com/v1/projects/${PROJECT_ID}/databases/(default)/documents/users/${auth.uid}`;

  const response = await fetch(profilUrl, {
    headers: { Authorization: `Bearer ${auth.token}` }
  });

  if (!response.ok) {
    return { ok: false, status: 403, pesan: "Profil pengiklan tidak dapat diperiksa" };
  }

  const profil = await response.json();

  if (profil.fields?.role?.stringValue !== "pengiklan") {
    return { ok: false, status: 403, pesan: "Fitur ini khusus pengiklan" };
  }

  return auth;
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const origin = request.headers.get("Origin");
    const json = (data, status = 200) => jsonResponse(data, status, origin);

    if (
      !IZIN_ASAL.includes(origin) &&
      !(url.pathname === "/health" && request.method === "GET" && !origin)
    ) {
      return json({ status: "ditolak", pesan: "Asal tidak diizinkan" }, 403);
    }

    if (request.method === "OPTIONS") {
      return new Response(null, {
        status: 204,
        headers: {
          "Access-Control-Allow-Origin": request.headers.get("Origin") || "",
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


    if (url.pathname === "/admin/notifications/count" && request.method === "GET") {
      try {
        const auth = await verifikasiAdmin(request, env);
        if (!auth.ok) return json(auth, auth.status);
        if (!env.DB) {
          return json({status:"gagal",pesan:"Database notifikasi belum tersedia"},500);
        }

        const [penarikan, tugas, kampanye] = await Promise.all([
          env.DB.prepare(
            "SELECT COUNT(*) AS jumlah FROM withdrawal_requests WHERE status='menunggu'"
          ).first(),

          env.DB.prepare(`
            SELECT COUNT(*) AS jumlah
            FROM campaign_tasks t
            WHERE t.status='dikirim'
              AND EXISTS (
                SELECT 1 FROM task_proofs p WHERE p.task_id=t.id
              )
          `).first(),

          fetch(
            `https://firestore.googleapis.com/v1/projects/${PROJECT_ID}/databases/(default)/documents:runQuery`,
            {
              method:"POST",
              headers:{
                Authorization:`Bearer ${auth.token}`,
                "Content-Type":"application/json"
              },
              body:JSON.stringify({
                structuredQuery:{
                  from:[{collectionId:"campaigns"}],
                  where:{
                    fieldFilter:{
                      field:{fieldPath:"status"},
                      op:"EQUAL",
                      value:{stringValue:"menunggu_pemeriksaan"}
                    }
                  }
                }
              })
            }
          )
        ]);

        if (!kampanye.ok) {
          throw new Error("Gagal membaca kampanye dari Firestore");
        }

        const hasilKampanye = await kampanye.json();
        const jumlah = {
                    penarikan:Number(penarikan?.jumlah || 0),
          tugas:Number(tugas?.jumlah || 0),
          kampanye:hasilKampanye.filter(item => item.document).length
        };

        return json({
          status:"berhasil",
          jumlah,
          total:Object.values(jumlah).reduce((a,b)=>a+b,0)
        });
      } catch (error) {
        console.error("Gagal menghitung notifikasi Admin:",error);
        return json({status:"gagal",pesan:"Notifikasi gagal dimuat"},500);
      }
    }

    if (url.pathname === "/admin/campaign-payment-settings" && request.method === "POST") {
      try {
        const auth = await verifikasiAdmin(request, env);
        if (!auth.ok) return json(auth, auth.status);
        if (!env.DB) return json({status:"gagal",pesan:"Database pembayaran belum tersedia"},500);

        const body = await request.json();
        const bankName = String(body.bank_name || "").trim().slice(0,100);
        const accountNumber = String(body.account_number || "").trim().slice(0,50);
        const accountName = String(body.account_name || "").trim().slice(0,100);
        const instructions = String(body.instructions || "").trim().slice(0,1000);

        if ((bankName || accountNumber || accountName) &&
            (!bankName || !accountNumber || !accountName)) {
          return json({status:"gagal",pesan:"Nama bank, nomor rekening, dan nama pemilik harus diisi bersama"},400);
        }

        await env.DB.prepare(`
          UPDATE campaign_payment_settings
          SET bank_name=?, account_number=?, account_name=?,
              instructions=?, updated_at=?, updated_by=?
          WHERE id=1
        `).bind(
          bankName || null,
          accountNumber || null,
          accountName || null,
          instructions || null,
          new Date().toISOString(),
          auth.uid
        ).run();

        return json({status:"berhasil",pesan:"Informasi rekening berhasil disimpan"});
      } catch (error) {
        console.error("Gagal menyimpan rekening pembayaran:",error);
        return json({status:"gagal",pesan:"Pengaturan rekening gagal disimpan"},500);
      }
    }

    if (url.pathname === "/admin/campaign-payment-qris" && request.method === "POST") {
      try {
        const auth = await verifikasiAdmin(request, env);
        if (!auth.ok) return json(auth, auth.status);
        if (!env.DB) return json({status:"gagal",pesan:"Database pembayaran belum tersedia"},500);

        const form = await request.formData();
        const foto = form.get("foto");

        if (!foto || typeof foto.arrayBuffer !== "function") {
          return json({status:"gagal",pesan:"Foto QRIS wajib dipilih"},400);
        }

        const tipe = foto.type || "";
        if (!["image/jpeg","image/png","image/webp"].includes(tipe)) {
          return json({status:"gagal",pesan:"Format QRIS harus JPG, PNG, atau WebP"},400);
        }

        if (foto.size <= 0 || foto.size > 1300000) {
          return json({status:"gagal",pesan:"Ukuran QRIS maksimal 1,3 MB"},413);
        }

        const bytes = await foto.arrayBuffer();

        await env.DB.prepare(`
          UPDATE campaign_payment_settings
          SET qris_mime_type=?, qris_file_size=?, qris_image=?,
              updated_at=?, updated_by=?
          WHERE id=1
        `).bind(tipe,foto.size,bytes,new Date().toISOString(),auth.uid).run();

        return json({status:"berhasil",pesan:"QRIS berhasil disimpan"});
      } catch (error) {
        console.error("Gagal menyimpan QRIS:",error);
        return json({status:"gagal",pesan:"QRIS gagal disimpan"},500);
      }
    }

    if (url.pathname === "/admin/campaign-payment-settings" && request.method === "GET") {
      try {
        const auth = await verifikasiAdmin(request, env);
        if (!auth.ok) return json(auth, auth.status);
        if (!env.DB) return json({status:"gagal",pesan:"Database pembayaran belum tersedia"},500);

        const data = await env.DB.prepare(
          "SELECT bank_name, account_number, account_name, instructions, qris_mime_type FROM campaign_payment_settings WHERE id=1"
        ).first();

        if (!data) return json({status:"gagal",pesan:"Pengaturan belum tersedia"},404);

        return json({
          status:"berhasil",
          bank_name:data.bank_name || "",
          account_number:data.account_number || "",
          account_name:data.account_name || "",
          instructions:data.instructions || "",
          qris_available:!!data.qris_mime_type
        });
      } catch (error) {
        console.error("Gagal memuat pengaturan pembayaran Admin:",error);
        return json({status:"gagal",pesan:"Pengaturan pembayaran gagal dimuat"},500);
      }
    }

    if (url.pathname === "/admin/campaign-payment-qris" && request.method === "GET") {
      try {
        const auth = await verifikasiAdmin(request, env);
        if (!auth.ok) return json(auth, auth.status);
        if (!env.DB) return json({status:"gagal",pesan:"Database pembayaran belum tersedia"},500);

        const qris = await env.DB.prepare(
          "SELECT qris_mime_type, qris_image FROM campaign_payment_settings WHERE id=1"
        ).first();

        if (!qris || !qris.qris_image || !qris.qris_mime_type) {
          return json({status:"gagal",pesan:"Gambar QRIS belum tersedia"},404);
        }

        const bytes = Array.isArray(qris.qris_image)
          ? new Uint8Array(qris.qris_image)
          : qris.qris_image instanceof ArrayBuffer
            ? new Uint8Array(qris.qris_image)
            : null;

        if (!bytes || bytes.length === 0 || bytes.length > 1300000) {
          return json({status:"gagal",pesan:"Data QRIS tidak valid"},500);
        }

        return new Response(bytes, {
          status:200,
          headers:{
            "Content-Type":qris.qris_mime_type,
            "Content-Disposition":"inline",
            "Cache-Control":"no-store",
            "X-Content-Type-Options":"nosniff",
            "Access-Control-Allow-Origin": request.headers.get("Origin") || "",
            "Access-Control-Allow-Methods":"GET, POST, OPTIONS",
            "Access-Control-Allow-Headers":"Content-Type, Authorization",
            "Vary":"Origin"
          }
        });
      } catch (error) {
        console.error("Gagal memuat QRIS Admin:",error);
        return json({status:"gagal",pesan:"Gambar QRIS gagal dimuat"},500);
      }
    }

    if (url.pathname === "/campaign/task-counts" && request.method === "GET") {
      try {
        const auth = await verifikasiPengiklan(request, env);
        if (!auth.ok) return json(auth, auth.status);
        if (!env.DB) {
          return json({status:"gagal",pesan:"Database tugas belum tersedia"},500);
        }

        const hasil = await env.DB.prepare(`
          SELECT campaign_id, COUNT(DISTINCT promotor_uid) AS jumlah_promotor
          FROM campaign_tasks
          WHERE pengiklan_uid = ? AND status != 'ditolak'
          GROUP BY campaign_id
        `).bind(auth.uid).all();

        return json({
          status:"berhasil",
          counts:hasil.results || []
        });
      } catch (error) {
        console.error("Gagal menghitung promotor kampanye:",error);
        return json({status:"gagal",pesan:"Jumlah promotor gagal dimuat"},500);
      }
    }

    if (url.pathname === "/campaign/payment-info" && request.method === "GET") {
      try {
        const auth = await verifikasiPengiklan(request, env);
        if (!auth.ok) return json(auth, auth.status);
        if (!env.DB) return json({status:"gagal",pesan:"Database pembayaran belum tersedia"},500);

        const pengaturan = await env.DB.prepare(
          "SELECT bank_name, account_number, account_name, instructions, qris_mime_type FROM campaign_payment_settings WHERE id=1"
        ).first();

        if (!pengaturan) {
          return json({status:"gagal",pesan:"Informasi pembayaran belum tersedia"},404);
        }

        return json({
          status:"berhasil",
          bank_name:pengaturan.bank_name || "",
          account_number:pengaturan.account_number || "",
          account_name:pengaturan.account_name || "",
          instructions:pengaturan.instructions || "",
          qris_available:!!pengaturan.qris_mime_type,
          qris_url:pengaturan.qris_mime_type ? "/campaign/payment-qris" : ""
        });
      } catch (error) {
        console.error("Gagal memuat informasi pembayaran:",error);
        return json({status:"gagal",pesan:"Informasi pembayaran gagal dimuat"},500);
      }
    }

    if (url.pathname === "/campaign/payment-qris" && request.method === "GET") {
      try {
        const auth = await verifikasiPengiklan(request, env);
        if (!auth.ok) return json(auth, auth.status);
        if (!env.DB) return json({status:"gagal",pesan:"Database pembayaran belum tersedia"},500);

        const qris = await env.DB.prepare(
          "SELECT qris_mime_type, qris_image FROM campaign_payment_settings WHERE id=1"
        ).first();

        if (!qris || !qris.qris_image || !qris.qris_mime_type) {
          return json({status:"gagal",pesan:"Gambar QRIS belum tersedia"},404);
        }

        const bytes = Array.isArray(qris.qris_image)
          ? new Uint8Array(qris.qris_image)
          : qris.qris_image instanceof ArrayBuffer
            ? new Uint8Array(qris.qris_image)
            : null;

        if (!bytes || bytes.length === 0 || bytes.length > 1300000) {
          return json({status:"gagal",pesan:"Data QRIS tidak valid"},500);
        }

        return new Response(bytes, {
          status:200,
          headers:{
            "Content-Type":qris.qris_mime_type,
            "Content-Disposition":"inline",
            "Cache-Control":"no-store",
            "X-Content-Type-Options":"nosniff",
            "Access-Control-Allow-Origin": request.headers.get("Origin") || "",
            "Access-Control-Allow-Methods":"GET, POST, OPTIONS",
            "Access-Control-Allow-Headers":"Content-Type, Authorization",
            "Vary":"Origin"
          }
        });
      } catch (error) {
        console.error("Gagal memuat QRIS:",error);
        return json({status:"gagal",pesan:"Gambar QRIS gagal dimuat"},500);
      }
    }

    if (url.pathname === "/withdrawals/fee" && request.method === "GET") {
      try {
        const auth = await verifikasiPromotor(request, env);
        if (!auth.ok) return json(auth, auth.status);
        if (!env.DB) return json({status:"gagal",pesan:"Database penarikan belum tersedia"},500);

        const pengaturan = await env.DB.prepare(
          "SELECT transfer_fee FROM withdrawal_settings WHERE id=1"
        ).first();

        if (!pengaturan) {
          return json({status:"gagal",pesan:"Pengaturan biaya transfer belum tersedia"},500);
        }

        return json({status:"berhasil",transfer_fee:pengaturan.transfer_fee});
      } catch (error) {
        console.error("Gagal memuat biaya transfer:",error);
        return json({status:"gagal",pesan:"Biaya transfer gagal dimuat"},500);
      }
    }

    if (url.pathname === "/admin/withdrawal-settings" && request.method === "GET") {
      try {
        const auth = await verifikasiAdmin(request, env);
        if (!auth.ok) return json(auth, auth.status);
        if (!env.DB) return json({status:"gagal",pesan:"Database penarikan belum tersedia"},500);

        const pengaturan = await env.DB.prepare(
          "SELECT transfer_fee FROM withdrawal_settings WHERE id=1"
        ).first();

        if (!pengaturan) {
          return json({status:"gagal",pesan:"Pengaturan biaya transfer belum tersedia"},500);
        }

        return json({status:"berhasil",transfer_fee:pengaturan.transfer_fee});
      } catch (error) {
        console.error("Gagal membaca pengaturan biaya:",error);
        return json({status:"gagal",pesan:"Pengaturan biaya gagal dimuat"},500);
      }
    }

    if (url.pathname === "/admin/withdrawal-settings" && request.method === "POST") {
      try {
        const auth = await verifikasiAdmin(request, env);
        if (!auth.ok) return json(auth, auth.status);
        if (!env.DB) return json({status:"gagal",pesan:"Database penarikan belum tersedia"},500);

        const body = await request.json();
        const biaya = body.transfer_fee;

        if (!Number.isSafeInteger(biaya) || biaya < 0 || biaya > 100000) {
          return json({status:"gagal",pesan:"Biaya transfer harus berupa angka bulat antara Rp0 dan Rp100.000"},400);
        }

        const hasil = await env.DB.prepare(
          "UPDATE withdrawal_settings SET transfer_fee=? WHERE id=1"
        ).bind(biaya).run();

        if (!hasil.meta || hasil.meta.changes !== 1) {
          return json({status:"gagal",pesan:"Pengaturan biaya tidak berhasil disimpan"},500);
        }

        return json({status:"berhasil",transfer_fee:biaya,pesan:"Pengaturan biaya transfer berhasil disimpan"});
      } catch (error) {
        console.error("Gagal menyimpan pengaturan biaya:",error);
        return json({status:"gagal",pesan:"Pengaturan biaya gagal disimpan"},500);
      }
    }


    if (url.pathname === "/campaign/photo-upload" && request.method === "POST") {
      try {
        const auth = await verifikasiPengiklan(request, env);
        if (!auth.ok) return json(auth, auth.status);
        if (!env.DB) return json({status:"gagal",pesan:"Database foto belum tersedia"},500);

        const form = await request.formData();
        const campaignId = String(form.get("campaignId") || "").trim();
        const foto = form.get("foto");

        if (!campaignId || campaignId.length > 200 ||
            !foto || typeof foto.arrayBuffer !== "function") {
          return json({status:"gagal",pesan:"ID kampanye dan foto wajib diisi"},400);
        }

        if (foto.type !== "image/jpeg" || foto.size <= 0 || foto.size > 500000) {
          return json({status:"gagal",pesan:"Foto harus JPEG dan maksimal 500 KB"},413);
        }

        const urlDokumen =
          `https://firestore.googleapis.com/v1/projects/${PROJECT_ID}/databases/(default)/documents/campaigns/${encodeURIComponent(campaignId)}`;

        const response = await fetch(urlDokumen, {
          headers:{Authorization:`Bearer ${auth.token}`}
        });

        if (!response.ok) {
          return json({status:"gagal",pesan:"Kampanye tidak ditemukan"},404);
        }

        const dokumen = await response.json();
        if (dokumen.fields?.pengiklanUid?.stringValue !== auth.uid) {
          return json({status:"gagal",pesan:"Kampanye bukan milik akun ini"},403);
        }

        const bytes = await foto.arrayBuffer();
        await env.DB.prepare(`
          INSERT INTO campaign_photos
            (campaign_id,advertiser_uid,mime_type,file_size,image_data,uploaded_at)
          VALUES (?,?,?,?,?,?)
          ON CONFLICT(campaign_id) DO UPDATE SET
            advertiser_uid=excluded.advertiser_uid,
            mime_type=excluded.mime_type,
            file_size=excluded.file_size,
            image_data=excluded.image_data,
            uploaded_at=excluded.uploaded_at
        `).bind(
          campaignId,auth.uid,"image/jpeg",foto.size,bytes,new Date().toISOString()
        ).run();

        return json({status:"berhasil",pesan:"Foto kampanye berhasil disimpan"});
      } catch (error) {
        console.error("Gagal menyimpan foto kampanye:",error);
        return json({status:"gagal",pesan:"Foto kampanye gagal disimpan"},500);
      }
    }

    if (url.pathname === "/campaign/photo" && request.method === "GET") {
      try {
        if (!env.DB) return json({status:"gagal",pesan:"Database foto belum tersedia"},500);

        const campaignId = (url.searchParams.get("campaignId") || "").trim();
        if (!campaignId || campaignId.length > 200) {
          return json({status:"gagal",pesan:"ID kampanye tidak valid"},400);
        }

        const auth = await verifikasiToken(request,env);
        if (!auth.ok) return json(auth,auth.status);

        const urlDokumen =
          `https://firestore.googleapis.com/v1/projects/${PROJECT_ID}/databases/(default)/documents/campaigns/${encodeURIComponent(campaignId)}`;

        const response = await fetch(urlDokumen,{
          headers:{Authorization:`Bearer ${auth.token}`}
        });

        if (!response.ok) {
          return json({status:"gagal",pesan:"Kampanye tidak ditemukan"},404);
        }

        const dokumen = await response.json();
        const pemilik = dokumen.fields?.pengiklanUid?.stringValue === auth.uid;

        if (!pemilik) {
          const profilUrl =
            `https://firestore.googleapis.com/v1/projects/${PROJECT_ID}/databases/(default)/documents/users/${auth.uid}`;

          const profilResponse = await fetch(profilUrl,{
            headers:{Authorization:`Bearer ${auth.token}`}
          });

          if (!profilResponse.ok) {
            return json({status:"gagal",pesan:"Profil akun tidak dapat diperiksa"},403);
          }

          const profil = await profilResponse.json();
          if (profil.fields?.role?.stringValue !== "promotor") {
            return json({status:"gagal",pesan:"Akses foto kampanye ditolak"},403);
          }

          if (
            dokumen.fields?.status?.stringValue !== "disetujui" ||
            dokumen.fields?.paymentStatus?.stringValue !== "dibayar"
          ) {
            return json({status:"gagal",pesan:"Kampanye belum tersedia untuk promotor"},403);
          }
        }

        const foto = await env.DB.prepare(`
          SELECT mime_type,image_data
          FROM campaign_photos
          WHERE campaign_id=? AND advertiser_uid=?
          LIMIT 1
        `).bind(
          campaignId,
          dokumen.fields?.pengiklanUid?.stringValue || ""
        ).first();

        if (!foto) {
          return json({status:"gagal",pesan:"Foto kampanye tidak ditemukan"},404);
        }

        const bytes = foto.image_data instanceof Uint8Array
          ? foto.image_data
          : Array.isArray(foto.image_data)
            ? new Uint8Array(foto.image_data)
            : foto.image_data instanceof ArrayBuffer
              ? new Uint8Array(foto.image_data)
              : null;

        if (!bytes || !bytes.length) {
          return json({status:"gagal",pesan:"Data foto tidak valid"},500);
        }

        return new Response(bytes,{
          status:200,
          headers:{
            "Content-Type":"image/jpeg",
            "Content-Disposition":"inline",
            "Cache-Control":"private, no-store",
            "X-Content-Type-Options":"nosniff",
            "Access-Control-Allow-Origin":origin && IZIN_ASAL.includes(origin) ? origin : "",
            "Access-Control-Allow-Methods":"GET, OPTIONS",
            "Access-Control-Allow-Headers":"Content-Type, Authorization",
            "Vary":"Origin"
          }
        });
      } catch (error) {
        console.error("Gagal membaca foto kampanye:",error);
        return json({status:"gagal",pesan:"Foto kampanye gagal dibuka"},500);
      }
    }

    if (url.pathname === "/tasks/available" && request.method === "GET") {
      try {
        const auth = await verifikasiPromotor(request, env);
        if (!auth.ok) return json(auth, auth.status);

        if (!env.DB) {
          return json({ status: "gagal", pesan: "Database tugas belum tersedia" }, 500);
        }

        const bagianTanggal = new Intl.DateTimeFormat("en-CA", {
          timeZone: "Asia/Jakarta",
          year: "numeric",
          month: "2-digit",
          day: "2-digit"
        }).formatToParts(new Date());
        const nilaiTanggal = Object.fromEntries(bagianTanggal.map(x => [x.type, x.value]));
        const tanggal = `${nilaiTanggal.year}-${nilaiTanggal.month}-${nilaiTanggal.day}`;

        const [
          hasilFirestore,
          hasilKuota,
          hasilHarian,
          hasilDiambil,
          hasilFoto
        ] = await Promise.all([
          fetch(
            `https://firestore.googleapis.com/v1/projects/${PROJECT_ID}/databases/(default)/documents:runQuery`,
            {
              method: "POST",
              headers: {
                Authorization: `Bearer ${auth.token}`,
                "Content-Type": "application/json"
              },
              body: JSON.stringify({
                structuredQuery: {
                  from: [{ collectionId: "campaigns" }],
                  where: {
                    compositeFilter: {
                      op: "AND",
                      filters: [
                        {
                          fieldFilter: {
                            field: { fieldPath: "status" },
                            op: "EQUAL",
                            value: { stringValue: "disetujui" }
                          }
                        },
                        {
                          fieldFilter: {
                            field: { fieldPath: "paymentStatus" },
                            op: "EQUAL",
                            value: { stringValue: "dibayar" }
                          }
                        }
                      ]
                    }
                  }
                }
              })
            }
          ),
          env.DB.prepare(
            "SELECT campaign_id, COUNT(*) AS terpakai FROM campaign_tasks WHERE status != 'ditolak' GROUP BY campaign_id"
          ).all(),
          env.DB.prepare(
            "SELECT COUNT(*) AS jumlah FROM campaign_tasks WHERE promotor_uid = ? AND day_key = ?"
          ).bind(auth.uid, tanggal).first(),
          env.DB.prepare(
            "SELECT campaign_id FROM campaign_tasks WHERE promotor_uid = ?"
          ).bind(auth.uid).all(),
          env.DB.prepare(
            "SELECT campaign_id FROM campaign_photos"
          ).all()
        ]);

        if (!hasilFirestore.ok) {
          return json({
            status: "gagal",
            pesan: "Kampanye tersedia belum dapat dibaca"
          }, 502);
        }

        const dataFirestore = await hasilFirestore.json();

        const kuotaTerpakai = new Map(
          (hasilKuota.results || []).map(x => [x.campaign_id, Number(x.terpakai)])
        );

        const sudahDiambil = new Set(
          (hasilDiambil.results || []).map(x => x.campaign_id)
        );

        const fotoTersedia = new Set(
          (hasilFoto.results || []).map(x => x.campaign_id)
        );

        const jumlahHariIni = Number(hasilHarian?.jumlah || 0);
        const daftar = [];

        for (const item of dataFirestore) {
          const dokumen = item.document;
          if (!dokumen) continue;

          const fields = dokumen.fields || {};
          const id = dokumen.name.split("/").pop();

          const angka = field =>
            Number(fields[field]?.integerValue ??
                   fields[field]?.doubleValue ?? 0);

          const kuota = angka("kuota");
          const reward = angka("rewardPerTugas");
          const anggaran = angka("anggaran");
          const terpakai = kuotaTerpakai.get(id) || 0;
          const sisaKuota = kuota - terpakai;

          if (
            !Number.isSafeInteger(kuota) || kuota <= 0 ||
            !Number.isSafeInteger(reward) || reward < 200 ||
            !Number.isSafeInteger(anggaran) ||
            kuota * reward !== anggaran ||
            sisaKuota <= 0 ||
            sudahDiambil.has(id) ||
            jumlahHariIni >= 20
          ) continue;

          daftar.push({
            id,
            nama: fields.nama?.stringValue || "",
            deskripsi: fields.deskripsi?.stringValue || "",
            rewardPerTugas: reward,
            sisaKuota,
            fotoUrl: fotoTersedia.has(id)
              ? `https://viralink-api.firmansahisa787.workers.dev/campaign/photo?campaignId=${encodeURIComponent(id)}`
              : null
          });
        }

        return json({
          status: "berhasil",
          tanggal,
          jumlahTugasHariIni: jumlahHariIni,
          sisaBatasHarian: Math.max(0, 20 - jumlahHariIni),
          kampanye: daftar
        });
      } catch (error) {
        console.error("Gagal memuat tugas:", error);
        return json({
          status: "gagal",
          pesan: "Terjadi kesalahan saat memuat daftar tugas"
        }, 500);
      }
    }



    if (url.pathname === "/tasks/mine" && request.method === "GET") {
      try {
        const auth = await verifikasiPromotor(request, env);
        if (!auth.ok) return json(auth, auth.status);
        if (!env.DB) return json({status:"gagal",pesan:"Database tugas belum tersedia"},500);

        const hasil = await env.DB.prepare(`
          SELECT id, campaign_id, reward, status, claimed_at, submitted_at
          FROM campaign_tasks
          WHERE promotor_uid = ?
          ORDER BY claimed_at DESC
          LIMIT 50
        `).bind(auth.uid).all();

        return json({
          status:"berhasil",
          tugas: hasil.results || []
        });
      } catch (error) {
        console.error("Gagal memuat tugas promotor:",error);
        return json({status:"gagal",pesan:"Daftar tugas belum dapat dimuat"},500);
      }
    }

    if (url.pathname === "/withdrawals/mine" && request.method === "GET") {
      try {
        const auth = await verifikasiPromotor(request, env);
        if (!auth.ok) return json(auth, auth.status);
        if (!env.DB) return json({status:"gagal",pesan:"Database penarikan belum tersedia"},500);

        const hasil = await env.DB.prepare(`
          SELECT id, amount, transfer_fee,
                 amount - transfer_fee AS net_amount,
                 status, requested_at,
                 reviewed_at, paid_at, rejection_reason
          FROM withdrawal_requests
          WHERE promotor_uid=?
          ORDER BY requested_at DESC
          LIMIT 50
        `).bind(auth.uid).all();

        return json({
          status:"berhasil",
          penarikan:hasil.results || []
        });
      } catch (error) {
        console.error("Gagal memuat riwayat penarikan:",error);
        return json({status:"gagal",pesan:"Riwayat penarikan gagal dimuat"},500);
      }
    }

    if (url.pathname === "/tasks/balance" && request.method === "GET") {
      try {
        const auth = await verifikasiPromotor(request, env);
        if (!auth.ok) return json(auth, auth.status);
        if (!env.DB) return json({status:"gagal",pesan:"Database tugas belum tersedia"},500);

        const hasil = await env.DB.prepare(`
          SELECT
            COALESCE(SUM(CASE WHEN status = 'disetujui'
              AND NOT EXISTS (
                SELECT 1 FROM withdrawal_items wi
                JOIN withdrawal_requests wr ON wr.id = wi.request_id
                WHERE wi.task_id = campaign_tasks.id
                  AND wr.status IN ('menunggu','diproses')
              )
              THEN reward ELSE 0 END),0) AS saldo_tersedia,
            COALESCE(SUM(CASE WHEN status IN ('diambil','dikirim') THEN reward ELSE 0 END),0) AS saldo_tertunda,
            COALESCE(SUM(CASE WHEN status = 'dibayar' THEN reward ELSE 0 END),0) AS total_dibayar
          FROM campaign_tasks
          WHERE promotor_uid = ?
        `).bind(auth.uid).first();

        return json({
          status:"berhasil",
          saldo: hasil || {saldo_tersedia:0,saldo_tertunda:0,total_dibayar:0}
        });
      } catch (error) {
        console.error("Gagal menghitung saldo promotor:",error);
        return json({status:"gagal",pesan:"Saldo belum dapat dimuat"},500);
      }
    }

    if (url.pathname === "/withdrawals/request" && request.method === "POST") {
      try {
        const auth = await verifikasiPromotor(request, env);
        if (!auth.ok) return json(auth, auth.status);
        if (!env.DB) return json({status:"gagal",pesan:"Database penarikan belum tersedia"},500);

        const body = await request.json();
        const amount = body.amount;
        const bankName = typeof body.bankName === "string" ? body.bankName.trim() : "";
        const accountNumber = typeof body.accountNumber === "string" ? body.accountNumber.replace(/[\s-]/g,"") : "";
        const accountName = typeof body.accountName === "string" ? body.accountName.trim() : "";

        if (!Number.isSafeInteger(amount) || amount < 500 || amount % 500 !== 0) {
          return json({status:"gagal",pesan:"Nominal penarikan harus minimal Rp500 dan kelipatan Rp500"},400);
        }
        const pengaturanBiaya = await env.DB.prepare(
          "SELECT transfer_fee FROM withdrawal_settings WHERE id=1"
        ).first();

        if (!pengaturanBiaya || !Number.isSafeInteger(pengaturanBiaya.transfer_fee) || pengaturanBiaya.transfer_fee < 0 || pengaturanBiaya.transfer_fee > 100000) {
          return json({status:"gagal",pesan:"Pengaturan biaya transfer belum valid"},500);
        }

        const transferFee = pengaturanBiaya.transfer_fee;
        const netAmount = amount - transferFee;

        if (netAmount <= 0) {
          return json({status:"gagal",pesan:"Nominal penarikan harus lebih besar dari biaya transfer"},400);
        }

        if (bankName.length < 2 || bankName.length > 60 ||
            !/^[0-9]{4,34}$/.test(accountNumber) ||
            accountName.length < 2 || accountName.length > 100) {
          return json({status:"gagal",pesan:"Data rekening tidak valid"},400);
        }

        const tersedia = await env.DB.prepare(`
          SELECT id, reward
          FROM campaign_tasks
          WHERE promotor_uid = ?
            AND status = 'disetujui'
            AND NOT EXISTS (
              SELECT 1 FROM withdrawal_items wi
              WHERE wi.task_id = campaign_tasks.id
            )
          ORDER BY reviewed_at ASC, claimed_at ASC
        `).bind(auth.uid).all();

        const pilihan = [];
        let total = 0;
        for (const tugas of (tersedia.results || [])) {
          if (total + tugas.reward <= amount) {
            pilihan.push(tugas.id);
            total += tugas.reward;
          }
          if (total === amount) break;
        }

        if (total !== amount) {
          return json({status:"gagal",pesan:"Saldo disetujui yang tersedia belum mencukupi nominal penarikan"},400);
        }

        const id = crypto.randomUUID();
        const waktu = new Date().toISOString();
        const placeholders = pilihan.map(() => "?").join(",");

        const hasil = await env.DB.batch([
          env.DB.prepare(`
            INSERT INTO withdrawal_requests
              (id, promotor_uid, amount, transfer_fee, bank_name, account_number, account_name, status, requested_at)
            SELECT ?, ?, ?, ?, ?, ?, ?, 'menunggu', ?
            WHERE (
              SELECT COUNT(*) FROM campaign_tasks
              WHERE promotor_uid = ?
                AND status = 'disetujui'
                AND id IN (${placeholders})
                AND NOT EXISTS (
                  SELECT 1 FROM withdrawal_items wi
                  WHERE wi.task_id = campaign_tasks.id
                )
            ) = ?
            AND (
              SELECT COALESCE(SUM(reward), 0) FROM campaign_tasks
              WHERE promotor_uid = ?
                AND status = 'disetujui'
                AND id IN (${placeholders})
                AND NOT EXISTS (
                  SELECT 1 FROM withdrawal_items wi
                  WHERE wi.task_id = campaign_tasks.id
                )
            ) = ?
          `).bind(
            id, auth.uid, amount, transferFee, bankName, accountNumber, accountName, waktu,
            auth.uid, ...pilihan, pilihan.length,
            auth.uid, ...pilihan, amount
          ),

          env.DB.prepare(`
            INSERT INTO withdrawal_items (request_id, task_id)
            SELECT ?, id FROM campaign_tasks
            WHERE promotor_uid = ?
              AND status = 'disetujui'
              AND id IN (${placeholders})
              AND EXISTS (
                SELECT 1 FROM withdrawal_requests WHERE id = ?
              )
              AND NOT EXISTS (
                SELECT 1 FROM withdrawal_items wi WHERE wi.task_id = campaign_tasks.id
              )
          `).bind(id, auth.uid, ...pilihan, id)
        ]);

        if (!hasil[1]?.meta || hasil[1].meta.changes !== pilihan.length) {
          await env.DB.batch([
            env.DB.prepare("DELETE FROM withdrawal_items WHERE request_id = ?").bind(id),
            env.DB.prepare("DELETE FROM withdrawal_requests WHERE id = ?").bind(id)
          ]);
          return json({status:"gagal",pesan:"Saldo berubah saat pengajuan. Muat ulang saldo dan coba lagi."},409);
        }

        return json({
          status:"berhasil",
          requestId:id,
          amount,
          transfer_fee:transferFee,
          net_amount:netAmount,
          statusPenarikan:"menunggu",
          pesan:"Permintaan tarik tunai berhasil dikirim dan menunggu pemeriksaan admin"
        });
      } catch (error) {
        console.error("Gagal mengajukan tarik tunai:",error);
        return json({status:"gagal",pesan:"Permintaan tarik tunai gagal diproses"},500);
      }
    }

    if (url.pathname === "/tasks/claim" && request.method === "POST") {
      try {
        const auth = await verifikasiPromotor(request, env);
        if (!auth.ok) return json(auth, auth.status);
        if (!env.DB) return json({status:"gagal",pesan:"Database tugas belum tersedia"},500);

        const body = await request.json();
        const campaignId = typeof body.campaignId === "string" ? body.campaignId.trim() : "";
        if (!campaignId || campaignId.length > 200) {
          return json({status:"gagal",pesan:"ID kampanye tidak valid"},400);
        }

        const campaignUrl = `https://firestore.googleapis.com/v1/projects/${PROJECT_ID}/databases/(default)/documents/campaigns/${encodeURIComponent(campaignId)}`;
        const campaignResponse = await fetch(campaignUrl, {
          headers: {Authorization:`Bearer ${auth.token}`}
        });

        if (campaignResponse.status === 404) {
          return json({status:"gagal",pesan:"Kampanye tidak ditemukan"},404);
        }
        if (!campaignResponse.ok) {
          return json({status:"gagal",pesan:"Data kampanye gagal diperiksa"},502);
        }

        const campaignDoc = await campaignResponse.json();
        const fields = campaignDoc.fields || {};
        const angka = (field) => Number(fields[field]?.integerValue ?? fields[field]?.doubleValue ?? NaN);
        const statusKampanye = fields.status?.stringValue;
        const statusPembayaran = fields.paymentStatus?.stringValue;
        const pengiklanUid = fields.pengiklanUid?.stringValue;
        const kuota = angka("kuota");
        const reward = angka("rewardPerTugas");
        const anggaran = angka("anggaran");

        if (statusKampanye !== "disetujui" || statusPembayaran !== "dibayar") {
          return json({status:"gagal",pesan:"Kampanye belum disetujui dan dikonfirmasi pembayarannya"},409);
        }
        if (!Number.isSafeInteger(kuota) || kuota <= 0 ||
            !Number.isSafeInteger(reward) || reward < 200 ||
            !Number.isSafeInteger(anggaran) ||
            kuota * reward !== anggaran || !pengiklanUid) {
          return json({status:"gagal",pesan:"Data kampanye tidak valid"},409);
        }

        const now = new Date();
        const parts = new Intl.DateTimeFormat("en-CA", {
          timeZone:"Asia/Jakarta",
          year:"numeric",
          month:"2-digit",
          day:"2-digit"
        }).formatToParts(now);
        const tanggal = Object.fromEntries(parts.map(item => [item.type,item.value]));
        const dayKey = `${tanggal.year}-${tanggal.month}-${tanggal.day}`;
        const claimedAt = now.toISOString();
        const taskId = crypto.randomUUID();

        const hasil = await env.DB.prepare(`
          INSERT INTO campaign_tasks (
            id, campaign_id, promotor_uid, pengiklan_uid,
            reward, status, claimed_at, day_key
          )
          SELECT ?, ?, ?, ?, ?, 'diambil', ?, ?
          WHERE
            (SELECT COUNT(*) FROM campaign_tasks
             WHERE campaign_id = ? AND status <> 'ditolak') < ?
            AND
            (SELECT COUNT(*) FROM campaign_tasks
             WHERE promotor_uid = ? AND day_key = ?) < 20
            AND NOT EXISTS (
              SELECT 1 FROM campaign_tasks
              WHERE campaign_id = ? AND promotor_uid = ?
            )
            AND NOT EXISTS (
              SELECT 1 FROM finance_transactions
              WHERE campaign_id = ?
                AND category = 'pengembalian_dana'
                AND direction = 'keluar'
            )
        `).bind(
          taskId, campaignId, auth.uid, pengiklanUid,
          reward, claimedAt, dayKey,
          campaignId, kuota,
          auth.uid, dayKey,
          campaignId, auth.uid,
          campaignId
        ).run();

        if (Number(hasil.meta?.changes || 0) !== 1) {
          const pengembalian = await env.DB.prepare(`
            SELECT 1 AS ada FROM finance_transactions
            WHERE campaign_id = ?
              AND category = 'pengembalian_dana'
              AND direction = 'keluar'
            LIMIT 1
          `).bind(campaignId).first();

          if (pengembalian) {
            return json({status:"gagal",pesan:"Kampanye sudah menerima pengembalian dana dan tidak menerima tugas baru"},409);
          }

          const existing = await env.DB.prepare(
            "SELECT id FROM campaign_tasks WHERE campaign_id = ? AND promotor_uid = ?"
          ).bind(campaignId,auth.uid).first();

          if (existing) {
            return json({status:"gagal",pesan:"Kamu sudah pernah mengambil tugas dari kampanye ini"},409);
          }

          const harian = await env.DB.prepare(
            "SELECT COUNT(*) AS jumlah FROM campaign_tasks WHERE promotor_uid = ? AND day_key = ?"
          ).bind(auth.uid,dayKey).first();

          if (Number(harian?.jumlah || 0) >= 20) {
            return json({status:"gagal",pesan:"Batas 20 tugas hari ini sudah tercapai"},409);
          }

          const terpakai = await env.DB.prepare(
            "SELECT COUNT(*) AS jumlah FROM campaign_tasks WHERE campaign_id = ? AND status <> 'ditolak'"
          ).bind(campaignId).first();

          if (Number(terpakai?.jumlah || 0) >= kuota) {
            return json({status:"gagal",pesan:"Kuota kampanye sudah habis"},409);
          }

          return json({status:"gagal",pesan:"Tugas tidak dapat diambil. Muat ulang daftar tugas."},409);
        }

        return json({
          status:"berhasil",
          taskId,
          campaignId,
          reward,
          statusTugas:"diambil",
          claimedAt,
          pesan:"Tugas berhasil diambil"
        });
      } catch (error) {
        console.error("Gagal mengambil tugas:",error);
        return json({status:"gagal",pesan:"Pengambilan tugas gagal diproses"},500);
      }
    }


    if (url.pathname === "/tasks/submit-proof" && request.method === "POST") {
      try {
        const auth = await verifikasiPromotor(request, env);
        if (!auth.ok) return json(auth, auth.status);
        if (!env.DB) return json({status:"gagal",pesan:"Database tugas belum tersedia"},500);

        const form = await request.formData();
        const taskId = String(form.get("taskId") || "").trim();
        const foto = form.get("foto");

        if (!taskId || !foto || typeof foto.arrayBuffer !== "function") {
          return json({status:"gagal",pesan:"ID tugas dan foto wajib diisi"},400);
        }

        const tipe = foto.type || "";
        if (!["image/jpeg","image/png","image/webp"].includes(tipe)) {
          return json({status:"gagal",pesan:"Format foto harus JPG, PNG, atau WebP"},400);
        }

        if (foto.size <= 0 || foto.size > 1300000) {
          return json({status:"gagal",pesan:"Ukuran foto maksimal 1,3 MB"},413);
        }

        const bytes = await foto.arrayBuffer();
        const waktu = new Date().toISOString();

        const hasil = await env.DB.batch([
          env.DB.prepare(`
            INSERT OR IGNORE INTO task_proofs
              (task_id,campaign_id,promotor_uid,mime_type,file_size,image_data,uploaded_at)
            SELECT ?,campaign_id,?,?,?,?,?
            FROM campaign_tasks
            WHERE id=? AND promotor_uid=? AND status='diambil'
          `).bind(taskId,auth.uid,tipe,foto.size,bytes,waktu,taskId,auth.uid),

          env.DB.prepare(`
            UPDATE campaign_tasks
            SET status='dikirim', proof_key=?, proof_content_type=?, submitted_at=?
            WHERE id=? AND promotor_uid=? AND status='diambil'
              AND EXISTS (
                SELECT 1 FROM task_proofs
                WHERE task_id=? AND promotor_uid=?
              )
          `).bind(taskId,tipe,waktu,taskId,auth.uid,taskId,auth.uid)
        ]);

        if (!hasil[0]?.meta?.changes) {
          return json({status:"gagal",pesan:"Tugas tidak ditemukan, bukan milikmu, atau bukti sudah pernah dikirim"},409);
        }

        if (!hasil[1]?.meta?.changes) {
          return json({status:"gagal",pesan:"Status tugas gagal diperbarui. Hubungi admin untuk pemeriksaan."},500);
        }

        return json({status:"berhasil",taskId,statusTugas:"dikirim",pesan:"Bukti berhasil dikirim dan menunggu pemeriksaan admin"});
      } catch (error) {
        console.error("Gagal mengunggah bukti:",error);
        return json({status:"gagal",pesan:"Unggah bukti gagal diproses"},500);
      }
    }


    if (url.pathname === "/admin/withdrawals" && request.method === "GET") {
      try {
        const auth = await verifikasiAdmin(request, env);
        if (!auth.ok) return json(auth, auth.status);
        if (!env.DB) return json({status:"gagal",pesan:"Database penarikan belum tersedia"},500);

        const hasil = await env.DB.prepare(`
          SELECT
            wr.id, wr.promotor_uid, wr.amount, wr.transfer_fee,
            wr.amount - wr.transfer_fee AS net_amount,
            wr.bank_name, wr.account_number, wr.account_name,
            wr.status, wr.requested_at, wr.reviewed_at,
            wr.paid_at, wr.rejection_reason,
            COUNT(wi.task_id) AS jumlah_tugas
          FROM withdrawal_requests wr
          LEFT JOIN withdrawal_items wi ON wi.request_id = wr.id
          GROUP BY wr.id
          ORDER BY
            CASE wr.status
              WHEN 'menunggu' THEN 0
              WHEN 'diproses' THEN 1
              WHEN 'dibayar' THEN 2
              ELSE 3
            END,
            wr.requested_at DESC
          LIMIT 200
        `).all();

        return json({status:"berhasil",penarikan:hasil.results || []});
      } catch (error) {
        console.error("Gagal memuat permintaan penarikan:",error);
        return json({status:"gagal",pesan:"Daftar penarikan gagal dimuat"},500);
      }
    }

    if (url.pathname === "/admin/withdrawals/reject" && request.method === "POST") {
      try {
        const auth = await verifikasiAdmin(request, env);
        if (!auth.ok) return json(auth, auth.status);
        if (!env.DB) return json({status:"gagal",pesan:"Database penarikan belum tersedia"},500);

        const body = await request.json();
        const requestId = typeof body.requestId === "string" ? body.requestId.trim() : "";
        const alasan = typeof body.alasan === "string" ? body.alasan.trim() : "";

        if (!requestId || requestId.length > 200 || alasan.length < 5 || alasan.length > 300) {
          return json({status:"gagal",pesan:"ID penarikan atau alasan penolakan tidak valid"},400);
        }

        const waktu = new Date().toISOString();
        const hasil = await env.DB.batch([
          env.DB.prepare(`
            UPDATE withdrawal_requests
            SET status='ditolak', reviewed_at=?, reviewed_by=?, rejection_reason=?
            WHERE id=? AND status IN ('menunggu','diproses')
              AND EXISTS (
                SELECT 1 FROM withdrawal_items
                WHERE request_id=withdrawal_requests.id
              )
          `).bind(waktu,auth.uid,alasan,requestId),

          env.DB.prepare(`
            DELETE FROM withdrawal_items
            WHERE request_id=?
              AND EXISTS (
                SELECT 1 FROM withdrawal_requests
                WHERE id=? AND status='ditolak'
                  AND reviewed_at=? AND reviewed_by=?
              )
          `).bind(requestId,requestId,waktu,auth.uid)
        ]);

        if (!hasil[0]?.meta || hasil[0].meta.changes !== 1 ||
            !hasil[1]?.meta || hasil[1].meta.changes < 1) {
          return json({status:"gagal",pesan:"Permintaan tidak ditemukan, sudah diproses, atau reservasi tugas gagal dilepaskan"},409);
        }

        return json({
          status:"berhasil",
          requestId,
          pesan:"Penarikan ditolak dan saldo promotor telah dilepaskan kembali"
        });
      } catch (error) {
        console.error("Gagal menolak penarikan:",error);
        return json({status:"gagal",pesan:"Penolakan penarikan gagal diproses"},500);
      }
    }

    if (url.pathname === "/admin/withdrawals/pay" && request.method === "POST") {
      try {
        const auth = await verifikasiAdmin(request, env);
        if (!auth.ok) return json(auth, auth.status);
        if (!env.DB) return json({status:"gagal",pesan:"Database penarikan belum tersedia"},500);

        const body = await request.json();
        const requestId = typeof body.requestId === "string" ? body.requestId.trim() : "";

        if (!requestId || requestId.length > 200 || body.konfirmasi !== true) {
          return json({status:"gagal",pesan:"ID penarikan atau konfirmasi pembayaran tidak valid"},400);
        }

        const waktu = new Date().toISOString();
        const hasil = await env.DB.batch([
          env.DB.prepare(`
            UPDATE withdrawal_requests
            SET status='dibayar', paid_at=?, paid_by=?
            WHERE id=? AND status IN ('menunggu','diproses')
              AND transfer_fee < amount
              AND amount = (
                SELECT COALESCE(SUM(ct.reward),0)
                FROM withdrawal_items wi
                JOIN campaign_tasks ct ON ct.id=wi.task_id
                WHERE wi.request_id=withdrawal_requests.id
              )
              AND (
                SELECT COUNT(*)
                FROM withdrawal_items wi
                JOIN campaign_tasks ct ON ct.id=wi.task_id
                WHERE wi.request_id=withdrawal_requests.id
              ) = (
                SELECT COUNT(*)
                FROM withdrawal_items wi
                JOIN campaign_tasks ct ON ct.id=wi.task_id
                WHERE wi.request_id=withdrawal_requests.id
                  AND ct.status='disetujui' AND ct.paid_at IS NULL
              )
              AND EXISTS (
                SELECT 1 FROM withdrawal_items
                WHERE request_id=withdrawal_requests.id
              )
          `).bind(waktu,auth.uid,requestId),

          env.DB.prepare(`
            UPDATE campaign_tasks
            SET status='dibayar', paid_at=?, paid_by=?
            WHERE status='disetujui' AND paid_at IS NULL
              AND EXISTS (
                SELECT 1
                FROM withdrawal_items wi
                JOIN withdrawal_requests wr ON wr.id=wi.request_id
                WHERE wi.task_id=campaign_tasks.id
                  AND wr.id=? AND wr.status='dibayar'
                  AND wr.paid_at=? AND wr.paid_by=?
              )
          `).bind(waktu,auth.uid,requestId,waktu,auth.uid),

          env.DB.prepare(`
            INSERT INTO finance_transactions
              (id,direction,category,amount,description,reference_id,actor_uid)
            SELECT
              id || ':pembayaran_promotor',
              'keluar',
              'pembayaran_promotor',
              amount - transfer_fee,
              'Penarikan promotor ' || id ||
              ' (kotor Rp' || amount ||
              ', biaya transfer Rp' || transfer_fee ||
              ', bersih Rp' || (amount - transfer_fee) || ')',
              id,
              ?
            FROM withdrawal_requests
            WHERE id=? AND status='dibayar'
              AND paid_at=? AND paid_by=?
          `).bind(auth.uid,requestId,waktu,auth.uid),

          env.DB.prepare(`
            INSERT INTO finance_transactions
              (id,direction,category,amount,description,reference_id,actor_uid)
            SELECT
              id || ':biaya_transfer',
              'keluar',
              'biaya_transfer',
              transfer_fee,
              'Biaya transfer penarikan promotor ' || id,
              id,
              ?
            FROM withdrawal_requests
            WHERE id=? AND status='dibayar'
              AND paid_at=? AND paid_by=? AND transfer_fee>0
          `).bind(auth.uid,requestId,waktu,auth.uid)
        ]);

        if (!hasil[0]?.meta || hasil[0].meta.changes !== 1 ||
            !hasil[1]?.meta || hasil[1].meta.changes < 1 ||
            !hasil[2]?.meta || hasil[2].meta.changes !== 1 ||
            !hasil[3]?.meta || hasil[3].meta.changes > 1) {
          return json({status:"gagal",pesan:"Penarikan tidak ditemukan, tidak valid, atau sudah diproses"},409);
        }

        return json({
          status:"berhasil",
          requestId,
          pesan:"Pembayaran penarikan berhasil dicatat"
        });
      } catch (error) {
        console.error("Gagal membayar penarikan:",error);
        return json({status:"gagal",pesan:"Pembayaran penarikan gagal diproses"},500);
      }
    }

    if (url.pathname === "/admin/tasks" && request.method === "GET") {
      try {
        const auth = await verifikasiAdmin(request, env);
        if (!auth.ok) return json(auth, auth.status);
        if (!env.DB) return json({status:"gagal",pesan:"Database tugas belum tersedia"},500);

        const hasil = await env.DB.prepare(`
          SELECT t.id, t.campaign_id, t.promotor_uid, t.reward,
                 t.status, t.claimed_at, t.submitted_at,
                 t.reviewed_at, t.rejection_reason,
                 CASE WHEN p.task_id IS NULL THEN 0 ELSE 1 END AS ada_bukti
          FROM campaign_tasks t
          LEFT JOIN task_proofs p ON p.task_id = t.id
          ORDER BY t.claimed_at DESC
          LIMIT 200
        `).all();

        return json({status:"berhasil",tugas:hasil.results || []});
      } catch (error) {
        console.error("Gagal memuat tugas admin:",error);
        return json({status:"gagal",pesan:"Daftar tugas gagal dimuat"},500);
      }
    }

    if (url.pathname === "/admin/tasks/proof" && request.method === "GET") {
      try {
        const auth = await verifikasiAdmin(request, env);
        if (!auth.ok) return json(auth, auth.status);
        if (!env.DB) return json({status:"gagal",pesan:"Database tugas belum tersedia"},500);

        const taskId = (url.searchParams.get("taskId") || "").trim();
        if (!taskId || taskId.length > 200) {
          return json({status:"gagal",pesan:"ID tugas tidak valid"},400);
        }

        const bukti = await env.DB.prepare(`
          SELECT p.mime_type, p.image_data
          FROM task_proofs p
          INNER JOIN campaign_tasks t ON t.id = p.task_id
          WHERE p.task_id = ?
          LIMIT 1
        `).bind(taskId).first();

        if (!bukti) return json({status:"gagal",pesan:"Foto bukti tidak ditemukan"},404);

        const bytes = Array.isArray(bukti.image_data)
          ? new Uint8Array(bukti.image_data)
          : bukti.image_data instanceof ArrayBuffer
            ? new Uint8Array(bukti.image_data)
            : null;

        if (!bytes || bytes.length === 0) {
          return json({status:"gagal",pesan:"Data foto tidak valid"},500);
        }

        return new Response(bytes, {
          status:200,
          headers:{
            "Content-Type":bukti.mime_type,
            "Content-Disposition":"inline",
            "Cache-Control":"no-store",
            "X-Content-Type-Options":"nosniff",
            "Access-Control-Allow-Origin": request.headers.get("Origin") || "",
            "Access-Control-Allow-Methods":"GET, POST, OPTIONS",
            "Access-Control-Allow-Headers":"Content-Type, Authorization",
            "Vary":"Origin"
          }
        });
      } catch (error) {
        console.error("Gagal membuka foto bukti:",error);
        return json({status:"gagal",pesan:"Foto bukti gagal dibuka"},500);
      }
    }


    if (url.pathname === "/admin/tasks/review" && request.method === "POST") {
      try {
        const auth = await verifikasiAdmin(request, env);
        if (!auth.ok) return json(auth, auth.status);
        if (!env.DB) return json({status:"gagal",pesan:"Database tugas belum tersedia"},500);

        const body = await request.json();
        const taskId = typeof body.taskId === "string" ? body.taskId.trim() : "";
        const keputusan = body.keputusan;
        const alasan = typeof body.alasan === "string" ? body.alasan.trim() : "";

        if (!taskId || taskId.length > 200 ||
            !["disetujui","ditolak"].includes(keputusan) ||
            alasan.length > 500 ||
            (keputusan === "ditolak" && !alasan)) {
          return json({status:"gagal",pesan:"ID tugas, keputusan, atau alasan tidak valid"},400);
        }

        const waktu = new Date().toISOString();
        const hasil = await env.DB.prepare(`
          UPDATE campaign_tasks
          SET status = ?,
              reviewed_at = ?,
              reviewed_by = ?,
              rejection_reason = ?
          WHERE id = ? AND status = 'dikirim'
        `).bind(
          keputusan,
          waktu,
          auth.uid,
          keputusan === "ditolak" ? alasan : null,
          taskId
        ).run();

        if (!hasil.meta || hasil.meta.changes !== 1) {
          return json({status:"gagal",pesan:"Tugas tidak ditemukan atau sudah pernah diperiksa"},409);
        }

        return json({
          status:"berhasil",
          taskId,
          keputusan,
          pesan:keputusan === "disetujui" ? "Tugas berhasil disetujui" : "Tugas berhasil ditolak"
        });
      } catch (error) {
        console.error("Gagal memeriksa tugas:",error);
        return json({status:"gagal",pesan:"Pemeriksaan tugas gagal diproses"},500);
      }
    }


    if (url.pathname === "/admin/tasks/pay" && request.method === "POST") {
      return json({
        status: "gagal",
        pesan: "Pembayaran langsung dinonaktifkan. Gunakan proses penarikan promotor."
      }, 410);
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

        if (profil.fields?.role?.stringValue !== "pengiklan" && auth.uid !== ADMIN_UID) {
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

        const biayaLayanan = anggaran / 10;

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

    if (url.pathname === "/admin/campaign/close" && request.method === "POST") {
      try {
        const auth = await verifikasiAdmin(request, env);
        if (!auth.ok) return json(auth, auth.status);

        const body = await request.json();
        const campaignId = typeof body.campaignId === "string" ? body.campaignId.trim() : "";
        if (!campaignId || campaignId.length > 200) {
          return json({status:"gagal",pesan:"ID kampanye tidak valid"},400);
        }

        const dokumenUrl = `https://firestore.googleapis.com/v1/projects/${PROJECT_ID}/databases/(default)/documents/campaigns/${encodeURIComponent(campaignId)}`;
        const cek = await fetch(dokumenUrl,{headers:{Authorization:`Bearer ${auth.token}`}});
        if (!cek.ok) return json({status:"gagal",pesan:"Kampanye tidak ditemukan"},404);

        const kampanye = await cek.json();
        const fields = kampanye.fields || {};
        if (fields.status?.stringValue !== "disetujui" ||
            fields.paymentStatus?.stringValue !== "dibayar") {
          return json({status:"gagal",pesan:"Hanya kampanye disetujui dan sudah dibayar yang dapat ditutup"},409);
        }

        const tutup = await fetch(`${dokumenUrl}?updateMask.fieldPaths=status`,{
          method:"PATCH",
          headers:{Authorization:`Bearer ${auth.token}`,"Content-Type":"application/json"},
          body:JSON.stringify({fields:{status:{stringValue:"ditutup"}}})
        });
        if (!tutup.ok) return json({status:"gagal",pesan:"Gagal menutup kampanye"},403);

        return json({status:"berhasil",pesan:"Kampanye berhasil ditutup",campaignId});
      } catch {
        return json({status:"gagal",pesan:"Proses penutupan kampanye gagal"},500);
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


    if (url.pathname === "/campaign/payment-proof" && request.method === "POST") {
      try {
        const auth = await verifikasiPengiklan(request, env);
        if (!auth.ok) return json(auth, auth.status);
        if (!env.DB) return json({status:"gagal",pesan:"Database pembayaran belum tersedia"},500);

        const form = await request.formData();
        const campaignId = String(form.get("campaignId") || "").trim();
        const foto = form.get("foto");

        if (!campaignId || !foto || typeof foto.arrayBuffer !== "function") {
          return json({status:"gagal",pesan:"ID kampanye dan foto bukti wajib diisi"},400);
        }

        const dokumenUrl =
          `https://firestore.googleapis.com/v1/projects/${PROJECT_ID}/databases/(default)/documents/campaigns/${encodeURIComponent(campaignId)}`;

        const cek = await fetch(dokumenUrl, {
          headers:{Authorization:`Bearer ${auth.token}`}
        });

        if (!cek.ok) return json({status:"gagal",pesan:"Kampanye tidak ditemukan"},404);

        const kampanye = await cek.json();
        const fields = kampanye.fields || {};

        if (fields.pengiklanUid?.stringValue !== auth.uid) {
          return json({status:"gagal",pesan:"Kampanye bukan milik akun ini"},403);
        }

        if (fields.status?.stringValue !== "disetujui") {
          return json({status:"gagal",pesan:"Kampanye harus disetujui Admin sebelum membayar"},409);
        }

        if (fields.paymentStatus?.stringValue === "dibayar") {
          return json({status:"gagal",pesan:"Pembayaran kampanye sudah dikonfirmasi"},409);
        }

        const tipe = foto.type || "";
        if (!["image/jpeg","image/png","image/webp"].includes(tipe)) {
          return json({status:"gagal",pesan:"Format foto harus JPG, PNG, atau WebP"},400);
        }

        if (foto.size <= 0 || foto.size > 1300000) {
          return json({status:"gagal",pesan:"Ukuran foto maksimal 1,3 MB"},413);
        }

        const bytes = await foto.arrayBuffer();
        const waktu = new Date().toISOString();

        const hasil = await env.DB.prepare(`
          INSERT INTO campaign_payment_proofs
            (campaign_id,advertiser_uid,mime_type,file_size,image_data,status,uploaded_at,reviewed_at,reviewed_by,rejection_reason)
          VALUES (?,?,?,?,?,'menunggu',?,NULL,NULL,NULL)
          ON CONFLICT(campaign_id) DO UPDATE SET
            advertiser_uid=excluded.advertiser_uid,
            mime_type=excluded.mime_type,
            file_size=excluded.file_size,
            image_data=excluded.image_data,
            status='menunggu',
            uploaded_at=excluded.uploaded_at,
            reviewed_at=NULL,
            reviewed_by=NULL,
            rejection_reason=NULL
          WHERE campaign_payment_proofs.status='ditolak'
        `).bind(campaignId,auth.uid,tipe,foto.size,bytes,waktu).run();

        if (!hasil.meta?.changes) {
          return json({status:"gagal",pesan:"Bukti sudah pernah dikirim dan masih menunggu pemeriksaan"},409);
        }

        return json({status:"berhasil",pesan:"Bukti pembayaran berhasil diunggah dan menunggu pemeriksaan Admin"});
      } catch (error) {
        console.error("Gagal mengunggah bukti pembayaran kampanye:",error);
        return json({status:"gagal",pesan:"Unggah bukti pembayaran gagal"},500);
      }
    }


    if (url.pathname === "/campaign/payment-proof-info" && request.method === "GET") {
      try {
        const auth = await verifikasiPengiklan(request, env);
        if (!auth.ok) return json(auth, auth.status);
        if (!env.DB) return json({status:"gagal",pesan:"Database pembayaran belum tersedia"},500);

        const campaignId = url.searchParams.get("campaignId");
        if (!campaignId) return json({status:"gagal",pesan:"ID kampanye wajib diisi"},400);

        const dokumenUrl =
          `https://firestore.googleapis.com/v1/projects/${PROJECT_ID}/databases/(default)/documents/campaigns/${encodeURIComponent(campaignId)}`;
        const cek = await fetch(dokumenUrl, {
          headers:{Authorization:`Bearer ${auth.token}`}
        });

        if (!cek.ok) return json({status:"gagal",pesan:"Kampanye tidak ditemukan"},404);

        const kampanye = await cek.json();
        if (kampanye.fields?.pengiklanUid?.stringValue !== auth.uid) {
          return json({status:"gagal",pesan:"Kampanye bukan milik akun ini"},403);
        }

        const bukti = await env.DB.prepare(`
          SELECT status, uploaded_at, reviewed_at, rejection_reason
          FROM campaign_payment_proofs
          WHERE campaign_id=? AND advertiser_uid=?
        `).bind(campaignId,auth.uid).first();

        if (!bukti) return json({status:"gagal",pesan:"Bukti pembayaran belum diunggah"},404);

        return json({status:"berhasil",bukti});
      } catch (error) {
        console.error("Gagal memuat status bukti pengiklan:",error);
        return json({status:"gagal",pesan:"Status bukti pembayaran gagal dimuat"},500);
      }
    }

    if (url.pathname === "/admin/campaign-payment-proof-info" && request.method === "GET") {
      try {
        const auth = await verifikasiAdmin(request, env);
        if (!auth.ok) return json(auth, auth.status);
        if (!env.DB) return json({status:"gagal",pesan:"Database pembayaran belum tersedia"},500);

        const campaignId = url.searchParams.get("campaignId");
        if (!campaignId) return json({status:"gagal",pesan:"ID kampanye wajib diisi"},400);

        const bukti = await env.DB.prepare(`
          SELECT status, uploaded_at, reviewed_at, rejection_reason
          FROM campaign_payment_proofs
          WHERE campaign_id=?
        `).bind(campaignId).first();

        if (!bukti) return json({status:"gagal",pesan:"Bukti pembayaran belum diunggah"},404);

        return json({status:"berhasil",bukti});
      } catch (error) {
        console.error("Gagal memuat informasi bukti pembayaran:",error);
        return json({status:"gagal",pesan:"Informasi bukti pembayaran gagal dimuat"},500);
      }
    }

    if (url.pathname === "/admin/campaign-payment-proof" && request.method === "GET") {
      try {
        const auth = await verifikasiAdmin(request, env);
        if (!auth.ok) return json(auth, auth.status);
        if (!env.DB) return json({status:"gagal",pesan:"Database pembayaran belum tersedia"},500);

        const campaignId = url.searchParams.get("campaignId");
        if (!campaignId) return json({status:"gagal",pesan:"ID kampanye wajib diisi"},400);

        const bukti = await env.DB.prepare(`
          SELECT mime_type, file_size, image_data, status, uploaded_at,
                 reviewed_at, rejection_reason
          FROM campaign_payment_proofs
          WHERE campaign_id=?
        `).bind(campaignId).first();

        if (!bukti) return json({status:"gagal",pesan:"Bukti pembayaran belum diunggah"},404);

        const bytes = Array.isArray(bukti.image_data)
          ? new Uint8Array(bukti.image_data)
          : bukti.image_data instanceof ArrayBuffer
            ? new Uint8Array(bukti.image_data)
            : null;

        if (!bytes || bytes.length === 0 || bytes.length > 1300000) {
          return json({status:"gagal",pesan:"Data bukti pembayaran tidak valid"},500);
        }

        return new Response(bytes, {
          status:200,
          headers:{
            "Content-Type":bukti.mime_type,
            "Content-Disposition":"inline",
            "Cache-Control":"no-store",
            "X-Content-Type-Options":"nosniff",
            "Access-Control-Allow-Origin": request.headers.get("Origin") || "",
            "Access-Control-Allow-Methods":"GET, POST, OPTIONS",
            "Access-Control-Allow-Headers":"Content-Type, Authorization",
            "Vary":"Origin"
          }
        });
      } catch (error) {
        console.error("Gagal memuat bukti pembayaran Admin:",error);
        return json({status:"gagal",pesan:"Bukti pembayaran gagal dimuat"},500);
      }
    }

    if (url.pathname === "/admin/campaign-payment-review" && request.method === "POST") {
      try {
        const auth = await verifikasiAdmin(request, env);
        if (!auth.ok) return json(auth, auth.status);
        if (!env.DB) return json({status:"gagal",pesan:"Database pembayaran belum tersedia"},500);

        const body = await request.json();
        const campaignId = String(body.campaignId || "").trim();
        const keputusan = body.keputusan;
        const alasan = String(body.alasan || "").trim().slice(0,500);

        if (!campaignId || !["diterima","ditolak"].includes(keputusan)) {
          return json({status:"gagal",pesan:"Data keputusan tidak valid"},400);
        }

        if (keputusan === "ditolak" && !alasan) {
          return json({status:"gagal",pesan:"Alasan penolakan wajib diisi"},400);
        }

        const hasil = await env.DB.prepare(`
          UPDATE campaign_payment_proofs
          SET status=?, reviewed_at=?, reviewed_by=?, rejection_reason=?
          WHERE campaign_id=? AND status='menunggu'
        `).bind(
          keputusan,
          new Date().toISOString(),
          auth.uid,
          keputusan === "ditolak" ? alasan : null,
          campaignId
        ).run();

        if (!hasil.meta?.changes) {
          return json({status:"gagal",pesan:"Bukti tidak ditemukan atau sudah diperiksa"},409);
        }

        return json({
          status:"berhasil",
          pesan:keputusan === "diterima"
            ? "Bukti pembayaran diterima. Admin dapat melanjutkan konfirmasi pembayaran."
            : "Bukti pembayaran ditolak. Pengiklan dapat mengunggah ulang."
        });
      } catch (error) {
        console.error("Gagal memeriksa bukti pembayaran:",error);
        return json({status:"gagal",pesan:"Pemeriksaan bukti pembayaran gagal"},500);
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

        const buktiPembayaran = await env.DB.prepare(
          "SELECT advertiser_uid, status FROM campaign_payment_proofs WHERE campaign_id=?"
        ).bind(campaignId).first();

        if (!buktiPembayaran || buktiPembayaran.status !== "diterima") {
          return json({
            status:"gagal",
            pesan:"Pembayaran belum dapat dikonfirmasi. Bukti transfer harus diperiksa dan diterima Admin terlebih dahulu."
          },409);
        }

        if (buktiPembayaran.advertiser_uid !== fields.pengiklanUid?.stringValue) {
          return json({
            status:"gagal",
            pesan:"Pemilik bukti pembayaran tidak cocok dengan pemilik kampanye."
          },409);
        }

        const anggaran = fields.anggaran?.integerValue;
        const biayaLayanan = fields.biayaLayanan?.integerValue;

        if (
          !anggaran || !biayaLayanan ||
          !Number.isSafeInteger(Number(anggaran)) ||
          !Number.isSafeInteger(Number(biayaLayanan)) ||
          Number(anggaran) < 10000 ||
          Number(biayaLayanan) !== Number(anggaran) * 0.10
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

    if (url.pathname === "/presence/heartbeat" && request.method === "POST") {
      try {
        const auth = await verifikasiPromotor(request, env);
        if (!auth.ok) return json(auth, auth.status);
        if (!env.DB) return json({status:"gagal",pesan:"Database aktivitas belum tersedia"},500);

        await env.DB.prepare(`
          INSERT INTO promoter_presence (uid, last_seen)
          VALUES (?, ?)
          ON CONFLICT(uid) DO UPDATE SET last_seen=excluded.last_seen
        `).bind(auth.uid, Math.floor(Date.now() / 1000)).run();

        return json({status:"berhasil"});
      } catch (error) {
        console.error("Gagal mencatat aktivitas promotor:", error);
        return json({status:"gagal",pesan:"Aktivitas promotor gagal dicatat"},500);
      }
    }

    if (url.pathname === "/admin/promoters-online" && request.method === "GET") {
      try {
        const auth = await verifikasiAdmin(request, env);
        if (!auth.ok) return json(auth, auth.status);
        if (!env.DB) return json({status:"gagal",pesan:"Database aktivitas belum tersedia"},500);

        const batasWaktu = Math.floor(Date.now() / 1000) - 120;
        const hasil = await env.DB.prepare(`
          SELECT COUNT(*) AS jumlah
          FROM promoter_presence
          WHERE last_seen >= ?
        `).bind(batasWaktu).first();

        return json({
          status:"berhasil",
          jumlah_online: hasil?.jumlah || 0
        });
      } catch (error) {
        console.error("Gagal menghitung promotor online:", error);
        return json({status:"gagal",pesan:"Jumlah promotor online gagal dimuat"},500);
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
          const campaignId = typeof body.campaignId === "string" ? body.campaignId.trim() : "";

          const aturan = {
            biaya_layanan: "masuk",
            dana_kampanye: "masuk",
            pengembalian_dana: "keluar",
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
          const ref = typeof referensi === "string" ? referensi.trim() : "";

          if (kategori === "pengembalian_dana" && (!ref || !campaignId || campaignId.length > 200)) {
            return json({
              status: "gagal",
              pesan: "ID kampanye dan nomor referensi bukti pengembalian wajib diisi."
            }, 400);
          }

          if (kategori === "pengembalian_dana") {
            const urlKampanye = `https://firestore.googleapis.com/v1/projects/${PROJECT_ID}/databases/(default)/documents/campaigns/${encodeURIComponent(campaignId)}`;
            const cekKampanye = await fetch(urlKampanye, {
              headers: { Authorization: `Bearer ${auth.token}` }
            });

            if (!cekKampanye.ok) {
              return json({status:"gagal",pesan:"Kampanye tidak ditemukan"},404);
            }

            const dataKampanye = await cekKampanye.json();
            if (dataKampanye.fields?.status?.stringValue !== "ditutup") {
              return json({status:"gagal",pesan:"Kampanye harus ditutup sebelum dana dikembalikan"},409);
            }

            const hasilRefund = await env.DB.prepare(`
              INSERT INTO finance_transactions
              (id, direction, category, amount, description, reference_id, actor_uid, campaign_id)
              SELECT ?, ?, ?, ?, ?, ?, ?, ?
              WHERE NOT EXISTS (
                SELECT 1 FROM campaign_tasks
                WHERE campaign_id = ?
                  AND status IN ('diambil', 'dikirim', 'disetujui')
              )
              AND ? <= (
                SELECT
                  COALESCE((
                    SELECT SUM(amount)
                    FROM finance_transactions
                    WHERE category = 'dana_kampanye'
                      AND direction = 'masuk'
                      AND COALESCE(campaign_id, reference_id) = ?
                  ), 0)
                  - COALESCE((
                    SELECT SUM(reward)
                    FROM campaign_tasks
                    WHERE campaign_id = ?
                      AND status <> 'ditolak'
                  ), 0)
                  - COALESCE((
                    SELECT SUM(amount)
                    FROM finance_transactions
                    WHERE category = 'pengembalian_dana'
                      AND direction = 'keluar'
                      AND campaign_id = ?
                  ), 0)
              )
            `).bind(
              id, arah, kategori, jumlah, keterangan.trim(), ref, auth.uid,
              campaignId, campaignId, jumlah, campaignId, campaignId, campaignId
            ).run();

            if (!hasilRefund.meta || hasilRefund.meta.changes !== 1) {
              return json({
                status: "gagal",
                pesan: "Pengembalian melebihi sisa Dana Titipan kampanye tersebut."
              }, 409);
            }
          } else {
            await env.DB.prepare(`
              INSERT INTO finance_transactions
              (id, direction, category, amount, description, reference_id, actor_uid, campaign_id)
              VALUES (?, ?, ?, ?, ?, ?, ?, ?)
            `).bind(
              id, arah, kategori, jumlah, keterangan.trim(),
              ref || null, auth.uid, campaignId || null
            ).run();
          }

          return json({
            status: "berhasil",
            pesan: "Transaksi berhasil dicatat",
            id
          }, 201);
        }

        if (url.pathname === "/finance/transactions" && request.method === "GET") {
          const hasil = await env.DB.prepare(`
            SELECT id, direction, category, amount, description,
                   reference_id, campaign_id, created_at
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
              COALESCE(SUM(CASE WHEN category = 'pengembalian_dana' AND direction = 'keluar' THEN amount ELSE 0 END), 0) AS pengembalian_dana,
              COALESCE(SUM(CASE WHEN category = 'biaya_transfer' AND direction = 'keluar' THEN amount ELSE 0 END), 0) AS biaya_transfer,
              COALESCE(SUM(CASE WHEN category = 'operasional' AND direction = 'keluar' THEN amount ELSE 0 END), 0) AS biaya_operasional
            FROM finance_transactions
          `).first();

          const pembayaran = await env.DB.prepare(`
            SELECT COALESCE(SUM(reward), 0) AS jumlah
            FROM campaign_tasks
            WHERE status = 'dibayar'
          `).first();

          hasil.pembayaran_promotor = pembayaran.jumlah;

          const kewajiban = await env.DB.prepare(`
            SELECT COALESCE(SUM(reward), 0) AS jumlah
            FROM campaign_tasks
            WHERE status IN ('diambil', 'dikirim', 'disetujui')
          `).first();

          hasil.kewajiban_promotor = kewajiban.jumlah;

          const saldoKas = hasil.total_masuk - hasil.total_keluar;
          const saldoDanaTitipan =
            hasil.dana_kampanye -
            hasil.pembayaran_promotor -
            hasil.kewajiban_promotor -
            hasil.pengembalian_dana;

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

// Pemicu deploy ulang Worker ViraLink
