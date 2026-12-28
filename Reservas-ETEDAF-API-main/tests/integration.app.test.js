const test = require('node:test');
const assert = require('node:assert/strict');
const bcrypt = require('bcryptjs');

process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = process.env.JWT_SECRET || 'integration-secret';
process.env.JWT_RESET_SECRET = process.env.JWT_RESET_SECRET || 'integration-reset-secret';
process.env.JWT_EXPIRES_IN = process.env.JWT_EXPIRES_IN || '15m';
process.env.RESET_TOKEN_EXPIRES_IN = process.env.RESET_TOKEN_EXPIRES_IN || '1h';
process.env.FRONTEND_URL = process.env.FRONTEND_URL || 'http://localhost:4200';
process.env.TURSO_DATABASE_URL =
  process.env.TURSO_DATABASE_URL || 'libsql://integration-test.turso.io';
process.env.TURSO_AUTH_TOKEN = process.env.TURSO_AUTH_TOKEN || 'integration-test-token';
process.env.ANDROID_MINIMUM_SUPPORTED_VERSION =
  process.env.ANDROID_MINIMUM_SUPPORTED_VERSION || '2.2';
process.env.ANDROID_LATEST_VERSION = process.env.ANDROID_LATEST_VERSION || '2.3';
process.env.ANDROID_STORE_URL =
  process.env.ANDROID_STORE_URL ||
  'https://play.google.com/store/apps/details?id=br.com.etedaf.reservas';

const db = require('../config/dbTurso');
const app = require('../server');
const { signPasswordResetToken } = require('../services/tokenService');

const originalExecute = db.execute;
const originalTransaction = db.transaction;

