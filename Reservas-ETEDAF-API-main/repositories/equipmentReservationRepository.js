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
      SELECT
        id,
        date,
        time,
        teacher_id AS teacherId,
        projector_id AS projectorId,
        speaker_id AS speakerId,
        created_at AS createdAt,
        updated_at,
        updated_by
      FROM equipment_reservations
      WHERE id = ?
    `,
    args: [id],
  });
  return result.rows[0] || null;
}

async function findOccupiedSlotsByDate(date) {
  const result = await db.execute({
    sql: `
      SELECT reservation_id AS reservationId, equipment_id AS equipmentId, slot
      FROM equipment_reservation_slots
      WHERE date = ?
    `,
    args: [date],
  });
  return result.rows || [];
}

async function findAll({ date, month, from, to, teacherId, limit } = {}) {
  const filters = [];
  const args = [];

  if (date) {
    filters.push('er.date = ?');
    args.push(date);
  }

  if (month && /^\d{4}-\d{2}$/.test(month)) {
    filters.push('er.date >= ? AND er.date <= ?');
    args.push(`${month}-01`, `${month}-31`);
  }

  if (from && /^\d{4}-\d{2}-\d{2}$/.test(from)) {
    filters.push('er.date >= ?');
    args.push(from);
  }

  if (to && /^\d{4}-\d{2}-\d{2}$/.test(to)) {
    filters.push('er.date <= ?');
    args.push(to);
  }

  if (teacherId) {
    filters.push('er.teacher_id = ?');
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
        er.id,
        er.date,
        er.time,
        er.teacher_id AS teacherId,
        u.name AS teacherName,
        er.projector_id AS projectorId,
        p.code AS projectorCode,
        p.name AS projectorName,
        er.speaker_id AS speakerId,
        s.code AS speakerCode,
        s.name AS speakerName,
        er.created_at AS createdAt,
        er.updated_at,
        er.updated_by
      FROM equipment_reservations er
      LEFT JOIN users u ON u.id = er.teacher_id
      LEFT JOIN equipments p ON p.id = er.projector_id
      LEFT JOIN equipments s ON s.id = er.speaker_id
      ${whereClause}
      ORDER BY er.date ASC, er.time ASC, er.id ASC
      LIMIT ?
    `,
    args,
  });

  return result.rows || [];
}

async function create({ date, times, teacherId, projectorId, speakerId, createdAt }) {
  const timeString = times.join(', ');
  const equipmentIds = [projectorId, speakerId].filter((id) => id !== null && id !== undefined);
  const tx = await db.transaction('write');

  try {
    const insertResult = await tx.execute({
      sql: `
        INSERT INTO equipment_reservations (date, time, teacher_id, projector_id, speaker_id, created_at)
        VALUES (?, ?, ?, ?, ?, ?)
      `,
      args: [date, timeString, teacherId, projectorId ?? null, speakerId ?? null, createdAt],
    });

    const reservationId = Number(insertResult.lastInsertRowid);
    for (const equipmentId of equipmentIds) {
      for (const slot of times) {
        await tx.execute({
          sql: `
            INSERT INTO equipment_reservation_slots (reservation_id, equipment_id, date, slot)
            VALUES (?, ?, ?, ?)
          `,
          args: [reservationId, equipmentId, date, slot],
        });
      }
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

async function updateTime(id, { date, times, projectorId, speakerId, updatedBy }) {
  const timeString = times.join(', ');
  const updatedAt = new Date().toISOString().replace('T', ' ').slice(0, 19);
  const equipmentIds = [projectorId, speakerId].filter(
    (eqId) => eqId !== null && eqId !== undefined
  );
  const tx = await db.transaction('write');

  try {
    const updateResult = await tx.execute({
      sql: 'UPDATE equipment_reservations SET time = ?, updated_at = ?, updated_by = ? WHERE id = ?',
      args: [timeString, updatedAt, updatedBy, id],
    });

    if (!updateResult.rowsAffected) {
      await tx.rollback().catch(() => {});
      return updateResult;
    }

    await tx.execute({
      sql: 'DELETE FROM equipment_reservation_slots WHERE reservation_id = ?',
      args: [id],
    });

    for (const equipmentId of equipmentIds) {
      for (const slot of times) {
        await tx.execute({
          sql: `
            INSERT INTO equipment_reservation_slots (reservation_id, equipment_id, date, slot)
            VALUES (?, ?, ?, ?)
          `,
          args: [id, equipmentId, date, slot],
        });
      }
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
          INSERT INTO equipment_reservation_cancellations (reservation_id, date, time, projector_id, speaker_id, teacher_id, cancelled_by, cancelled_at)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?)
        `,
        args: [
          reservation.id,
          reservation.date,
          reservation.time,
          reservation.projectorId ?? null,
          reservation.speakerId ?? null,
          reservation.teacherId,
          cancelledBy,
          cancelledAt,
        ],
      });
    }

    await tx.execute({
      sql: 'DELETE FROM equipment_reservation_slots WHERE reservation_id = ?',
      args: [id],
    });

    const deleteResult = await tx.execute({
      sql: 'DELETE FROM equipment_reservations WHERE id = ?',
      args: [id],
    });

    await tx.commit();
    return deleteResult;
  } catch (error) {
    await tx.rollback().catch(() => {});
    throw error;
  }
}

async function countByEquipmentId(equipmentId) {
  const result = await db.execute({
    sql: 'SELECT COUNT(*) AS total FROM equipment_reservations WHERE projector_id = ? OR speaker_id = ?',
    args: [equipmentId, equipmentId],
  });
  return Number(result.rows[0]?.total || 0);
}

module.exports = {
  countByEquipmentId,
  create,
  deleteById,
  findAll,
  findById,
  findOccupiedSlotsByDate,
  updateTime,
};
