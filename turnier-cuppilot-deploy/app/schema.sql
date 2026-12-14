CREATE TABLE IF NOT EXISTS users (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  name VARCHAR(64) NOT NULL,
  login VARCHAR(64) NOT NULL,
  email VARCHAR(254) NOT NULL,
  full_name VARCHAR(120) NOT NULL,
  street VARCHAR(160) NOT NULL,
  postal_code VARCHAR(20) NOT NULL,
  city VARCHAR(100) NOT NULL,
  country VARCHAR(100) NOT NULL,
  locale VARCHAR(10) NOT NULL DEFAULT 'de',
  email_verified TINYINT(1) NOT NULL DEFAULT 0,
  role VARCHAR(16) NOT NULL DEFAULT 'user',
  disabled TINYINT(1) NOT NULL DEFAULT 0,
  pw_hash VARCHAR(255) NOT NULL,
  auth_version INT UNSIGNED NOT NULL DEFAULT 1,
  created_at INT UNSIGNED NOT NULL,
  PRIMARY KEY (id),
  UNIQUE KEY users_login (login),
  UNIQUE KEY users_email (email)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS throttle (
  bucket VARCHAR(64) NOT NULL,
  hits INT UNSIGNED NOT NULL,
  until_at INT UNSIGNED NOT NULL,
  PRIMARY KEY (bucket)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS email_verifications (
  token_hash VARCHAR(64) NOT NULL,
  user_id BIGINT UNSIGNED NOT NULL,
  expires_at INT UNSIGNED NOT NULL,
  created_at INT UNSIGNED NOT NULL,
  PRIMARY KEY (token_hash),
  KEY email_verification_user (user_id),
  CONSTRAINT fk_email_verifications_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS subscription_plans (
  id VARCHAR(32) NOT NULL,
  name VARCHAR(120) NOT NULL,
  price VARCHAR(32) NOT NULL,
  currency VARCHAR(8) NOT NULL,
  interval_unit VARCHAR(8) NOT NULL,
  paypal_plan_id VARCHAR(128) NOT NULL,
  active TINYINT(1) NOT NULL DEFAULT 0,
  created_at INT UNSIGNED NOT NULL,
  PRIMARY KEY (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS user_subscriptions (
  id VARCHAR(32) NOT NULL,
  user_id BIGINT UNSIGNED NOT NULL,
  plan_id VARCHAR(32) NOT NULL,
  provider_id VARCHAR(128) NOT NULL,
  status VARCHAR(32) NOT NULL,
  started_at INT UNSIGNED DEFAULT NULL,
  updated_at INT UNSIGNED NOT NULL,
  PRIMARY KEY (id),
  UNIQUE KEY uq_user_subscriptions_provider (provider_id),
  KEY subscriptions_user (user_id,updated_at),
  CONSTRAINT fk_user_subscriptions_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  CONSTRAINT fk_user_subscriptions_plan FOREIGN KEY (plan_id) REFERENCES subscription_plans(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS donations (
  id VARCHAR(32) NOT NULL,
  user_id BIGINT UNSIGNED DEFAULT NULL,
  provider_id VARCHAR(128) NOT NULL,
  amount VARCHAR(32) NOT NULL,
  currency VARCHAR(8) NOT NULL,
  status VARCHAR(32) NOT NULL,
  created_at INT UNSIGNED NOT NULL,
  completed_at INT UNSIGNED DEFAULT NULL,
  PRIMARY KEY (id),
  UNIQUE KEY uq_donations_provider (provider_id),
  KEY donations_user (user_id,created_at),
  CONSTRAINT fk_donations_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS app_settings (
  `key` VARCHAR(80) NOT NULL,
  `value` LONGTEXT NOT NULL,
  PRIMARY KEY (`key`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS media (
  id VARCHAR(32) NOT NULL,
  owner BIGINT UNSIGNED NOT NULL,
  kind VARCHAR(16) NOT NULL,
  mime VARCHAR(64) NOT NULL,
  bytes LONGBLOB NOT NULL,
  created_at INT UNSIGNED NOT NULL,
  PRIMARY KEY (id),
  KEY media_owner (owner,created_at),
  CONSTRAINT fk_media_owner FOREIGN KEY (owner) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS cups (
  id VARCHAR(32) NOT NULL,
  owner BIGINT UNSIGNED NOT NULL,
  rev INT UNSIGNED NOT NULL DEFAULT 1,
  published TINYINT(1) NOT NULL DEFAULT 0,
  city_key VARCHAR(180) NOT NULL,
  zip VARCHAR(10) NOT NULL,
  name_key VARCHAR(180) NOT NULL,
  sport VARCHAR(80) NOT NULL,
  state VARCHAR(20) NOT NULL,
  starts VARCHAR(32) NOT NULL,
  summary LONGTEXT NOT NULL,
  payload LONGTEXT NOT NULL,
  header_id VARCHAR(32) DEFAULT NULL,
  changed INT UNSIGNED NOT NULL,
  PRIMARY KEY (id),
  KEY cups_directory (published,state,starts),
  KEY cups_by_owner (owner,changed),
  KEY cups_zip (published,zip),
  KEY cups_header (header_id),
  CONSTRAINT fk_cups_owner FOREIGN KEY (owner) REFERENCES users(id) ON DELETE CASCADE,
  CONSTRAINT fk_cups_header FOREIGN KEY (header_id) REFERENCES media(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS sponsors (
  cup_id VARCHAR(32) NOT NULL,
  position INT UNSIGNED NOT NULL,
  name VARCHAR(64) NOT NULL,
  url VARCHAR(500) NOT NULL,
  logo_id VARCHAR(32) DEFAULT NULL,
  PRIMARY KEY (cup_id,position),
  KEY sponsors_logo (logo_id),
  CONSTRAINT fk_sponsors_cup FOREIGN KEY (cup_id) REFERENCES cups(id) ON DELETE CASCADE,
  CONSTRAINT fk_sponsors_logo FOREIGN KEY (logo_id) REFERENCES media(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