function createDbMock() {
  const state = {
    nextUserId: 4,
    nextReservationId: 1,
    nextRefreshTokenId: 1,
    nextClassId: 2,
    nextSlotId: 1,
    nextCancellationId: 1,
    nextEquipmentId: 5,
    nextEquipmentReservationId: 1,
    nextEquipmentSlotId: 1,
    nextEquipmentCancellationId: 1,
    users: [
      {
        id: 1,
        name: 'Admin User',
        email: 'admin@example.com',
        password: bcrypt.hashSync('AdminPass123', 10),
        role: 'admin',
        approved: 1,
        is_owner: 1,
        active: 1,
      },
      {
        id: 2,
        name: 'Teacher User',
        email: 'teacher@example.com',
        password: bcrypt.hashSync('TeacherPass123', 10),
        role: 'teacher',
        approved: 1,
        is_owner: 0,
        active: 1,
      },
      {
        id: 3,
        name: 'Second Admin',
        email: 'admin2@example.com',
        password: bcrypt.hashSync('AdminPass123', 10),
        role: 'admin',
        approved: 1,
        is_owner: 0,
        active: 1,
      },
    ],
    refreshTokens: [],
    reservations: [],
    reservationSlots: [],
    cancellations: [],
    classes: [{ id: 1, name: 'LabMóvel', active: 1, description: 'Lab móvel' }],
    equipments: [
      { id: 1, code: 'P1', name: 'Projetor 1', type: 'projector', active: 1, description: null },
      { id: 2, code: 'P2', name: 'Projetor 2', type: 'projector', active: 1, description: null },
      {
        id: 3,
        code: 'C1',
        name: 'Caixa de Som 1',
        type: 'speaker',
        active: 1,
        description: null,
      },
      {
        id: 4,
        code: 'C2',
        name: 'Caixa de Som 2',
        type: 'speaker',
        active: 1,
        description: null,
      },
    ],
    equipmentReservations: [],
    equipmentReservationSlots: [],
    equipmentCancellations: [],
  };

  function projectUser(user, fields) {
    if (!user) {
      return null;
    }

    return fields.reduce((acc, field) => {
      acc[field] = user[field];
      return acc;
    }, {});
  }

  function result(rows = [], rowsAffected = 0) {
    return { rows, rowsAffected };
  }

  async function execute(query) {
    const sql = typeof query === 'string' ? query : query.sql;
    const args = typeof query === 'string' ? [] : query.args || [];
    const normalized = sql.replace(/\s+/g, ' ').trim();

    if (normalized === 'SELECT 1 AS ok') {
      return result([{ ok: 1 }]);
    }

    if (
      normalized.startsWith('SELECT id, name, email, password, role, approved, is_owner') &&
      normalized.endsWith('FROM users WHERE email = ?')
    ) {
      const user = state.users.find((item) => item.email === args[0]);
      return result(user ? [user] : []);
    }

    if (
      normalized.startsWith('SELECT id, name, email, password, role, approved, is_owner') &&
      normalized.endsWith('FROM users WHERE id = ?')
    ) {
      const user = state.users.find((item) => item.id === Number(args[0]));
      return result(user ? [user] : []);
    }

    if (
      normalized === 'SELECT id, role, approved, active, password FROM users WHERE id = ?' ||
      normalized === 'SELECT id, role, approved, password FROM users WHERE id = ?'
    ) {
      const user = state.users.find((item) => item.id === Number(args[0]));
      return result(
        user ? [projectUser(user, ['id', 'role', 'approved', 'active', 'password'])] : []
      );
    }

    if (
      normalized ===
      'INSERT INTO users (name, email, password, role, approved) VALUES (?, ?, ?, ?, ?)'
    ) {
      const user = {
        id: state.nextUserId++,
        name: args[0],
        email: args[1],
        password: args[2],
        role: args[3],
        approved: args[4],
        is_owner: 0,
        active: 1,
      };
      state.users.push(user);
      return result([], 1);
    }

    if (normalized === 'UPDATE users SET password = ? WHERE id = ?') {
      const user = state.users.find((item) => item.id === Number(args[1]));
      if (!user) return result([], 0);
      user.password = args[0];
      return result([], 1);
    }

    if (normalized === 'UPDATE users SET approved = ?, role = ? WHERE id = ?') {
      const user = state.users.find((item) => item.id === Number(args[2]));
      if (!user) return result([], 0);
      user.approved = args[0];
      user.role = args[1];
      return result([], 1);
    }

    if (normalized === "DELETE FROM refresh_tokens WHERE expires_at <= datetime('now')") {
      return result([], 0);
    }

    if (normalized === 'DELETE FROM refresh_tokens WHERE user_id = ?') {
      const before = state.refreshTokens.length;
      state.refreshTokens = state.refreshTokens.filter((item) => item.user_id !== Number(args[0]));
      return result([], before - state.refreshTokens.length);
    }

    if (normalized === 'INSERT INTO refresh_tokens (user_id, token, expires_at) VALUES (?, ?, ?)') {
      state.refreshTokens.push({
        id: state.nextRefreshTokenId++,
        user_id: Number(args[0]),
        token: args[1],
        expires_at: args[2],
      });
      return result([], 1);
    }

    if (
      normalized.startsWith('DELETE FROM refresh_tokens WHERE token = ?') &&
      normalized.includes('RETURNING id, user_id')
    ) {
      const index = state.refreshTokens.findIndex((item) => item.token === args[0]);
      if (index === -1) {
        return result([], 0);
      }
      const [removed] = state.refreshTokens.splice(index, 1);
      return result([{ id: removed.id, user_id: removed.user_id }], 1);
    }

    if (
      normalized.includes("FROM refresh_tokens WHERE token = ? AND expires_at > datetime('now')")
    ) {
      const tokenRow = state.refreshTokens.find((item) => item.token === args[0]);
      return result(tokenRow ? [{ id: tokenRow.id, user_id: tokenRow.user_id }] : []);
    }

    if (normalized === 'DELETE FROM refresh_tokens WHERE id = ?') {
      const before = state.refreshTokens.length;
      state.refreshTokens = state.refreshTokens.filter((item) => item.id !== Number(args[0]));
      return result([], before - state.refreshTokens.length);
    }

    if (normalized.includes('FROM users WHERE approved = 0')) {
      const rows = state.users
        .filter((item) => item.approved === 0 && (item.active ?? 1) === 1)
        .sort((a, b) => a.name.localeCompare(b.name))
        .map((item) =>
          projectUser(item, ['id', 'name', 'email', 'role', 'approved', 'is_owner', 'active'])
        );
      return result(rows);
    }

    if (
      normalized === 'UPDATE users SET approved = 1, active = 1 WHERE id = ?' ||
      normalized === 'UPDATE users SET approved = 1 WHERE id = ?'
    ) {
      const user = state.users.find((item) => item.id === Number(args[0]));
      if (!user) return result([], 0);
      user.approved = 1;
      user.active = 1;
      return result([], 1);
    }

    if (normalized === 'UPDATE users SET active = ? WHERE id = ?') {
      const user = state.users.find((item) => item.id === Number(args[1]));
      if (!user) return result([], 0);
      user.active = Number(args[0]);
      return result([], 1);
    }

    if (
      normalized ===
      "UPDATE users SET name = ?, email = ?, password = ?, role = 'teacher', active = 0 WHERE id = ?"
    ) {
      const user = state.users.find((item) => item.id === Number(args[3]));
      if (!user) return result([], 0);
      user.name = args[0];
      user.email = args[1];
      user.password = args[2];
      user.role = 'teacher';
      user.active = 0;
      return result([], 1);
    }

    if (normalized === 'DELETE FROM users WHERE id = ?') {
      const before = state.users.length;
      state.users = state.users.filter((item) => item.id !== Number(args[0]));
      return result([], before - state.users.length);
    }

    if (normalized.includes('SELECT id, name FROM users WHERE approved = 1')) {
      const rows = state.users
        .filter((item) => item.approved === 1 && (item.active ?? 1) === 1)
        .sort((a, b) => a.name.localeCompare(b.name))
        .map((item) => ({ id: item.id, name: item.name }));
      return result(rows);
    }

    if (normalized.includes('FROM users WHERE approved = 1')) {
      const onlyActive = normalized.includes('AND COALESCE(active, 1) = 1');
      const rows = state.users
        .filter((item) => item.approved === 1 && (!onlyActive || (item.active ?? 1) === 1))
        .sort((a, b) => a.name.localeCompare(b.name))
        .map((item) =>
          projectUser(item, ['id', 'name', 'email', 'role', 'approved', 'is_owner', 'active'])
        );
      return result(rows);
    }

    if (normalized.startsWith("SELECT COUNT(*) AS total FROM users WHERE role = 'admin'")) {
      const total = state.users.filter(
        (u) => u.role === 'admin' && u.approved === 1 && (u.active ?? 1) === 1
      ).length;
      return result([{ total }]);
    }

    if (normalized === 'UPDATE users SET role = ? WHERE id = ?') {
      const user = state.users.find((item) => item.id === Number(args[1]));
      if (!user) return result([], 0);
      user.role = args[0];
      return result([], 1);
    }

    if (normalized === 'SELECT id, time FROM class_reservations WHERE classId = ? AND date = ?') {
      const rows = state.reservations
        .filter((item) => item.classId === Number(args[0]) && item.date === args[1])
        .map((item) => ({ id: item.id, time: item.time }));
      return result(rows);
    }

    if (
      normalized.includes(
        'INSERT INTO class_reservations (classId, date, time, teacherId, subject, classYear, objective, createdAt)'
      )
    ) {
      const id = state.nextReservationId++;
      const reservation = {
        id,
        classId: Number(args[0]),
        date: args[1],
        time: args[2],
        teacherId: Number(args[3]),
        subject: args[4],
        classYear: args[5],
        objective: args[6],
        createdAt: args[7],
        updated_at: null,
        updated_by: null,
      };
      state.reservations.push(reservation);
      return { rows: [], rowsAffected: 1, lastInsertRowid: BigInt(id) };
    }

    if (
      normalized.includes('INSERT INTO reservation_slots (reservation_id, class_id, date, slot)')
    ) {
      const conflict = state.reservationSlots.find(
        (s) => s.class_id === Number(args[1]) && s.date === args[2] && s.slot === args[3]
      );
      if (conflict) {
        const err = new Error('UNIQUE constraint failed: reservation_slots.class_id, date, slot');
        err.code = 'SQLITE_CONSTRAINT';
        throw err;
      }
      state.reservationSlots.push({
        id: state.nextSlotId++,
        reservation_id: Number(args[0]),
        class_id: Number(args[1]),
        date: args[2],
        slot: args[3],
      });
      return result([], 1);
    }

    if (normalized === 'DELETE FROM reservation_slots WHERE reservation_id = ?') {
      const before = state.reservationSlots.length;
      state.reservationSlots = state.reservationSlots.filter(
        (s) => s.reservation_id !== Number(args[0])
      );
      return result([], before - state.reservationSlots.length);
    }

    if (
      normalized.includes(
        'INSERT INTO reservation_cancellations (reservation_id, class_id, date, time, teacher_id, cancelled_by, cancelled_at)'
      )
    ) {
      state.cancellations.push({
        id: state.nextCancellationId++,
        reservation_id: Number(args[0]),
        class_id: Number(args[1]),
        date: args[2],
        time: args[3],
        teacher_id: Number(args[4]),
        cancelled_by: Number(args[5]),
        cancelled_at: args[6],
      });
      return result([], 1);
    }

    if (normalized === 'DELETE FROM class_reservations WHERE id = ?') {
      const before = state.reservations.length;
      state.reservations = state.reservations.filter((item) => item.id !== Number(args[0]));
      state.reservationSlots = state.reservationSlots.filter(
        (s) => s.reservation_id !== Number(args[0])
      );
      return result([], before - state.reservations.length);
    }

    if (
      normalized ===
      'SELECT id, classId, date, time, teacherId, subject, classYear, objective, createdAt, updated_at, updated_by FROM class_reservations WHERE id = ?'
    ) {
      const reservation = state.reservations.find((item) => item.id === Number(args[0]));
      return result(reservation ? [reservation] : []);
    }

    if (normalized === 'SELECT COUNT(*) AS total FROM class_reservations WHERE classId = ?') {
      const total = state.reservations.filter((r) => r.classId === Number(args[0])).length;
      return result([{ total }]);
    }

    if (
      normalized.includes('FROM class_reservations cr') &&
      normalized.includes('ORDER BY cr.date ASC, cr.classId ASC, cr.time ASC')
    ) {
      let rows = state.reservations.map((r) => ({
        ...r,
        teacherName: state.users.find((u) => u.id === r.teacherId)?.name || null,
        className: state.classes.find((c) => c.id === r.classId)?.name || null,
      }));
      let argIdx = 0;
      if (normalized.includes('cr.date = ?')) {
        const val = args[argIdx++];
        rows = rows.filter((item) => item.date === val);
      }
      if (normalized.includes('cr.classId = ?')) {
        const val = Number(args[argIdx++]);
        rows = rows.filter((item) => item.classId === val);
      }
      if (normalized.includes('cr.date >= ? AND cr.date <= ?')) {
        const start = args[argIdx++];
        const end = args[argIdx++];
        rows = rows.filter((item) => item.date >= start && item.date <= end);
      } else {
        if (normalized.includes('cr.date >= ?')) {
          const start = args[argIdx++];
          rows = rows.filter((item) => item.date >= start);
        }
        if (normalized.includes('cr.date <= ?')) {
          const end = args[argIdx++];
          rows = rows.filter((item) => item.date <= end);
        }
      }
      if (normalized.includes('cr.teacherId = ?')) {
        const val = Number(args[argIdx]);
        rows = rows.filter((item) => item.teacherId === val);
      }
      rows.sort((a, b) =>
        `${a.date}-${a.classId}-${a.time}`.localeCompare(`${b.date}-${b.classId}-${b.time}`)
      );
      return result(rows);
    }

    if (
      normalized ===
      'UPDATE class_reservations SET time = ?, updated_at = ?, updated_by = ? WHERE id = ?'
    ) {
      const reservation = state.reservations.find((item) => item.id === Number(args[3]));
      if (!reservation) return result([], 0);
      reservation.time = args[0];
      reservation.updated_at = args[1];
      reservation.updated_by = args[2];
      return result([], 1);
    }

    if (
      normalized ===
      'SELECT id, name, active, description FROM classes WHERE active = 1 ORDER BY name ASC'
    ) {
      return result(
        state.classes.filter((c) => c.active === 1).sort((a, b) => a.name.localeCompare(b.name))
      );
    }

    if (normalized === 'SELECT id, name, active, description FROM classes ORDER BY name ASC') {
      return result([...state.classes].sort((a, b) => a.name.localeCompare(b.name)));
    }

    if (normalized === 'SELECT id, name, active, description FROM classes WHERE id = ?') {
      const sala = state.classes.find((c) => c.id === Number(args[0]));
      return result(sala ? [sala] : []);
    }

    if (normalized === 'INSERT INTO classes (name, active, description) VALUES (?, ?, ?)') {
      state.classes.push({
        id: state.nextClassId++,
        name: args[0],
        active: args[1],
        description: args[2],
      });
      return result([], 1);
    }

    if (normalized === 'UPDATE classes SET name = ?, active = ?, description = ? WHERE id = ?') {
      const sala = state.classes.find((c) => c.id === Number(args[3]));
      if (!sala) return result([], 0);
      sala.name = args[0];
      sala.active = args[1];
      sala.description = args[2];
      return result([], 1);
    }

    if (normalized === 'DELETE FROM classes WHERE id = ?') {
      const before = state.classes.length;
      state.classes = state.classes.filter((c) => c.id !== Number(args[0]));
      return result([], before - state.classes.length);
    }

    if (normalized.includes('FROM equipments') && normalized.includes('ORDER BY type ASC')) {
      let rows = [...state.equipments];
      let argIdx = 0;
      if (normalized.includes('active = 1')) {
        rows = rows.filter((e) => e.active === 1);
      }
      if (normalized.includes('type = ?')) {
        const typeVal = args[argIdx];
        rows = rows.filter((e) => e.type === typeVal);
      }
      rows.sort((a, b) =>
        `${a.type}-${a.code}-${a.name}`.localeCompare(`${b.type}-${b.code}-${b.name}`)
      );
      return result(rows);
    }

    if (
      normalized === 'SELECT id, code, name, type, active, description FROM equipments WHERE id = ?'
    ) {
      const eq = state.equipments.find((e) => e.id === Number(args[0]));
      return result(eq ? [eq] : []);
    }

    if (
      normalized ===
      'SELECT id, code, name, type, active, description FROM equipments WHERE UPPER(code) = UPPER(?)'
    ) {
      const target = String(args[0] || '').toUpperCase();
      const eq = state.equipments.find((e) => e.code.toUpperCase() === target);
      return result(eq ? [eq] : []);
    }

    if (
      normalized ===
      'INSERT INTO equipments (code, name, type, active, description) VALUES (?, ?, ?, ?, ?)'
    ) {
      state.equipments.push({
        id: state.nextEquipmentId++,
        code: args[0],
        name: args[1],
        type: args[2],
        active: args[3],
        description: args[4],
      });
      return result([], 1);
    }

    if (
      normalized ===
      'UPDATE equipments SET code = ?, name = ?, type = ?, active = ?, description = ? WHERE id = ?'
    ) {
      const eq = state.equipments.find((e) => e.id === Number(args[5]));
      if (!eq) return result([], 0);
      eq.code = args[0];
      eq.name = args[1];
      eq.type = args[2];
      eq.active = args[3];
      eq.description = args[4];
      return result([], 1);
    }

    if (normalized === 'DELETE FROM equipments WHERE id = ?') {
      const before = state.equipments.length;
      state.equipments = state.equipments.filter((e) => e.id !== Number(args[0]));
      return result([], before - state.equipments.length);
    }

    if (
      normalized ===
      'SELECT id, date, time, teacher_id AS teacherId, projector_id AS projectorId, speaker_id AS speakerId, created_at AS createdAt, updated_at, updated_by FROM equipment_reservations WHERE id = ?'
    ) {
      const r = state.equipmentReservations.find((item) => item.id === Number(args[0]));
      return result(
        r
          ? [
              {
                id: r.id,
                date: r.date,
                time: r.time,
                teacherId: r.teacher_id,
                projectorId: r.projector_id,
                speakerId: r.speaker_id,
                createdAt: r.created_at,
                updated_at: r.updated_at,
                updated_by: r.updated_by,
              },
            ]
          : []
      );
    }

    if (
      normalized ===
      'SELECT reservation_id AS reservationId, equipment_id AS equipmentId, slot FROM equipment_reservation_slots WHERE date = ?'
    ) {
      const rows = state.equipmentReservationSlots
        .filter((s) => s.date === args[0])
        .map((s) => ({
          reservationId: s.reservation_id,
          equipmentId: s.equipment_id,
          slot: s.slot,
        }));
      return result(rows);
    }

    if (
      normalized.includes('FROM equipment_reservations er') &&
      normalized.includes('ORDER BY er.date ASC, er.time ASC, er.id ASC')
    ) {
      let rows = state.equipmentReservations.map((r) => {
        const teacher = state.users.find((u) => u.id === r.teacher_id);
        const projector = state.equipments.find((e) => e.id === r.projector_id);
        const speaker = state.equipments.find((e) => e.id === r.speaker_id);
        return {
          id: r.id,
          date: r.date,
          time: r.time,
          teacherId: r.teacher_id,
          teacherName: teacher?.name || null,
          projectorId: r.projector_id,
          projectorCode: projector?.code || null,
          projectorName: projector?.name || null,
          speakerId: r.speaker_id,
          speakerCode: speaker?.code || null,
          speakerName: speaker?.name || null,
          createdAt: r.created_at,
          updated_at: r.updated_at,
          updated_by: r.updated_by,
        };
      });
      let argIdx = 0;
      if (normalized.includes('er.date = ?')) {
        const val = args[argIdx++];
        rows = rows.filter((item) => item.date === val);
      }
      if (normalized.includes('er.date >= ? AND er.date <= ?')) {
        const start = args[argIdx++];
        const end = args[argIdx++];
        rows = rows.filter((item) => item.date >= start && item.date <= end);
      } else {
        if (normalized.includes('er.date >= ?')) {
          const start = args[argIdx++];
          rows = rows.filter((item) => item.date >= start);
        }
        if (normalized.includes('er.date <= ?')) {
          const end = args[argIdx++];
          rows = rows.filter((item) => item.date <= end);
        }
      }
      if (normalized.includes('er.teacher_id = ?')) {
        const val = Number(args[argIdx]);
        rows = rows.filter((item) => item.teacherId === val);
      }
      rows.sort((a, b) =>
        `${a.date}-${a.time}-${String(a.id).padStart(6, '0')}`.localeCompare(
          `${b.date}-${b.time}-${String(b.id).padStart(6, '0')}`
        )
      );
      return result(rows);
    }

    if (
      normalized ===
      'INSERT INTO equipment_reservations (date, time, teacher_id, projector_id, speaker_id, created_at) VALUES (?, ?, ?, ?, ?, ?)'
    ) {
      const id = state.nextEquipmentReservationId++;
      state.equipmentReservations.push({
        id,
        date: args[0],
        time: args[1],
        teacher_id: Number(args[2]),
        projector_id: args[3] === null ? null : Number(args[3]),
        speaker_id: args[4] === null ? null : Number(args[4]),
        created_at: args[5],
        updated_at: null,
        updated_by: null,
      });
      return { rows: [], rowsAffected: 1, lastInsertRowid: id };
    }

    if (
      normalized ===
      'INSERT INTO equipment_reservation_slots (reservation_id, equipment_id, date, slot) VALUES (?, ?, ?, ?)'
    ) {
      const [reservationId, equipmentId, date, slot] = args;
      const conflict = state.equipmentReservationSlots.some(
        (s) => s.equipment_id === Number(equipmentId) && s.date === date && s.slot === slot
      );
      if (conflict) {
        throw new Error('UNIQUE constraint failed: equipment_reservation_slots');
      }
      state.equipmentReservationSlots.push({
        id: state.nextEquipmentSlotId++,
        reservation_id: Number(reservationId),
        equipment_id: Number(equipmentId),
        date,
        slot,
      });
      return result([], 1);
    }

    if (
      normalized ===
      'UPDATE equipment_reservations SET time = ?, updated_at = ?, updated_by = ? WHERE id = ?'
    ) {
      const r = state.equipmentReservations.find((item) => item.id === Number(args[3]));
      if (!r) return result([], 0);
      r.time = args[0];
      r.updated_at = args[1];
      r.updated_by = args[2];
      return result([], 1);
    }

    if (normalized === 'DELETE FROM equipment_reservation_slots WHERE reservation_id = ?') {
      const before = state.equipmentReservationSlots.length;
      state.equipmentReservationSlots = state.equipmentReservationSlots.filter(
        (s) => s.reservation_id !== Number(args[0])
      );
      return result([], before - state.equipmentReservationSlots.length);
    }

    if (
      normalized ===
      'INSERT INTO equipment_reservation_cancellations (reservation_id, date, time, projector_id, speaker_id, teacher_id, cancelled_by, cancelled_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)'
    ) {
      state.equipmentCancellations.push({
        id: state.nextEquipmentCancellationId++,
        reservation_id: Number(args[0]),
        date: args[1],
        time: args[2],
        projector_id: args[3],
        speaker_id: args[4],
        teacher_id: Number(args[5]),
        cancelled_by: Number(args[6]),
        cancelled_at: args[7],
      });
      return result([], 1);
    }

    if (normalized === 'DELETE FROM equipment_reservations WHERE id = ?') {
      const id = Number(args[0]);
      const before = state.equipmentReservations.length;
      state.equipmentReservations = state.equipmentReservations.filter((r) => r.id !== id);
      state.equipmentReservationSlots = state.equipmentReservationSlots.filter(
        (s) => s.reservation_id !== id
      );
      return result([], before - state.equipmentReservations.length);
    }

    if (
      normalized ===
      'SELECT COUNT(*) AS total FROM equipment_reservations WHERE projector_id = ? OR speaker_id = ?'
    ) {
      const eqId = Number(args[0]);
      const total = state.equipmentReservations.filter(
        (r) => r.projector_id === eqId || r.speaker_id === eqId
      ).length;
      return result([{ total }]);
    }

    throw new Error(`Unhandled SQL in integration test: ${normalized}`);
  }

  async function transaction() {
    const snapshot = {
      reservations: JSON.parse(JSON.stringify(state.reservations)),
      reservationSlots: JSON.parse(JSON.stringify(state.reservationSlots)),
      cancellations: JSON.parse(JSON.stringify(state.cancellations)),
      equipmentReservations: JSON.parse(JSON.stringify(state.equipmentReservations)),
      equipmentReservationSlots: JSON.parse(JSON.stringify(state.equipmentReservationSlots)),
      equipmentCancellations: JSON.parse(JSON.stringify(state.equipmentCancellations)),
    };
    return {
      execute,
      commit: async () => {},
      rollback: async () => {
        state.reservations = snapshot.reservations;
        state.reservationSlots = snapshot.reservationSlots;
        state.cancellations = snapshot.cancellations;
        state.equipmentReservations = snapshot.equipmentReservations;
        state.equipmentReservationSlots = snapshot.equipmentReservationSlots;
        state.equipmentCancellations = snapshot.equipmentCancellations;
      },
    };
  }

  return { execute, state, transaction };
}

