"""SQLite-backed authentication, RBAC permissions, activity logs, and report reviews."""
from __future__ import annotations

import json
import sqlite3
import threading
from datetime import datetime, timedelta, timezone

from app.core.config import get_settings
from app.core.errors import AuthError, BadRequestError, ConflictError, DataNotFoundError
from app.core.security import (
    create_access_token,
    generate_reset_token,
    hash_password,
    hash_reset_token,
    verify_password,
)

DEMO_EMAIL = "researcher@oncolens.ai"
DEMO_PASSWORD = "OncoLens@2026"
ADMIN_EMAIL = "admin@oncolens.ai"
ADMIN_PASSWORD = "Admin@2026"

ALL_MODULES: list[str] = [
    "overview",
    "dataset",
    "preprocessing",
    "training",
    "comparison",
    "predict",
    "shap",
    "biomarkers",
    "reports",
    "about",
]

DEFAULT_ROLE_MODULES: dict[str, list[str]] = {
    "Administrator": list(ALL_MODULES),
    "Lead Researcher": list(ALL_MODULES),
    "Researcher": ["overview", "dataset", "preprocessing", "comparison", "predict", "shap", "biomarkers", "reports", "about"],
    "Bioinformatician": ["overview", "dataset", "preprocessing", "training", "comparison", "predict", "shap", "biomarkers", "reports", "about"],
    "Data Scientist": ["overview", "dataset", "preprocessing", "training", "comparison", "predict", "shap", "biomarkers", "reports", "about"],
    "Clinician (Research)": ["overview", "predict", "shap", "biomarkers", "reports", "about"],
    "Student": ["overview", "dataset", "predict", "shap", "about"],
}

_init_lock = threading.Lock()
_initialized_paths: set[str] = set()


def _now_iso() -> str:
    return datetime.now(timezone.utc).isoformat(timespec="seconds")


def default_modules_for_role(role: str) -> list[str]:
    return list(DEFAULT_ROLE_MODULES.get(role, ["overview", "predict", "shap", "about"]))


def _parse_modules(raw: str | None, role: str, is_admin: bool) -> list[str]:
    if is_admin:
        return list(ALL_MODULES)
    if not raw:
        return default_modules_for_role(role)
    try:
        vals = json.loads(raw)
        if isinstance(vals, list):
            clean = [m for m in vals if m in ALL_MODULES]
            return clean or ["overview", "about"]
    except (ValueError, TypeError):
        pass
    return default_modules_for_role(role)


def _connect() -> sqlite3.Connection:
    db_path = get_settings().auth_db_path
    db_path.parent.mkdir(parents=True, exist_ok=True)
    conn = sqlite3.connect(str(db_path), timeout=10)
    conn.row_factory = sqlite3.Row
    key = str(db_path.resolve())
    if key not in _initialized_paths:
        with _init_lock:
            if key not in _initialized_paths:
                _init_schema(conn)
                _initialized_paths.add(key)
    return conn


