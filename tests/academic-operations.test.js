"use strict";
const assert=require("node:assert/strict");
const fs=require("node:fs");
const vm=require("node:vm");

const institutionId="INST-ACADEMIC-OPS-TEST";
const accounts=[
 {userId:"USER-T1",username:"teacher.one",displayName:"Teacher One",status:"active",roles:[{role:"teacher",institutionId,membershipId:"MEM-T1"}]},
 {userId:"USER-T2",username:"teacher.two",displayName:"Teacher Two",status:"active",roles:[{role:"teacher",institutionId,membershipId:"MEM-T2"}]}
];
const memory={};
const localStorage={
 getItem:key=>Object.prototype.hasOwnProperty.call(memory,key)?memory[key]:null,
 setItem:(key,value)=>{memory[key]=String(value);return true;},
 removeItem:key=>{delete memory[key];}
};
const session={examguru_active_institution_v1:institutionId};
const sessionStorage={getItem:key=>session[key]||null,setItem:(key,value)=>{session[key]=String(value);},removeItem:key=>{delete session[key];}};
const iam={
 findUser:value=>accounts.find(x=>x.userId===value||x.username===value)||null,
 findInstitution:id=>id===institutionId?{institutionId,name:"Academic Operations Test College"}:null,
 allUsers:()=>accounts,
 saveUser:user=>{const i=accounts.findIndex(x=>x.userId===user.userId);if(i>=0)accounts[i]=user;return user;},
 assignRole(userId,role,inst,options={}){const u=accounts.find(x=>x.userId===userId);if(!u)throw Error("User not found");const m={role,institutionId:inst,membershipId:"MEM-"+role.toUpperCase(),branchId:options.branchId||null};u.roles.push(m);return m;}
};
const window={ExamGuruLocalIAM:iam,ExamGuruAuthState:{role:"institution",institutionRole:"school_admin",institutionId}};
const context={window,localStorage,sessionStorage,Date,Math,JSON,Number,String,Array,Object,Error,RegExp,Set,Map};
vm.runInNewContext(fs.readFileSync("js/institution-data-store.js","utf8"),context,{filename:"institution-data-store.js"});
const db=window.ExamGuruInstitutionData;
db.setInstitution(institutionId);

const branch=db.createBranch("Main Campus","MAIN");
const grade=db.createGrade("Grade 10","G10");
const subject=db.createSubject("Mathematics","MATH");
const classA=db.createClass({name:"Grade 10 A",branchId:branch.branchId,gradeId:grade.gradeId,subjectIds:[subject.subjectId],academicYear:"2026-27"});
db.assignTeacher({teacherMembershipId:"MEM-T1",classId:classA.classId,subjectId:subject.subjectId});
db.assignTeacher({teacherMembershipId:"MEM-T2",classId:classA.classId,subjectId:subject.subjectId});

const slot=db.saveTimetableSlot({teacherMembershipId:"MEM-T1",classId:classA.classId,subjectId:subject.subjectId,dayOfWeek:1,startTime:"08:00",endTime:"08:45",room:"R-101"});
assert.equal(slot.status,"active");
assert.equal(db.listTimetable().length,1);

assert.throws(()=>db.saveTimetableSlot({teacherMembershipId:"MEM-T1",classId:classA.classId,subjectId:subject.subjectId,dayOfWeek:1,startTime:"08:30",endTime:"09:15",room:"R-102"}),/teacher already has/i,"teacher overlap is rejected");
assert.throws(()=>db.saveTimetableSlot({teacherMembershipId:"MEM-T2",classId:classA.classId,subjectId:subject.subjectId,dayOfWeek:1,startTime:"08:30",endTime:"09:15",room:"R-102"}),/class already has/i,"class overlap is rejected");
const otherSubject=db.createSubject("English","ENG");\nconst classB=db.createClass({name:"Grade 10 B",branchId:branch.branchId,gradeId:grade.gradeId,subjectIds:[otherSubject.subjectId],academicYear:"2026-27"});\nassert.throws(()=>db.saveTimetableSlot({teacherMembershipId:"MEM-T1",classId:classB.classId,subjectId:otherSubject.subjectId,dayOfWeek:2,startTime:"08:00",endTime:"08:45"}),/teacher must have an active assignment/i,"teacher cannot be scheduled for an unassigned class-subject pair");

