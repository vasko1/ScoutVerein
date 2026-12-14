CREATE TABLE IF NOT EXISTS users (
  id INTEGER PRIMARY KEY,
  name TEXT NOT NULL,
  login TEXT NOT NULL UNIQUE,
  pw_hash TEXT NOT NULL,
  factor TEXT NOT NULL,
  last_step INTEGER NOT NULL,
  auth_version INTEGER NOT NULL DEFAULT 1,
  created_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS recovery (
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  digest TEXT NOT NULL,
  PRIMARY KEY (user_id,digest)
);
CREATE TABLE IF NOT EXISTS throttle (
  bucket TEXT PRIMARY KEY,
  hits INTEGER NOT NULL,
  until_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS media (
  id TEXT PRIMARY KEY,
  owner INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  kind TEXT NOT NULL CHECK(kind IN ('header','logo')),
  mime TEXT NOT NULL,
  bytes BLOB NOT NULL,
  created_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS cups (
  id TEXT PRIMARY KEY,
  owner INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  rev INTEGER NOT NULL DEFAULT 1,
  published INTEGER NOT NULL CHECK(published IN (0,1)),
  city_key TEXT NOT NULL,
  zip TEXT NOT NULL,
  name_key TEXT NOT NULL,
  sport TEXT NOT NULL,
  state TEXT NOT NULL,
  starts TEXT NOT NULL,
  summary TEXT NOT NULL,
  payload TEXT NOT NULL,
  header_id TEXT REFERENCES media(id),
  changed INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS sponsors (
  cup_id TEXT NOT NULL REFERENCES cups(id) ON DELETE CASCADE,
  position INTEGER NOT NULL,
  name TEXT NOT NULL,
  url TEXT NOT NULL,
  logo_id TEXT REFERENCES media(id),
  PRIMARY KEY (cup_id,position)
);
CREATE INDEX IF NOT EXISTS cups_directory ON cups(published,state,starts);
CREATE INDEX IF NOT EXISTS cups_by_owner ON cups(owner,changed);
CREATE INDEX IF NOT EXISTS cups_zip ON cups(published,zip);
CREATE INDEX IF NOT EXISTS media_owner ON media(owner,created_at);
CREATE INDEX IF NOT EXISTS cups_header ON cups(header_id);
CREATE INDEX IF NOT EXISTS sponsors_logo ON sponsors(logo_id);
PRAGMA user_version=1;
