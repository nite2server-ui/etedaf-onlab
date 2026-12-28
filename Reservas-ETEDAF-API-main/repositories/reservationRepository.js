const db = require('../config/dbTurso');

function isUniqueSlotViolation(error) {
  const msg = String(error?.message || '');
  const code = String(error?.code || '');
  return (
    code.includes('CONSTRAINT') ||
    msg.includes('UNIQUE constraint failed') ||
    msg.includes('SQLITE_CONSTRAINT')
  );
}

async function findById(id) {
  const result = await db.execute({
    sql: `
      SELECT id, classId, date, time, teacherId, subject, classYear, objective, createdAt, updated_at, updated_by
      FROM class_reservations
      WHERE id = ?
    `,
    args: [id],
  });
  return result.rows[0] || null;
}

async function findByClassAndDate(classId, date) {
  const result = await db.execute({
    sql: `
      SELECT id, time
      FROM class_reservations
      WHERE classId = ? AND date = ?
    `,
    args: [classId, date],
  });
  return result.rows || [];
}

async function create({
  classId,
  date,
  times,
  teacherId,
  subject,
  classYear,
  objective,
  createdAt,
}) {
  const timeString = times.join(', ');
  const tx = await db.transaction('write');

  try {
    const insertResult = await tx.execute({
      sql: `
        INSERT INTO class_reservations (classId, date, time, teacherId, subject, classYear, objective, createdAt)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?)
      `,
      args: [classId, date, timeString, teacherId, subject, classYear, objective, createdAt],
    });

    const reservationId = Number(insertResult.lastInsertRowid);
    for (const slot of times) {
      await tx.execute({
        sql: `
          INSERT INTO reservation_slots (reservation_id, class_id, date, slot)
          VALUES (?, ?, ?, ?)
        `,
        args: [reservationId, classId, date, slot],
      });
    }

    await tx.commit();
    return insertResult;
  } catch (error) {
    await tx.rollback().catch(() => {});
    if (isUniqueSlotViolation(error)) {
      const conflictError = new Error('SLOT_CONFLICT');
      conflictError.isSlotConflict = true;
      throw conflictError;
    }
    throw error;
  }
}

async function findAll({ date, classId, from, to, month, teacherId, limit } = {}) {
  const filters = [];
  const args = [];

  if (date) {
    filters.push('cr.date = ?');
    args.push(date);
  }

  if (classId) {
    filters.push('cr.classId = ?');
    args.push(Number(classId));
  }

  if (month && /^\d{4}-\d{2}$/.test(month)) {
    filters.push('cr.date >= ? AND cr.date <= ?');
    args.push(`${month}-01`, `${month}-31`);
  }

  if (from && /^\d{4}-\d{2}-\d{2}$/.test(from)) {
    filters.push('cr.date >= ?');
    args.push(from);
  }

  if (to && /^\d{4}-\d{2}-\d{2}$/.test(to)) {
    filters.push('cr.date <= ?');
    args.push(to);
  }

  if (teacherId) {
    filters.push('cr.teacherId = ?');
    args.push(Number(teacherId));
  }

  const parsedLimit = Number.parseInt(String(limit ?? ''), 10);
  const safeLimit =
    Number.isFinite(parsedLimit) && parsedLimit > 0 ? Math.min(parsedLimit, 1000) : 500;
  args.push(safeLimit);

  const whereClause = filters.length ? `WHERE ${filters.join(' AND ')}` : '';
  const result = await db.execute({
    sql: `
      SELECT
        cr.id,
        cr.classId,
        cr.date,
        cr.time,
        cr.teacherId,
        cr.subject,
        cr.classYear,
        cr.objective,
        cr.createdAt,
        cr.updated_at,
        cr.updated_by,
        u.name AS teacherName,
        c.name AS className
      FROM class_reservations cr
      LEFT JOIN users u ON u.id = cr.teacherId
      LEFT JOIN classes c ON c.id = cr.classId
      ${whereClause}
      ORDER BY cr.date ASC, cr.classId ASC, cr.time ASC
      LIMIT ?
    `,
    args,
  });

  return result.rows || [];
}

async function updateTime(id, { classId, date, times, updatedBy }) {
  const timeString = times.join(', ');
  const updatedAt = new Date().toISOString().replace('T', ' ').slice(0, 19);
  const tx = await db.transaction('write');

  try {
    const updateResult = await tx.execute({
      sql: 'UPDATE class_reservations SET time = ?, updated_at = ?, updated_by = ? WHERE id = ?',
      args: [timeString, updatedAt, updatedBy, id],
    });

    if (!updateResult.rowsAffected) {
      await tx.rollback().catch(() => {});
      return updateResult;
    }

    await tx.execute({
      sql: 'DELETE FROM reservation_slots WHERE reservation_id = ?',
      args: [id],
    });

    for (const slot of times) {
      await tx.execute({
        sql: `
          INSERT INTO reservation_slots (reservation_id, class_id, date, slot)
          VALUES (?, ?, ?, ?)
        `,
        args: [id, classId, date, slot],
      });
    }

    await tx.commit();
    return updateResult;
  } catch (error) {
    await tx.rollback().catch(() => {});
    if (isUniqueSlotViolation(error)) {
      const conflictError = new Error('SLOT_CONFLICT');
      conflictError.isSlotConflict = true;
      throw conflictError;
    }
    throw error;
  }
}

async function deleteById(id, { reservation, cancelledBy }) {
  const cancelledAt = new Date().toISOString().replace('T', ' ').slice(0, 19);
  const tx = await db.transaction('write');

  try {
    if (reservation) {
      await tx.execute({
        sql: `
          INSERT INTO reservation_cancellations (reservation_id, class_id, date, time, teacher_id, cancelled_by, cancelled_at)
          VALUES (?, ?, ?, ?, ?, ?, ?)
        `,
        args: [
          reservation.id,
          reservation.classId,
          reservation.date,
          reservation.time,
          reservation.teacherId,
          cancelledBy,
          cancelledAt,
        ],
      });
    }

    await tx.execute({
      sql: 'DELETE FROM reservation_slots WHERE reservation_id = ?',
      args: [id],
    });

    const deleteResult = await tx.execute({
      sql: 'DELETE FROM class_reservations WHERE id = ?',
      args: [id],
    });

    await tx.commit();
    return deleteResult;
  } catch (error) {
    await tx.rollback().catch(() => {});
    throw error;
  }
}

async function countByClassId(classId) {
  const result = await db.execute({
    sql: 'SELECT COUNT(*) AS total FROM class_reservations WHERE classId = ?',
    args: [classId],
  });
  return Number(result.rows[0]?.total || 0);
}

module.exports = {
  countByClassId,
  create,
  deleteById,
  findAll,
  findByClassAndDate,
  findById,
  updateTime,
};
