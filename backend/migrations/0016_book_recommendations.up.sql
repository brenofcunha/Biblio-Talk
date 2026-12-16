CREATE TABLE IF NOT EXISTS book_recommendations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  sender_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  recipient_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  book_id UUID NOT NULL REFERENCES books(id) ON DELETE CASCADE,
  message TEXT,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'accepted', 'dismissed')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT no_self_recommendation CHECK (sender_id <> recipient_id)
);

CREATE INDEX IF NOT EXISTS idx_recommendations_recipient
  ON book_recommendations (recipient_id, status, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_recommendations_sender
  ON book_recommendations (sender_id, created_at DESC);
