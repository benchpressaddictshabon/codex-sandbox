"use strict";
const APP_VERSION="1.0.0",SCHEMA_VERSION=1,STORAGE_KEY="school-briefing-assignment",CACHE_VERSION="school-guide-v2";
const GRADES=[{name:"高3",normalLimit:10,beginnerLimit:4},{name:"高2",normalLimit:8,beginnerLimit:4},{name:"高1",normalLimit:8,beginnerLimit:4},{name:"中3",normalLimit:7,beginnerLimit:4},{name:"中2",normalLimit:6,beginnerLimit:3},{name:"中1",normalLimit:5,beginnerLimit:3}];
const $=id=>document.getElementById(id), int=v=>/^\d+$/.test(String(v))?Number(v):NaN, pct=(n,d)=>d?`${(n/d*100).toFixed(1)}％`:"0.0％";
let store=loadStore(),currentResult=null,pdfBlob=null;

function defaults(){return{schemaVersion:SCHEMA_VERSION,current:{eventDate:new Date().toLocaleDateString("sv-SE"),eventName:"",venue:"",notes:"",mode:"",totalGroups:0,oneGroups:0,threeGroups:0,fourGroups:0,fiveGroups:0,consultations:0,departures:0,students:GRADES.map(g=>({...g,total:0,beginners:0,trainees:0})),teacherCount:0,teacherLimit:10},history:[],updatedAt:null,latestPdfAt:null};}
function loadStore(){try{const x=JSON.parse(localStorage.getItem(STORAGE_KEY));return x?.schemaVersion===SCHEMA_VERSION?x:defaults()}catch{return defaults()}}
function saveStore(){store.updatedAt=new Date().toISOString();try{localStorage.setItem(STORAGE_KEY,JSON.stringify(store))}catch(e){showToast("端末への保存に失敗しました。",true)}}
function buildInputs(){const labels=[["totalGroups","総来場組数"],["oneGroups","1人来場組数"],["threeGroups","3人来場組数"],["fourGroups","4人来場組数"],["fiveGroups","5人来場組数"]];labels.forEach(([id,label])=>{const l=document.createElement("label");l.textContent=label;const s=document.createElement("span"),i=document.createElement("input");Object.assign(i,{id,type:"number",min:"0",step:"1",value:"0"});i.inputMode="numeric";s.append(i,document.createTextNode(" 組"));l.append(s);$("visit-inputs").append(l)});GRADES.forEach((g,n)=>{const row=document.createElement("div");row.className="student-row";const title=document.createElement("strong");title.textContent=g.name;row.append(title);[["total","生徒総数","0"],["beginners","初心者","0"],["trainees","研修生","0"]].forEach(([key,label,val])=>row.append(numberLabel(label,`s${n}-${key}`,val,0)));const normal=document.createElement("label");normal.textContent="通常生徒";const out=document.createElement("span");out.className="computed";out.id=`s${n}-normal`;out.textContent="0名";normal.append(out);row.append(normal,numberLabel("通常上限",`s${n}-normalLimit`,g.normalLimit,1),numberLabel("初心者上限",`s${n}-beginnerLimit`,g.beginnerLimit,1));$("student-rows").append(row)})}
function numberLabel(label,id,value,min){const l=document.createElement("label");l.textContent=label;const i=document.createElement("input");Object.assign(i,{id,type:"number",min:String(min),step:"1",value:String(value)});i.inputMode="numeric";l.append(i);return l}
function read(){const c={};["eventDate","eventName","venue","notes","totalGroups","oneGroups","threeGroups","fourGroups","fiveGroups","consultations","departures","teacherCount","teacherLimit"].forEach(id=>c[id]=$(id).value);c.mode=document.querySelector('[name="mode"]:checked')?.value||"";c.students=GRADES.map((g,n)=>({name:g.name,total:$(`s${n}-total`).value,beginners:$(`s${n}-beginners`).value,trainees:$(`s${n}-trainees`).value,normalLimit:$(`s${n}-normalLimit`).value,beginnerLimit:$(`s${n}-beginnerLimit`).value}));return c}
function normalize(c){const keys=["totalGroups","oneGroups","threeGroups","fourGroups","fiveGroups","consultations","departures","teacherCount","teacherLimit"];keys.forEach(k=>c[k]=int(c[k]));c.students.forEach(s=>["total","beginners","trainees","normalLimit","beginnerLimit"].forEach(k=>s[k]=int(s[k])));return c}
function calculateVisit(c){const special=c.oneGroups+c.threeGroups+c.fourGroups+c.fiveGroups;if([c.totalGroups,c.oneGroups,c.threeGroups,c.fourGroups,c.fiveGroups].some(Number.isNaN)||special>c.totalGroups)return{valid:false,error:Number.isNaN(c.totalGroups)?"0以上の整数を入力してください。":"人数別の来場組数の合計が、総来場組数を超えています。"};return{valid:true,twoGroups:c.totalGroups-special,visitors:c.totalGroups*2-c.oneGroups+c.threeGroups+c.fourGroups*2+c.fiveGroups*3}}
function largestRemainder(capacities,amount){const total=capacities.reduce((a,b)=>a+b,0);if(!amount||!total)return capacities.map(()=>0);const exact=capacities.map(x=>amount*x/total),out=exact.map(Math.floor);let left=amount-out.reduce((a,b)=>a+b,0);exact.map((x,i)=>({i,r:x-out[i]})).sort((a,b)=>b.r-a.r||a.i-b.i).forEach(x=>{if(left&&out[x.i]<capacities[x.i]){out[x.i]++;left--}});return out}
function aggregate(label,count,assigned,limit){if(!count)return[];const low=Math.floor(assigned/count),high=Math.ceil(assigned/count),highCount=assigned%count;return[{label,people:low,staff:count-highCount,limit},{label,people:high,staff:highCount,limit}].filter(x=>x.staff)}
function allocateStudents(c,tour){let error="";const groups=[],trainees=[];let total=0,normal=0,beginners=0,traineeCount=0,active=0,capacity=0;c.students.forEach(s=>{if([s.total,s.beginners,s.trainees].some(Number.isNaN)||s.normalLimit<1||s.beginnerLimit<1||s.beginners+s.trainees>s.total)error="初心者数と研修生数の合計が、生徒総数を超えています。人数は0以上、上限は1以上の整数で入力してください。";const n=s.total-s.beginners-s.trainees;total+=s.total;normal+=n;beginners+=s.beginners;traineeCount+=s.trainees;active+=n+s.beginners;capacity+=n*s.normalLimit+s.beginners*s.beginnerLimit;if(n)groups.push({label:s.name,count:n,limit:s.normalLimit});if(s.beginners)groups.push({label:`${s.name}（初心者）`,count:s.beginners,limit:s.beginnerLimit});if(s.trainees)trainees.push({grade:s.name,count:s.trainees})});if(error)return{valid:false,error};if(tour<active)return{valid:false,error:"校内見学参加者数が実働案内生徒数を下回っているため、全員へ1人以上を割り当てることができません。",metrics:{total,normal,beginners,traineeCount,active,capacity}};if(tour>capacity)return{valid:false,error:`案内可能人数が${tour-capacity}人不足しています。`,metrics:{total,normal,beginners,traineeCount,active,capacity}};if(tour>0&&active===0)return{valid:false,error:`案内可能人数が${tour}人不足しています。`,metrics:{total,normal,beginners,traineeCount,active,capacity}};const extra=largestRemainder(groups.map(g=>g.count*(g.limit-1)),tour-active);const allocations=groups.flatMap((g,i)=>aggregate(g.label,g.count,g.count+extra[i],g.limit));const sum=allocations.reduce((a,x)=>a+x.people*x.staff,0);return{valid:sum===tour,error:sum===tour?"":"割当人数合計が一致しません。",allocations,trainees,metrics:{total,normal,beginners,traineeCount,active,capacity},sum}}
function allocateTeachers(c,tour){if(Number.isNaN(c.teacherCount)||Number.isNaN(c.teacherLimit)||c.teacherLimit<1)return{valid:false,error:"教員数は0以上、案内上限は1以上の整数で入力してください。"};const capacity=c.teacherCount*c.teacherLimit;if(tour>capacity)return{valid:false,error:`案内可能人数が${tour-capacity}人不足しています。`,metrics:{capacity}};const used=tour?Math.ceil(tour/c.teacherLimit):0,allocations=used?aggregate("教員",used,tour,c.teacherLimit):[];if(c.teacherCount-used)allocations.push({label:"教員",people:0,staff:c.teacherCount-used,limit:c.teacherLimit});return{valid:true,allocations,sum:tour,metrics:{capacity,waiting:c.teacherCount,used,idle:c.teacherCount-used}}}
function calculate(){const c=normalize(read()),visit=calculateVisit(c);let postError="",tour=0;if(visit.valid){tour=visit.visitors-c.consultations-c.departures;if([c.consultations,c.departures].some(Number.isNaN)||c.consultations>visit.visitors||c.departures>visit.visitors||tour<0)postError="個別相談者数と帰宅者数の合計は、総来場者数以下にしてください。"}const result=!visit.valid||postError||!c.mode?null:c.mode==="student"?allocateStudents(c,tour):allocateTeachers(c,tour);currentResult={c,visit,tour,postError,result};render();return currentResult}
function text(id,v){$(id).textContent=String(v)}
function render(){const {c,visit,tour,postError,result}=currentResult;text("visit-error",visit.error||"");text("twoGroups",visit.valid?visit.twoGroups:"—");text("visitGroups",Number.isNaN(c.totalGroups)?"—":c.totalGroups);text("visitors",visit.valid?visit.visitors:"—");text("post-error",postError);text("tourVisitors",visit.valid&&!postError?tour:"—");$("student-panel").hidden=c.mode!=="student";$("teacher-panel").hidden=c.mode!=="teacher";c.students.forEach((s,n)=>text(`s${n}-normal`,`${Math.max(0,s.total-s.beginners-s.trainees)}名`));const ok=Boolean(result?.valid),status=$("status");status.className=`status ${ok?"ok":result?"bad":""}`;status.textContent=ok?"✓ 割当可能です":result?`⚠ ${result.error}`:"担当を選択してください。";renderAllocation(result,c.mode);renderReport(c,visit,tour);text("preview-title",c.eventName||"学校説明会");text("preview-meta",`${c.eventDate||"日付未設定"}　${c.venue||"会場未設定"}　校内案内担当：${c.mode==="student"?"生徒":c.mode==="teacher"?"教員":"未選択"}`);text("preview-count",visit.valid&&!postError?tour:"—");$("preview-body").replaceChildren($("allocation").cloneNode(true));$("preview-trainees").replaceChildren($("trainees").cloneNode(true));const check=$("final-check");check.replaceChildren();[`${visit.valid&&!postError?"✓":"⚠"} 校内見学参加者 ${visit.valid&&!postError?tour:"未確定"}名`,`${ok?"✓":"⚠"} 割当人数合計 ${ok?result.sum:"未確定"}名`,`${ok?"✓ エラーなし":"⚠ 入力または割当を確認"}`].forEach(v=>{const li=document.createElement("li");li.textContent=v;check.append(li)});$("create-pdf").disabled=!ok;store.current=JSON.parse(JSON.stringify(c));saveStore()}

