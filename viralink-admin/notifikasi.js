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
 color:white;text-decoration:none;
 background:linear-gradient(145deg,#873de0,#5420a5);
 border:1px solid #bd8aff;box-shadow:0 5px 20px #0009;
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
`;
document.head.appendChild(style);

const tombol = document.createElement("a");
tombol.id = "notifikasiAdmin";
tombol.href = "pembayaran-pengiklan.html";
tombol.title = "Notifikasi bukti pembayaran pengiklan";
tombol.setAttribute("aria-label","Notifikasi pembayaran pengiklan");
tombol.innerHTML = `
<svg viewBox="0 0 24 24" fill="none" stroke="currentColor"
 stroke-width="2" stroke-linecap="round" stroke-linejoin="round"
 aria-hidden="true">
 <path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9"/>
 <path d="M10 21h4"/>
</svg>
<span id="jumlahNotifikasiAdmin" hidden>0</span>
`;
document.body.appendChild(tombol);

const badge = document.getElementById("jumlahNotifikasiAdmin");
let timer = null;

async function perbaruiNotifikasi(user){
 try{
  const token = await user.getIdToken();
  const response = await fetch(API + "/admin/notifications/count",{
   method:"GET",
   headers:{"Authorization":"Bearer " + token},
   cache:"no-store"
  });
  if(!response.ok)throw new Error("Gagal memuat notifikasi");
  const data = await response.json();
  if(data.status !== "berhasil")throw new Error("Notifikasi tidak tersedia");

  const jumlah = Math.max(0,Number(data.jumlah) || 0);
  badge.textContent = jumlah > 99 ? "99+" : String(jumlah);
  badge.hidden = jumlah === 0;
 }catch(error){
  console.warn("Notifikasi Admin:",error.message);
 }
}

onAuthStateChanged(auth,async user=>{
 if(timer){
  clearInterval(timer);
  timer=null;
 }
 tombol.hidden = true;
 if(!user)return;

 try{
  const admin = await getDoc(doc(db,"admins",user.uid));
  if(!admin.exists() || admin.data().aktif !== true)return;

  tombol.hidden = false;
  await perbaruiNotifikasi(user);
  timer = setInterval(()=>perbaruiNotifikasi(user),30000);
 }catch(error){
  console.warn("Verifikasi notifikasi Admin gagal:",error.message);
 }
});
