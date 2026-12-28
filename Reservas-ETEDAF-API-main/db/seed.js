require('dotenv').config();
const bcrypt = require('bcryptjs');
const db = require('../config/dbTurso');

async function seed() {
  if (process.env.NODE_ENV === 'production' && process.env.ALLOW_PROD_SEED !== 'true') {
    throw new Error(
      'db:seed bloqueado em produção (NODE_ENV=production) para impedir criação de senhas padrão.'
    );
  }

  const existingUsers = await db.execute('SELECT COUNT(*) AS total FROM users');
  if (Number(existingUsers.rows[0]?.total || 0) === 0) {
    const adminPass = await bcrypt.hash(process.env.SEED_ADMIN_PASSWORD || 'Admin@1234', 10);
    const teacherPass = await bcrypt.hash(
      process.env.SEED_TEACHER_PASSWORD || 'Professor@1234',
      10
    );

    await db.execute({
      sql: 'INSERT INTO users (name, email, password, role, approved) VALUES (?, ?, ?, ?, ?)',
      args: ['Admin Principal', 'admin1@etedaf.edu.br', adminPass, 'admin', 1],
    });
    await db.execute({
      sql: 'INSERT INTO users (name, email, password, role, approved) VALUES (?, ?, ?, ?, ?)',
      args: ['Admin Secundário', 'admin2@etedaf.edu.br', adminPass, 'admin', 1],
    });
    await db.execute({
      sql: 'INSERT INTO users (name, email, password, role, approved) VALUES (?, ?, ?, ?, ?)',
      args: ['Professor Teste', 'professor@etedaf.edu.br', teacherPass, 'teacher', 1],
    });
    console.log('Seeded initial admin and teacher test accounts.');
  } else {
    console.log('Users table already populated, skipping user seed.');
  }

  const initialRooms = [
    ['LabMóvel', 'Laboratório móvel com notebooks'],
    ['Laboratório de Informática', 'Computadores de mesa e projetor'],
    ['Auditório', 'Espaço para apresentações e palestras'],
    ['Espaço CRIA', 'Espaço de inovação e projetos'],
    ['Laboratório de Ciências', 'Laboratório para aulas práticas de ciências'],
    ['Segurança do Trabalho', 'Sala/laboratório técnico de Segurança do Trabalho'],
  ];

  let addedRooms = 0;
  for (const [name, description] of initialRooms) {
    const existing = await db.execute({
      sql: 'SELECT id FROM classes WHERE name = ?',
      args: [name],
    });
    if (existing.rows.length === 0) {
      await db.execute({
        sql: 'INSERT INTO classes (name, active, description) VALUES (?, 1, ?)',
        args: [name, description],
      });
      addedRooms += 1;
    }
  }
  if (addedRooms > 0) {
    console.log(`Seeded ${addedRooms} initial room(s).`);
  } else {
    console.log('Initial rooms already populated, skipping room seed.');
  }

  const existingEquipments = await db.execute('SELECT COUNT(*) AS total FROM equipments');
  if (Number(existingEquipments.rows[0]?.total || 0) === 0) {
    const initialEquipments = [
      ['P1', 'Projetor 1', 'projector', 'Projetor multimídia 1'],
      ['P2', 'Projetor 2', 'projector', 'Projetor multimídia 2'],
      ['P3', 'Projetor 3', 'projector', 'Projetor multimídia 3'],
      ['P4', 'Projetor 4', 'projector', 'Projetor multimídia 4'],
      ['C1', 'Caixa de Som 1', 'speaker', 'Caixa de som portátil 1'],
      ['C2', 'Caixa de Som 2', 'speaker', 'Caixa de som portátil 2'],
      ['C3', 'Caixa de Som 3', 'speaker', 'Caixa de som portátil 3'],
    ];

    for (const [code, name, type, description] of initialEquipments) {
      await db.execute({
        sql: 'INSERT INTO equipments (code, name, type, active, description) VALUES (?, ?, ?, 1, ?)',
        args: [code, name, type, description],
      });
    }
    console.log('Seeded initial equipments.');
  } else {
    console.log('Equipments table already populated, skipping equipment seed.');
  }
}

seed().catch((err) => {
  console.error('Seed failed:', err);
  process.exit(1);
});
