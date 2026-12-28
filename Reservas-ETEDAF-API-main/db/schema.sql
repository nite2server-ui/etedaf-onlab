-- Schema completo do banco Turso (LibSQL / SQLite) - Reservas ETEDAF (On Lab)

CREATE TABLE IF NOT EXISTS users (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  email TEXT NOT NULL UNIQUE,
  password TEXT NOT NULL,
  role TEXT NOT NULL DEFAULT 'teacher',
  approved INTEGER NOT NULL DEFAULT 0,
  is_owner INTEGER NOT NULL DEFAULT 0,
  active INTEGER NOT NULL DEFAULT 1
);

CREATE TABLE IF NOT EXISTS refresh_tokens (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL,
  token TEXT NOT NULL,
  expires_at TEXT NOT NULL,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS classes (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  active INTEGER NOT NULL DEFAULT 1,
  description TEXT
);

CREATE TABLE IF NOT EXISTS class_reservations (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  classId INTEGER NOT NULL,
  date TEXT NOT NULL,
  time TEXT NOT NULL,
  teacherId INTEGER NOT NULL,
  subject TEXT NOT NULL,
  classYear TEXT NOT NULL,
  objective TEXT NOT NULL,
  createdAt TEXT,
  updated_at TEXT,
  updated_by INTEGER,
  FOREIGN KEY (classId) REFERENCES classes(id),
  FOREIGN KEY (teacherId) REFERENCES users(id)
);

CREATE TABLE IF NOT EXISTS reservation_slots (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  reservation_id INTEGER NOT NULL,
  class_id INTEGER NOT NULL,
  date TEXT NOT NULL,
  slot TEXT NOT NULL,
  UNIQUE(class_id, date, slot),
  FOREIGN KEY (reservation_id) REFERENCES class_reservations(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS reservation_cancellations (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  reservation_id INTEGER NOT NULL,
  class_id INTEGER NOT NULL,
  date TEXT NOT NULL,
  time TEXT NOT NULL,
  teacher_id INTEGER NOT NULL,
  cancelled_by INTEGER NOT NULL,
  cancelled_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_reservations_class_date ON class_reservations(classId, date);
CREATE INDEX IF NOT EXISTS idx_reservations_teacher ON class_reservations(teacherId);
CREATE INDEX IF NOT EXISTS idx_refresh_tokens_token ON refresh_tokens(token);
CREATE INDEX IF NOT EXISTS idx_refresh_tokens_expires ON refresh_tokens(expires_at);
CREATE UNIQUE INDEX IF NOT EXISTS idx_users_email ON users(email);
CREATE INDEX IF NOT EXISTS idx_reservation_slots_res ON reservation_slots(reservation_id);

CREATE TABLE IF NOT EXISTS equipments (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  code TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  type TEXT NOT NULL CHECK (type IN ('projector', 'speaker')),
  active INTEGER NOT NULL DEFAULT 1,
  description TEXT
);

CREATE TABLE IF NOT EXISTS equipment_reservations (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  date TEXT NOT NULL,
  time TEXT NOT NULL,
  teacher_id INTEGER NOT NULL,
  projector_id INTEGER,
  speaker_id INTEGER,
  created_at TEXT,
  updated_at TEXT,
  updated_by INTEGER,
  CHECK (projector_id IS NOT NULL OR speaker_id IS NOT NULL),
  FOREIGN KEY (teacher_id) REFERENCES users(id),
  FOREIGN KEY (projector_id) REFERENCES equipments(id),
  FOREIGN KEY (speaker_id) REFERENCES equipments(id)
);

CREATE TABLE IF NOT EXISTS equipment_reservation_slots (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  reservation_id INTEGER NOT NULL,
  equipment_id INTEGER NOT NULL,
  date TEXT NOT NULL,
  slot TEXT NOT NULL,
  UNIQUE(equipment_id, date, slot),
  FOREIGN KEY (reservation_id) REFERENCES equipment_reservations(id) ON DELETE CASCADE,
  FOREIGN KEY (equipment_id) REFERENCES equipments(id)
);

CREATE TABLE IF NOT EXISTS equipment_reservation_cancellations (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  reservation_id INTEGER NOT NULL,
  date TEXT NOT NULL,
  time TEXT NOT NULL,
  projector_id INTEGER,
  speaker_id INTEGER,
  teacher_id INTEGER NOT NULL,
  cancelled_by INTEGER NOT NULL,
  cancelled_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_equipments_type_active ON equipments(type, active);
CREATE INDEX IF NOT EXISTS idx_eq_reservations_date ON equipment_reservations(date);
CREATE INDEX IF NOT EXISTS idx_eq_reservations_teacher ON equipment_reservations(teacher_id);
CREATE INDEX IF NOT EXISTS idx_eq_reservation_slots_res ON equipment_reservation_slots(reservation_id);
CREATE INDEX IF NOT EXISTS idx_eq_reservation_slots_eq_date ON equipment_reservation_slots(equipment_id, date);
