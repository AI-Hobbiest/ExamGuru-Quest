-- M7: add Principal as a first-class institution membership role.
-- Rebuild only the membership table so existing child foreign keys and records
-- keep their stable membership IDs. All other RBAC tables remain untouched.
PRAGMA foreign_keys = OFF;

CREATE TABLE institution_memberships_new (
 membership_id TEXT PRIMARY KEY,
 user_id TEXT NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
 institution_id TEXT NOT NULL REFERENCES institutions(institution_id) ON DELETE RESTRICT,
 role TEXT NOT NULL CHECK(role IN ('school_admin','principal','teacher','parent','student','institution_viewer')),
 status TEXT NOT NULL DEFAULT 'active' CHECK(status IN ('invited','active','suspended','ended')),
 all_branches INTEGER NOT NULL DEFAULT 0 CHECK(all_branches IN (0,1)),
 created_by TEXT REFERENCES users(id),
 created_at TEXT NOT NULL,
 updated_at TEXT NOT NULL,
 UNIQUE(user_id,institution_id,role),
 UNIQUE(membership_id,institution_id)
);

INSERT INTO institution_memberships_new
 (membership_id,user_id,institution_id,role,status,all_branches,created_by,created_at,updated_at)
SELECT membership_id,user_id,institution_id,role,status,all_branches,created_by,created_at,updated_at
FROM institution_memberships;

DROP TABLE institution_memberships;
ALTER TABLE institution_memberships_new RENAME TO institution_memberships;

CREATE INDEX IF NOT EXISTS idx_memberships_user_status ON institution_memberships(user_id,status);
CREATE INDEX IF NOT EXISTS idx_memberships_institution_role ON institution_memberships(institution_id,role,status);

PRAGMA foreign_keys = ON;
