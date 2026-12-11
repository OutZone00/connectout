ALTER TABLE pairing_sessions
  ADD COLUMN host_session_id UUID REFERENCES sessions(id) ON DELETE SET NULL;
