
import {auth,db} from "./firebase.js";
import {onAuthStateChanged} from "https://www.gstatic.com/firebasejs/13.5.1/firebase-auth.js";
import {doc,getDoc} from "https://www.gstatic.com/firebasejs/13.5.1/firebase-firestore.js";

const API="https://viralink-api.firmansahisa787.workers.dev";
const $=id=>document.getElementById(id);
let pengguna=null,token=null;

function rupiah(n){
 return new Intl.NumberFormat("id-ID",{style:"currency",currency:"IDR",maximumFractionDigits:0}).format(n||0);
}

async function panggil(path){
 const hasil=await fetch(API+path,{
  headers:{"Authorization":"Bearer "+token}
 });
 const data=await hasil.json();
 if(!hasil.ok||data.status!=="berhasil"){
  throw new Error(data.pesan||"Permintaan gagal");
 }
 return data;
}

function buatTeks(tag,isi){
 const el=document.createElement(tag);
 el.textContent=isi;
 return el;
}

async function lihatBukti(taskId,wadah,tombol){
 tombol.disabled=true;
 tombol.textContent="Memuat foto...";
 try{
  const hasil=await fetch(API+"/admin/tasks/proof?taskId="+encodeURIComponent(taskId),{
   headers:{"Authorization":"Bearer "+token}
  });
  if(!hasil.ok){
   let pesan="Foto bukti gagal dibuka";
   try{pesan=(await hasil.json()).pesan||pesan}catch{}
   throw new Error(pesan);
  }
  const blob=await hasil.blob();
  const url=URL.createObjectURL(blob);
  const gambar=document.createElement("img");
  gambar.className="bukti";
  gambar.alt="Foto bukti tugas";
  gambar.src=url;
  gambar.onload=()=>URL.revokeObjectURL(url);
  wadah.appendChild(gambar);
  tombol.remove();
 }catch(error){
  tombol.disabled=false;
  tombol.textContent="Lihat Foto Bukti";
  $("pesan").textContent=error.message;
 }
}


async function putuskanTugas(taskId,keputusan){
 let alasan="";
 if(keputusan==="disetujui"){
  if(!confirm("Yakin ingin menyetujui tugas ini?"))return;
 }else{
  alasan=prompt("Masukkan alasan penolakan tugas:");
  if(alasan===null)return;
  alasan=alasan.trim();
  if(!alasan){
   alert("Alasan penolakan wajib diisi.");
   return;
  }
 }

 try{
  token=await pengguna.getIdToken(true);
  await panggil("/admin/tasks/review",{
   method:"POST",
   body:JSON.stringify({taskId,keputusan,alasan})
  });
  alert(keputusan==="disetujui"?"Tugas berhasil disetujui.":"Tugas berhasil ditolak.");
  await muatTugas();
 }catch(error){
  alert("Keputusan gagal: "+error.message);
 }
}


async function bayarPromotor(taskId,promotorUid,reward){
 const yakin=confirm(
  "KONFIRMASI PEMBAYARAN PROMOTOR\n\n"+
  "UID Promotor: "+promotorUid+"\n"+
  "Jumlah: Rp"+Number(reward).toLocaleString("id-ID")+
  "\n\nPastikan uang sudah benar-benar dikirim sebelum melanjutkan."
 );
 if(!yakin)return;

 try{
  token=await pengguna.getIdToken(true);
  await panggil("/admin/tasks/pay",{
   method:"POST",
   body:JSON.stringify({taskId,konfirmasi:true})
  });
  alert("Pembayaran promotor berhasil dicatat.");
  await muatTugas();
 }catch(error){
  alert("Pembayaran gagal: "+error.message);
 }
}

async function muatTugas(){
 $("pesan").textContent="Memuat daftar tugas...";
 $("daftar").replaceChildren();
 try{
  token=await pengguna.getIdToken(true);
  const data=await panggil("/admin/tasks");
  const tugas=data.tugas||[];
  if(!tugas.length){
   $("pesan").textContent="Belum ada tugas promotor.";
   return;
  }
  $("pesan").textContent="Menampilkan "+tugas.length+" tugas.";
  tugas.forEach(t=>{
   const kartu=document.createElement("section");
   kartu.className="card";
   kartu.appendChild(buatTeks("h3","Tugas "+t.id));
   kartu.appendChild(buatTeks("p","ID Kampanye: "+t.campaign_id));
   kartu.appendChild(buatTeks("p","ID Promotor: "+t.promotor_uid));
   kartu.appendChild(buatTeks("p","Imbalan: "+rupiah(t.reward)));
   const status=buatTeks("p","Status: "+t.status);
   status.className="status";
   kartu.appendChild(status);
   kartu.appendChild(buatTeks("small","Diambil: "+(t.claimed_at||"-")));
   kartu.appendChild(buatTeks("p","Bukti dikirim: "+(t.submitted_at||"-")));
   if(t.ada_bukti){
    const tombol=document.createElement("button");
    tombol.textContent="Lihat Foto Bukti";
    tombol.addEventListener("click",()=>lihatBukti(t.id,kartu,tombol));
    kartu.appendChild(tombol);
   }else{
    kartu.appendChild(buatTeks("p","Belum ada foto bukti."));
   }

   if(t.status==="dikirim" && t.ada_bukti){
    const area=document.createElement("div");
    area.style.display="flex";
    area.style.gap="8px";
    area.style.marginTop="12px";

    const setuju=document.createElement("button");
    setuju.textContent="Setujui";
    setuju.addEventListener("click",()=>putuskanTugas(t.id,"disetujui"));

    const tolak=document.createElement("button");
    tolak.textContent="Tolak";
    tolak.style.background="#c0392b";
    tolak.addEventListener("click",()=>putuskanTugas(t.id,"ditolak"));

    area.append(setuju,tolak);
    kartu.appendChild(area);
   }

   if(t.status==="disetujui"){
    const bayar=document.createElement("button");
    bayar.textContent="Bayar Promotor";
    bayar.style.background="#16834a";
    bayar.style.marginTop="12px";
    bayar.addEventListener("click",()=>bayarPromotor(t.id,t.promotor_uid,t.reward));
    kartu.appendChild(bayar);
   }

   if(t.rejection_reason){
    kartu.appendChild(buatTeks("p","Alasan penolakan: "+t.rejection_reason));
   }
   $("daftar").appendChild(kartu);
  });
 }catch(error){
  $("pesan").textContent="Gagal memuat tugas: "+error.message;
 }
}

onAuthStateChanged(auth,async user=>{
 if(!user){
  location.href="index.html";
  return;
 }
 pengguna=user;
 try{
  const admin=await getDoc(doc(db,"admins",user.uid));
  if(!admin.exists()||admin.data().aktif!==true){
   location.href="index.html";
   return;
  }
  $("email").textContent=user.email||"Admin";
  token=await user.getIdToken();
  await panggil("/auth/check");
  await muatTugas();
 }catch(error){
  $("pesan").textContent="Verifikasi admin gagal: "+error.message;
 }
});

$("muat").addEventListener("click",()=>{
 if(pengguna)muatTugas();
});
