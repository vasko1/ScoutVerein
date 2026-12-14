CREATE TABLE IF NOT EXISTS users (
  id INTEGER PRIMARY KEY,
  name TEXT NOT NULL,
  login TEXT NOT NULL UNIQUE,
  email TEXT NOT NULL DEFAULT '',
  full_name TEXT NOT NULL DEFAULT '',
  street TEXT NOT NULL DEFAULT '',
  postal_code TEXT NOT NULL DEFAULT '',
  city TEXT NOT NULL DEFAULT '',
  country TEXT NOT NULL DEFAULT '',
  locale TEXT NOT NULL DEFAULT 'de',
  email_verified INTEGER NOT NULL DEFAULT 1 CHECK(email_verified IN (0,1)),
  role TEXT NOT NULL DEFAULT 'user' CHECK(role IN ('user','admin')),
  disabled INTEGER NOT NULL DEFAULT 0 CHECK(disabled IN (0,1)),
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
CREATE TABLE IF NOT EXISTS email_verifications (
  token_hash TEXT PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  expires_at INTEGER NOT NULL,
  created_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS subscription_plans (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  price TEXT NOT NULL,
  currency TEXT NOT NULL,
  interval_unit TEXT NOT NULL CHECK(interval_unit IN ('MONTH','YEAR')),
  paypal_plan_id TEXT NOT NULL,
  active INTEGER NOT NULL DEFAULT 0 CHECK(active IN (0,1)),
  created_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS user_subscriptions (
  id TEXT PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  plan_id TEXT NOT NULL REFERENCES subscription_plans(id),
  provider_id TEXT NOT NULL UNIQUE,
  status TEXT NOT NULL,
  started_at INTEGER,
  updated_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS donations (
  id TEXT PRIMARY KEY,
  user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
  provider_id TEXT NOT NULL UNIQUE,
  amount TEXT NOT NULL,
  currency TEXT NOT NULL,
  status TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  completed_at INTEGER
);
CREATE TABLE IF NOT EXISTS app_settings (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL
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
CREATE INDEX IF NOT EXISTS email_verification_user ON email_verifications(user_id);
CREATE INDEX IF NOT EXISTS subscriptions_user ON user_subscriptions(user_id,updated_at);
CREATE INDEX IF NOT EXISTS donations_user ON donations(user_id,created_at);
CREATE UNIQUE INDEX IF NOT EXISTS users_email ON users(email) WHERE email<>'';
PRAGMA user_version=2;
