const $ = (s, root=document) => root.querySelector(s);
const $$ = (s, root=document) => [...root.querySelectorAll(s)];
const money = n => new Intl.NumberFormat("id-ID", { style:"currency", currency:"IDR", maximumFractionDigits:0 }).format(Number(n || 0));
const today = () => new Date().toISOString().slice(0,10);
const monthNow = () => today().slice(0,7);
let currentUser = null, cachedDashboard = null, allTransactions = [], emergencyData = null, savingsData = [], balanceVisible = true;

function toast(message, bad=false) {
  const el = $("#toast"); el.textContent = message; el.style.background = bad ? "#9d3f46" : "#142b4a";
  el.classList.add("show"); clearTimeout(toast.timer); toast.timer = setTimeout(()=>el.classList.remove("show"), 3000);
}
async function api(url, options={}) {
  const response = await fetch("/api"+url, {
    credentials:"same-origin", headers:{"Content-Type":"application/json", ...(options.headers||{})},
    ...options
  });
  const data = response.status === 204 ? {} : await response.json().catch(()=>({}));
  if (!response.ok) throw new Error(data.message || "Permintaan tidak dapat diproses.");
  return data;
}
function showAuth(mode="login") {
  $("#auth-view").classList.remove("hidden"); $("#app-view").classList.add("hidden");
  $$(".tab").forEach(b=>b.classList.toggle("active",b.dataset.auth===mode));
  $("#login-form").classList.toggle("hidden",mode!=="login");
  $("#register-form").classList.toggle("hidden",mode!=="register");
}
function showApp(user) {
  currentUser=user; $("#auth-view").classList.add("hidden"); $("#app-view").classList.remove("hidden");
  const initial=(user.name||"F").trim().charAt(0).toUpperCase();
  $("#side-name").textContent=user.name; $("#side-email").textContent=user.email;
  $("#top-name").textContent=user.name; $("#greeting-name").textContent=user.name.split(" ")[0];
  $("#side-avatar").textContent=initial; $("#top-avatar").textContent=initial; $("#profile-avatar").textContent=initial;
  $("#profile-name").textContent=user.name; $("#profile-email").textContent=user.email;
  $("#profile-email-input").value=user.email; $("#profile-form [name=name]").value=user.name;
  $("#today-label").textContent=new Intl.DateTimeFormat("id-ID",{weekday:"long",day:"numeric",month:"long",year:"numeric"}).format(new Date());
  navigate("dashboard"); refreshAll();
}
function navigate(page) {
  $$(".page").forEach(p=>p.classList.add("hidden"));
  const el=$("#page-"+page); if(el) el.classList.remove("hidden");
  $$(".nav-link[data-page]").forEach(b=>b.classList.toggle("active",b.dataset.page===page));
  const labels={dashboard:"Beranda",spending:"Pengelolaan Pengeluaran",emergency:"Dana Darurat",savings:"Tabungan",profile:"Profil & Pengaturan"};
  $("#page-title").textContent=labels[page]||"Beranda";
  $("#sidebar").classList.remove("open");
  if(page==="spending") loadTransactions();
  if(page==="emergency") loadEmergency();
  if(page==="savings") loadSavings();
}
async function refreshAll() {
  try {
    const data=await api("/dashboard"); cachedDashboard=data;
    $("#available-balance").textContent=balanceVisible?money(data.summary.available):"••••••••";
    $("#toggle-balance").textContent=balanceVisible?"Sembunyikan":"Tampilkan";
    $("#total-income").textContent=money(data.summary.income);
    $("#total-expenses").textContent=money(data.summary.expenses);
    $("#total-emergency").textContent=money(data.summary.emergencyBalance);
    $("#total-savings").textContent=money(data.summary.savings);
    const spent=data.budget ? data.budget.amount : 0, exp=await getMonthExpenses();
    const pct=spent>0?Math.min(100,exp/spent*100):0;
    $("#budget-spent").textContent=money(exp); $("#budget-total").textContent="dari "+money(spent);
    $("#budget-progress").style.width=pct+"%"; $("#budget-percent").textContent=Math.round(pct)+"% digunakan";
    $("#budget-left").textContent="Sisa "+money(Math.max(0,spent-exp));
    $("#spending-budget").textContent=money(spent); $("#spending-spent").textContent=money(exp);
    $("#spending-remaining").textContent=money(Math.max(0,spent-exp));
    const e=data.emergency, ep=e.target>0?Math.min(100,e.balance/e.target*100):0;
    $("#emergency-percent").textContent=Math.round(ep)+"%";
    $("#emergency-ring").style.background=`conic-gradient(var(--mint) ${ep}%,#edf1f5 ${ep}%)`;
    $("#emergency-balance-small").textContent=money(e.balance); $("#emergency-target-small").textContent=money(e.target);
    $("#emergency-progress").style.width=ep+"%"; $("#emergency-progress-text").textContent=Math.round(ep)+"% dari target";
    $("#emergency-balance").textContent=money(e.balance); $("#emergency-target").textContent=money(e.target);
    renderRecent(data.recent||[]);
  } catch(e){toast(e.message,true)}
}
async function getMonthExpenses(){
  const d=await api("/budget?month="+monthNow()); return d.spent;
}
function renderRecent(rows){
  const box=$("#recent-list");
  if(!rows.length){box.innerHTML='<div class="empty-state">Belum ada aktivitas. Tambahkan transaksi pertamamu.</div>';return}
  box.innerHTML=tableHTML(rows.slice(0,6),false);
}
function tableHTML(rows,actions=true){
  if(!rows.length)return '<div class="empty-state">Belum ada transaksi untuk ditampilkan.</div>';
  return `<table class="data-table"><thead><tr><th>TRANSAKSI</th><th>KATEGORI</th><th>TANGGAL</th><th>NOMINAL</th>${actions?'<th>AKSI</th>':""}</tr></thead><tbody>${rows.map(t=>`<tr><td><strong>${escapeHTML(t.description|| (t.type==="INCOME"?"Pemasukan":"Pengeluaran"))}</strong><br><span class="muted">${t.type==="INCOME"?"Pemasukan":"Pengeluaran"}</span></td><td><span class="pill">${escapeHTML(t.category)}</span></td><td>${formatDate(t.date)}</td><td class="${t.type==="INCOME"?"amount-positive":"amount-negative"}">${t.type==="INCOME"?"+":"−"} ${money(t.amount)}</td>${actions?`<td><button class="text-btn" data-delete-transaction="${t.id}">Hapus</button></td>`:""}</tr>`).join("")}</tbody></table>`;
}
function escapeHTML(s){return String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));}
function formatDate(d){return new Intl.DateTimeFormat("id-ID",{day:"numeric",month:"short",year:"numeric"}).format(new Date(d));}
async function loadTransactions(){
  try{
    const type=$("#transaction-filter").value, data=await api("/transactions"+(type?"?type="+type:""));
    allTransactions=data.transactions;
    const monthRows=allTransactions.filter(t=>t.date.slice(0,7)===monthNow()&&t.type==="EXPENSE");
    $("#transactions-list").innerHTML=tableHTML(allTransactions,true);
    $("#spending-spent").textContent=money(monthRows.reduce((s,t)=>s+t.amount,0));
  }catch(e){toast(e.message,true)}
}
async function loadEmergency(){
  try{
    emergencyData=await api("/emergency");
    const f=emergencyData.fund,p=f.target?Math.min(100,f.balance/f.target*100):0;
    $("#emergency-balance").textContent=money(f.balance);$("#emergency-target").textContent=money(f.target);
    $("#emergency-progress").style.width=p+"%";$("#emergency-progress-text").textContent=Math.round(p)+"% dari target";
    $("#emergency-target-form [name=target]").value=f.target||"";
    $("#emergency-history").innerHTML=historyTable(emergencyData.history);
  }catch(e){toast(e.message,true)}
}
function historyTable(rows){
  if(!rows.length)return '<div class="empty-state">Belum ada riwayat. Mulai sisihkan dana secara bertahap.</div>';
  return `<table class="data-table"><thead><tr><th>AKTIVITAS</th><th>TANGGAL</th><th>NOMINAL</th></tr></thead><tbody>${rows.map(t=>`<tr><td>${t.type==="DEPOSIT"?"Penambahan dana":"Penggunaan dana"}<br><span class="muted">${escapeHTML(t.description||"—")}</span></td><td>${formatDate(t.date)}</td><td class="${t.type==="DEPOSIT"?"amount-positive":"amount-negative"}">${t.type==="DEPOSIT"?"+":"−"} ${money(t.amount)}</td></tr>`).join("")}</tbody></table>`;
}
async function loadSavings(){
  try{
    const data=await api("/savings");savingsData=data.goals;
    $("#savings-grid").innerHTML=savingsData.length?savingsData.map(g=>{
      const p=g.target?Math.min(100,g.balance/g.target*100):0;
      return `<article class="goal-card"><div class="panel-heading"><h3>${escapeHTML(g.name)}</h3><span class="pill">${p>=100?"Target Tercapai":"Sedang Berjalan"}</span></div><div class="goal-balance">${money(g.balance)}</div><p class="muted">dari target ${money(g.target)}</p><div class="progress-track"><div class="progress-fill mint" style="width:${p}%"></div></div><div class="progress-meta"><span>${Math.round(p)}% tercapai</span><span>Kurang ${money(Math.max(0,g.target-g.balance))}</span></div><div class="goal-actions"><button class="btn primary" data-goal-action="DEPOSIT" data-id="${g.id}">＋ Menabung</button><button class="btn secondary" data-goal-action="WITHDRAWAL" data-id="${g.id}">− Ambil</button><button class="btn secondary" data-goal-delete="${g.id}">Hapus target</button></div><p class="muted">${g.targetDate?"Target: "+formatDate(g.targetDate):"Tanpa tanggal target"}</p></article>`;
    }).join(""):'<div class="panel empty-state">Belum ada target tabungan. Buat target pertamamu dan mulai menabung.</div>';
  }catch(e){toast(e.message,true)}
}
function openDialog(id){const d=$("#"+id);if(d.showModal)d.showModal();else d.setAttribute("open","");}
function closeDialog(el){const d=el.closest("dialog");if(d?.close)d.close();else d?.removeAttribute("open");}
function formObject(form){return Object.fromEntries(new FormData(form).entries());}

