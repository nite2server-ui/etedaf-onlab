function toSafeUser(user) {
  if (!user) {
    return null;
  }

  const email = String(user.email || '');

  return {
    id: user.id,
    name: user.name,
    email: user.email,
    role: user.role,
    approved: user.approved,
    isOwner: Number(user.is_owner || 0) === 1,
    active: Number(user.active ?? 1) === 1,
    isAnonymized: email.endsWith('@etedaf.invalid'),
  };
}

function toPublicTeacher(user) {
  if (!user) {
    return null;
  }

  return {
    id: user.id,
    name: user.name,
  };
}

module.exports = {
  toPublicTeacher,
  toSafeUser,
};
