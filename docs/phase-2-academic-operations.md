# Phase 2 — Academic Operations

Status: redesigned implementation for review. Phase 1 Student Profile + Faculty Master remains the source of people and faculty memberships.

## Agreed roadmap

- **Phase 1 · Foundation:** Student Profile + Faculty Master.
- **Phase 2 · Academic Operations:** Timetable + Workload + Leave/Substitution.
- **Phase 3 · Academic Evaluation:** Offline Assessments + Attendance.
- **Phase 4 · Career Development:** Placement + Student Mentoring.
- **Phase 5 · Institutional Excellence:** Accreditation + Alumni + Library + Communication.

Phase 2 is divided into three separate workspaces. They share the same institution structure, timetable sessions, teaching assignments and faculty memberships, but each has a distinct user task and screen.

## Workspaces

1. `institution-timetable.html` — Timetable & Structure.
2. `institution-workload.html` — Workload & Norms.
3. `institution-leave.html` — Leave & Substitution.
4. `institution-academic-operations.html` — short launch page linking the three.

## 1. Timetable & Structure

The institution-wide structure is configured by Platform Admin / Institution Admin:
- working days;
- first-period start time;
- period duration and periods per day;
- break position and duration;
- permitted consecutive laboratory block lengths;
- exam, event and institution-wide blocked period ranges.

The main timetable is a **day × period matrix**, not a list-first form. The viewer can switch between class-wise and teacher-wise views. Subject-specific colour classes help scan the weekly pattern. An empty matrix cell opens the schedule editor, while an existing session opens its editor. Lab sessions occupy consecutive rows. Exam and institutional blocks are visible in the matrix and cannot be scheduled over.

A session references an existing institution Teacher membership, class/cohort, subject and active teaching assignment. The data store validates:
- institution and active membership;
- active class and subject, including the class subject set;
- active teacher assignment to the class/subject;
- working day and valid period range;
- valid duration and allowed lab block size;
- break boundaries and exam/institution blocks;
- teacher, class and room clashes over overlapping effective dates.

Sessions are deactivated instead of deleted so existing references can be retained. Changing the institution structure is checked against existing timetable entries; a change that would invalidate a day, period or clash is rejected.

## 2. Workload & Norms

Faculty workload is calculated from the duration of scheduled sessions and reported as **teaching hours per week**, with daily hours visible in the workload matrix. Institution Admin can set default minimum/maximum weekly hours and optional per-faculty overrides.

Subject norms are configured for each class/cohort and subject in weekly theory hours and lab hours. The workload workspace compares:
- required theory hours vs actual theory hours;
- required laboratory hours vs actual laboratory hours;
- whether each subject meets its configured norm.

Actual hours are calculated from timetable session start/end times, so changes to institutional period duration are reflected in the hours. Period counts remain available in the underlying timetable for scheduling and combined lab blocks.

HOD views are limited to their department's member/class scope. Institution Viewer, Principal and Admin receive the wider institution view. Teacher views are limited to their own faculty workload and assigned classes.

## 3. Leave & Substitution

Institution Admin configures the leave categories and approval chain:
- leave category code and label;
- first approver (HOD or Principal);
- optional second approver;
- the duration threshold from which the second approval is required.

Default examples:
- Casual Leave (CL): HOD only.
- Sick Leave: HOD, then Principal for 2 or more days.
- Annual / Earned Leave: HOD, then Principal.
- Personal Leave: HOD only by default; institution can change it.

A new **Principal** institution role is assignable by Platform Admin through User Management. Principal is an institution membership role; it is not a platform administrator. The Principal can see second-level requests and approve/reject only the Principal step. HOD can review the first step only for the HOD's own department. Institution Admin and Platform Admin can override an approval step.

A Teacher/HOD submits a leave category, date range and reason. Overlapping pending/approved leave requests are blocked. The system records each approval step, reviewer and timestamp. A request is approved only after all configured steps are approved; rejection stops the chain.