def _init_schema(conn: sqlite3.Connection) -> None:
    conn.execute(
        """
        CREATE TABLE IF NOT EXISTS users (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            name TEXT NOT NULL,
            email TEXT NOT NULL UNIQUE,
            password_hash TEXT NOT NULL,
            institution TEXT NOT NULL DEFAULT 'OncoLens Research Lab',
            role TEXT NOT NULL DEFAULT 'Researcher',
            is_admin INTEGER NOT NULL DEFAULT 0,
            allowed_modules TEXT,
            created_at TEXT NOT NULL,
            last_login TEXT
        )
        """
    )
    # Safely migrate existing DBs that predate RBAC columns
    cols = {r[1] for r in conn.execute("PRAGMA table_info(users)").fetchall()}
    if "is_admin" not in cols:
        conn.execute("ALTER TABLE users ADD COLUMN is_admin INTEGER NOT NULL DEFAULT 0")
    if "allowed_modules" not in cols:
        conn.execute("ALTER TABLE users ADD COLUMN allowed_modules TEXT")

    conn.execute(
        """
        CREATE TABLE IF NOT EXISTS password_resets (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            user_id INTEGER NOT NULL,
            token_hash TEXT NOT NULL,
            expires_at TEXT NOT NULL,
            used INTEGER NOT NULL DEFAULT 0,
            created_at TEXT NOT NULL,
            FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
        )
        """
    )
    conn.execute(
        """
        CREATE TABLE IF NOT EXISTS activity_logs (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            user_id INTEGER,
            user_name TEXT,
            user_email TEXT,
            action TEXT NOT NULL,
            module TEXT NOT NULL,
            details TEXT,
            status TEXT NOT NULL DEFAULT 'ok',
            created_at TEXT NOT NULL
        )
        """
    )
    conn.execute(
        """
        CREATE TABLE IF NOT EXISTS report_reviews (
            report_id TEXT PRIMARY KEY,
            status TEXT NOT NULL DEFAULT 'pending',
            notes TEXT,
            reviewed_by INTEGER,
            reviewer_name TEXT,
            updated_at TEXT NOT NULL
        )
        """
    )

    # Seed default demo researcher if absent
    existing = conn.execute("SELECT id, allowed_modules FROM users WHERE email = ?", (DEMO_EMAIL,)).fetchone()
    if not existing:
        conn.execute(
            """
            INSERT INTO users (name, email, password_hash, institution, role, is_admin, allowed_modules, created_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                "Dr. Maya Patel",
                DEMO_EMAIL,
                hash_password(DEMO_PASSWORD),
                "OncoLens Genomics Institute",
                "Lead Researcher",
                0,
                json.dumps(DEFAULT_ROLE_MODULES["Lead Researcher"]),
                _now_iso(),
            ),
        )
    # Seed administrator account if absent
    admin_row = conn.execute("SELECT id FROM users WHERE email = ?", (ADMIN_EMAIL,)).fetchone()
    if not admin_row:
        conn.execute(
            """
            INSERT INTO users (name, email, password_hash, institution, role, is_admin, allowed_modules, created_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                "System Administrator",
                ADMIN_EMAIL,
                hash_password(ADMIN_PASSWORD),
                "OncoLens Governance Board",
                "Administrator",
                1,
                json.dumps(ALL_MODULES),
                _now_iso(),
            ),
        )
    else:
        conn.execute(
            "UPDATE users SET is_admin = 1, role = 'Administrator', allowed_modules = ? WHERE id = ?",
            (json.dumps(ALL_MODULES), admin_row["id"]),
        )

    # Populate default allowed_modules for any migrated rows missing them
    rows = conn.execute("SELECT id, role, is_admin, allowed_modules FROM users").fetchall()
    for r in rows:
        if not r["allowed_modules"]:
            mods = ALL_MODULES if r["is_admin"] else default_modules_for_role(r["role"])
            conn.execute("UPDATE users SET allowed_modules = ? WHERE id = ?", (json.dumps(mods), r["id"]))
    conn.commit()


def _public(row: sqlite3.Row) -> dict:
    keys = row.keys()
    is_admin = bool(row["is_admin"]) if "is_admin" in keys else (row["role"] == "Administrator")
    raw_mods = row["allowed_modules"] if "allowed_modules" in keys else None
    return {
        "id": int(row["id"]),
        "name": row["name"],
        "email": row["email"],
        "institution": row["institution"],
        "role": row["role"],
        "is_admin": is_admin,
        "allowed_modules": _parse_modules(raw_mods, row["role"], is_admin),
        "created_at": row["created_at"],
        "last_login": row["last_login"],
    }


def _norm_email(email: str) -> str:
    return email.strip().lower()