// 割当結果を学年・属性単位にまとめ、画面とPDFで同じ順序を使用する。
function buildAssignmentGroups(allocations) {
  const groups = [];
  (allocations || []).forEach((allocation) => {
    const beginner = allocation.label.endsWith("（初心者）");
    const grade = beginner ? allocation.label.replace("（初心者）", "") : allocation.label;
    let group = groups.find((item) => item.grade === grade);
    if (!group) {
      group = { grade, regular: [], beginners: [] };
      groups.push(group);
    }
    (beginner ? group.beginners : group.regular).push({
      people: allocation.people,
      staff: allocation.staff,
    });
  });
  return groups;
}

function formatAssignmentParts(parts) {
  return parts.map((part) => `${part.people}人 × ${part.staff}名`).join(" ｜ ");
}
function renderAllocation(r, mode) {
  const area = $("allocation"), traineesArea = $("trainees"), metrics = $("metrics");
  area.replaceChildren();
  traineesArea.replaceChildren();
  metrics.replaceChildren();
  if (!r) return;

  if (r.metrics) {
    const names = { total: "生徒参加総数", normal: "通常生徒", beginners: "初心者", traineeCount: "研修生", active: "実働案内生徒", capacity: "最大案内可能", waiting: "待機教員", used: "案内教員", idle: "0人割当教員" };
    Object.entries(r.metrics).forEach(([key, value]) => {
      if (!names[key]) return;
      const item = document.createElement("span");
      item.textContent = `${names[key]} ${value}名`;
      metrics.append(item);
    });
  }

  const list = document.createElement("div");
  list.className = "allocation-list";
  buildAssignmentGroups(r.allocations).forEach((group) => {
    const card = document.createElement("section");
    card.className = "allocation-card";
    const regular = document.createElement("div");
    regular.className = "allocation-main";
    const grade = document.createElement("strong");
    grade.className = "allocation-grade";
    grade.textContent = group.grade;
    const values = document.createElement("span");
    values.className = "allocation-values";
    values.textContent = formatAssignmentParts(group.regular);
    regular.append(grade, values);
    card.append(regular);
    if (group.beginners.length) {
      const beginner = document.createElement("div");
      beginner.className = "allocation-beginner";
      const label = document.createElement("span");
      label.textContent = "初心者";
      const beginnerValues = document.createElement("strong");
      beginnerValues.textContent = formatAssignmentParts(group.beginners);
      beginner.append(label, beginnerValues);
      card.append(beginner);
    }
    list.append(card);
  });
  area.append(list);

  if (mode === "student" && r.trainees?.length) {
    const box = document.createElement("div");
    box.className = "trainee-box";
    const heading = document.createElement("strong");
    heading.textContent = "研修生";
    const values = document.createElement("span");
    values.textContent = r.trainees.map((item) => `${item.grade} ${item.count}名`).join(" ｜ ");
    const role = document.createElement("small");
    role.textContent = "来場者割当0人・帯同参加";
    box.append(heading, values, role);
    traineesArea.append(box);
  }
}

