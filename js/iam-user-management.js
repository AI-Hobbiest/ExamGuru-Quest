(()=>{"use strict";const $=id=>document.getElementById(id),iam=window.ExamGuruLocalIAM,data=window.ExamGuruInstitutionData,labels={platform_admin:"Platform Admin",school_admin:"Institution Admin",teacher:"Teacher",parent:"Parent",student:"Student",institution_viewer:"Institution Viewer"};let lastResults=[];
function status(m,bad=false){$("iamStatus").textContent=m;$("iamStatus").className="status"+(bad?" error":"");}
function actor(){if(window.C10Api?.isAuthenticated?.())return sessionStorage.getItem("examguru_active_role_v1")||"school_admin";return sessionStorage.getItem("examguru_rbac_test_role_v1")||sessionStorage.getItem("examguru_active_role_v1")||"platform_admin";}
function activeInstitution(){return actor()==="platform_admin"?$("iamInstitution").value:(sessionStorage.getItem("examguru_active_institution_v1")||iam.institutionId);}
function fill(el,rows,placeholder,value,label){el.replaceChildren();const p=document.createElement("option");p.value="";p.textContent=placeholder;el.append(p);rows.forEach(x=>{const o=document.createElement("option");o.value=value(x);o.textContent=label(x);el.append(o);});}
function fillInstitutions(){const rows=iam.institutions();fill($("iamInstitution"),rows,"Choose institution",x=>x.institutionId,x=>x.name+" · "+x.institutionType);fill($("iamBulkDefaultInstitution"),rows,"Choose default institution",x=>x.institutionId,x=>x.name+" · "+x.institutionId);const selected=sessionStorage.getItem("examguru_active_institution_v1")||iam.institutionId;if(rows.some(x=>x.institutionId===selected)){$("iamInstitution").value=selected;$("iamBulkDefaultInstitution").value=selected;}}
function fillClasses(){const inst=$("iamInstitution").value||activeInstitution();const classes=data.getStateFor(inst).classes||[];fill($("iamClass"),classes.filter(x=>x.status==="active"),"Choose existing class or cohort",x=>x.classId,x=>x.name+" · "+x.classId+(x.contentClassId?" · Content "+x.contentClassId:""));}
function roleVisibility(){const role=$("iamInitialRole").value,isPlatform=role==="platform_admin",isStudent=role==="student";$("iamInstitutionField").hidden=isPlatform;$("iamClassField").hidden=!isStudent;$("iamLearnerCategoryField").hidden=!isStudent;if(isPlatform)$("iamInstitution").value="";else if(actor()==="platform_admin"&&!$("iamInstitution").value&&iam.institutions().length){$("iamInstitution").value=iam.institutions()[0].institutionId;data.setInstitution($("iamInstitution").value);}if(!isPlatform)fillClasses();}
function render(){
 const state=iam.getState(),host=$("iamUsers"),select=$("iamUserSelect"),instHost=$("iamInstitutionList"),a=actor(),institutionId=activeInstitution();
 if(instHost){instHost.replaceChildren();iam.institutions().forEach(i=>{const d=document.createElement("div");d.className="item";d.textContent=i.name+" · "+i.institutionType+" · "+i.institutionId;instHost.append(d);});$("iamInstitutionSetup").hidden=a!=="platform_admin";}
 host.replaceChildren();select.replaceChildren();
 const scopedUsers=state.users.filter(u=>a==="platform_admin"||(u.roles||[]).some(r=>r.institutionId===institutionId));
 const roleFilter=$("iamDirectoryRoleFilter").value||"all",statusFilter=$("iamDirectoryStatusFilter").value||"all",query=String($("iamDirectorySearch").value||"").trim().toLowerCase();
 const detailsFor=u=>{
  const roles=a==="platform_admin"?(u.roles||[]):(u.roles||[]).filter(r=>r.institutionId===institutionId);
  const institutions=[...new Set(roles.map(r=>r.institutionId?(iam.findInstitution(r.institutionId)?.name||r.institutionId):"").filter(Boolean))];
  const scope=roles.map(r=>[r.classId||u.classId,r.branchId].filter(Boolean).join(" · ")).filter(Boolean);
  const searchable=[u.displayName,u.username,...roles.map(r=>labels[r.role]||r.role),...roles.map(r=>r.classId||u.classId||""),...roles.map(r=>r.branchId||""),...institutions].join(" ").toLowerCase();
  return {roles,institutions,scope,searchable};
 };
 scopedUsers.filter(u=>{
  const data=detailsFor(u);
  return (roleFilter==="all"||data.roles.some(r=>r.role===roleFilter))
   &&(statusFilter==="all"||u.status===statusFilter)
   &&(!query||data.searchable.includes(query));
 }).forEach(u=>{
  const option=document.createElement("option");option.value=u.userId;option.textContent=u.displayName+" · "+u.username;if(u.status==="active")select.append(option);
 });
 const filteredUsers=scopedUsers.filter(u=>{
  const data=detailsFor(u);
  return (roleFilter==="all"||data.roles.some(r=>r.role===roleFilter))
   &&(statusFilter==="all"||u.status===statusFilter)
   &&(!query||data.searchable.includes(query));
 });
 const makeCell=(row,value,className)=>{const cell=document.createElement("td");if(className)cell.className=className;if(value!==undefined)cell.textContent=value;row.append(cell);return cell;};
 filteredUsers.forEach(u=>{
  const info=detailsFor(u),row=document.createElement("tr");
  const personCell=document.createElement("td"),person=document.createElement("div");person.className="iam-directory-person";
  const avatar=document.createElement("span");avatar.className="iam-user-avatar";
  avatar.textContent=String(u.displayName||u.username||"U").trim().split(/\\s+/).filter(Boolean).slice(0,2).map(x=>x.charAt(0).toUpperCase()).join("")||"U";
  const personCopy=document.createElement("span");personCopy.className="iam-user-copy";
  const name=document.createElement("strong");name.textContent=u.displayName||"Unnamed user";
  const username=document.createElement("small");username.textContent=u.username||"No username";
  personCopy.append(name,username);person.append(avatar,personCopy);personCell.append(person);row.append(personCell);

  const accessCell=document.createElement("td"),accessWrap=document.createElement("div");accessWrap.className="iam-access-list";
  if(info.roles.length){
   info.roles.forEach(role=>{
    const chip=document.createElement("span");chip.className="iam-role-chip role-"+role.role;chip.textContent=labels[role.role]||role.role;accessWrap.append(chip);
   });
  }else{const chip=document.createElement("span");chip.className="iam-role-chip role-none";chip.textContent="No role";accessWrap.append(chip);}
  accessCell.append(accessWrap);
  if(info.scope.length){const scope=document.createElement("small");scope.className="iam-access-scope";scope.textContent=[...new Set(info.scope)].join(" · ");accessCell.append(scope);}
  row.append(accessCell);

  const institutionCell=document.createElement("td");
  if(info.institutions.length){const institutions=document.createElement("div");institutions.className="iam-institution-list";info.institutions.forEach(value=>{const name=document.createElement("span");name.textContent=value;institutions.append(name);});institutionCell.append(institutions);}
  else{institutionCell.textContent="Platform";institutionCell.classList.add("iam-platform-access");}
  row.append(institutionCell);

  const statusCell=makeCell(row,undefined,"iam-directory-status-cell"),statusBadge=document.createElement("span");
  statusBadge.className="iam-directory-status "+(u.status==="active"?"is-active":"is-inactive");
  const dot=document.createElement("i");dot.setAttribute("aria-hidden","true");
  const statusText=document.createElement("span");statusText.textContent=u.status==="active"?"Active":"Inactive";
  statusBadge.append(dot,statusText);statusCell.append(statusBadge);

  const actionCell=makeCell(row,undefined,"iam-directory-action-cell"),action=document.createElement("button");
  action.type="button";action.className="iam-directory-action";
  action.textContent=u.status==="active"?"Deactivate":"Reactivate";
  action.setAttribute("aria-label",(u.status==="active"?"Deactivate ":"Reactivate ")+(u.displayName||u.username));
  action.disabled=u.username.toLowerCase()==="jayaprakashganathe@gmail.com";
  action.addEventListener("click",()=>{try{iam.setStatus(u.userId,u.status==="active"?"inactive":"active");render();status("Updated "+u.username+" status in this browser.");}catch(e){status(e.message,true);}});
  actionCell.append(action);row.append(actionCell);host.append(row);
 });
 if(!filteredUsers.length){const row=document.createElement("tr"),cell=document.createElement("td");cell.colSpan=5;cell.className="people-table-empty iam-directory-empty";cell.textContent=query||roleFilter!=="all"||statusFilter!=="all"?"No accounts match your search or filters.":"No accounts found for this institution.";row.append(cell);host.append(row);}
 const total=scopedUsers.length,active=scopedUsers.filter(u=>u.status==="active").length;
 $("iamDirectoryCount").textContent=String(total);
 $("iamDirectoryActiveCount").textContent=String(active);
 $("iamDirectoryResultCount").textContent="Showing "+filteredUsers.length+" of "+total+" account"+(total===1?"":"s");
 ["school_admin","platform_admin"].forEach(r=>{$("iamRoleSelect").querySelector('option[value="'+r+'"]').disabled=a!=="platform_admin";$("iamInitialRole").querySelector('option[value="'+r+'"]').disabled=a!=="platform_admin";$("iamTemplateRole").querySelector('option[value="'+r+'"]').disabled=a!=="platform_admin";});
 if(a!=="platform_admin"){$("iamRoleSelect").value="teacher";$("iamInitialRole").value="teacher";$("iamInstitution").disabled=true;$("iamBulkDefaultInstitution").disabled=true;}else{$("iamInstitution").disabled=false;$("iamBulkDefaultInstitution").disabled=false;}
 roleVisibility();
}
function createOne(row){const role=String(row.role||"").trim(),a=actor();if(!labels[role])throw Error("Unknown role '"+role+"'.");if(a==="school_admin"&&["school_admin","platform_admin"].includes(role))throw Error("Institution Admin cannot create Platform Admin or another Institution Admin.");if(role==="platform_admin"){if(a!=="platform_admin")throw Error("Only Platform Admin can create Platform Admin accounts.");return iam.createUser({username:row.username,displayName:row.displayName,roles:[{role,institutionId:null}]});}const institutionId=a==="platform_admin"?String(row.institutionId||$("iamInstitution").value||"").trim():activeInstitution();if(!institutionId||!iam.findInstitution(institutionId))throw Error("Choose an existing institution for "+row.username+".");const created=iam.createUser({username:row.username,displayName:row.displayName,roles:[{role,institutionId}],classId:role==="student"?String(row.classId||"").trim():null,branchId:row.branchId||null,category:row.learnerCategory||null});if(role==="student"){data.setInstitution(institutionId);data.enrolStudent({studentMembershipId:created.roles[0].membershipId,classId:String(row.classId).trim(),academicYear:""});}return created;}
$("iamCreateUser").addEventListener("click",()=>{try{const role=$("iamInitialRole").value,row={username:$("iamUsername").value,displayName:$("iamDisplayName").value,role,institutionId:$("iamInstitution").value,classId:$("iamClass").value,learnerCategory:$("iamLearnerCategory").value};const u=createOne(row);$("iamUsername").value="";$("iamDisplayName").value="";render();status("Created "+u.username+" as "+labels[role]+". Institution-linked and saved in this browser.");}catch(e){status(e.message,true);}});
$("iamAssignRole").addEventListener("click",()=>{try{const u=iam.findUser($("iamUserSelect").value),role=$("iamRoleSelect").value,a=actor();if(!u)throw Error("Select an existing user.");if(a==="school_admin"&&["school_admin","platform_admin"].includes(role))throw Error("Only Platform Admin can grant this role.");if(role==="student")throw Error("Student role assignment requires a class or cohort. Create the Student account from the form above with its class selected.");const institutionId=role==="platform_admin"?null:(a==="platform_admin"?$("iamInstitution").value:activeInstitution());iam.assignRole(u.userId,role,institutionId);render();status("Assigned "+labels[role]+" to "+u.username+".");}catch(e){status(e.message,true);}});
function download(name,content,type){const blob=new Blob([content],{type}),url=URL.createObjectURL(blob),a=document.createElement("a");a.href=url;a.download=name;a.click();URL.revokeObjectURL(url);}
const headers=["username","displayName","role","institutionId","classId","branchId","learnerCategory"];
function templateRows(){const role=$("iamTemplateRole").value,inst=role==="platform_admin"?"":($("iamBulkDefaultInstitution").value||iam.institutionId),type=iam.findInstitution(inst)?.institutionType||"school",category=({school:"school",college:"school",direct:"direct",competitive_exam_provider:"entrance",entrance:"entrance",coaching_centre:"coaching",coaching:"coaching"})[type]||"school",sample=role==="student"?["student.one@example.com","Student One",role,inst,"","",""+category]:[role+".one@example.com",labels[role]||role,role,inst,"","",""];return [headers,sample];}
$("iamDownloadCsv").addEventListener("click",()=>download("examguru-user-import-template.csv",templateRows().map(row=>row.map(v=>'"'+String(v).replace(/"/g,'""')+'"').join(",")).join("\r\n"),"text/csv;charset=utf-8"));
$("iamDownloadXlsx").addEventListener("click",()=>{if(!window.XLSX){status("Excel template generator is unavailable. Download the CSV template instead.",true);return;}const wb=XLSX.utils.book_new(),ws=XLSX.utils.aoa_to_sheet(templateRows());XLSX.utils.book_append_sheet(wb,ws,"Users");XLSX.writeFile(wb,"examguru-user-import-template.xlsx");});
function parseCsv(text){const rows=[];let row=[],cell="",quoted=false;for(let i=0;i<text.length;i++){const ch=text[i];if(quoted){if(ch==='"'&&text[i+1]==='"'){cell+='"';i++;}else if(ch==='"')quoted=false;else cell+=ch;}else if(ch==='"')quoted=true;else if(ch===","){row.push(cell);cell="";}else if(ch==="\n"){row.push(cell.replace(/\r$/,""));rows.push(row);row=[];cell="";}else cell+=ch;}row.push(cell.replace(/\r$/,""));if(row.some(x=>x!==""))rows.push(row);if(!rows.length)return [];const keys=rows.shift().map(x=>x.trim());return rows.filter(r=>r.some(x=>String(x).trim())).map(r=>Object.fromEntries(keys.map((k,i)=>[k,String(r[i]??"").trim()])));}
$("iamImportBulk").addEventListener("click",async()=>{const file=$("iamBulkFile").files[0];if(!file){status("Choose a CSV or XLSX template first.",true);return;}try{let rows;if(file.name.toLowerCase().endsWith(".csv"))rows=parseCsv(await file.text());else{if(!window.XLSX)throw Error("Excel reader is unavailable. Try CSV or reload with internet access to the free spreadsheet library.");const wb=XLSX.read(await file.arrayBuffer(),{type:"array"});rows=XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]],{defval:"",raw:false}).map(x=>Object.fromEntries(Object.entries(x).map(([k,v])=>[k,String(v).trim()])));}if(!rows.length)throw Error("The uploaded file contains no user rows.");const results=[];let created=0;rows.forEach((row,index)=>{try{const normalized={...row,institutionId:row.institutionId||$("iamBulkDefaultInstitution").value||""};const u=createOne(normalized);created++;results.push({row:index+2,username:u.username,result:"CREATED",message:"Saved locally"});}catch(e){results.push({row:index+2,username:row.username||"",result:"REJECTED",message:e.message});}});lastResults=results;const host=$("iamBulkResults");host.replaceChildren();results.forEach(r=>{const d=document.createElement("div");d.className="item";d.textContent="Row "+r.row+" · "+r.username+" · "+r.result+" · "+r.message;host.append(d);});$("iamDownloadResults").disabled=false;render();status("Bulk import finished: "+created+" created, "+(results.length-created)+" rejected. All created accounts are local to this browser.");}catch(e){status(e.message,true);}});
$("iamDownloadResults").addEventListener("click",()=>{const rows=[["row","username","result","message"],...lastResults.map(x=>[x.row,x.username,x.result,x.message])];download("examguru-user-import-results.csv",rows.map(r=>r.map(v=>'"'+String(v).replace(/"/g,'""')+'"').join(",")).join("\r\n"),"text/csv;charset=utf-8");});
$("iamCreateInstitution").addEventListener("click",()=>{try{const x=iam.createInstitution({name:$("iamNewInstitutionName").value,institutionType:$("iamNewInstitutionType").value});$("iamNewInstitutionName").value="";fillInstitutions();$("iamInstitution").value=x.institutionId;$("iamBulkDefaultInstitution").value=x.institutionId;data.setInstitution(x.institutionId);render();fillClasses();status("Created "+x.name+" as a local institution. You can now create its branches, grades and classes.");}catch(e){status(e.message,true);}});
$("iamInitialRole").addEventListener("change",roleVisibility);$("iamInstitution").addEventListener("change",()=>{if(actor()==="platform_admin"&&$("iamInstitution").value)data.setInstitution($("iamInstitution").value);const inst=iam.findInstitution($("iamInstitution").value);if(inst&&$("iamLearnerCategory").options.length){const cat=({school:"school",direct:"direct",entrance:"entrance",coaching:"coaching"})[inst.institutionType];if(cat)$("iamLearnerCategory").value=cat;}fillClasses();});
["iamDirectorySearch","iamDirectoryRoleFilter","iamDirectoryStatusFilter"].forEach(id=>$(id).addEventListener(id==="iamDirectorySearch"?"input":"change",render));
fillInstitutions();if(actor()==="platform_admin"&&$("iamInstitution").value)data.setInstitution($("iamInstitution").value);fillClasses();render();status("Local directory ready · "+iam.getState().users.length+" existing user(s). Existing accounts have not been changed.");
})();