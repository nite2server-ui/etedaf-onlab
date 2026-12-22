const db = require('../config/dbTurso');

async function findByEmail(email) {
  const result = await db.execute({
    sql: 'SELECT id, name, email, password, role, approved, is_owner FROM users WHERE email = ?',
    args: [email],
  });
  return result.rows[0] || null;
}

async function findById(id) {
  const result = await db.execute({
    sql: 'SELECT id, name, email, password, role, approved, is_owner FROM users WHERE id = ?',
    args: [id],
  });
  return result.rows[0] || null;
}

async function create({ name, email, passwordHash, role = 'teacher', approved = 0 }) {
  return db.execute({
    sql: 'INSERT INTO users (name, email, password, role, approved) VALUES (?, ?, ?, ?, ?)',
    args: [name, email, passwordHash, role, approved],
  });
}

async function updatePassword(userId, passwordHash) {
  return db.execute({
    sql: 'UPDATE users SET password = ? WHERE id = ?',
    args: [passwordHash, userId],
  });
}

async function updateApprovalAndRole(userId, approved, role) {
  return db.execute({
    sql: 'UPDATE users SET approved = ?, role = ? WHERE id = ?',
    args: [approved, role, userId],
  });
}

async function findPending() {
  const result = await db.execute({
    sql: `
      SELECT id, name, email, role, approved, is_owner
      FROM users
      WHERE approved = 0
      ORDER BY name ASC
    `,
    args: [],
  });
  return result.rows || [];
}

async function findApproved() {
  const result = await db.execute({
    sql: `
      SELECT id, name, email, role, approved, is_owner
      FROM users
      WHERE approved = 1
      ORDER BY name ASC
    `,
    args: [],
  });
  return result.rows || [];
}

async function findApprovedTeachers() {
  const result = await db.execute({
    sql: `
      SELECT id, name
      FROM users
      WHERE approved = 1
      ORDER BY name ASC
    `,
    args: [],
  });
  return result.rows || [];
}

async function approveById(id) {
  return db.execute({
    sql: 'UPDATE users SET approved = 1 WHERE id = ?',
    args: [id],
  });
}

async function deleteById(id) {
  return db.execute({
    sql: 'DELETE FROM users WHERE id = ?',
    args: [id],
  });
}

async function updateRoleById(id, role) {
  return db.execute({
    sql: 'UPDATE users SET role = ? WHERE id = ?',
    args: [role, id],
  });
}

async function countApprovedAdmins() {
  const result = await db.execute({
    sql: "SELECT COUNT(*) AS total FROM users WHERE role = 'admin' AND approved = 1",
    args: [],
  });
  return Number(result.rows[0]?.total || 0);
}

module.exports = {
  approveById,
  countApprovedAdmins,
  create,
  deleteById,
  findApproved,
  findApprovedTeachers,
  findByEmail,
  findById,
  findPending,
  updateApprovalAndRole,
  updatePassword,
  updateRoleById,
};
