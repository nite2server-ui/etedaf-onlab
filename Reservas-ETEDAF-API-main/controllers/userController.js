const crypto = require('node:crypto');
const bcrypt = require('bcryptjs');
const userRepository = require('../repositories/userRepository');
const { revokeTokens } = require('../services/tokenService');
const { sendAccountStatusEmail } = require('../services/emailService');
const { onlabUrl } = require('../config/appConfig');
const { toPublicTeacher, toSafeUser } = require('../utils/userSerializers');

const MIN_APPROVED_ADMINS = 2;

exports.getPendingUsers = async (req, res, next) => {
  try {
    const rows = await userRepository.findPending();
    return res.status(200).json(rows.map(toSafeUser));
  } catch (err) {
    return next(err);
  }
};

exports.approveUser = async (req, res, next) => {
  const id = Number(req.params.id);
  if (Number.isNaN(id)) {
    return res.status(400).json({ error: 'ID inválido', message: 'ID inválido' });
  }

  try {
    const user = await userRepository.findById(id);
    if (!user) {
      return res
        .status(404)
        .json({ error: 'Usuário não encontrado', message: 'Usuário não encontrado' });
    }

    const result = await userRepository.approveById(id);
    if (!result.rowsAffected) {
      return res
        .status(404)
        .json({ error: 'Usuário não encontrado', message: 'Usuário não encontrado' });
    }

    await sendAccountStatusEmail({
      to: user.email,
      name: user.name,
      approved: true,
      loginUrl: `${onlabUrl}/login`,
    });

    return res.status(200).json({ message: 'Usuário aprovado com sucesso' });
  } catch (err) {
    return next(err);
  }
};

exports.rejectUser = async (req, res, next) => {
  const id = Number(req.params.id);
  if (Number.isNaN(id)) {
    return res.status(400).json({ error: 'ID inválido', message: 'ID inválido' });
  }

  try {
    const user = await userRepository.findById(id);
    if (!user) {
      return res
        .status(404)
        .json({ error: 'Usuário não encontrado', message: 'Usuário não encontrado' });
    }

    if (Number(user.is_owner || 0) === 1) {
      return res.status(403).json({
        error: 'Não é possível excluir a administradora principal do sistema.',
        message: 'Não é possível excluir a administradora principal do sistema.',
      });
    }

    if (user.approved === 1) {
      return res.status(409).json({
        error:
          'Apenas cadastros pendentes podem ser rejeitados. Utilize desativar para usuários aprovados.',
        message:
          'Apenas cadastros pendentes podem ser rejeitados. Utilize desativar para usuários aprovados.',
      });
    }

    const result = await userRepository.deleteById(id);
    if (!result.rowsAffected) {
      return res
        .status(404)
        .json({ error: 'Usuário não encontrado', message: 'Usuário não encontrado' });
    }

    await sendAccountStatusEmail({
      to: user.email,
      name: user.name,
      approved: false,
      loginUrl: `${onlabUrl}/login`,
    });

    return res.status(200).json({ message: 'Usuário rejeitado com sucesso' });
  } catch (err) {
    return next(err);
  }
};

exports.getApprovedUsers = async (req, res, next) => {
  try {
    const includeInactive = req.query.includeInactive === 'true';
    const rows = await userRepository.findApproved({ includeInactive });
    return res.status(200).json(rows.map(toSafeUser));
  } catch (err) {
    return next(err);
  }
};

exports.changeUserRole = async (req, res, next) => {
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

    if (
      targetUser.role === 'admin' &&
      targetUser.approved === 1 &&
      Number(targetUser.active ?? 1) === 1 &&
      role !== 'admin'
    ) {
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
  } catch (err) {
    return next(err);
  }
};

