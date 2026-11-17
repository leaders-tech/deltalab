"""Create the projects table: one row per lab project of a user.

Edit this file only if this migration has not been used yet.
Create a new migration file instead when you need another schema change.
"""

from yoyo import step

steps = [
    step(
        """
        CREATE TABLE projects (
            id INTEGER PRIMARY KEY,
            user_id INTEGER NOT NULL,
            title TEXT NOT NULL,
            template TEXT NOT NULL,
            state TEXT NOT NULL CHECK (json_valid(state)),
            created_at TEXT NOT NULL,
            updated_at TEXT NOT NULL,
            FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE
        ) STRICT
        """,
        "DROP TABLE projects",
    ),
    step(
        "CREATE INDEX projects_by_user ON projects (user_id, updated_at)",
        "DROP INDEX projects_by_user",
    ),
]