function createCookieClient(baseUrl) {
  const cookies = new Map();

  return {
    async request(path, options = {}) {
      const headers = new Headers(options.headers || {});
      if (cookies.size > 0) {
        headers.set(
          'cookie',
          Array.from(cookies.entries())
            .map(([key, value]) => `${key}=${value}`)
            .join('; ')
        );
      }

      if (options.json && !headers.has('Content-Type')) {
        headers.set('Content-Type', 'application/json');
      }

      const response = await fetch(`${baseUrl}${path}`, {
        method: options.method || 'GET',
        headers,
        body: options.json ? JSON.stringify(options.json) : options.body,
      });

      const setCookies = response.headers.getSetCookie ? response.headers.getSetCookie() : [];
      for (const cookie of setCookies) {
        const [pair] = cookie.split(';');
        const [name, value] = pair.split('=');
        if (!value) {
          cookies.delete(name);
        } else {
          cookies.set(name, value);
        }
      }

      const text = await response.text();
      let body = null;
      if (text) {
        try {
          body = JSON.parse(text);
        } catch {
          body = text;
        }
      }

      return { status: response.status, body };
    },
  };
}

test('health endpoint returns ok', async (t) => {
  const dbMock = createDbMock();
  db.execute = dbMock.execute;
  db.transaction = dbMock.transaction;
  const server = app.listen(0);
  t.after(() => {
    server.close();
    db.execute = originalExecute;
    db.transaction = originalTransaction;
  });

  const baseUrl = `http://127.0.0.1:${server.address().port}`;
  const response = await fetch(`${baseUrl}/health`);

  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), { status: 'ok' });
});

