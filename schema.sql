--(type these two one by one withouw any comments.)
-- Home Page Profile, Avatar & Bento Card Texts
CREATE TABLE IF NOT EXISTS profile (
  id INTEGER PRIMARY KEY,
  avatar_url TEXT,
  perspectives TEXT,
  cv_url TEXT,
  badge TEXT,
  name TEXT,
  bio TEXT,
  location TEXT,
  stat1_val TEXT,
  stat1_lbl TEXT,
  stat2_val TEXT,
  stat2_lbl TEXT,
  stat3_val TEXT,
  stat3_lbl TEXT,
  academics_desc TEXT,
  sports_desc TEXT,
  creative_desc TEXT,
  email TEXT,
  github TEXT,
  linkedin TEXT
);

-- Dynamic Entries (Projects, Certificates, Sports, Creative, Blog)
CREATE TABLE IF NOT EXISTS items (
  id TEXT PRIMARY KEY,
  category TEXT NOT NULL,
  title TEXT NOT NULL,
  summary TEXT NOT NULL,
  content TEXT NOT NULL,
  image_url TEXT,
  link TEXT,
  date TEXT,
  created_at INTEGER NOT NULL
);

ALTER TABLE items ADD COLUMN link_label TEXT;
ALTER TABLE items ADD COLUMN links_json TEXT;
ALTER TABLE items ADD COLUMN cover_position TEXT DEFAULT 'center center';
ALTER TABLE items ADD COLUMN is_hidden INTEGER DEFAULT 0;