exports.deactivateUser = async (req, res, next) => {
  const id = Number(req.params.id);
  if (Number.isNaN(id)) {
    return res.status(400).json({ error: 'ID inválido', message: 'ID inválido' });
  }

  if (id === Number(req.user.id)) {
    return res.status(403).json({
      error: 'Você não pode desativar a própria conta.',
      message: 'Você não pode desativar a própria conta.',
    });
  }

  try {
    const targetUser = await userRepository.findById(id);
    if (!targetUser) {
      return res
        .status(404)
        .json({ error: 'Usuário não encontrado', message: 'Usuário não encontrado' });
    }

    if (Number(targetUser.is_owner || 0) === 1) {
      return res.status(403).json({
        error: 'Não é possível desativar a administradora principal do sistema.',
        message: 'Não é possível desativar a administradora principal do sistema.',
      });
    }

    if (
      targetUser.role === 'admin' &&
      targetUser.approved === 1 &&
      Number(targetUser.active ?? 1) === 1
    ) {
      const adminCount = await userRepository.countApprovedAdmins();
      if (adminCount <= MIN_APPROVED_ADMINS) {
        return res.status(409).json({
          error: 'É necessário manter ao menos dois administradores ativos no sistema.',
          message: 'É necessário manter ao menos dois administradores ativos no sistema.',
        });
      }
    }

    await userRepository.setActiveById(id, false);
    await revokeTokens(id);

    return res.status(200).json({
      message: 'Conta desativada com sucesso. O histórico de reservas foi preservado.',
    });
  } catch (err) {
    return next(err);
  }
};

exports.reactivateUser = async (req, res, next) => {
  const id = Number(req.params.id);
  if (Number.isNaN(id)) {
    return res.status(400).json({ error: 'ID inválido', message: 'ID inválido' });
  }

  try {
    const targetUser = await userRepository.findById(id);
    if (!targetUser) {
      return res
        .status(404)
        .json({ error: 'Usuário não encontrado', message: 'Usuário não encontrado' });
    }

    if (String(targetUser.email || '').endsWith('@etedaf.invalid')) {
      return res.status(409).json({
        error: 'Contas anonimizadas pela LGPD não podem ser reativadas.',
        message: 'Contas anonimizadas pela LGPD não podem ser reativadas.',
      });
    }

    await userRepository.setActiveById(id, true);
    return res.status(200).json({ message: 'Conta reativada com sucesso.' });
  } catch (err) {
    return next(err);
  }
};

exports.anonymizeUser = async (req, res, next) => {
  const id = Number(req.params.id);
  if (Number.isNaN(id)) {
    return res.status(400).json({ error: 'ID inválido', message: 'ID inválido' });
  }

  if (id === Number(req.user.id)) {
    return res.status(403).json({
      error: 'Você não pode anonimizar a própria conta.',
      message: 'Você não pode anonimizar a própria conta.',
    });
  }

  try {
    const targetUser = await userRepository.findById(id);
    if (!targetUser) {
      return res
        .status(404)
        .json({ error: 'Usuário não encontrado', message: 'Usuário não encontrado' });
    }

    if (Number(targetUser.is_owner || 0) === 1) {
      return res.status(403).json({
        error: 'Não é possível anonimizar a administradora principal do sistema.',
        message: 'Não é possível anonimizar a administradora principal do sistema.',
      });
    }

    if (
      targetUser.role === 'admin' &&
      targetUser.approved === 1 &&
      Number(targetUser.active ?? 1) === 1
    ) {
      const adminCount = await userRepository.countApprovedAdmins();
      if (adminCount <= MIN_APPROVED_ADMINS) {
        return res.status(409).json({
          error: 'É necessário manter ao menos dois administradores ativos no sistema.',
          message: 'É necessário manter ao menos dois administradores ativos no sistema.',
        });
      }
    }

    const randomPasswordHash = await bcrypt.hash(crypto.randomBytes(32).toString('hex'), 10);
    await userRepository.anonymizeById(id, {
      name: `Usuário Anonimizado #${id}`,
      email: `anonimizado-${id}@etedaf.invalid`,
      passwordHash: randomPasswordHash,
    });
    await revokeTokens(id);

    return res.status(200).json({
      message: 'Dados pessoais anonimizados conforme LGPD. Integridade do histórico preservada.',
    });
  } catch (err) {
    return next(err);
  }
};

exports.getApprovedTeachers = async (req, res, next) => {
  try {
    const rows = await userRepository.findApprovedTeachers();
    return res.status(200).json({ data: rows.map(toPublicTeacher) });
  } catch (err) {
    return next(err);
  }
};