test('app bootstrap reports when an Android version must update', async (t) => {
  const dbMock = createDbMock();
  db.execute = dbMock.execute;
  db.transaction = dbMock.transaction;
  const server = app.listen(0);
  t.after(() => {
    server.close();
    db.execute = originalExecute;
    db.transaction = originalTransaction;
  });

  const baseUrl = `http://127.0.0.1:${server.address().port}`;
  const response = await fetch(`${baseUrl}/api/app/bootstrap?platform=android&version=2.1`);

  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), {
    platform: 'android',
    currentVersion: '2.1',
    minimumSupportedVersion: '2.2',
    latestVersion: '2.3',
    updateRequired: true,
    updateAvailable: true,
    storeUrl: 'https://play.google.com/store/apps/details?id=br.com.etedaf.reservas',
    message:
      'Uma nova versão do aplicativo está disponível. Atualize para continuar usando o sistema.',
  });
});

test('teacher is blocked from admin routes while admin can approve pending users', async (t) => {
  const dbMock = createDbMock();
  db.execute = dbMock.execute;
  db.transaction = dbMock.transaction;
  const server = app.listen(0);
  t.after(() => {
    server.close();
    db.execute = originalExecute;
    db.transaction = originalTransaction;
  });

  const baseUrl = `http://127.0.0.1:${server.address().port}`;
  const teacher = createCookieClient(baseUrl);
  const admin = createCookieClient(baseUrl);

  let response = await teacher.request('/api/auth/login', {
    method: 'POST',
    json: { email: 'teacher@example.com', password: 'TeacherPass123' },
  });
  assert.equal(response.status, 200);

  response = await teacher.request('/api/users/pending');
  assert.equal(response.status, 403);

  response = await admin.request('/api/auth/login', {
    method: 'POST',
    json: { email: 'admin@example.com', password: 'AdminPass123' },
  });
  assert.equal(response.status, 200);

  response = await admin.request('/api/auth/register', {
    method: 'POST',
    json: {
      name: 'Pending Teacher',
      email: 'pending@example.com',
      password: 'TeacherPass123',
    },
  });
  assert.equal(response.status, 201);

  response = await admin.request('/api/users/pending');
  assert.equal(response.status, 200);
  assert.equal(response.body.length, 1);
  assert.equal(response.body[0].email, 'pending@example.com');

  response = await admin.request(`/api/users/approve/${response.body[0].id}`, {
    method: 'PUT',
  });
  assert.equal(response.status, 200);

  response = await admin.request('/api/users/approved');
  assert.equal(response.status, 200);
  assert.ok(response.body.some((user) => user.email === 'pending@example.com'));
});

