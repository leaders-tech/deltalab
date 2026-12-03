"""Let a user log in with a Google account: the Google account id ("sub") is kept in users.google_sub.

An account made with Google has an empty password_hash until the user sets a password in the settings.
Edit this file only if this migration has not been used yet.
Create a new migration file instead when you need another schema change.
"""

from yoyo import step

steps = [
    step(
        "ALTER TABLE users ADD COLUMN google_sub TEXT",
        "ALTER TABLE users DROP COLUMN google_sub",
    ),
    step(
        "CREATE UNIQUE INDEX users_google_sub ON users (google_sub)",
        "DROP INDEX users_google_sub",
    ),
]
