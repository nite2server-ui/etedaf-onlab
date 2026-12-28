const reservationRepository = require('../repositories/reservationRepository');
const salaRepository = require('../repositories/salaRepository');
const userRepository = require('../repositories/userRepository');
const {
  hasTimeConflict,
  isDateWithinBookingWindow,
  normalizeReservationTimes,
} = require('../utils/reservationUtils');

function shouldEnforceBookingWindow() {
  if (process.env.ENFORCE_BOOKING_WINDOW === 'true') {
    return true;
  }
  if (process.env.ENFORCE_BOOKING_WINDOW === 'false') {
    return false;
  }
  return process.env.NODE_ENV !== 'test';
}

const createReservation = async (req, res, next) => {
  const { classId, date, time, subject, classYear, objective } = req.body;

  try {
    const teacherId = req.user.id;
    const user = await userRepository.findById(teacherId);
    const userRole = user?.role || null;

    if (userRole !== 'teacher' && userRole !== 'admin') {
      return res.status(403).json({ error: 'Somente professores podem criar reservas.' });
    }

    if (shouldEnforceBookingWindow() && !isDateWithinBookingWindow(date)) {
      return res.status(400).json({
        error: 'Reservas são permitidas apenas de hoje até a sexta-feira da semana atual.',
        message: 'Reservas são permitidas apenas de hoje até a sexta-feira da semana atual.',
      });
    }

    const sala = await salaRepository.findById(classId);
    if (!sala) {
      return res.status(404).json({
        error: 'Sala não encontrada.',
        message: 'Sala não encontrada.',
      });
    }

    if (sala.active !== 1) {
      return res.status(409).json({
        error: 'Esta sala está em manutenção e não aceita novas reservas.',
        message: 'Esta sala está em manutenção e não aceita novas reservas.',
      });
    }

    const requestedTimes = [...new Set(normalizeReservationTimes(time))];
    if (!requestedTimes.length) {
      return res.status(400).json({ error: 'Selecione ao menos um horário válido.' });
    }

    const existingReservations = await reservationRepository.findByClassAndDate(classId, date);
    const conflictingReservation = existingReservations.find((reservation) =>
      hasTimeConflict(reservation.time, requestedTimes)
    );

    if (conflictingReservation) {
      return res.status(409).json({
        error: 'Já existe reserva para um ou mais horários selecionados.',
        message: 'Já existe reserva para um ou mais horários selecionados.',
      });
    }

    const timestamp = new Date().toISOString().replace('T', ' ').slice(0, 19);
    const result = await reservationRepository.create({
      classId,
      date,
      times: requestedTimes,
      teacherId,
      subject,
      classYear,
      objective,
      createdAt: timestamp,
    });

    if (!result.rowsAffected) {
      return res.status(500).json({ error: 'Erro ao criar a reserva.' });
    }

    return res.status(201).json({ message: 'Reserva criada com sucesso!' });
  } catch (error) {
    if (error?.isSlotConflict) {
      return res.status(409).json({
        error: 'Já existe reserva para um ou mais horários selecionados.',
        message: 'Já existe reserva para um ou mais horários selecionados.',
      });
    }
    return next(error);
  }
};

const getAllReservations = async (req, res, next) => {
  try {
    const { date, classId, from, to, month, mine, limit } = req.query;
    const teacherId = mine === 'true' ? req.user.id : undefined;

    const rows = await reservationRepository.findAll({
      date,
      classId,
      from,
      to,
      month,
      teacherId,
      limit,
    });

    return res.status(200).json(rows);
  } catch (err) {
    return next(err);
  }
};

const updateReservation = async (req, res, next) => {
  const id = Number(req.params.id);
  const { time } = req.body;

  if (Number.isNaN(id)) {
    return res.status(400).json({ message: 'ID inválido.' });
  }

  const normalizedTimes = [...new Set(normalizeReservationTimes(time))];
  if (!normalizedTimes.length) {
    return res.status(400).json({ message: 'Horário inválido.' });
  }

  try {
    const reservation = await reservationRepository.findById(id);
    if (!reservation) {
      return res.status(404).json({ message: 'Reserva não encontrada.' });
    }

    const isOwner = reservation.teacherId === req.user.id;
    const isAdmin = req.user.role === 'admin';
    if (!isOwner && !isAdmin) {
      return res.status(403).json({ message: 'Você não pode editar esta reserva.' });
    }

    const existingReservations = await reservationRepository.findByClassAndDate(
      reservation.classId,
      reservation.date
    );
    const conflictingReservation = existingReservations.find(
      (other) => Number(other.id) !== id && hasTimeConflict(other.time, normalizedTimes)
    );

    if (conflictingReservation) {
      return res.status(409).json({
        error: 'Já existe reserva para um ou mais horários selecionados.',
        message: 'Já existe reserva para um ou mais horários selecionados.',
      });
    }

    const updateResult = await reservationRepository.updateTime(id, {
      classId: reservation.classId,
      date: reservation.date,
      times: normalizedTimes,
      updatedBy: req.user.id,
    });
    if (!updateResult.rowsAffected) {
      return res.status(500).json({ message: 'Erro ao atualizar reserva.' });
    }

    return res.status(200).json({ message: 'Reserva atualizada com sucesso!' });
  } catch (error) {
    if (error?.isSlotConflict) {
      return res.status(409).json({
        error: 'Já existe reserva para um ou mais horários selecionados.',
        message: 'Já existe reserva para um ou mais horários selecionados.',
      });
    }
    return next(error);
  }
};

const deleteReservation = async (req, res, next) => {
  const id = Number(req.params.id);

  if (Number.isNaN(id)) {
    return res.status(400).json({ message: 'ID inválido.' });
  }

  try {
    const reservation = await reservationRepository.findById(id);
    if (!reservation) {
      return res.status(404).json({ message: 'Reserva não encontrada.' });
    }

    const isOwner = reservation.teacherId === req.user.id;
    const isAdmin = req.user.role === 'admin';
    if (!isOwner && !isAdmin) {
      return res.status(403).json({ message: 'Você não pode excluir esta reserva.' });
    }

    const deleteResult = await reservationRepository.deleteById(id, {
      reservation,
      cancelledBy: req.user.id,
    });
    if (!deleteResult.rowsAffected) {
      return res.status(500).json({ message: 'Erro ao excluir reserva.' });
    }

    return res.status(200).json({ message: 'Reserva excluída com sucesso!' });
  } catch (err) {
    return next(err);
  }
};

module.exports = {
  createReservation,
  deleteReservation,
  getAllReservations,
  updateReservation,
};