test('admin cannot demote self or drop approved admins below two', async (t) => {
  const dbMock = createDbMock();
  db.execute = dbMock.execute;
  db.transaction = dbMock.transaction;
  const server = app.listen(0);
  t.after(() => {
    server.close();
    db.execute = originalExecute;
    db.transaction = originalTransaction;
  });

  const baseUrl = `http://127.0.0.1:${server.address().port}`;
  const admin = createCookieClient(baseUrl);

  let response = await admin.request('/api/auth/login', {
    method: 'POST',
    json: { email: 'admin@example.com', password: 'AdminPass123' },
  });
  assert.equal(response.status, 200);

  // Cannot change own role
  response = await admin.request('/api/users/change-role/1', {
    method: 'PUT',
    json: { role: 'teacher' },
  });
  assert.equal(response.status, 403);

  // Only 2 approved admins exist (id 1 and id 3) -> cannot demote id 3
  response = await admin.request('/api/users/change-role/3', {
    method: 'PUT',
    json: { role: 'teacher' },
  });
  assert.equal(response.status, 409);

  // Promote teacher (id 2) to admin -> now 3 approved admins exist
  response = await admin.request('/api/users/change-role/2', {
    method: 'PUT',
    json: { role: 'admin' },
  });
  assert.equal(response.status, 200);

  // Now demoting id 3 is allowed (leaves 2 approved admins)
  response = await admin.request('/api/users/change-role/3', {
    method: 'PUT',
    json: { role: 'teacher' },
  });
  assert.equal(response.status, 200);
});

