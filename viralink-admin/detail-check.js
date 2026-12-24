import {auth,db} from "./firebase.js";
import {onAuthStateChanged,signOut} from "https://www.gstatic.com/firebasejs/13.5.1/firebase-auth.js";
import {doc,getDoc} from "https://www.gstatic.com/firebasejs/13.5.1/firebase-firestore.js";

const pesan=document.getElementById("pesan");
const detail=document.getElementById("detail");
const id=new URLSearchParams(location.search).get("id");

function rupiah(nilai){
 return "Rp"+Number(nilai||0).toLocaleString("id-ID");
}

function tambah(label,nilai){
 const baris=document.createElement("div");
 baris.className="field";

 const judul=document.createElement("div");
 judul.className="label";
 judul.textContent=label;

 const isi=document.createElement("div");
 isi.className="value";
 isi.textContent=nilai===undefined || nilai===null || nilai===""
  ?"-":String(nilai);

 baris.append(judul,isi);
 detail.appendChild(baris);
}

onAuthStateChanged(auth,async(user)=>{
 if(!user){
  location.href="index.html";
  return;
 }

 try{
  const admin=await getDoc(doc(db,"admins",user.uid));

  if(!admin.exists() || admin.data().aktif!==true){
   await signOut(auth);
   location.href="index.html";
   return;
  }

  if(!id){
   pesan.textContent="ID kampanye tidak ditemukan.";
   return;
  }

  const hasil=await getDoc(doc(db,"campaigns",id));

  if(!hasil.exists()){
   pesan.textContent="Kampanye tidak ditemukan.";
   return;
  }

  const data=hasil.data();
  pesan.textContent="Detail kampanye berhasil dimuat.";

  let namaPengiklan = "Nama tidak ditemukan";
  if (data.pengiklanUid) {
    const profil = await getDoc(doc(db,"users",data.pengiklanUid));
    if (profil.exists()) {
      namaPengiklan = profil.data().nama || "Nama tidak tersedia";
    }
  }

  tambah("Nama Kampanye",data.nama);
  tambah("Deskripsi",data.deskripsi);
  tambah("Nama Pengiklan",namaPengiklan);
  tambah("UID Pengiklan",data.pengiklanUid);
  tambah("Anggaran Promosi",rupiah(data.anggaran));
  tambah("Biaya Layanan",rupiah(data.biayaLayanan));
  tambah("Total Tagihan",rupiah(data.totalTagihan));
  tambah("Imbalan per Tugas",rupiah(data.rewardPerTugas));
  tambah("Kuota Tugas",data.kuota);
  tambah("Status Kampanye",data.status);
  tambah("Status Pembayaran",data.paymentStatus || "belum dibayar");

  let tanggal="-";
  if(data.createdAt && data.createdAt.toDate){
   tanggal=data.createdAt.toDate().toLocaleString("id-ID");
  }

  tambah("Tanggal Dibuat",tanggal);

  if(data.status === "menunggu_pemeriksaan"){
   const area = document.createElement("div");
   area.style.display = "flex";
   area.style.gap = "10px";
   area.style.flexWrap = "wrap";
   area.style.marginTop = "20px";

   async function buatTombolKeputusan(status,teks,warna){
    const tombol = document.createElement("button");
    tombol.textContent = teks;
    tombol.style.background = warna;

    tombol.addEventListener("click",async()=>{
     if(!confirm("Yakin ingin mengubah status menjadi "+status+"?")) return;

     tombol.disabled = true;
     pesan.textContent = "Menyimpan perubahan...";

     try{
      const token = await user.getIdToken();

      const response = await fetch(
       "https://viralink-api.firmansahisa787.workers.dev/campaign/decision",
       {
        method: "POST",
        headers: {
         "Content-Type": "application/json",
         "Authorization": "Bearer " + token
        },
        body: JSON.stringify({
         campaignId: id,
         keputusan: status
        })
       }
      );

      const hasilAPI = await response.json();

      if (!response.ok || hasilAPI.status !== "berhasil") {
       throw new Error(hasilAPI.pesan || "Keputusan gagal disimpan.");
      }

      pesan.textContent = hasilAPI.pesan;
      location.reload();
     }catch(error){
      pesan.textContent = "Gagal mengubah status: "+error.message;
      tombol.disabled = false;
     }
    });

    area.appendChild(tombol);
   }

   await buatTombolKeputusan("disetujui","Setujui","#16834a");
   await buatTombolKeputusan("ditolak","Tolak","#c0392b");
   detail.appendChild(area);
  }

  if(data.status === "disetujui" && data.paymentStatus !== "dibayar"){
   const areaPembayaran = document.createElement("div");
   areaPembayaran.style.marginTop = "20px";

   const tombolBayar = document.createElement("button");
   tombolBayar.textContent = "Konfirmasi Pembayaran";
   tombolBayar.style.background = "#16834a";

   tombolBayar.addEventListener("click", async () => {
    if(!confirm("Konfirmasi pembayaran kampanye ini? Anggaran dan biaya layanan akan dicatat ke Keuangan.")) return;

    tombolBayar.disabled = true;
    pesan.textContent = "Mencatat pembayaran...";

    try {
     const token = await user.getIdToken();
     const response = await fetch(
      "https://viralink-api.firmansahisa787.workers.dev/campaign/payment-confirm",
      {
       method: "POST",
       headers: {
        "Content-Type": "application/json",
        "Authorization": "Bearer " + token
       },
       body: JSON.stringify({ campaignId: id })
      }
     );

     const hasilAPI = await response.json();

     if(!response.ok || hasilAPI.status !== "berhasil"){
      throw new Error(hasilAPI.pesan || "Pembayaran gagal dicatat.");
     }

     alert(hasilAPI.pesan);
     location.reload();
    } catch(error) {
     pesan.textContent = "Gagal mencatat pembayaran: " + error.message;
     tombolBayar.disabled = false;
    }
   });

   areaPembayaran.appendChild(tombolBayar);
   detail.appendChild(areaPembayaran);
  }

 }catch(error){
  pesan.textContent="Gagal memuat detail: "+error.message;
 }
});
