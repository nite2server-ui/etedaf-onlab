const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const bcrypt = require('bcryptjs');
const { createClient } = require('@libsql/client');

process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = process.env.JWT_SECRET || 'sqlite-real-test-secret-0123456789abcdef';
process.env.JWT_RESET_SECRET =
  process.env.JWT_RESET_SECRET || 'sqlite-real-test-reset-secret-0123456789';
process.env.FRONTEND_URL = process.env.FRONTEND_URL || 'http://localhost:4200';
process.env.TURSO_DATABASE_URL = 'file::memory:';
process.env.TURSO_AUTH_TOKEN = 'unused-for-memory';

const db = require('../config/dbTurso');
const app = require('../server');
const { getSaoPauloDateIso } = require('../utils/reservationUtils');

const originalExecute = db.execute;
const originalTransaction = db.transaction;

let memClient;
let tempDbPath;
let server;
let baseUrl;

function extractCookies(response) {
  const setCookies = response.headers.getSetCookie ? response.headers.getSetCookie() : [];
  return setCookies.map((cookie) => cookie.split(';')[0]).join('; ');
}

async function applySchema(client) {
  const schemaPath = path.join(__dirname, '..', 'db', 'schema.sql');
  const rawSql = fs.readFileSync(schemaPath, 'utf8');
  const cleanedSql = rawSql
    .split('\n')
    .filter((line) => !line.trim().startsWith('--'))
    .join('\n');
  const statements = cleanedSql
    .split(';')
    .map((s) => s.trim())
    .filter(Boolean);

  await client.execute('PRAGMA foreign_keys = ON');
  for (const stmt of statements) {
    await client.execute(stmt);
  }
}

async function seedMemoryDb(client) {
  const adminHash = await bcrypt.hash('AdminPass123', 10);
  const teacherHash = await bcrypt.hash('TeacherPass123', 10);

  await client.execute({
    sql: 'INSERT INTO users (id, name, email, password, role, approved, is_owner, active) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
    args: [1, 'Owner Admin', 'owner@etedaf.test', adminHash, 'admin', 1, 1, 1],
  });
  await client.execute({
    sql: 'INSERT INTO users (id, name, email, password, role, approved, is_owner, active) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
    args: [2, 'Second Admin', 'admin2@etedaf.test', adminHash, 'admin', 1, 0, 1],
  });
  await client.execute({
    sql: 'INSERT INTO users (id, name, email, password, role, approved, is_owner, active) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
    args: [3, 'Third Admin', 'admin3@etedaf.test', adminHash, 'admin', 1, 0, 1],
  });
  await client.execute({
    sql: 'INSERT INTO users (id, name, email, password, role, approved, is_owner, active) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
    args: [4, 'Teacher Active', 'teacher@etedaf.test', teacherHash, 'teacher', 1, 0, 1],
  });
  await client.execute({
    sql: 'INSERT INTO users (id, name, email, password, role, approved, is_owner, active) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
    args: [5, 'Teacher Pending', 'pending@etedaf.test', teacherHash, 'teacher', 0, 0, 1],
  });
  await client.execute({
    sql: 'INSERT INTO classes (id, name, active, description) VALUES (?, ?, ?, ?)',
    args: [1, 'Laboratório de Informática', 1, 'Lab'],
  });
}

async function loginAs(email, password) {
  const res = await fetch(`${baseUrl}/api/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password }),
  });
  return { res, cookie: extractCookies(res) };
}

test.before(async () => {
  tempDbPath = path.join(os.tmpdir(), `etedaf-sqlite-real-${process.pid}-${Date.now()}.db`);
  memClient = createClient({ url: `file:${tempDbPath}` });
  await applySchema(memClient);
  await seedMemoryDb(memClient);

  db.execute = (...args) => memClient.execute(...args);
  db.transaction = (...args) => memClient.transaction(...args);

  await new Promise((resolve) => {
    server = app.listen(0, () => {
      const { port } = server.address();
      baseUrl = `http://127.0.0.1:${port}`;
      resolve();
    });
  });
});

test.after(async () => {
  db.execute = originalExecute;
  db.transaction = originalTransaction;
  if (server) {
    await new Promise((resolve) => server.close(resolve));
  }
  if (memClient) {
    memClient.close();
  }
  if (tempDbPath && fs.existsSync(tempDbPath)) {
    fs.rmSync(tempDbPath, { force: true });
  }
});

test('SQLite real: /health/ready verifica banco de dados de verdade', async () => {
  const res = await fetch(`${baseUrl}/health/ready`);
  assert.equal(res.status, 200);
  const body = await res.json();
  assert.equal(body.status, 'ready');
  assert.equal(body.database, 'ok');
});

test('SQLite real: rota legada PUT /api/auth/update-user foi removida (404)', async () => {
  const { cookie } = await loginAs('admin2@etedaf.test', 'AdminPass123');
  const res = await fetch(`${baseUrl}/api/auth/update-user`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json', Cookie: cookie },
    body: JSON.stringify({ userId: 1, approved: 0, role: 'teacher' }),
  });
  assert.equal(res.status, 404);
});