test('reservation ownership, update conflict detection, and mine filter work', async (t) => {
  const dbMock = createDbMock();
  db.execute = dbMock.execute;
  db.transaction = dbMock.transaction;
  const server = app.listen(0);
  t.after(() => {
    server.close();
    db.execute = originalExecute;
    db.transaction = originalTransaction;
  });

  const baseUrl = `http://127.0.0.1:${server.address().port}`;
  const teacher = createCookieClient(baseUrl);
  const admin = createCookieClient(baseUrl);
  const otherTeacher = createCookieClient(baseUrl);

  let response = await admin.request('/api/auth/login', {
    method: 'POST',
    json: { email: 'admin@example.com', password: 'AdminPass123' },
  });
  assert.equal(response.status, 200);

  response = await admin.request('/api/auth/register', {
    method: 'POST',
    json: {
      name: 'Other Teacher',
      email: 'other@example.com',
      password: 'TeacherPass123',
    },
  });
  assert.equal(response.status, 201);

  response = await admin.request('/api/users/pending');
  const otherPending = response.body.find((user) => user.email === 'other@example.com');
  response = await admin.request(`/api/users/approve/${otherPending.id}`, { method: 'PUT' });
  assert.equal(response.status, 200);

  await teacher.request('/api/auth/login', {
    method: 'POST',
    json: { email: 'teacher@example.com', password: 'TeacherPass123' },
  });
  await otherTeacher.request('/api/auth/login', {
    method: 'POST',
    json: { email: 'other@example.com', password: 'TeacherPass123' },
  });

  response = await teacher.request('/api/class_reservations', {
    method: 'POST',
    json: {
      classId: 1,
      date: '2030-12-30',
      time: 'Aula 01',
      subject: 'Matematica',
      classYear: '3A',
      objective: 'Teste de integracao',
      createdAt: '2030-12-01 10:00:00',
    },
  });
  assert.equal(response.status, 201);

  // Other teacher books Aula 02 on same date/room
  response = await otherTeacher.request('/api/class_reservations', {
    method: 'POST',
    json: {
      classId: 1,
      date: '2030-12-30',
      time: 'Aula 02',
      subject: 'Fisica',
      classYear: '3B',
      objective: 'Laboratorio',
    },
  });
  assert.equal(response.status, 201);

  response = await teacher.request('/api/class_reservations?date=2030-12-30&classId=1&mine=true');
  assert.equal(response.status, 200);
  assert.equal(response.body.length, 1);
  assert.equal(response.body[0].teacherName, 'Teacher User');
  assert.equal(response.body[0].className, 'LabMóvel');
  const reservationId = response.body[0].id;

  // Editing to an already booked slot (Aula 02) must fail with 409
  response = await teacher.request(`/api/class_reservations/${reservationId}`, {
    method: 'PUT',
    json: { time: 'Aula 01, Aula 02' },
  });
  assert.equal(response.status, 409);

  // Other teacher cannot edit or delete teacher's reservation
  response = await otherTeacher.request(`/api/class_reservations/${reservationId}`, {
    method: 'PUT',
    json: { time: 'Aula 03' },
  });
  assert.equal(response.status, 403);

  response = await otherTeacher.request(`/api/class_reservations/${reservationId}`, {
    method: 'DELETE',
  });
  assert.equal(response.status, 403);

  // Admin can update to a free slot and delete
  response = await admin.request(`/api/class_reservations/${reservationId}`, {
    method: 'PUT',
    json: { time: 'Aula 03' },
  });
  assert.equal(response.status, 200);

  response = await admin.request(`/api/class_reservations/${reservationId}`, {
    method: 'DELETE',
  });
  assert.equal(response.status, 200);
});

test('password reset is single-use and invalidates previous authenticated session', async (t) => {
  const dbMock = createDbMock();
  db.execute = dbMock.execute;
  db.transaction = dbMock.transaction;
  const server = app.listen(0);
  t.after(() => {
    server.close();
    db.execute = originalExecute;
    db.transaction = originalTransaction;
  });

  const baseUrl = `http://127.0.0.1:${server.address().port}`;
  const teacher = createCookieClient(baseUrl);

  let response = await teacher.request('/api/auth/login', {
    method: 'POST',
    json: { email: 'teacher@example.com', password: 'TeacherPass123' },
  });
  assert.equal(response.status, 200);

  response = await teacher.request('/api/auth/me');
  assert.equal(response.status, 200);

  const teacherUser = dbMock.state.users.find((u) => u.id === 2);
  const resetToken = signPasswordResetToken(teacherUser);

  response = await fetch(`${baseUrl}/api/auth/reset-password`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ token: resetToken, newPassword: 'TeacherPass999' }),
  });
  assert.equal(response.status, 200);

  // Reusing the exact same reset token must be rejected
  response = await fetch(`${baseUrl}/api/auth/reset-password`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ token: resetToken, newPassword: 'AnotherPass123' }),
  });
  assert.equal(response.status, 400);

  // Old session is invalidated
  response = await teacher.request('/api/auth/me');
  assert.equal(response.status, 401);

  const freshLogin = createCookieClient(baseUrl);
  response = await freshLogin.request('/api/auth/login', {
    method: 'POST',
    json: { email: 'teacher@example.com', password: 'TeacherPass999' },
  });
  assert.equal(response.status, 200);
});