db.saveWorkloadLimit({teacherMembershipId:"MEM-T1",maxWeeklySlots:1});
assert.equal(db.workloadSnapshot().find(x=>x.teacherMembershipId==="MEM-T1").status,"within-limit");
db.saveTimetableSlot({teacherMembershipId:"MEM-T1",classId:classA.classId,subjectId:subject.subjectId,dayOfWeek:2,startTime:"08:00",endTime:"08:45",room:"R-101"});
const workload=db.workloadSnapshot().find(x=>x.teacherMembershipId==="MEM-T1");
assert.equal(workload.weeklySlots,2);
assert.equal(workload.status,"over-limit");

window.ExamGuruAuthState={role:"institution",institutionRole:"teacher",institutionId,membershipId:"MEM-T1",teacherMembershipId:"MEM-T1"};
assert.throws(()=>db.submitFacultyLeave({fromDate:"2026-02-31",toDate:"2026-03-01",leaveType:"annual",reason:"Invalid date test"}),/valid leave date range/i,"invalid calendar dates are rejected");
const leave=db.submitFacultyLeave({fromDate:"2026-12-14",toDate:"2026-12-15",leaveType:"annual",reason:"Planned personal leave"});
assert.equal(leave.status,"pending");
assert.equal(db.affectedLeaveSessions(leave.requestId).length,2);
assert.throws(()=>db.reviewFacultyLeave({requestId:leave.requestId,decision:"approved"}),/only an authorised institution admin/i,"faculty cannot approve their own leave");
assert.throws(()=>db.submitFacultyLeave({fromDate:"2026-12-14",toDate:"2026-12-14",leaveType:"annual",reason:"Duplicate request"}),/already have a pending or approved leave request/i,"overlapping leave requests are rejected");

window.ExamGuruAuthState={role:"institution",institutionRole:"school_admin",institutionId};
db.reviewFacultyLeave({requestId:leave.requestId,decision:"approved",reviewNote:"Approved"});
const occurrences=db.affectedLeaveSessions(leave.requestId);
assert.equal(occurrences.length,2);
const substitute=db.saveSubstitution({requestId:leave.requestId,slotId:occurrences[0].slotId,sessionDate:occurrences[0].sessionDate,substituteMembershipId:"MEM-T2",notes:"Lesson handover shared"});
assert.equal(substitute.status,"assigned");
assert.equal(db.listSubstitutions({teacherMembershipId:"MEM-T2"}).length,1);
assert.equal(db.saveSubstitution({requestId:leave.requestId,slotId:occurrences[0].slotId,sessionDate:occurrences[0].sessionDate,substituteMembershipId:"MEM-T2"}).substitutionId,substitute.substitutionId,"repeating the same substitution request is idempotent");
assert.throws(()=>db.saveSubstitution({requestId:leave.requestId,slotId:occurrences[0].slotId,sessionDate:"2026-12-15",substituteMembershipId:"MEM-T2"}),/does not occur on this date/i,"a weekly session cannot be substituted on the wrong weekday");

window.ExamGuruAuthState={role:"institution",institutionRole:"teacher",institutionId,membershipId:"MEM-T2",teacherMembershipId:"MEM-T2"};
assert.equal(db.listSubstitutions({teacherMembershipId:"MEM-T2"}).length,1);
assert.equal(db.listSubstitutions({teacherMembershipId:"MEM-T1"}).length,1);
assert.throws(()=>db.saveTimetableSlot({teacherMembershipId:"MEM-T2",classId:classA.classId,subjectId:subject.subjectId,dayOfWeek:3,startTime:"08:00",endTime:"08:45"}),/only an authorised institution admin/i,"faculty cannot change the timetable");

console.log("Academic Operations regression tests passed (timetable conflicts, assignments, workload, leave and substitutions).");
