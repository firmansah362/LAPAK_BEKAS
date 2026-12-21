const IZIN_ASAL = "https://firmansah362.github.io";

function json(data, status = 200, origin = IZIN_ASAL) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      "Content-Type": "application/json",
      "Access-Control-Allow-Origin": origin,
      "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
      "Access-Control-Allow-Headers": "Content-Type, Authorization",
      "Vary": "Origin"
    }
  });
}

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    const origin = request.headers.get("Origin");

    if (origin !== IZIN_ASAL) {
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

    return json({
      status: "aktif",
      pesan: "ViraLink API berjalan"
    });
  }
};
