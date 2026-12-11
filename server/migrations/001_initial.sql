CREATE TABLE users (
  id UUID PRIMARY KEY,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE sessions (
  id UUID PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  token_hash TEXT NOT NULL UNIQUE,
  expires_at TIMESTAMPTZ NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX sessions_expiry_idx ON sessions(expires_at);

CREATE TABLE devices (
  id UUID PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  platform TEXT NOT NULL CHECK (platform IN ('Desktop', 'Android', 'iOS')),
  kind TEXT NOT NULL CHECK (kind IN ('desktop', 'phone')),
  public_key TEXT NOT NULL,
  paired_at TIMESTAMPTZ,
  last_seen_at TIMESTAMPTZ,
  revoked_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX devices_user_kind_idx ON devices(user_id, kind, revoked_at);

CREATE TABLE pairing_sessions (
  id UUID PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  host_device_id UUID NOT NULL REFERENCES devices(id) ON DELETE CASCADE,
  code CHAR(6) NOT NULL,
  token_hash TEXT NOT NULL,
  host_public_key TEXT NOT NULL,
  phone_session_id UUID REFERENCES sessions(id) ON DELETE SET NULL,
  phone_device_id UUID,
  phone_name TEXT,
  phone_platform TEXT CHECK (phone_platform IN ('Android', 'iOS')),
  phone_public_key TEXT,
  fingerprint TEXT,
  status TEXT NOT NULL CHECK (status IN ('waiting', 'claimed', 'paired', 'rejected', 'expired')),
  expires_at TIMESTAMPTZ NOT NULL,
  approved_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX pairing_sessions_user_idx ON pairing_sessions(user_id, created_at DESC);
CREATE INDEX pairing_sessions_expiry_idx ON pairing_sessions(status, expires_at);
