# Udbhava role and route access matrix

This matrix documents the active static-site navigation and page-entry policy. It is enforced by `js/route-access.js` and applied by `js/app-shell.js`; local role preview is additionally checked by `js/page-access.js` before Parent and student page controllers run.

> This is client-side route/RBAC navigation, not a server security boundary. Existing data-store, assessment, membership and mutation functions must continue enforcing their own account, institution, branch, department, child and student scopes. A GitHub Pages static site cannot make browser-local records confidential from a technically capable user.

## Roles

| Role | Scope |
|---|---|
| Platform Admin | Platform-wide governance, content catalogue, global user/role administration and institution oversight |
| Institution Admin (`school_admin`) | One institution; branches, academic structure, departments, teacher assignments, enrolments, user management, timetable configuration, workload/norms and leave workflow configuration |
| Principal (`principal`) | Institution-wide academic oversight; views timetable/workload/norms, approves configured final leave stages and oversees substitutions. Cannot configure institution structure or grant roles. |
| HOD | Appointed department, its assigned classes, plus the HOD's own Teacher membership |
| Teacher | Own teacher membership and assigned classes/subjects |
| Parent / Guardian | Explicitly linked children only |
| Student | Own learning account, assessments and progress |
| Institution Viewer | Read-only institution operational overview |
| Guest | Sign-in, help and public role/demo information only |

## Integrated route matrix

Legend: **A** = allowed; **—** = denied and redirected to the role's landing page. Parent access to Study also requires a child ID that the existing child-access check validates.

| Page / route | Platform Admin | Institution Admin | Principal | HOD | Teacher | Parent | Student | Institution Viewer | Guest |
|---|:---:|:---:|:---:|:---:|:---:|:---:|:---:|:---:|:---:|
| `index.html`, `help.html`, `clat-login.html` | A | A | A | A | A | A | A | A | A |
| `rbac-role-matrix.html`, deferred demo notices, `science.html` redirect | A | A | A | A | A | A | A | A | A |
| `admin.html`, `competitive-exams-admin.html`, `platform-entitlements.html`, `platform-demo-management.html`, `demo-local-preview.html` | A | — | — | — | — | — | — | — | — |
| `user-management.html` | A | A | — | — | — | — | — | — | — |
| `institution-operations.html` | A | A | A | A | — | — | — | A | — |
| `institution-branches.html`, `institution-academics.html`, `institution-departments.html`, `institution-assignments.html`, `institution-enrolments.html`, `institution-content.html`, `institution-competitive-exams.html` | A | A | — | — | — | — | — | — | — |
| `teacher-workspace.html` | — | — | — | A | A | — | — | — | — |
| `parent.html` | — | — | — | — | — | A | — | — | — |
| `institution-learning.html` | — | — | — | — | — | — | A | — | — |
| `dashboard.html`, `practice.html`, `learning.html`, `exam-practice.html`, `profile.html`, `pyq-library.html`, `clat.html`, `clat-dashboard.html`, `assigned-test.html`, `assigned-paper.html` | — | — | — | — | — | — | A | — | — |
| `study.html` | A | — | — | — | — | A* | A | — | — |
| `institution-timetable.html` | A | A | A | A | A | — | — | A | — |
| `institution-workload.html` | A | A | A | A | — | — | — | A | — |
| `institution-leave.html` | A | A | A | A | A | — | — | — | — |
| `institution-people.html` | A | A | A | A | A | — | — | A | — |
| `institution-academic-operations.html` | A | A | A | A | A | — | — | A | —

* Parent Study access requires a `childId` and is revalidated by the existing parent-to-child access logic before study content is loaded.

## Navigation corrections

- Teacher navigation now opens the Teacher Workspace. The former “Assigned exam papers” link pointed to a student-only page and has been removed until a teacher-facing assignment/paper workspace exists.
- HOD is represented as its own role in the Role Experience Matrix; it receives scoped Institution Operations and its own Teacher Workspace.
- The Parent preview no longer borrows a previous real Parent login when an administrator selects another local preview role.
- The default local Parent test fixture no longer labels the Platform Administrator's multi-role IAM record as a child. It displays a synthetic “Local Student Preview” record without changing real account, guardian-link or student data.
- Routes not present in the policy fail closed. Direct URL access and navigation clicks use the same route decision.

## Landing routes after denial

| Role | Landing page |
|---|---|
| Platform Admin | `admin.html#tab-overview` |
| Institution Admin / Principal / HOD / Institution Viewer | `institution-operations.html` |
| Teacher | `teacher-workspace.html` |
| Parent | `parent.html` |
| Student | `dashboard.html` or CLAT dashboard for CLAT accounts |
| Guest / unresolved identity | `index.html` |

## Explicitly separate legacy / informational pages

`demo-login.html` and `demo-preview.html` are static “deferred” notices; `demo-local-preview.html` remains a same-browser Platform Admin preview. `science.html` is a redirect alias to the protected practice page. `rbac-role-matrix.html` is a read-only product-contract page.