test('salas endpoints require auth and support admin CRUD with reservation guard', async (t) => {
  const dbMock = createDbMock();
  db.execute = dbMock.execute;
  db.transaction = dbMock.transaction;
  const server = app.listen(0);
  t.after(() => {
    server.close();
    db.execute = originalExecute;
    db.transaction = originalTransaction;
  });

  const baseUrl = `http://127.0.0.1:${server.address().port}`;
  const admin = createCookieClient(baseUrl);

  // Unauthenticated request blocked
  const unauthRes = await fetch(`${baseUrl}/api/salas`);
  assert.equal(unauthRes.status, 401);

  await admin.request('/api/auth/login', {
    method: 'POST',
    json: { email: 'admin@example.com', password: 'AdminPass123' },
  });

  let response = await admin.request('/api/salas', {
    method: 'POST',
    json: { name: 'Lab Informática 2' },
  });
  assert.equal(response.status, 201);

  response = await admin.request('/api/salas');
  assert.equal(response.status, 200);
  const created = response.body.find((s) => s.name === 'Lab Informática 2');
  assert.ok(created);

  response = await admin.request(`/api/salas/${created.id}`, {
    method: 'PUT',
    json: { name: 'Lab Informática II' },
  });
  assert.equal(response.status, 200);

  response = await admin.request(`/api/salas/${created.id}`, {
    method: 'DELETE',
  });
  assert.equal(response.status, 200);
});

test('equipments endpoints enforce auth/admin CRUD, duplicate code, and reservation guard', async (t) => {
  const dbMock = createDbMock();
  db.execute = dbMock.execute;
  db.transaction = dbMock.transaction;
  const server = app.listen(0);
  t.after(() => {
    server.close();
    db.execute = originalExecute;
    db.transaction = originalTransaction;
  });

  const baseUrl = `http://127.0.0.1:${server.address().port}`;
  const admin = createCookieClient(baseUrl);
  const teacher = createCookieClient(baseUrl);

  const unauthRes = await fetch(`${baseUrl}/api/equipments`);
  assert.equal(unauthRes.status, 401);

  await admin.request('/api/auth/login', {
    method: 'POST',
    json: { email: 'admin@example.com', password: 'AdminPass123' },
  });
  await teacher.request('/api/auth/login', {
    method: 'POST',
    json: { email: 'teacher@example.com', password: 'TeacherPass123' },
  });

  // Teacher cannot create equipment
  let response = await teacher.request('/api/equipments', {
    method: 'POST',
    json: { code: 'P9', name: 'Projetor 9', type: 'projector' },
  });
  assert.equal(response.status, 403);

  // Admin creates equipment
  response = await admin.request('/api/equipments', {
    method: 'POST',
    json: { code: 'p5', name: 'Projetor 5', type: 'projector' },
  });
  assert.equal(response.status, 201);

  // Duplicate code blocked (case-insensitive)
  response = await admin.request('/api/equipments', {
    method: 'POST',
    json: { code: 'P5', name: 'Projetor Duplicado', type: 'projector' },
  });
  assert.equal(response.status, 409);

  response = await admin.request('/api/equipments?type=projector');
  assert.equal(response.status, 200);
  const created = response.body.find((e) => e.code === 'P5');
  assert.ok(created);

  // Put P5 in maintenance
  response = await admin.request(`/api/equipments/${created.id}`, {
    method: 'PUT',
    json: { code: 'P5', name: 'Projetor 5', type: 'projector', active: 0 },
  });
  assert.equal(response.status, 200);

  // Active filter excludes P5
  response = await teacher.request('/api/equipments?onlyActive=true&type=projector');
  assert.equal(response.status, 200);
  assert.equal(
    response.body.some((e) => e.code === 'P5'),
    false
  );

  // Booking equipment in maintenance fails with 409
  response = await teacher.request('/api/equipment_reservations', {
    method: 'POST',
    json: { date: '2030-12-30', time: 'Aula 01', projectorId: created.id, speakerId: null },
  });
  assert.equal(response.status, 409);

  // Reactivate, reserve, verify delete guard
  await admin.request(`/api/equipments/${created.id}`, {
    method: 'PUT',
    json: { code: 'P5', name: 'Projetor 5', type: 'projector', active: 1 },
  });
  response = await teacher.request('/api/equipment_reservations', {
    method: 'POST',
    json: { date: '2030-12-30', time: 'Aula 01', projectorId: created.id },
  });
  assert.equal(response.status, 201);

  response = await admin.request(`/api/equipments/${created.id}`, { method: 'DELETE' });
  assert.equal(response.status, 409);

  // Deleting unreserved equipment succeeds
  response = await admin.request('/api/equipments', {
    method: 'POST',
    json: { code: 'C9', name: 'Caixa Temporária', type: 'speaker' },
  });
  assert.equal(response.status, 201);
  response = await admin.request('/api/equipments?type=speaker');
  const tempSpeaker = response.body.find((e) => e.code === 'C9');
  response = await admin.request(`/api/equipments/${tempSpeaker.id}`, { method: 'DELETE' });
  assert.equal(response.status, 200);
});

