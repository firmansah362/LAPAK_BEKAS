import {auth,db} from "./firebase.js";
import {onAuthStateChanged} from "https://www.gstatic.com/firebasejs/13.5.1/firebase-auth.js";
import {doc,getDoc} from "https://www.gstatic.com/firebasejs/13.5.1/firebase-firestore.js";

const API = "https://viralink-api.firmansahisa787.workers.dev";

const style = document.createElement("style");
style.textContent = `
#notifikasiAdmin{
 position:fixed;right:18px;top:16px;z-index:99999;
 width:46px;height:46px;border-radius:15px;
 display:flex;align-items:center;justify-content:center;
 color:white;background:linear-gradient(145deg,#873de0,#5420a5);
 border:1px solid #bd8aff;box-shadow:0 5px 20px #0009;
 cursor:pointer;
}
#notifikasiAdmin[hidden]{display:none}
#notifikasiAdmin svg{width:23px;height:23px}
#jumlahNotifikasiAdmin{
 position:absolute;right:-7px;top:-7px;min-width:20px;height:20px;
 padding:0 5px;border-radius:20px;background:#ff3b65;color:white;
 border:2px solid #160b2b;font:bold 11px Arial;
 display:flex;align-items:center;justify-content:center;
}
#jumlahNotifikasiAdmin[hidden]{display:none}
#panelNotifikasiAdmin{
 position:fixed;right:18px;top:70px;z-index:99998;
 width:min(350px,calc(100vw - 36px));padding:14px;
 border:1px solid #7042a8;border-radius:16px;
 background:#171020;color:#fff;box-shadow:0 12px 35px #000b;
 font:14px Arial,sans-serif;
}
#panelNotifikasiAdmin[hidden]{display:none}
#panelNotifikasiAdmin h3{margin:0 0 12px;font-size:16px}
.itemNotifikasiAdmin{
 display:flex;align-items:center;justify-content:space-between;
 gap:10px;padding:12px 10px;margin-top:7px;
 border:1px solid #38264c;border-radius:11px;
 color:#fff;text-decoration:none;background:#21162e;
}
.itemNotifikasiAdmin:hover{background:#35204b}
.itemNotifikasiAdmin small{display:block;color:#bba9ce;margin-top:4px}
.angkaNotifikasiAdmin{
 min-width:25px;height:25px;padding:0 6px;border-radius:20px;
 display:flex;align-items:center;justify-content:center;
 background:#783bd0;color:white;font-weight:bold;
}
#kosongNotifikasiAdmin{color:#bba9ce;text-align:center;padding:18px 5px}
`;
document.head.appendChild(style);

const tombol = document.createElement("button");
tombol.id = "notifikasiAdmin";
tombol.type = "button";
tombol.title = "Buka notifikasi Admin";
tombol.setAttribute("aria-label","Buka notifikasi Admin");
tombol.setAttribute("aria-expanded","false");
tombol.innerHTML = `
<svg viewBox="0 0 24 24" fill="none" stroke="currentColor"
 stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
 <path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9"/>
 <path d="M10 21h4"/>
</svg>
<span id="jumlahNotifikasiAdmin" hidden>0</span>
`;
document.body.appendChild(tombol);

const panel = document.createElement("section");
panel.id = "panelNotifikasiAdmin";
panel.hidden = true;
panel.innerHTML = `
 <h3>Notifikasi Admin</h3>
 <div id="isiNotifikasiAdmin">
  <div id="kosongNotifikasiAdmin">Memuat notifikasi...</div>
 </div>
`;
document.body.appendChild(panel);

const badge = document.getElementById("jumlahNotifikasiAdmin");
const isi = document.getElementById("isiNotifikasiAdmin");

const kategori = [
 {key:"pembayaran",judul:"Pembayaran Pengiklan",keterangan:"Bukti pembayaran menunggu pemeriksaan",url:"pembayaran-pengiklan.html"},
 {key:"penarikan",judul:"Penarikan Promotor",keterangan:"Permintaan penarikan menunggu tindakan",url:"penarikan.html"},
 {key:"tugas",judul:"Pemeriksaan Tugas",keterangan:"Bukti tugas menunggu pemeriksaan",url:"tugas.html"},
 {key:"kampanye",judul:"Persetujuan Kampanye",keterangan:"Kampanye menunggu persetujuan",url:"daftar.html"}
];

let timer = null;
let userAktif = null;

tombol.addEventListener("click",()=>{
 panel.hidden = !panel.hidden;
 tombol.setAttribute("aria-expanded",String(!panel.hidden));
});

document.addEventListener("click",event=>{
 if(!panel.hidden && !panel.contains(event.target) && !tombol.contains(event.target)){
  panel.hidden = true;
  tombol.setAttribute("aria-expanded","false");
 }
});

async function perbaruiNotifikasi(user){
 try{
  const token = await user.getIdToken();
  const response = await fetch(API + "/admin/notifications/count",{
   method:"GET",
   headers:{"Authorization":"Bearer " + token},
   cache:"no-store"
  });

  const data = await response.json();
  if(!response.ok || data.status !== "berhasil"){
   throw new Error(data.pesan || "Gagal memuat notifikasi");
  }

  const jumlah = data.jumlah || {};
  const total = Math.max(0,Number(data.total) || 0);

  badge.textContent = total > 99 ? "99+" : String(total);
  badge.hidden = total === 0;

  isi.replaceChildren();

  kategori.forEach(item=>{
   const angka = Math.max(0,Number(jumlah[item.key]) || 0);
   const link = document.createElement("a");
   link.className = "itemNotifikasiAdmin";
   link.href = item.url;

   const keterangan = document.createElement("span");
   keterangan.textContent = item.judul;

   const kecil = document.createElement("small");
   kecil.textContent = item.keterangan;
   keterangan.appendChild(kecil);

   const nilai = document.createElement("span");
   nilai.className = "angkaNotifikasiAdmin";
   nilai.textContent = angka > 99 ? "99+" : String(angka);

   link.append(keterangan,nilai);
   isi.appendChild(link);
  });

  if(total === 0){
   const kosong = document.createElement("div");
   kosong.id = "kosongNotifikasiAdmin";
   kosong.textContent = "Tidak ada notifikasi baru.";
   isi.appendChild(kosong);
  }
 }catch(error){
  console.warn("Notifikasi Admin:",error.message);
  isi.textContent = "Notifikasi gagal dimuat. Periksa koneksi.";
 }
}

onAuthStateChanged(auth,async user=>{
 if(timer){
  clearInterval(timer);
  timer=null;
 }
 userAktif = user;
 tombol.hidden = true;
 panel.hidden = true;

 if(!user)return;

 try{
  const admin = await getDoc(doc(db,"admins",user.uid));
  if(!admin.exists() || admin.data().aktif !== true)return;

  tombol.hidden = false;
  await perbaruiNotifikasi(user);
  timer = setInterval(()=>{
   if(userAktif === user)perbaruiNotifikasi(user);
  },30000);
 }catch(error){
  console.warn("Verifikasi notifikasi Admin gagal:",error.message);
 }
});