function renderReport(c,v,tour){const area=$("report");area.replaceChildren();if(!v.valid)return;const values=[["実施日",c.eventDate],["説明会名",c.eventName||"学校説明会"],["会場・実施回",c.venue||"—"],["総来場",`${c.totalGroups}組・${v.visitors}人`],["校内見学",`${tour}人（${pct(tour,v.visitors)}）`],["個別相談",`${c.consultations}人（${pct(c.consultations,v.visitors)}）`],["帰宅",`${c.departures}人（${pct(c.departures,v.visitors)}）`]];const grid=document.createElement("div");grid.className="report-grid";values.forEach(([a,b])=>{const p=document.createElement("p");p.textContent=`${a}：${b}`;grid.append(p)});area.append(grid)}
function fill(c){["eventDate","eventName","venue","notes","totalGroups","oneGroups","threeGroups","fourGroups","fiveGroups","consultations","departures","teacherCount","teacherLimit"].forEach(id=>{$(id).value=c[id]??""});document.querySelectorAll('[name="mode"]').forEach(x=>x.checked=x.value===c.mode);(c.students||[]).forEach((s,n)=>["total","beginners","trainees","normalLimit","beginnerLimit"].forEach(k=>$(`s${n}-${k}`).value=s[k]));calculate()}
function reportText(){const {c,visit,tour}=currentResult;return`${c.eventName||"学校説明会"}\n${c.eventDate}${c.venue?`・${c.venue}`:""}\n\n来場：${c.totalGroups}組・${visit.visitors}人\n校内見学：${tour}人\n個別相談：${c.consultations}人\n帰宅：${c.departures}人\n\n校内見学参加率：${pct(tour,visit.visitors)}\n個別相談率：${pct(c.consultations,visit.visitors)}\n帰宅率：${pct(c.departures,visit.visitors)}`}
async function copyReport(){const value=reportText();try{await navigator.clipboard.writeText(value)}catch{const ta=document.createElement("textarea");ta.value=value;document.body.append(ta);ta.select();document.execCommand("copy");ta.remove()}showToast("報告文をコピーしました。")}
function download(name,blob){const a=document.createElement("a");a.href=URL.createObjectURL(blob);a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000)}
function csv(){if(!currentResult.visit.valid)return;const {c,visit,tour,result}=currentResult,rows=[["説明会実績"],["実施日","説明会名","会場","総来場組数","総来場者数","個別相談者数","帰宅者数","校内見学参加者数","見学率","相談率","帰宅率","担当"],[c.eventDate,c.eventName,c.venue,c.totalGroups,visit.visitors,c.consultations,c.departures,tour,pct(tour,visit.visitors),pct(c.consultations,visit.visitors),pct(c.departures,visit.visitors),c.mode]];if(result?.allocations){rows.push([],c.mode==="student"?["学年・区分","1人当たり割当人数","担当生徒数","上限人数"]:["区分","1人当たり割当人数","教員数","上限人数"]);result.allocations.forEach(x=>rows.push([x.label,x.people,x.staff,x.limit]));result.trainees?.forEach(x=>rows.push([x.grade,"研修生",x.count,"帯同参加"]))}const value="\ufeff"+rows.map(r=>r.map(x=>`"${String(x??"").replaceAll('"','""')}"`).join(",")).join("\r\n");download(`${c.eventDate.replaceAll("-","")}_説明会記録.csv`,new Blob([value],{type:"text/csv;charset=utf-8"}))}
async function createPdf() {
  const now = new Date(), { c, tour, result } = currentResult;
  const assignmentGroups = buildAssignmentGroups(result.allocations);
  const traineesLine = c.mode === "student" && result.trainees.length
    ? result.trainees.map((item) => `${item.grade} ${item.count}名`).join(" ｜ ")
    : "";
  const summary = c.mode === "student"
    ? `実働案内生徒 ${result.metrics.active}名 ／ 研修生 ${result.metrics.traineeCount}名`
    : `待機 ${result.metrics.waiting}名 ／ 案内 ${result.metrics.used}名 ／ 0人割当 ${result.metrics.idle}名`;
  pdfBlob = await SimplePDF.create({
    title: c.eventName || "学校説明会",
    meta: `${c.eventDate}　${c.venue || ""}　校内案内担当：${c.mode === "student" ? "生徒" : "教員"}`,
    count: tour,
    assignmentGroups,
    traineesLine,
    summary,
    footer: `確定日時 ${formatDate(now)}　Version ${APP_VERSION}`,
  });
  store.latestPdfAt = now.toISOString();
  saveStore();
  const url = URL.createObjectURL(pdfBlob);
  const safe = (c.eventName || "学校説明会").replace(/[\\/:*?"<>|]/g, "_");
  const stamp = `${pad(now.getHours())}${pad(now.getMinutes())}`;
  const name = `${c.eventDate.replaceAll("-", "")}_${safe}_校内案内_${stamp}.pdf`;
  $("save-pdf").href = url;
  $("save-pdf").download = name;
  $("open-pdf").href = url;
  $("pdf-actions").hidden = false;
  $("share-pdf").dataset.name = name;
  $("share-help").textContent = navigator.share ? "共有ボタンからAirDropを選択できます。" : "PDFを保存または開いた後、共有メニューからAirDropしてください。";
  showToast("運営用PDFを作成しました");
}
const pad=n=>String(n).padStart(2,"0"),formatDate=d=>`${d.getFullYear()}年${d.getMonth()+1}月${d.getDate()}日 ${pad(d.getHours())}:${pad(d.getMinutes())}`;
async function sharePdf(){if(!pdfBlob)return;const file=new File([pdfBlob],$("share-pdf").dataset.name,{type:"application/pdf"});if(navigator.canShare?.({files:[file]}))await navigator.share({files:[file],title:"校内案内運営票"});else showToast("この環境ではファイル共有を利用できません。保存後に共有してください。",true)}
function saveRecord(){if(!currentResult.result?.valid)return showToast("正常な割当を作成してから保存してください。",true);const record={id:crypto.randomUUID?.()||String(Date.now()),...JSON.parse(JSON.stringify(currentResult)),savedAt:new Date().toISOString(),latestPdfAt:store.latestPdfAt,appVersion:APP_VERSION,schemaVersion:SCHEMA_VERSION};store.history.unshift(record);saveStore();renderHistory();showToast("説明会の記録を保存しました。")}
function renderHistory(){const area=$("history");area.replaceChildren();if(!store.history.length){area.textContent="保存済み記録はありません。";return}store.history.forEach(r=>{const div=document.createElement("div");div.className="history-item";const name=document.createElement("span");name.textContent=`${r.c.eventDate}　${r.c.eventName||"学校説明会"}（${r.tour}名）`;const buttons=document.createElement("span");[["閲覧・読込","load"],["複製","copy"],["削除","delete"]].forEach(([label,action])=>{const b=document.createElement("button");b.textContent=label;b.dataset.action=action;b.dataset.id=r.id;buttons.append(b)});div.append(name,buttons);area.append(div)})}
function showToast(msg,bad=false){const s=$("status");s.textContent=msg;s.className=`status ${bad?"bad":"ok"}`}
function setupPwa(){const updateNetwork=()=>{$("network").textContent=navigator.onLine?"オンライン":"オフラインで動作中"};addEventListener("online",updateNetwork);addEventListener("offline",updateNetwork);updateNetwork();if("serviceWorker"in navigator)navigator.serviceWorker.register("service-worker.js").then(reg=>{reg.addEventListener("updatefound",()=>{const w=reg.installing;w.addEventListener("statechange",()=>{if(w.state==="installed"&&navigator.serviceWorker.controller){$("update").hidden=false;$("update-button").onclick=()=>{w.postMessage("SKIP_WAITING");location.reload()}}})})})}
buildInputs();$("version").textContent=APP_VERSION;fill(store.current);renderHistory();setupPwa();$("main-form").addEventListener("input",calculate);$("copy").onclick=copyReport;$("csv").onclick=csv;$("create-pdf").onclick=createPdf;$("share-pdf").onclick=sharePdf;$("save-record").onclick=saveRecord;$("new-event").onclick=()=>{if(confirm("人数を0へ戻して、新しい説明会を開始しますか？（上限設定は維持します）")){const old=normalize(read()),next=defaults().current;next.students.forEach((s,n)=>{s.normalLimit=old.students[n].normalLimit;s.beginnerLimit=old.students[n].beginnerLimit});next.teacherLimit=old.teacherLimit;fill(next)}};$("history").onclick=e=>{const b=e.target.closest("button[data-action]");if(!b)return;const i=store.history.findIndex(x=>x.id===b.dataset.id),r=store.history[i];if(b.dataset.action==="delete"){if(confirm("この記録を削除しますか？")){store.history.splice(i,1);saveStore();renderHistory()}}else{fill(r.c);if(b.dataset.action==="copy"){$("eventName").value=`${r.c.eventName||"学校説明会"}（複製）`;calculate()}scrollTo({top:0,behavior:"smooth"})}};
window.GuideCalculator={calculateVisit,allocateStudents,allocateTeachers,largestRemainder,buildAssignmentGroups,formatAssignmentParts,constants:{APP_VERSION,SCHEMA_VERSION,STORAGE_KEY,CACHE_VERSION}};
