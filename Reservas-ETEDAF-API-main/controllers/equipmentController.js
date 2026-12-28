const equipmentRepository = require('../repositories/equipmentRepository');
const equipmentReservationRepository = require('../repositories/equipmentReservationRepository');

const getEquipments = async (req, res, next) => {
  try {
    const onlyActive = req.query.onlyActive === 'true';
    const type =
      req.query.type === 'projector' || req.query.type === 'speaker' ? req.query.type : undefined;
    const rows = await equipmentRepository.findAll({ onlyActive, type });
    return res.status(200).json(rows);
  } catch (err) {
    return next(err);
  }
};

const createEquipment = async (req, res, next) => {
  const { code, name, type, active, description } = req.body;

  try {
    const duplicate = await equipmentRepository.findByCode(code);
    if (duplicate) {
      return res.status(409).json({
        error: 'Já existe um equipamento cadastrado com este código.',
        message: 'Já existe um equipamento cadastrado com este código.',
      });
    }

    const result = await equipmentRepository.create({ code, name, type, active, description });
    if (!result.rowsAffected) {
      return res.status(500).json({ error: 'Erro ao cadastrar equipamento.' });
    }

    return res.status(201).json({ message: 'Equipamento cadastrado com sucesso!' });
  } catch (err) {
    return next(err);
  }
};

const updateEquipment = async (req, res, next) => {
  const id = Number(req.params.id);
  const { code, name, type, active, description } = req.body;

  if (Number.isNaN(id)) {
    return res.status(400).json({ error: 'ID inválido.' });
  }

  try {
    const existing = await equipmentRepository.findById(id);
    if (!existing) {
      return res.status(404).json({ error: 'Equipamento não encontrado.' });
    }

    const nextCode = code ?? existing.code;
    const duplicate = await equipmentRepository.findByCode(nextCode);
    if (duplicate && Number(duplicate.id) !== id) {
      return res.status(409).json({
        error: 'Já existe outro equipamento cadastrado com este código.',
        message: 'Já existe outro equipamento cadastrado com este código.',
      });
    }

    const result = await equipmentRepository.update(id, {
      code: nextCode,
      name: name ?? existing.name,
      type: type ?? existing.type,
      active: typeof active === 'number' ? active : existing.active,
      description: description !== undefined ? description : existing.description,
    });
    if (!result.rowsAffected) {
      return res.status(404).json({ error: 'Equipamento não encontrado.' });
    }

    return res.status(200).json({ message: 'Equipamento atualizado com sucesso!' });
  } catch (err) {
    return next(err);
  }
};

const deleteEquipment = async (req, res, next) => {
  const id = Number(req.params.id);

  if (Number.isNaN(id)) {
    return res.status(400).json({ error: 'ID inválido.' });
  }

  try {
    const existing = await equipmentRepository.findById(id);
    if (!existing) {
      return res.status(404).json({ error: 'Equipamento não encontrado.' });
    }

    const reservationsCount = await equipmentReservationRepository.countByEquipmentId(id);
    if (reservationsCount > 0) {
      return res.status(409).json({
        error: 'Não é possível excluir um equipamento que possui reservas vinculadas.',
        message: 'Não é possível excluir um equipamento que possui reservas vinculadas.',
      });
    }

    const result = await equipmentRepository.deleteById(id);
    if (!result.rowsAffected) {
      return res.status(404).json({ error: 'Equipamento não encontrado.' });
    }

    return res.status(200).json({ message: 'Equipamento excluído com sucesso!' });
  } catch (err) {
    return next(err);
  }
};

module.exports = {
  createEquipment,
  deleteEquipment,
  getEquipments,
  updateEquipment,
};