After final approval, the substitution planner derives affected timetable occurrences. A substitute must be another active Teacher in the institution, already assigned to teach the class/subject, with no overlapping scheduled session or other substitute assignment. Substitutions can be cancelled without deleting their history.

## Role summary

- **Platform Admin:** institution-wide oversight and configuration.
- **Institution Admin:** configures timetable structure, creates/edits timetable, norms, workload policy and leave approval rules; can override leave approvals.
- **Principal:** institution-level holistic timetable/workload/norm view; second-level leave approval.
- **HOD:** department-scoped timetable and workload/norm view; first-level department leave approval.
- **Teacher:** own timetable, own workload, leave submission and substitute-cover information.
- **Institution Viewer:** read-only institution-wide timetable, workload and academic norms.

Students and Parents are not granted access to these workspaces.

## Storage and security boundary

The redesign continues to use the existing local-first Udbhava Campus institution data store. No new cloud database, paid service, Worker deployment, D1 migration or cloud cutover is included.

It remains a controlled prototype:
- records are local to the browser/device and are not synchronised to other devices;
- browser-local data can be cleared or modified by the device user;
- route and role checks are client-side, not server-enforced authorization;
- leave and timetable workflows are not yet a secure, multi-user institutional system.

Use synthetic/test records until authenticated backend persistence and server-side authorization are activated.

## Validation

`tests/academic-operations.test.js` covers:
- institution period structure, day/period timetable matrix data and lab blocks;
- teacher/class/room conflict and assignment validation;
- exam/institution period blocks;
- subject theory/lab hours vs actual scheduled durations;
- workload-hour policies and per-faculty overrides;
- date validation, leave category routing and overlapping leave requests;
- HOD then Principal approval sequence, including prevention of step bypass;
- substitute eligibility, duplicate prevention and faculty/Admin permissions.

Existing route, navigation, application shell, Pages assembly and broader regression tests remain part of CI.

## Personal workspace and leave balances

The Teacher Workspace is presented as **My Space** for Teacher and HOD memberships. It brings together the individual's weekly timetable, scheduled teaching hours and workload status, leave request form/history, configured leave balance and assigned cover duties. It does not expose payslips, payroll or financial records.

Institution Admin configures an annual entitlement in days for each leave category. Approved leave is deducted using the institution's configured working days. The admin can record an individual staff balance adjustment for opening balances, carry-forward corrections or approved exceptions; each adjustment stores the staff member, leave category, signed day delta, reason, actor and timestamp. Staff can view but cannot edit their own balance.

Entitlement values included in the Gaya demo are illustrative sample policy values only. Institutions must replace them with their own approved HR policy; they are not statutory, university, CBSE, UGC or AICTE recommendations.

## Demo data and approvals indicator

The first-time Gaya demo setup also seeds realistic class/teacher timetable sessions, theory/lab norms, faculty workload targets, sample leave requests at HOD and Principal approval stages, and an institution-scoped Principal membership on the Platform Admin's local identity. Existing browsers with the earlier campus/student sample receive an Academic Demo Upgrade rather than being skipped by the original one-time setup flag. Demo seeding is idempotent.

The persistent Udbhava header displays a bell and pending-item count for Institution Admin, HOD and Principal roles. Selecting it opens the Leave approval inbox. The count is scoped to the active institution and role's approval responsibility; self-approval is excluded.


## Generic academic demo seeding

Academic demo records are now created by the shared `js/institution-academic-demo-seeder.js` engine. It discovers the active institution's own active classes, subjects, class-subject relationships, teacher memberships, departments and timetable configuration. It does not depend on Gaya section names, fixed subject codes, Gaya faculty usernames or a hard-coded administrator email. It assigns the Principal membership to the active Platform Admin identity when that identity is available, using a generic demo Principal only as a fallback. Existing institution configuration is preserved: workload defaults, staff limits, subject norms and missing leave entitlements are added only when no corresponding settings already exist. Existing leave/timetable records are not overwritten. A versioned demo upgrade marker causes browsers with the earlier Gaya-specific Phase 2 seed to run the generic seeder once.
