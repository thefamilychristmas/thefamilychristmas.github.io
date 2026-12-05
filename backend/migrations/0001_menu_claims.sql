CREATE TABLE menu_claims (
  dish_id TEXT PRIMARY KEY,
  person TEXT NOT NULL,
  receipt_hash TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
