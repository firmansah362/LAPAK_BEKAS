
import {auth,db} from "./firebase.js";
import {onAuthStateChanged} from "https://www.gstatic.com/firebasejs/13.5.1/firebase-auth.js";
import {doc,getDoc} from "https://www.gstatic.com/firebasejs/13.5.1/firebase-firestore.js";

const API="https://viralink-api.firmansahisa787.workers.dev";
const $=id=>document.getElementById(id);
const rupiah=n=>"Rp"+Number(n||0).toLocaleString("id-ID");
let pengguna=null;
let token=null;

function kategori(){
 const pilihan=$("arah").value==="masuk"
 ?[
  ["biaya_layanan","Biaya layanan"],
  ["dana_kampanye","Dana kampanye"]
 ]
 :[
  ["pembayaran_promotor","Pembayaran promotor"],
  ["operasional","Biaya operasional"]
 ];
 $("kategori").replaceChildren();
 pilihan.forEach(([nilai,nama])=>{
  const opsi=document.createElement("option");
  opsi.value=nilai;
  opsi.textContent=nama;
  $("kategori").appendChild(opsi);
 });
}

async function panggil(path,opsi={}){
 const hasil=await fetch(API+path,{
  ...opsi,
  headers:{
   "Authorization":"Bearer "+token,
   "Content-Type":"application/json",
   ...(opsi.headers||{})
  }
 });
 const data=await hasil.json();
 if(!hasil.ok||data.status!=="berhasil"){
  throw new Error(data.pesan||"Permintaan ke server gagal");
 }
 return data;
}

async function muatData(){
 $("pesan").textContent="Memuat data keuangan...";
 $("riwayat").textContent="Memuat transaksi...";
 try{
  const [ringkasan,daftar]=await Promise.all([
   panggil("/finance/summary"),
   panggil("/finance/transactions")
  ]);
  const k=ringkasan.keuangan;

  $("totalMasuk").textContent=rupiah(k.total_masuk);
  $("totalKeluar").textContent=rupiah(k.total_keluar);
  $("saldoKas").textContent=rupiah(k.saldo_kas);
  $("pendapatan").textContent=rupiah(k.pendapatan_layanan);
  $("titipan").textContent=rupiah(k.saldo_dana_titipan);
  $("kasBebas").textContent=rupiah(k.saldo_kas_bebas);
  $("pembayaran").textContent=rupiah(k.pembayaran_promotor);
  $("operasional").textContent=rupiah(k.biaya_operasional);
  $("bersih").textContent=rupiah(k.pendapatan_bersih);

  $("riwayat").replaceChildren();
  if(!daftar.transaksi.length){
   $("riwayat").textContent="Belum ada transaksi.";
  }else{
   daftar.transaksi.forEach(t=>{
    const item=document.createElement("div");
    item.className="transaksi";
    const judul=document.createElement("strong");
    judul.textContent=t.category.replaceAll("_"," ");
    const nilai=document.createElement("div");
    nilai.className=t.direction==="masuk"?"masuk":"keluar";
    nilai.textContent=(t.direction==="masuk"?"+":"−")+rupiah(t.amount);
    const ket=document.createElement("div");
    ket.textContent=t.description||"-";
    const ref=document.createElement("small");
    ref.textContent="Referensi: "+(t.reference_id||"-")+" | "+(t.created_at||"");
    item.append(judul,nilai,ket,ref);
    $("riwayat").appendChild(item);
   });
  }
  $("pesan").textContent="Data keuangan berhasil diperbarui.";
 }catch(error){
  $("pesan").textContent="Gagal memuat keuangan: "+error.message;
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
  await panggil("/auth/check",{method:"POST",body:"{}"});
  await muatData();
 }catch(error){
  $("pesan").textContent="Verifikasi Admin gagal: "+error.message;
 }
});

$("arah").addEventListener("change",kategori);
$("muat").addEventListener("click",async()=>{
 if(!pengguna)return;
 try{
  token=await pengguna.getIdToken(true);
  await muatData();
 }catch(error){
  $("pesan").textContent=error.message;
 }
});

$("formTransaksi").addEventListener("submit",async event=>{
 event.preventDefault();
 if(!pengguna||!token)return;
 const jumlah=Number($("jumlah").value);
 if(!Number.isSafeInteger(jumlah)||jumlah<=0){
  $("pesan").textContent="Jumlah harus berupa angka Rupiah bulat dan lebih dari nol.";
  return;
 }
 $("simpan").disabled=true;
 $("simpan").textContent="Menyimpan...";
 $("pesan").textContent="Mengirim transaksi...";
 try{
  token=await pengguna.getIdToken(true);
  await panggil("/finance/transactions",{
   method:"POST",
   body:JSON.stringify({
    arah:$("arah").value,
    kategori:$("kategori").value,
    jumlah,
    keterangan:$("keterangan").value.trim(),
    referensi:$("referensi").value.trim()
   })
  });
  $("formTransaksi").reset();
  kategori();
  $("pesan").textContent="Transaksi berhasil dicatat.";
  await muatData();
 }catch(error){
  $("pesan").textContent="Gagal menyimpan transaksi: "+error.message;
 }finally{
  $("simpan").disabled=false;
  $("simpan").textContent="Simpan transaksi";
 }
});

kategori();
