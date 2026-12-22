const userRepository = require('../repositories/userRepository');
const { sendAccountStatusEmail } = require('../services/emailService');
const { onlabUrl } = require('../config/appConfig');
const { toPublicTeacher, toSafeUser } = require('../utils/userSerializers');

const MIN_APPROVED_ADMINS = 2;

exports.getPendingUsers = async (req, res) => {
  try {
    const rows = await userRepository.findPending();
    return res.status(200).json(rows.map(toSafeUser));
  } catch {
    return res.status(500).json({ error: 'Erro ao buscar usuários pendentes' });
  }
};

exports.approveUser = async (req, res) => {
  const id = Number(req.params.id);
  if (Number.isNaN(id)) {
    return res.status(400).json({ error: 'ID inválido' });
  }

  try {
    const user = await userRepository.findById(id);
    if (!user) {
      return res.status(404).json({ error: 'Usuário não encontrado' });
    }

    const result = await userRepository.approveById(id);
    if (!result.rowsAffected) {
      return res.status(404).json({ error: 'Usuário não encontrado' });
    }

    await sendAccountStatusEmail({
      to: user.email,
      name: user.name,
      approved: true,
      loginUrl: `${onlabUrl}/login`,
    });

    return res.status(200).json({ message: 'Usuário aprovado com sucesso' });
  } catch {
    return res.status(500).json({ error: 'Erro ao aprovar usuário' });
  }
};

exports.rejectUser = async (req, res) => {
  const id = Number(req.params.id);
  if (Number.isNaN(id)) {
    return res.status(400).json({ error: 'ID inválido' });
  }

  try {
    const user = await userRepository.findById(id);
    if (!user) {
      return res.status(404).json({ error: 'Usuário não encontrado' });
    }

    if (Number(user.is_owner || 0) === 1) {
      return res.status(403).json({
        error: 'Não é possível excluir a administradora principal do sistema.',
        message: 'Não é possível excluir a administradora principal do sistema.',
      });
    }

    if (user.approved === 1 && user.role === 'admin') {
      const adminCount = await userRepository.countApprovedAdmins();
      if (adminCount <= MIN_APPROVED_ADMINS) {
        return res.status(409).json({
          error: 'É necessário manter ao menos dois administradores ativos no sistema.',
          message: 'É necessário manter ao menos dois administradores ativos no sistema.',
        });
      }
    }

    const result = await userRepository.deleteById(id);
    if (!result.rowsAffected) {
      return res.status(404).json({ error: 'Usuário não encontrado' });
    }

    await sendAccountStatusEmail({
      to: user.email,
      name: user.name,
      approved: false,
      loginUrl: `${onlabUrl}/login`,
    });

    return res.status(200).json({ message: 'Usuário rejeitado com sucesso' });
  } catch {
    return res.status(500).json({ error: 'Erro ao rejeitar usuário' });
  }
};

exports.getApprovedUsers = async (req, res) => {
  try {
    const rows = await userRepository.findApproved();
    return res.status(200).json(rows.map(toSafeUser));
  } catch {
    return res.status(500).json({ error: 'Erro ao buscar usuários aprovados' });
  }
};

exports.changeUserRole = async (req, res) => {
  const id = Number(req.params.id);
  const { role } = req.body;

  if (Number.isNaN(id)) {
    return res.status(400).json({ error: 'ID inválido', message: 'ID inválido' });
  }

  if (id === Number(req.user.id)) {
    return res.status(403).json({
      error: 'Você não pode alterar o próprio papel.',
      message: 'Você não pode alterar o próprio papel.',
    });
  }

  try {
    const targetUser = await userRepository.findById(id);
    if (!targetUser) {
      return res
        .status(404)
        .json({ error: 'Usuário não encontrado', message: 'Usuário não encontrado' });
    }

    if (Number(targetUser.is_owner || 0) === 1 && role !== 'admin') {
      return res.status(403).json({
        error: 'Não é possível remover o papel de administrador da administradora principal.',
        message: 'Não é possível remover o papel de administrador da administradora principal.',
      });
    }

    if (targetUser.role === 'admin' && targetUser.approved === 1 && role !== 'admin') {
      const adminCount = await userRepository.countApprovedAdmins();
      if (adminCount <= MIN_APPROVED_ADMINS) {
        return res.status(409).json({
          error: 'É necessário manter ao menos dois administradores ativos no sistema.',
          message: 'É necessário manter ao menos dois administradores ativos no sistema.',
        });
      }
    }

    const result = await userRepository.updateRoleById(id, role);
    if (!result.rowsAffected) {
      return res.status(404).json({ error: 'Usuário não encontrado' });
    }

    return res.status(200).json({ message: 'Função do usuário alterada com sucesso' });
  } catch {
    return res.status(500).json({ error: 'Erro ao alterar função do usuário' });
  }
};

exports.getApprovedTeachers = async (req, res) => {
  try {
    const rows = await userRepository.findApprovedTeachers();
    return res.status(200).json({ data: rows.map(toPublicTeacher) });
  } catch {
    return res.status(500).json({ error: 'Erro ao buscar professores' });
  }
};
