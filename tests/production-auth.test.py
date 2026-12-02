#!/usr/bin/env python3
"""Validate the real-account production artifact before GitHub Pages deployment."""
import argparse
import json
import re
from pathlib import Path

parser = argparse.ArgumentParser()
parser.add_argument("--site-root", required=True, type=Path)
root = parser.parse_args().site_root

students = json.loads((root / "data/student-accounts.json").read_text(encoding="utf-8"))
family = json.loads((root / "data/family-access.json").read_text(encoding="utf-8"))
assert students.get("kind") == "c10-student-accounts"
assert students.get("schemaVersion") == 1
assert students.get("kdf") == "PBKDF2-SHA-256"
assert family.get("kind") == "c10-family-access"
assert family.get("schemaVersion") == 1

expected = {"hamsini", "jp10", "c6pilot", "srivatsav", "sonaakshi", "akshaya"}
accounts = students.get("accounts", [])
usernames = {str(row.get("username", "")).lower() for row in accounts}
assert expected.issubset(usernames), "A canonical production student account is missing."
assert not any(name.startswith("demo.") for name in usernames), "Synthetic demo account entered production."
for row in accounts:
    assert row.get("active") is not False
    assert row.get("studentId") and row.get("salt") and row.get("passwordHash")
    assert int(row.get("iterations", students.get("defaultIterations", 0))) >= 10000

parents = family.get("parents", [])
links = family.get("parentStudentLinks", [])
assert parents and links, "Production parent accounts or relationships are missing."
assert not any(str(row.get("username", "")).startswith("demo.") for row in parents)
student_ids = {str(row.get("studentId")) for row in accounts}
assert all(str(link.get("studentId")) in student_ids for link in links)

login = (root / "js/login-page.js").read_text(encoding="utf-8")
homepage = (root / "index.html").read_text(encoding="utf-8")
admin = (root / "admin.html").read_text(encoding="utf-8")
assert 'const ADMIN_USERNAME="Jayaprakashganathe@gmail.com";' in login
match = re.search(r'const ADMIN_PASSWORD_SHA256="([a-f0-9]{64})";', login)
assert match, "Separate production administrator verifier is absent."
assert "Jayaprakashganathe@gmail.com" in homepage
assert "./js/login-page.js?v=20261202-production-auth-v2" in homepage, "Login script cache must be busted after restoring production credentials."
assert 'enteredId !== ADMIN_ID.toLowerCase()' in homepage
assert 'const isLegacyAdmin=enteredUsername===ADMIN_USERNAME.toLowerCase()&&enteredHash===ADMIN_PASSWORD_SHA256;' in login
assert 'examguru_mvp_admin_session_v1' in login
assert 'login-page.js' in homepage and 'location.assign("./admin.html")' in login
assert 'examguru_mvp_admin_session_v1' in admin or 'examguru_mvp_admin_session_v1' in (root / "js/app-shell.js").read_text(encoding="utf-8")

print("PASS: production artifact retains all canonical student/family accounts and the separate admin verifier.")
