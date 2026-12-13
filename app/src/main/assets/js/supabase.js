// Koneksi Supabase Lapak Bekas

const SUPABASE_URL = "https://bgnsfykjmvxspabtjzyz.supabase.co/rest/v1/";
const SUPABASE_KEY = "sb_publishable_J0CENwBd-oeNyXdCENBycg_0EITPLz3";

const supabaseClient = window.supabase.createClient(
  SUPABASE_URL,
  SUPABASE_KEY
);

async function tesKoneksiSupabase() {
  try {
    const { data, error } = await supabaseClient
      .from("products")
      .select("id")
      .limit(1);

    if (error) throw error;

    console.log("Koneksi Supabase berhasil!", data);
    return true;
  } catch (error) {
    console.error("Koneksi Supabase gagal:", error.message);
    return false;
  }
}
