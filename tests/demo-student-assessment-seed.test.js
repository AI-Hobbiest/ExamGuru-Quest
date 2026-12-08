"use strict";
const assert=require("node:assert/strict");
const fs=require("node:fs");
const vm=require("node:vm");
const rows=[];
const events=[];
const context={
  window:{
    C10StudentAuth:{restoreSession:async()=>({role:"student",demoAccount:true,studentId:"GAYA-DEMO-STUDENT-001",classId:"10",displayName:"Bhanu Student"})},
    C10AssessmentService:{
      listForStudent:id=>rows.filter(x=>x.studentId===id),
      createMcqAssignment(args){const row={...args,assignmentId:"demo-"+(rows.length+1),questionCount:args.questions.length,questionSnapshot:args.questions,attempts:[],status:"assigned"};rows.push(row);return row;},
      start(id,studentId){const row=rows.find(x=>x.assignmentId===id);row.status="in-progress";row.attempts.push({status:"in-progress",answers:{}});},
      submit(id,studentId,answers){const row=rows.find(x=>x.assignmentId===id);const attempt=row.attempts[0];attempt.status="submitted";attempt.answers=answers;row.status="completed";}
    },
    dispatchEvent:event=>events.push(event),
    console:{warn(){}}
  },
  CustomEvent:function(name,options){this.type=name;this.detail=options.detail;},
  Promise,Set,String,Array,Object,Math,Date,Number
};
context.globalThis=context;
vm.createContext(context);
vm.runInContext(fs.readFileSync("js/demo-student-assessment-seed.js","utf8"),context);
(async()=>{
  const result=await context.window.C10DemoAssessmentSeedReady;
  assert.equal(result.seeded,3);
  assert.equal(rows.length,3);
  assert.deepEqual(rows.map(x=>x.subjectId),["science","mathematics","english"]);
  assert.ok(rows.every(x=>x.title.startsWith("DEMO · ")),"visible test titles must be labelled as demo data");
  assert.ok(rows.every(x=>x.attempts[0].status==="submitted"&&x.status==="completed"));
  assert.deepEqual(rows.map(x=>x.questionCount),[5,5,5]);
  assert.equal(events.length,1);
  vm.runInContext(fs.readFileSync("js/demo-student-assessment-seed.js","utf8"),context);
  const rerun=await context.window.C10DemoAssessmentSeedReady;
  assert.equal(rerun.seeded,0,"a page reload must not duplicate seeded tests");
  assert.equal(rows.length,3);
  console.log("Gaya demo assessment seed tests passed: three subject tests, submitted attempts and dashboard refresh event.");
})().catch(error=>{console.error(error);process.exitCode=1;});