$$(".tab").forEach(b=>b.addEventListener("click",()=>showAuth(b.dataset.auth)));
$("#login-form").addEventListener("submit",async e=>{
  e.preventDefault();const f=e.currentTarget;
  try{const d=await api("/auth/login",{method:"POST",body:JSON.stringify(formObject(f))});f.reset();showApp(d.user);toast("Selamat datang kembali!")}
  catch(err){toast(err.message,true)}
});
$("#register-form").addEventListener("submit",async e=>{
  e.preventDefault();const f=e.currentTarget,d=formObject(f);
  if(d.password!==d.confirm)return toast("Konfirmasi kata sandi belum cocok.",true);
  try{const data=await api("/auth/register",{method:"POST",body:JSON.stringify({name:d.name,email:d.email,password:d.password})});f.reset();showApp(data.user);toast("Akun berhasil dibuat. Selamat datang!")}
  catch(err){toast(err.message,true)}
});
$("#logout-btn").addEventListener("click",async()=>{try{await api("/auth/logout",{method:"POST"});currentUser=null;showAuth();toast("Kamu sudah keluar.")}catch(e){toast(e.message,true)}});
$$("[data-page]").forEach(b=>b.addEventListener("click",()=>navigate(b.dataset.page)));
$$("[data-open-transaction]").forEach(b=>b.addEventListener("click",()=>{const f=$("#transaction-form");f.reset();f.elements.date.value=today();openDialog("transaction-dialog")}));
$("#toggle-balance").addEventListener("click",()=>{balanceVisible=!balanceVisible;$("#available-balance").textContent=balanceVisible?money(cachedDashboard?.summary.available):"••••••••";$("#toggle-balance").textContent=balanceVisible?"Sembunyikan":"Tampilkan"});
$("#transaction-form").addEventListener("submit",async e=>{
  e.preventDefault();const f=e.currentTarget,d=formObject(f);d.amount=Number(d.amount);
  try{await api("/transactions",{method:"POST",body:JSON.stringify(d)});closeDialog(f);toast("Transaksi berhasil disimpan.");await refreshAll();await loadTransactions()}
  catch(err){toast(err.message,true)}
});
$("#transactions-list").addEventListener("click",async e=>{
  const b=e.target.closest("[data-delete-transaction]");if(!b)return;
  if(!confirm("Hapus transaksi ini?"))return;
  try{await api("/transactions/"+b.dataset.deleteTransaction,{method:"DELETE"});toast("Transaksi dihapus.");await refreshAll();await loadTransactions()}
  catch(err){toast(err.message,true)}
});
$("#transaction-filter").addEventListener("change",loadTransactions);
$("#budget-form").addEventListener("submit",async e=>{
  e.preventDefault();const amount=Number(e.currentTarget.elements.amount.value);
  try{await api("/budget",{method:"PUT",body:JSON.stringify({month:monthNow(),amount})});toast("Anggaran berhasil disimpan.");await refreshAll()}
  catch(err){toast(err.message,true)}
});
$("#emergency-target-form").addEventListener("submit",async e=>{
  e.preventDefault();const target=Number(e.currentTarget.elements.target.value);
  try{await api("/emergency/target",{method:"PUT",body:JSON.stringify({target})});toast("Target dana darurat diperbarui.");await loadEmergency();await refreshAll()}
  catch(err){toast(err.message,true)}
});
function openFund(type){
  const f=$("#fund-form");f.reset();f.elements.type.value=type;f.elements.date.value=today();
  $("#fund-dialog-title").textContent=type==="DEPOSIT"?"Tambah Dana Darurat":"Catat Penggunaan Dana";
  openDialog("fund-dialog");
}
$("#deposit-emergency").addEventListener("click",()=>openFund("DEPOSIT"));
$("#withdraw-emergency").addEventListener("click",()=>openFund("WITHDRAWAL"));
$("#fund-form").addEventListener("submit",async e=>{
  e.preventDefault();const f=e.currentTarget,d=formObject(f);d.amount=Number(d.amount);
  if(d.type==="WITHDRAWAL"&&!confirm("Konfirmasi penggunaan dana darurat?"))return;
  try{await api("/emergency/transactions",{method:"POST",body:JSON.stringify(d)});closeDialog(f);toast("Transaksi dana darurat tersimpan.");await loadEmergency();await refreshAll()}
  catch(err){toast(err.message,true)}
});
$("#add-goal").addEventListener("click",()=>{const f=$("#goal-form");f.reset();openDialog("goal-dialog")});
$("#goal-form").addEventListener("submit",async e=>{
  e.preventDefault();const f=e.currentTarget,d=formObject(f);d.target=Number(d.target);if(!d.targetDate)d.targetDate=null;
  try{await api("/savings",{method:"POST",body:JSON.stringify(d)});closeDialog(f);toast("Target tabungan berhasil dibuat.");await loadSavings();await refreshAll()}
  catch(err){toast(err.message,true)}
});
$("#savings-grid").addEventListener("click",async e=>{
  const action=e.target.closest("[data-goal-action]");
  if(action){const f=$("#goal-transaction-form");f.reset();f.elements.goalId.value=action.dataset.id;f.elements.type.value=action.dataset.goalAction;f.elements.date.value=today();$("#goal-transaction-title").textContent=action.dataset.goalAction==="DEPOSIT"?"Tambah Tabungan":"Catat Penarikan";openDialog("goal-transaction-dialog");return}
  const del=e.target.closest("[data-goal-delete]");
  if(del){if(!confirm("Hapus target ini? Target hanya dapat dihapus jika saldonya sudah kosong."))return;try{await api("/savings/"+del.dataset.goalDelete,{method:"DELETE"});toast("Target dihapus.");await loadSavings();await refreshAll()}catch(err){toast(err.message,true)}}
});
$("#goal-transaction-form").addEventListener("submit",async e=>{
  e.preventDefault();const f=e.currentTarget,d=formObject(f);d.amount=Number(d.amount);
  if(d.type==="WITHDRAWAL"&&!confirm("Konfirmasi penarikan tabungan?"))return;
  try{await api("/savings/"+d.goalId+"/transactions",{method:"POST",body:JSON.stringify({type:d.type,amount:d.amount,date:d.date,description:d.description})});closeDialog(f);toast("Transaksi tabungan tersimpan.");await loadSavings();await refreshAll()}
  catch(err){toast(err.message,true)}
});
$("#profile-form").addEventListener("submit",async e=>{
  e.preventDefault();try{const d=await api("/profile",{method:"PATCH",body:JSON.stringify({name:e.currentTarget.elements.name.value})});showApp(d.user);toast("Profil berhasil diperbarui.")}catch(err){toast(err.message,true)}
});
$("#delete-account").addEventListener("click",async()=>{
  if(!confirm("Akun dan seluruh data keuangan terkait akan dihapus permanen. Lanjutkan?"))return;
  if(!confirm("Konfirmasi terakhir: tindakan ini tidak dapat dibatalkan."))return;
  try{await api("/profile",{method:"DELETE"});currentUser=null;showAuth();toast("Akun berhasil dihapus.")}catch(err){toast(err.message,true)}
});
$$(".close-dialog").forEach(b=>b.addEventListener("click",()=>closeDialog(b)));
$$("dialog").forEach(d=>d.addEventListener("click",e=>{if(e.target===d)d.close()}));
$("#mobile-menu").addEventListener("click",()=>$(".sidebar").classList.toggle("open"));
async function init(){
  try{const d=await api("/auth/me");showApp(d.user)}catch{showAuth("login")}
}
init();
