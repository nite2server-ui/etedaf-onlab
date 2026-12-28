const { z } = require('zod');
const { areValidTimeSlots, isValidCalendarDate } = require('../utils/reservationUtils');

const validDateField = z
  .string({ required_error: 'Data é obrigatória.' })
  .regex(/^\d{4}-\d{2}-\d{2}$/, 'Data deve estar no formato YYYY-MM-DD.')
  .refine(isValidCalendarDate, 'Informe uma data válida no calendário.');

const validTimeField = z
  .string({ required_error: 'Horário é obrigatório.' })
  .trim()
  .min(1, 'Selecione ao menos um horário.')
  .refine(
    areValidTimeSlots,
    'Selecione apenas horários oficiais permitidos (ex.: Aula 01 a Noite 5).'
  );

const emailField = z
  .string({ required_error: 'Informe um e-mail válido.' })
  .trim()
  .toLowerCase()
  .email('Informe um e-mail válido.')
  .max(254, 'E-mail muito longo.');

const passwordField = z
  .string({ required_error: 'A senha é obrigatória.' })
  .min(6, 'A senha deve ter ao menos 6 caracteres.')
  .max(128, 'A senha excede o limite permitido.');

const loginSchema = z.object({
  email: emailField,
  password: z.string({ required_error: 'A senha é obrigatória.' }).min(1, 'A senha é obrigatória.'),
});

const registerSchema = z.object({
  name: z
    .string({ required_error: 'Nome é obrigatório.' })
    .trim()
    .min(2, 'Nome deve ter ao menos 2 caracteres.')
    .max(120, 'Nome muito longo.'),
  email: emailField,
  password: passwordField,
});

const forgotPasswordSchema = z.object({
  email: emailField,
});

const resetPasswordSchema = z.object({
  token: z.string({ required_error: 'Token inválido.' }).min(10, 'Token inválido.'),
  newPassword: passwordField,
});

const updateUserSchema = z.object({
  userId: z.coerce.number().int().positive('Usuário inválido.'),
  approved: z.union([z.literal(0), z.literal(1), z.boolean()]).transform((v) => (v ? 1 : 0)),
  role: z.enum(['admin', 'teacher'], { message: 'Função inválida.' }),
});

const changeRoleSchema = z.object({
  role: z.enum(['admin', 'teacher'], { message: 'Função inválida.' }),
});

const createReservationSchema = z.object({
  classId: z.coerce.number().int().positive('Sala inválida.'),
  date: validDateField,
  time: validTimeField,
  subject: z
    .string({ required_error: 'Disciplina é obrigatória.' })
    .trim()
    .min(1, 'Disciplina é obrigatória.')
    .max(120),
  classYear: z
    .string({ required_error: 'Turma é obrigatória.' })
    .trim()
    .min(1, 'Turma é obrigatória.')
    .max(80),
  objective: z
    .string({ required_error: 'Objetivo é obrigatório.' })
    .trim()
    .min(1, 'Objetivo é obrigatório.')
    .max(500),
  createdAt: z.string().trim().max(40).optional(),
});

const updateReservationSchema = z.object({
  time: validTimeField,
});

const salaSchema = z.object({
  name: z
    .string({ required_error: 'Nome da sala é obrigatório.' })
    .trim()
    .min(2, 'Nome da sala deve ter ao menos 2 caracteres.')
    .max(100, 'Nome da sala muito longo.'),
  active: z
    .union([z.literal(0), z.literal(1), z.boolean()])
    .transform((v) => (v ? 1 : 0))
    .optional()
    .default(1),
  description: z
    .string()
    .trim()
    .max(250, 'Descrição muito longa.')
    .nullable()
    .optional()
    .default(null),
});

const equipmentSchema = z.object({
  code: z
    .string({ required_error: 'Código do equipamento é obrigatório.' })
    .trim()
    .min(2, 'Código deve ter ao menos 2 caracteres.')
    .max(20, 'Código muito longo.')
    .transform((v) => v.toUpperCase()),
  name: z
    .string({ required_error: 'Nome do equipamento é obrigatório.' })
    .trim()
    .min(2, 'Nome do equipamento deve ter ao menos 2 caracteres.')
    .max(100, 'Nome do equipamento muito longo.'),
  type: z.enum(['projector', 'speaker'], { message: 'Tipo de equipamento inválido.' }),
  active: z
    .union([z.literal(0), z.literal(1), z.boolean()])
    .transform((v) => (v ? 1 : 0))
    .optional()
    .default(1),
  description: z
    .string()
    .trim()
    .max(250, 'Descrição muito longa.')
    .nullable()
    .optional()
    .default(null),
});

const optionalPositiveId = z.preprocess(
  (v) => (v === '' || v === undefined || v === null ? null : v),
  z.union([z.null(), z.coerce.number().int().positive('Equipamento inválido.')])
);

const createEquipmentReservationSchema = z
  .object({
    date: validDateField,
    time: validTimeField,
    projectorId: optionalPositiveId.optional().default(null),
    speakerId: optionalPositiveId.optional().default(null),
    createdAt: z.string().trim().max(40).optional(),
  })
  .refine((data) => Boolean(data.projectorId || data.speakerId), {
    message: 'Selecione ao menos um projetor ou uma caixa de som.',
  });

const updateEquipmentReservationSchema = z.object({
  time: validTimeField,
});

module.exports = {
  changeRoleSchema,
  createEquipmentReservationSchema,
  createReservationSchema,
  equipmentSchema,
  forgotPasswordSchema,
  loginSchema,
  registerSchema,
  resetPasswordSchema,
  salaSchema,
  updateEquipmentReservationSchema,
  updateReservationSchema,
  updateUserSchema,
};