def log_activity(
    action: str,
    module: str,
    details: str = "",
    status: str = "ok",
    user: dict | None = None,
) -> None:
    try:
        conn = _connect()
        try:
            conn.execute(
                """
                INSERT INTO activity_logs (user_id, user_name, user_email, action, module, details, status, created_at)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    user.get("id") if user else None,
                    user.get("name") if user else "Guest / System",
                    user.get("email") if user else None,
                    action[:120],
                    module[:60],
                    (details or "")[:500],
                    status[:20],
                    _now_iso(),
                ),
            )
            conn.commit()
        finally:
            conn.close()
    except Exception:
        # Logging should never break user requests
        pass


def get_logs(module: str = "", q: str = "", limit: int = 150) -> list[dict]:
    conn = _connect()
    try:
        sql = "SELECT * FROM activity_logs WHERE 1=1"
        args: list = []
        if module and module != "all":
            sql += " AND lower(module) = ?"
            args.append(module.strip().lower())
        if q.strip():
            like = f"%{q.strip().lower()}%"
            sql += " AND (lower(action) LIKE ? OR lower(coalesce(details,'')) LIKE ? OR lower(coalesce(user_name,'')) LIKE ? OR lower(coalesce(user_email,'')) LIKE ?)"
            args.extend([like, like, like, like])
        sql += " ORDER BY id DESC LIMIT ?"
        args.append(max(1, min(int(limit), 500)))
        rows = conn.execute(sql, args).fetchall()
        return [
            {
                "id": int(r["id"]),
                "user_id": r["user_id"],
                "user_name": r["user_name"],
                "user_email": r["user_email"],
                "action": r["action"],
                "module": r["module"],
                "details": r["details"],
                "status": r["status"],
                "created_at": r["created_at"],
            }
            for r in rows
        ]
    finally:
        conn.close()


def list_users() -> list[dict]:
    conn = _connect()
    try:
        rows = conn.execute("SELECT * FROM users ORDER BY is_admin DESC, id ASC").fetchall()
        return [_public(r) for r in rows]
    finally:
        conn.close()


def update_user_permissions(
    user_id: int,
    allowed_modules: list[str] | None = None,
    role: str | None = None,
    is_admin: bool | None = None,
    actor: dict | None = None,
) -> dict:
    conn = _connect()
    try:
        row = conn.execute("SELECT * FROM users WHERE id = ?", (user_id,)).fetchone()
        if not row:
            raise DataNotFoundError("User account not found.")
        new_role = role.strip() if role and role.strip() else row["role"]
        new_admin = bool(row["is_admin"]) if is_admin is None else bool(is_admin)
        if new_role == "Administrator":
            new_admin = True
        if allowed_modules is not None:
            clean_mods = [m for m in dict.fromkeys(allowed_modules) if m in ALL_MODULES]
            if new_admin:
                clean_mods = list(ALL_MODULES)
            elif not clean_mods:
                clean_mods = ["overview", "about"]
        elif role is not None and role.strip() != row["role"]:
            clean_mods = ALL_MODULES if new_admin else default_modules_for_role(new_role)
        else:
            clean_mods = _parse_modules(row["allowed_modules"], new_role, new_admin)

        conn.execute(
            "UPDATE users SET role = ?, is_admin = ?, allowed_modules = ? WHERE id = ?",
            (new_role, 1 if new_admin else 0, json.dumps(clean_mods), user_id),
        )
        conn.commit()
        updated = conn.execute("SELECT * FROM users WHERE id = ?", (user_id,)).fetchone()
        pub = _public(updated)
    finally:
        conn.close()

    log_activity(
        "Updated user permissions",
        "admin",
        f"Target={pub['email']}, role={pub['role']}, modules={','.join(pub['allowed_modules'])}",
        user=actor,
    )
    return pub


def get_report_reviews() -> dict[str, dict]:
    conn = _connect()
    try:
        rows = conn.execute("SELECT * FROM report_reviews").fetchall()
        return {
            r["report_id"]: {
                "status": r["status"],
                "notes": r["notes"] or "",
                "reviewed_by": r["reviewed_by"],
                "reviewer_name": r["reviewer_name"],
                "updated_at": r["updated_at"],
            }
            for r in rows
        }
    finally:
        conn.close()


def set_report_review(report_id: str, status: str, notes: str, reviewer: dict) -> dict:
    if status not in ("pending", "approved", "needs_revision"):
        raise BadRequestError("Status must be one of: pending, approved, needs_revision.")
    now = _now_iso()
    conn = _connect()
    try:
        conn.execute(
            """
            INSERT INTO report_reviews (report_id, status, notes, reviewed_by, reviewer_name, updated_at)
            VALUES (?, ?, ?, ?, ?, ?)
            ON CONFLICT(report_id) DO UPDATE SET
                status = excluded.status,
                notes = excluded.notes,
                reviewed_by = excluded.reviewed_by,
                reviewer_name = excluded.reviewer_name,
                updated_at = excluded.updated_at
            """,
            (report_id, status, notes.strip()[:1000], reviewer.get("id"), reviewer.get("name"), now),
        )
        conn.commit()
    finally:
        conn.close()
    log_activity(
        "Reviewed report",
        "admin",
        f"report={report_id}, status={status}, notes={notes.strip()[:120]}",
        user=reviewer,
    )
    return {
        "report_id": report_id,
        "status": status,
        "notes": notes.strip(),
        "reviewed_by": reviewer.get("id"),
        "reviewer_name": reviewer.get("name"),
        "updated_at": now,
    }


def register(name: str, email: str, password: str, institution: str = "", role: str = "Researcher") -> dict:
    clean_email = _norm_email(email)
    clean_name = name.strip()
    if len(clean_name) < 2:
        raise BadRequestError("Please enter your full name (at least 2 characters).")
    if "@" not in clean_email or "." not in clean_email.split("@")[-1]:
        raise BadRequestError("Please enter a valid email address.")
    if len(password) < 6:
        raise BadRequestError("Password must be at least 6 characters long.")
    inst = institution.strip() or "OncoLens Research Lab"
    rl = role.strip() or "Researcher"
    # Prevent self-escalation to Administrator via public signup
    if rl.lower() == "administrator":
        rl = "Researcher"
    mods = default_modules_for_role(rl)

    conn = _connect()
    try:
        if conn.execute("SELECT id FROM users WHERE email = ?", (clean_email,)).fetchone():
            raise ConflictError("An account with this email already exists. Please sign in instead.")
        now = _now_iso()
        cur = conn.execute(
            """
            INSERT INTO users (name, email, password_hash, institution, role, is_admin, allowed_modules, created_at, last_login)
            VALUES (?, ?, ?, ?, ?, 0, ?, ?, ?)
            """,
            (clean_name, clean_email, hash_password(password), inst, rl, json.dumps(mods), now, now),
        )
        conn.commit()
        row = conn.execute("SELECT * FROM users WHERE id = ?", (cur.lastrowid,)).fetchone()
        pub = _public(row)
        token, ttl = create_access_token(int(row["id"]), clean_email, remember=False)
    finally:
        conn.close()

    log_activity("Account registered", "auth", f"role={rl}, institution={inst}", user=pub)
    return {"access_token": token, "token_type": "bearer", "expires_in": ttl, "user": pub}


def login(email: str, password: str, remember_me: bool = False) -> dict:
    clean_email = _norm_email(email)
    conn = _connect()
    try:
        row = conn.execute("SELECT * FROM users WHERE email = ?", (clean_email,)).fetchone()
        if not row or not verify_password(password, row["password_hash"]):
            log_activity("Failed login attempt", "auth", f"email={clean_email}", status="error", user=None)
            raise AuthError("Invalid email or password.")
        now = _now_iso()
        conn.execute("UPDATE users SET last_login = ? WHERE id = ?", (now, row["id"]))
        conn.commit()
        row = conn.execute("SELECT * FROM users WHERE id = ?", (row["id"],)).fetchone()
        pub = _public(row)
        token, ttl = create_access_token(int(row["id"]), clean_email, remember=remember_me)
    finally:
        conn.close()

    log_activity("Signed in", "auth", f"role={pub['role']}", user=pub)
    return {"access_token": token, "token_type": "bearer", "expires_in": ttl, "user": pub}


def get_user_by_id(user_id: int) -> dict:
    conn = _connect()
    try:
        row = conn.execute("SELECT * FROM users WHERE id = ?", (user_id,)).fetchone()
        if not row:
            raise AuthError("User account not found.")
        return _public(row)
    finally:
        conn.close()


def update_profile(user_id: int, name: str | None = None, institution: str | None = None, role: str | None = None) -> dict:
    conn = _connect()
    try:
        row = conn.execute("SELECT * FROM users WHERE id = ?", (user_id,)).fetchone()
        if not row:
            raise DataNotFoundError("User account not found.")
        new_name = name.strip() if name is not None and name.strip() else row["name"]
        new_inst = institution.strip() if institution is not None and institution.strip() else row["institution"]
        # Prevent self-escalation to Administrator via profile update
        new_role = row["role"]
        if role is not None and role.strip() and role.strip().lower() != "administrator":
            new_role = role.strip()
        conn.execute(
            "UPDATE users SET name = ?, institution = ?, role = ? WHERE id = ?",
            (new_name, new_inst, new_role, user_id),
        )
        conn.commit()
        updated = conn.execute("SELECT * FROM users WHERE id = ?", (user_id,)).fetchone()
        return _public(updated)
    finally:
        conn.close()


def request_password_reset(email: str) -> dict:
    clean_email = _norm_email(email)
    conn = _connect()
    try:
        row = conn.execute("SELECT id FROM users WHERE email = ?", (clean_email,)).fetchone()
        if not row:
            return {"message": "If an account matches that email, a reset token has been generated.", "reset_token": None}
        raw_token = generate_reset_token()
        expires = (datetime.now(timezone.utc) + timedelta(minutes=30)).isoformat(timespec="seconds")
        conn.execute(
            "INSERT INTO password_resets (user_id, token_hash, expires_at, created_at) VALUES (?, ?, ?, ?)",
            (int(row["id"]), hash_reset_token(raw_token), expires, _now_iso()),
        )
        conn.commit()
        return {
            "message": "Reset token generated for local academic demo. Use it below to set a new password (expires in 30 min).",
            "reset_token": raw_token,
        }
    finally:
        conn.close()


def reset_password(token: str, new_password: str) -> dict:
    if len(new_password) < 6:
        raise BadRequestError("New password must be at least 6 characters long.")
    t_hash = hash_reset_token(token.strip())
    conn = _connect()
    try:
        row = conn.execute(
            "SELECT * FROM password_resets WHERE token_hash = ? AND used = 0 ORDER BY id DESC LIMIT 1",
            (t_hash,),
        ).fetchone()
        if not row:
            raise BadRequestError("Invalid or already-used reset token.")
        exp = datetime.fromisoformat(row["expires_at"])
        if exp < datetime.now(timezone.utc):
            raise BadRequestError("This reset token has expired. Please request a new one.")
        conn.execute("UPDATE users SET password_hash = ? WHERE id = ?", (hash_password(new_password), row["user_id"]))
        conn.execute("UPDATE password_resets SET used = 1 WHERE id = ?", (row["id"],))
        conn.commit()
        return {"message": "Password updated successfully. You can now sign in with your new password."}
    finally:
        conn.close()
