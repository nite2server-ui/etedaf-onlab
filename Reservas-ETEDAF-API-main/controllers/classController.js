const salaRepository = require('../repositories/salaRepository');
const reservationRepository = require('../repositories/reservationRepository');

const getClasses = async (req, res, next) => {
  try {
    const onlyActive = req.query.onlyActive === 'true';
    const rows = await salaRepository.findAll({ onlyActive });
    return res.status(200).json(rows);
  } catch (err) {
    return next(err);
  }
};

const createClass = async (req, res, next) => {
  const { name, active, description } = req.body;

  try {
    const result = await salaRepository.create({ name, active, description });
    if (!result.rowsAffected) {
      return res.status(500).json({ error: 'Erro ao cadastrar sala.' });
    }

    return res.status(201).json({ message: 'Sala cadastrada com sucesso!' });
  } catch (err) {
    return next(err);
  }
};

const updateClass = async (req, res, next) => {
  const id = Number(req.params.id);
  const { name, active, description } = req.body;

  if (Number.isNaN(id)) {
    return res.status(400).json({ error: 'ID inválido.' });
  }

  try {
    const existing = await salaRepository.findById(id);
    if (!existing) {
      return res.status(404).json({ error: 'Sala não encontrada.' });
    }

    const result = await salaRepository.update(id, {
      name: name ?? existing.name,
      active: typeof active === 'number' ? active : existing.active,
      description: description !== undefined ? description : existing.description,
    });
    if (!result.rowsAffected) {
      return res.status(404).json({ error: 'Sala não encontrada.' });
    }

    return res.status(200).json({ message: 'Sala atualizada com sucesso!' });
  } catch (err) {
    return next(err);
  }
};

const deleteClass = async (req, res, next) => {
  const id = Number(req.params.id);

  if (Number.isNaN(id)) {
    return res.status(400).json({ error: 'ID inválido.' });
  }

  try {
    const existing = await salaRepository.findById(id);
    if (!existing) {
      return res.status(404).json({ error: 'Sala não encontrada.' });
    }

    const reservationsCount = await reservationRepository.countByClassId(id);
    if (reservationsCount > 0) {
      return res.status(409).json({
        error: 'Não é possível excluir uma sala que possui reservas vinculadas.',
        message: 'Não é possível excluir uma sala que possui reservas vinculadas.',
      });
    }

    const result = await salaRepository.deleteById(id);
    if (!result.rowsAffected) {
      return res.status(404).json({ error: 'Sala não encontrada.' });
    }

    return res.status(200).json({ message: 'Sala excluída com sucesso!' });
  } catch (err) {
    return next(err);
  }
};

module.exports = {
  createClass,
  deleteClass,
  getClasses,
  updateClass,
};
