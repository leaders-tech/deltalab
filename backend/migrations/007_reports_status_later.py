"""Let a report have the status 'later': a report to do later, which is never copied to Claude.

SQLite cannot change a CHECK constraint, so the reports table is rebuilt: new table, copy the rows, drop the old one,
rename. The migration connection has foreign keys OFF (yoyo's default), so dropping the old table does not delete
the rows of report_files that point to it. Their report_id values stay the same because the ids are copied.
Edit this file only if this migration has not been used yet.
Create a new migration file instead when you need another schema change.
"""

from yoyo import step

steps = [
    step(
        """
        CREATE TABLE reports_new (
            id INTEGER PRIMARY KEY,
            user_id INTEGER,
            username TEXT,
            message TEXT NOT NULL,
            contact TEXT NOT NULL DEFAULT '',
            page TEXT NOT NULL DEFAULT '',
            user_agent TEXT NOT NULL DEFAULT '',
            status TEXT NOT NULL DEFAULT 'new' CHECK (status IN ('new', 'later', 'done')),
            created_at TEXT NOT NULL,
            FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE SET NULL
        ) STRICT
        """,
        "DROP TABLE IF EXISTS reports_new",
    ),
    step(
        """
        INSERT INTO reports_new (id, user_id, username, message, contact, page, user_agent, status, created_at)
        SELECT id, user_id, username, message, contact, page, user_agent, status, created_at FROM reports
        """,
    ),
    step("DROP TABLE reports"),
    step("ALTER TABLE reports_new RENAME TO reports"),
    step(
        "CREATE INDEX reports_by_status ON reports (status, id)",
        "DROP INDEX reports_by_status",
    ),
]
