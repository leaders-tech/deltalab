"""Create the reports table: one row per problem report sent from the site.

Edit this file only if this migration has not been used yet.
Create a new migration file instead when you need another schema change.
"""

from yoyo import step

steps = [
    step(
        """
        CREATE TABLE reports (
            id INTEGER PRIMARY KEY,
            user_id INTEGER,
            username TEXT,
            message TEXT NOT NULL,
            contact TEXT NOT NULL DEFAULT '',
            page TEXT NOT NULL DEFAULT '',
            user_agent TEXT NOT NULL DEFAULT '',
            status TEXT NOT NULL DEFAULT 'new' CHECK (status IN ('new', 'done')),
            created_at TEXT NOT NULL,
            FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE SET NULL
        ) STRICT
        """,
        "DROP TABLE reports",
    ),
    step(
        "CREATE INDEX reports_by_status ON reports (status, id)",
        "DROP INDEX reports_by_status",
    ),
]