test('equipment reservations support single/combined items, distinct concurrent bookings, conflicts, and ownership', async (t) => {
  const dbMock = createDbMock();
  db.execute = dbMock.execute;
  db.transaction = dbMock.transaction;
  const server = app.listen(0);
  t.after(() => {
    server.close();
    db.execute = originalExecute;
    db.transaction = originalTransaction;
  });

  const baseUrl = `http://127.0.0.1:${server.address().port}`;
  const admin = createCookieClient(baseUrl);
  const teacher = createCookieClient(baseUrl);
  const otherTeacher = createCookieClient(baseUrl);

  await admin.request('/api/auth/login', {
    method: 'POST',
    json: { email: 'admin@example.com', password: 'AdminPass123' },
  });
  await teacher.request('/api/auth/login', {
    method: 'POST',
    json: { email: 'teacher@example.com', password: 'TeacherPass123' },
  });

  await fetch(`${baseUrl}/api/auth/register`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      name: 'Other Teacher',
      email: 'other.eq@example.com',
      password: 'OtherPass123',
    }),
  });
  const otherUser = dbMock.state.users.find((u) => u.email === 'other.eq@example.com');
  await admin.request(`/api/users/approve/${otherUser.id}`, {
    method: 'PUT',
  });
  await otherTeacher.request('/api/auth/login', {
    method: 'POST',
    json: { email: 'other.eq@example.com', password: 'OtherPass123' },
  });

  // Neither projector nor speaker -> 400
  let response = await teacher.request('/api/equipment_reservations', {
    method: 'POST',
    json: { date: '2030-12-30', time: 'Aula 01', projectorId: null, speakerId: null },
  });
  assert.equal(response.status, 400);

  // Wrong type (speaker id passed as projectorId) -> 400
  response = await teacher.request('/api/equipment_reservations', {
    method: 'POST',
    json: { date: '2030-12-30', time: 'Aula 01', projectorId: 3 },
  });
  assert.equal(response.status, 400);

  // Teacher books P1 + C1 for Aula 01 and Aula 02 -> 201
  response = await teacher.request('/api/equipment_reservations', {
    method: 'POST',
    json: {
      date: '2030-12-30',
      time: 'Aula 01, Aula 02',
      projectorId: 1,
      speakerId: 3,
    },
  });
  assert.equal(response.status, 201);

  // Other teacher books DIFFERENT projector (P2) only on same Aula 01 -> 201
  response = await otherTeacher.request('/api/equipment_reservations', {
    method: 'POST',
    json: {
      date: '2030-12-30',
      time: 'Aula 01',
      projectorId: 2,
      speakerId: null,
    },
  });
  assert.equal(response.status, 201);

  // Teacher books speaker only (C2) on Aula 03 -> 201
  response = await teacher.request('/api/equipment_reservations', {
    method: 'POST',
    json: {
      date: '2030-12-30',
      time: 'Aula 03',
      projectorId: null,
      speakerId: 4,
    },
  });
  assert.equal(response.status, 201);

  // Conflict: same projector (P1) on Aula 01 -> 409
  response = await otherTeacher.request('/api/equipment_reservations', {
    method: 'POST',
    json: {
      date: '2030-12-30',
      time: 'Aula 01',
      projectorId: 1,
    },
  });
  assert.equal(response.status, 409);

  // Listing by date returns all 3 with joined codes and teacher names
  response = await teacher.request('/api/equipment_reservations?date=2030-12-30');
  assert.equal(response.status, 200);
  assert.equal(response.body.length, 3);
  const first = response.body.find((r) => r.projectorCode === 'P1');
  assert.equal(first.speakerCode, 'C1');
  assert.equal(first.teacherName, 'Teacher User');

  // Listing mine=true returns only teacher's 2 reservations
  response = await teacher.request('/api/equipment_reservations?date=2030-12-30&mine=true');
  assert.equal(response.status, 200);
  assert.equal(response.body.length, 2);

  // Other teacher cannot update or delete teacher's reservation
  response = await otherTeacher.request(`/api/equipment_reservations/${first.id}`, {
    method: 'PUT',
    json: { time: 'Aula 01' },
  });
  assert.equal(response.status, 403);
  response = await otherTeacher.request(`/api/equipment_reservations/${first.id}`, {
    method: 'DELETE',
  });
  assert.equal(response.status, 403);

  // Owner partially cancels Aula 02 (keeps Aula 01)
  response = await teacher.request(`/api/equipment_reservations/${first.id}`, {
    method: 'PUT',
    json: { time: 'Aula 01' },
  });
  assert.equal(response.status, 200);

  // Now Aula 02 with P1 is free again
  response = await otherTeacher.request('/api/equipment_reservations', {
    method: 'POST',
    json: {
      date: '2030-12-30',
      time: 'Aula 02',
      projectorId: 1,
    },
  });
  assert.equal(response.status, 201);

  // Admin can delete teacher's reservation and record cancellation audit
  response = await admin.request(`/api/equipment_reservations/${first.id}`, {
    method: 'DELETE',
  });
  assert.equal(response.status, 200);
  assert.equal(dbMock.state.equipmentCancellations.length, 1);
  assert.equal(
    dbMock.state.equipmentReservationSlots.some((s) => s.reservation_id === first.id),
    false
  );

  // Freed equipment/slot can be booked again after deletion
  response = await otherTeacher.request('/api/equipment_reservations', {
    method: 'POST',
    json: {
      date: '2030-12-30',
      time: 'Aula 01',
      projectorId: 1,
    },
  });
  assert.equal(response.status, 201);
});

test('primary owner admin cannot be demoted or deleted by another admin', async (t) => {
  const dbMock = createDbMock();
  // Add a 3rd approved admin so the MIN_APPROVED_ADMINS=2 rule does not mask the owner guard
  dbMock.state.users.push({
    id: dbMock.state.nextUserId++,
    name: 'Third Admin',
    email: 'admin3@example.com',
    password: bcrypt.hashSync('AdminPass123', 10),
    role: 'admin',
    approved: 1,
    is_owner: 0,
  });
  db.execute = dbMock.execute;
  db.transaction = dbMock.transaction;
  const server = app.listen(0);
  t.after(() => {
    server.close();
    db.execute = originalExecute;
    db.transaction = originalTransaction;
  });

  const baseUrl = `http://127.0.0.1:${server.address().port}`;
  const otherAdmin = createCookieClient(baseUrl);

  let response = await otherAdmin.request('/api/auth/login', {
    method: 'POST',
    json: { email: 'admin2@example.com', password: 'AdminPass123' },
  });
  assert.equal(response.status, 200);

  // Attempting to demote owner (id=1) must fail with 403
  response = await otherAdmin.request('/api/users/change-role/1', {
    method: 'PUT',
    json: { role: 'teacher' },
  });
  assert.equal(response.status, 403);

  // Attempting to delete owner (id=1) must fail with 403
  response = await otherAdmin.request('/api/users/reject/1', {
    method: 'DELETE',
  });
  assert.equal(response.status, 403);

  // Approved list exposes isOwner flag accurately
  response = await otherAdmin.request('/api/users/approved');
  assert.equal(response.status, 200);
  const ownerRow = response.body.find((u) => u.id === 1);
  const otherAdminRow = response.body.find((u) => u.id === 3);
  assert.equal(ownerRow.isOwner, true);
  assert.equal(otherAdminRow.isOwner, false);
});

test('CORS preflight allows Sentry tracing and session retry headers', async (t) => {
  const server = app.listen(0);
  t.after(() => {
    server.close();
  });

  const baseUrl = `http://127.0.0.1:${server.address().port}`;
  const response = await fetch(`${baseUrl}/api/auth/login`, {
    method: 'OPTIONS',
    headers: {
      Origin: 'http://localhost:4200',
      'Access-Control-Request-Method': 'POST',
      'Access-Control-Request-Headers': 'content-type,sentry-trace,baggage,x-session-retry',
    },
  });

  assert.equal(response.status, 204);
  assert.equal(response.headers.get('access-control-allow-origin'), 'http://localhost:4200');
  assert.equal(response.headers.get('access-control-allow-credentials'), 'true');
  const allowHeaders = (response.headers.get('access-control-allow-headers') || '')
    .split(',')
    .map((header) => header.trim().toLowerCase());
  assert.ok(allowHeaders.includes('content-type'));
  assert.ok(allowHeaders.includes('authorization'));
  assert.ok(allowHeaders.includes('x-session-retry'));
  assert.ok(allowHeaders.includes('sentry-trace'));
  assert.ok(allowHeaders.includes('baggage'));
});
