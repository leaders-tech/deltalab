"""Create the report_files table: files (screenshots, videos, PDFs, logs) attached to a problem report.

Edit this file only if this migration has not been used yet.
Create a new migration file instead when you need another schema change.
"""

from yoyo import step

steps = [
    step(
        """
        CREATE TABLE report_files (
            id INTEGER PRIMARY KEY,
            report_id INTEGER NOT NULL,
            filename TEXT NOT NULL,
            content_type TEXT NOT NULL,
            size INTEGER NOT NULL,
            data BLOB NOT NULL,
            created_at TEXT NOT NULL,
            FOREIGN KEY (report_id) REFERENCES reports (id) ON DELETE CASCADE
        ) STRICT
        """,
        "DROP TABLE report_files",
    ),
    step(
        "CREATE INDEX report_files_by_report ON report_files (report_id)",
        "DROP INDEX report_files_by_report",
    ),
]
