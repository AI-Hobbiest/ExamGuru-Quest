(()=>{"use strict";
const $=id=>document.getElementById(id),iam=window.ExamGuruLocalIAM;
const fallback=[
 {examId:"CLAT",name:"CLAT UG",category:"law",status:"active"},
 {examId:"JEE_MAIN",name:"JEE Main",category:"national",status:"planned"},
 {examId:"JEE_ADVANCED",name:"JEE Advanced",category:"national",status:"planned"},
 {examId:"NEET_UG",name:"NEET UG",category:"national",status:"planned"},
 {examId:"CUET_UG",name:"CUET UG",category:"national",status:"planned"},
 {examId:"NDA",name:"NDA (10+2)",category:"defence",status:"planned"},
 {examId:"IPMAT",name:"IPMAT",category:"management",status:"planned"}
];
async function render(auth){
 const host=$("institutionExamList"),status=$("institutionExamStatus");if(!host||!status)return;
 const role=auth?.role==="institution"?auth.institutionRole:(auth?.role==="admin"?"platform_admin":"");
 const institutionId=auth?.institutionId||sessionStorage.getItem("examguru_active_institution_v1")||iam?.institutionId||"";
 const adminActions=$("institutionExamAdminActions");if(adminActions)adminActions.hidden=!["school_admin","platform_admin"].includes(role);
 if(!institutionId){host.textContent="Sign in with an institution workspace to view its competitive-exam entitlements.";status.textContent="Institution context is not available.";return;}
 let exams=fallback;try{const response=await fetch("./data/competitive-exams/catalog.json",{cache:"no-store"});if(response.ok){const catalogue=await response.json();if(Array.isArray(catalogue.exams)&&catalogue.exams.length)exams=catalogue.exams;}}catch(_){}
 let grants=null;try{grants=iam?.getEntitlements(institutionId)?.competitiveExams||null;}catch(_){}
 const entitled=new Set(grants?.enabled&&Array.isArray(grants.examIds)?grants.examIds.map(x=>String(x).toUpperCase()):[]);
 const selected=(new URLSearchParams(location.search).get("exam")||"").toUpperCase();host.replaceChildren();let availableCount=0,comingSoonCount=0;
 exams.filter(exam=>exam&&exam.examId&&exam.name&&exam.status!=="inactive").forEach(exam=>{
  const examId=String(exam.examId).toUpperCase(),hasSubscription=entitled.has(examId),isLive=exam.status==="active";
  const label=!hasSubscription?"Not subscribed":!isLive?"Coming soon":"Subscribed";
  if(hasSubscription&&isLive)availableCount++;else if(hasSubscription)comingSoonCount++;
  const row=document.createElement("div");row.className="item";if(selected===examId)row.classList.add("is-selected");
  row.textContent=exam.name+" · "+label+(exam.category?" · "+String(exam.category).replace(/_/g," "):"");host.append(row);
 });
 if(!host.children.length)host.textContent="No competitive-exam add-ons are currently listed.";
 status.textContent=availableCount+" subscribed and available · "+comingSoonCount+" subscribed but coming soon · "+Math.max(0,exams.length-availableCount-comingSoonCount)+" not subscribed.";
}
window.addEventListener("examguru-auth-state-ready",event=>render(event.detail));if(window.ExamGuruAuthState)render(window.ExamGuruAuthState);
})();