test('SQLite real: login informa conta pendente após senha válida e permite múltiplas sessões', async () => {
  const pendingRes = await fetch(`${baseUrl}/api/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: 'pending@etedaf.test', password: 'TeacherPass123' }),
  });
  assert.equal(pendingRes.status, 403);
  const pendingBody = await pendingRes.json();
  assert.equal(pendingBody.code, 'ACCOUNT_PENDING');

  // Dois logins simultâneos (celular + computador) devem manter ambos os refresh tokens válidos
  const first = await loginAs('teacher@etedaf.test', 'TeacherPass123');
  const second = await loginAs('teacher@etedaf.test', 'TeacherPass123');
  assert.equal(first.res.status, 200);
  assert.equal(second.res.status, 200);

  const refreshFirst = await fetch(`${baseUrl}/api/auth/refresh-token`, {
    method: 'POST',
    headers: { Cookie: first.cookie },
  });
  assert.equal(refreshFirst.status, 200);

  // Reuso do mesmo refresh token já consumido deve falhar (rotação atômica)
  const replayFirst = await fetch(`${baseUrl}/api/auth/refresh-token`, {
    method: 'POST',
    headers: { Cookie: first.cookie },
  });
  assert.equal(replayFirst.status, 401);
});

test('SQLite real: rejeitar bloqueia usuário já aprovado; desativar/anonimizar preserva histórico e protege owner', async () => {
  const { cookie: ownerCookie } = await loginAs('owner@etedaf.test', 'AdminPass123');
  const { cookie: admin2Cookie } = await loginAs('admin2@etedaf.test', 'AdminPass123');
  const { cookie: teacherCookie } = await loginAs('teacher@etedaf.test', 'TeacherPass123');

  // Professor cria reserva real (FK apontando para users.id = 4)
  const today = getSaoPauloDateIso();
  const reserveRes = await fetch(`${baseUrl}/api/class_reservations`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Cookie: teacherCookie },
    body: JSON.stringify({
      classId: 1,
      date: today,
      time: 'Aula 01',
      subject: 'Matemática',
      classYear: '1º DG - A',
      objective: 'Revisão',
    }),
  });
  assert.equal(reserveRes.status, 201);

  // reject não pode apagar usuário já aprovado
  const rejectApproved = await fetch(`${baseUrl}/api/users/reject/4`, {
    method: 'DELETE',
    headers: { Cookie: ownerCookie },
  });
  assert.equal(rejectApproved.status, 409);

  // outro admin não pode desativar nem anonimizar a administradora principal (is_owner = 1)
  const deactivateOwner = await fetch(`${baseUrl}/api/users/1/deactivate`, {
    method: 'PUT',
    headers: { Cookie: admin2Cookie },
  });
  assert.equal(deactivateOwner.status, 403);

  const anonymizeOwner = await fetch(`${baseUrl}/api/users/1/anonymize`, {
    method: 'POST',
    headers: { Cookie: admin2Cookie },
  });
  assert.equal(anonymizeOwner.status, 403);

  // Desativar professor preserva reserva e bloqueia login imediatamente
  const deactivateTeacher = await fetch(`${baseUrl}/api/users/4/deactivate`, {
    method: 'PUT',
    headers: { Cookie: ownerCookie },
  });
  assert.equal(deactivateTeacher.status, 200);

  const blockedLogin = await loginAs('teacher@etedaf.test', 'TeacherPass123');
  assert.equal(blockedLogin.res.status, 403);

  // Anonimizar professor (LGPD) mantém integridade da reserva com nome anonimizado
  const anonTeacher = await fetch(`${baseUrl}/api/users/4/anonymize`, {
    method: 'POST',
    headers: { Cookie: ownerCookie },
  });
  assert.equal(anonTeacher.status, 200);

  const reservationsRes = await fetch(`${baseUrl}/api/class_reservations?date=${today}`, {
    headers: { Cookie: ownerCookie },
  });
  assert.equal(reservationsRes.status, 200);
  const rows = await reservationsRes.json();
  assert.equal(rows.length, 1);
  assert.equal(rows[0].teacherName, 'Usuário Anonimizado #4');

  // Conta anonimizada não pode ser reativada
  const reactivateAnon = await fetch(`${baseUrl}/api/users/4/reactivate`, {
    method: 'PUT',
    headers: { Cookie: ownerCookie },
  });
  assert.equal(reactivateAnon.status, 409);
});

test('SQLite real: valida data civil real, horários oficiais e janela semanal sem passado', async () => {
  const { cookie } = await loginAs('owner@etedaf.test', 'AdminPass123');

  // Data civil impossível
  const invalidDate = await fetch(`${baseUrl}/api/class_reservations`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Cookie: cookie },
    body: JSON.stringify({
      classId: 1,
      date: '2026-02-31',
      time: 'Aula 02',
      subject: 'Física',
      classYear: '1º DG - A',
      objective: 'Teste',
    }),
  });
  assert.equal(invalidDate.status, 400);

  // Horário fora da lista oficial ("Aula 1" em vez de "Aula 01")
  const today = getSaoPauloDateIso();
  const invalidSlot = await fetch(`${baseUrl}/api/class_reservations`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Cookie: cookie },
    body: JSON.stringify({
      classId: 1,
      date: today,
      time: 'Aula 1',
      subject: 'Física',
      classYear: '1º DG - A',
      objective: 'Teste',
    }),
  });
  assert.equal(invalidSlot.status, 400);

  // Janela semanal bloqueando data passada quando ENFORCE_BOOKING_WINDOW=true
  process.env.ENFORCE_BOOKING_WINDOW = 'true';
  try {
    const pastDate = await fetch(`${baseUrl}/api/class_reservations`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: cookie },
      body: JSON.stringify({
        classId: 1,
        date: '2025-01-10',
        time: 'Aula 03',
        subject: 'Física',
        classYear: '1º DG - A',
        objective: 'Passado',
      }),
    });
    assert.equal(pastDate.status, 400);
  } finally {
    delete process.env.ENFORCE_BOOKING_WINDOW;
  }
});
