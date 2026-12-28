import { test, expect } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';

test.describe('Public portal, /onlab routes, legacy redirects & Accessibility (axe-core)', () => {
  test('loads the institutional portal at / with two parallel boxes and zero critical accessibility violations', async ({
    page,
  }) => {
    await page.goto('/');
    await expect(page).toHaveURL(/\/$/);

    const onLabLink = page.getByRole('link', { name: /acessar on lab/i });
    const tagLink = page.getByRole('link', { name: /acessar tag/i });
    await expect(onLabLink).toBeVisible();
    await expect(tagLink).toBeVisible();
    await expect(tagLink).toHaveAttribute('href', 'https://tag.etedaf.com.br');

    const accessibilityScanResults = await new AxeBuilder({ page })
      .withTags(['wcag2a', 'wcag2aa'])
      .analyze();
    expect(
      accessibilityScanResults.violations.filter(
        (v) => v.impact === 'critical' || v.impact === 'serious'
      )
    ).toEqual([]);

    await page.route('**/api/auth/**', (route) =>
      route.fulfill({
        status: 401,
        contentType: 'application/json',
        body: '{"message":"Unauthorized"}',
      })
    );
    await onLabLink.click();
    await expect(page).toHaveURL(/\/onlab\/login/);
  });

  test('loads /onlab/login and has zero critical accessibility violations', async ({ page }) => {
    await page.route('**/api/auth/**', (route) =>
      route.fulfill({
        status: 401,
        contentType: 'application/json',
        body: '{"message":"Unauthorized"}',
      })
    );

    await page.goto('/onlab/login');
    await expect(page).toHaveURL(/\/onlab\/login/);
    await expect(page.getByRole('button', { name: /entrar/i })).toBeVisible();

    const accessibilityScanResults = await new AxeBuilder({ page })
      .withTags(['wcag2a', 'wcag2aa'])
      .analyze();

    expect(accessibilityScanResults.violations.filter((v) => v.impact === 'critical')).toEqual([]);
  });

  test('redirects legacy routes and unauthenticated visitors to /onlab/login', async ({ page }) => {
    await page.route('**/api/auth/**', (route) =>
      route.fulfill({
        status: 401,
        contentType: 'application/json',
        body: '{"message":"Unauthorized"}',
      })
    );

    await page.goto('/login');
    await expect(page).toHaveURL(/\/onlab\/login/);

    await page.goto('/gestao');
    await expect(page).toHaveURL(/\/onlab\/login/);

    await page.goto('/minhas-reservas');
    await expect(page).toHaveURL(/\/onlab\/login/);

    await page.goto('/privacidade');
    await expect(page).toHaveURL(/\/onlab\/privacidade/);
  });

  test('redirects /reset-password without token back to /onlab/login', async ({ page }) => {
    await page.route('**/api/auth/**', (route) =>
      route.fulfill({
        status: 401,
        contentType: 'application/json',
        body: '{"message":"Unauthorized"}',
      })
    );

    await page.goto('/reset-password');
    await expect(page).toHaveURL(/\/onlab\/login/);
  });

  test('renders privacy policy page under /onlab/privacidade without critical accessibility violations', async ({
    page,
  }) => {
    await page.goto('/onlab/privacidade');
    await expect(page).toHaveURL(/\/onlab\/privacidade/);

    const results = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa']).analyze();
    expect(
      results.violations.filter((v) => v.impact === 'critical' || v.impact === 'serious')
    ).toEqual([]);
  });
});

test.describe('Authenticated user & admin flows (mocked API)', () => {
  test('authenticated user opening /onlab/login is redirected directly to /onlab/home', async ({
    page,
  }) => {
    await page.route('**/api/auth/me', (route) =>
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          id: 2,
          name: 'Prof. Maria',
          email: 'maria@etedaf.edu.br',
          role: 'teacher',
          approved: 1,
        }),
      })
    );

    await page.goto('/onlab/login');
    await expect(page).toHaveURL(/\/onlab\/home/);
    await expect(page.getByText('Minhas Reservas')).toBeVisible();
  });

  test('teacher can view Minhas Reservas and is blocked from /onlab/gestao', async ({ page }) => {
    const teacherUser = {
      id: 2,
      name: 'Prof. Maria',
      email: 'maria@etedaf.edu.br',
      role: 'teacher',
      approved: 1,
    };

    await page.route('**/api/auth/me', (route) =>
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify(teacherUser),
      })
    );
    await page.route('**/api/class_reservations*', (route) =>
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify([
          {
            id: 42,
            classId: 1,
            className: 'LabMóvel',
            date: '2026-12-20',
            time: 'Aula 01, Aula 02',
            teacherId: 2,
            teacherName: 'Prof. Maria',
            subject: 'Biologia',
            classYear: '2º DG - A',
            objective: 'Microscopia',
          },
        ]),
      })
    );
    await page.route('**/api/equipment_reservations*', (route) =>
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify([
          {
            id: 99,
            date: '2026-12-20',
            time: 'Aula 03',
            teacherId: 2,
            teacherName: 'Prof. Maria',
            projectorId: 1,
            projectorCode: 'P1',
            projectorName: 'Projetor 1',
            speakerId: null,
            speakerCode: null,
            speakerName: null,
          },
        ]),
      })
    );

    await page.goto('/onlab/home');
    await expect(page).toHaveURL(/\/onlab\/home/);
    await expect(page.getByText('Minhas Reservas')).toBeVisible();
    await expect(page.getByText('Gestão')).toHaveCount(0);

    // Teacher attempting to open /onlab/gestao is redirected back to /onlab/home
    await page.goto('/onlab/gestao');
    await expect(page).toHaveURL(/\/onlab\/home/);

    // Teacher opens /onlab/minhas-reservas and sees mocked reservation
    await page.goto('/onlab/minhas-reservas');
    await expect(page.getByText('LabMóvel')).toBeVisible();
    await expect(page.getByText(/Biologia/)).toBeVisible();
  });

  test('admin can access legacy /gestao/gerenciar-salas redirect and list rooms', async ({
    page,
  }) => {
    const adminUser = {
      id: 1,
      name: 'Coord. Carlos',
      email: 'carlos@etedaf.edu.br',
      role: 'admin',
      approved: 1,
    };

    await page.route('**/api/auth/me', (route) =>
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify(adminUser),
      })
    );
    await page.route('**/api/salas', (route) =>
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify([
          { id: 1, name: 'LabMóvel' },
          { id: 2, name: 'Laboratório de Informática' },
        ]),
      })
    );

    await page.goto('/gestao/gerenciar-salas');
    await expect(page).toHaveURL(/\/onlab\/gestao\/gerenciar-salas/);
    await expect(page.getByText('LabMóvel')).toBeVisible();
    await expect(page.getByText('Laboratório de Informática')).toBeVisible();
  });

  test('legacy /reset-password?token=... redirects preserving token, submits and goes to /onlab/login', async ({
    page,
  }) => {
    await page.route('**/api/auth/me', (route) =>
      route.fulfill({
        status: 401,
        contentType: 'application/json',
        body: '{"message":"Unauthorized"}',
      })
    );
    await page.route('**/api/auth/refresh-token', (route) =>
      route.fulfill({
        status: 401,
        contentType: 'application/json',
        body: '{"message":"Unauthorized"}',
      })
    );
    await page.route('**/api/auth/reset-password', (route) =>
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ message: 'Senha redefinida com sucesso.' }),
      })
    );

    await page.goto('/reset-password?token=valid-e2e-reset-token');
    await expect(page).toHaveURL(/\/onlab\/reset-password\?token=valid-e2e-reset-token/);

    const inputs = page.locator('ion-input input');
    await inputs.nth(0).fill('NovaSenha123');
    await inputs.nth(1).fill('NovaSenha123');
    await page.getByRole('button', { name: /redefinir senha/i }).click();

    await expect(page).toHaveURL(/\/onlab\/login/);
  });

  test('teacher can open /onlab/reserva-equipamentos, keep 3 buttons visible, book only projector, and view schedule table', async ({
    page,
  }) => {
    const teacherUser = {
      id: 2,
      name: 'Prof. Maria',
      email: 'maria@etedaf.edu.br',
      role: 'teacher',
      approved: 1,
    };

    const equipments = [
      { id: 1, code: 'P1', name: 'Projetor 1', type: 'projector', active: 1 },
      { id: 2, code: 'P2', name: 'Projetor 2', type: 'projector', active: 1 },
      { id: 3, code: 'C1', name: 'Caixa de Som 1', type: 'speaker', active: 1 },
    ];

    const reservations: Array<Record<string, unknown>> = [
      {
        id: 100,
        date: '2026-12-20',
        time: 'Aula 01',
        teacherId: 3,
        teacherName: 'Prof. Savita',
        projectorId: 1,
        projectorCode: 'P1',
        projectorName: 'Projetor 1',
        speakerId: 3,
        speakerCode: 'C1',
        speakerName: 'Caixa de Som 1',
      },
    ];

    await page.route('**/api/auth/me', (route) =>
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify(teacherUser),
      })
    );
    await page.route('**/api/equipments*', (route) =>
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify(equipments),
      })
    );
    await page.route('**/api/equipment_reservations*', async (route) => {
      if (route.request().method() === 'POST') {
        const body = route.request().postDataJSON() as {
          date: string;
          time: string;
          projectorId?: number | null;
          speakerId?: number | null;
        };
        const proj = equipments.find((e) => e.id === body.projectorId);
        const spk = equipments.find((e) => e.id === body.speakerId);
        reservations.push({
          id: 101,
          date: body.date,
          time: body.time,
          teacherId: 2,
          teacherName: 'Prof. Maria',
          projectorId: body.projectorId ?? null,
          projectorCode: proj?.code ?? null,
          projectorName: proj?.name ?? null,
          speakerId: body.speakerId ?? null,
          speakerCode: spk?.code ?? null,
          speakerName: spk?.name ?? null,
        });
        await route.fulfill({
          status: 201,
          contentType: 'application/json',
          body: JSON.stringify({ message: 'Reserva de equipamento criada com sucesso!' }),
        });
        return;
      }

      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify(reservations),
      });
    });

    await page.goto('/onlab/reserva-equipamentos');
    await expect(page).toHaveURL(/\/onlab\/reserva-equipamentos/);

    const accessibilityScanResults = await new AxeBuilder({ page })
      .withTags(['wcag2a', 'wcag2aa'])
      .analyze();
    expect(
      accessibilityScanResults.violations.filter(
        (v) => v.impact === 'critical' || v.impact === 'serious'
      )
    ).toEqual([]);

    // Select a day in the calendar datetime control
    await page.locator('ion-datetime#dataEquipamento').evaluate((el) => {
      const targetDate = '2026-12-20';
      (el as unknown as { value: string }).value = targetDate;
      el.dispatchEvent(
        new CustomEvent('ionChange', { detail: { value: targetDate }, bubbles: true })
      );
    });

    // All 3 action buttons are visible
    await expect(page.getByRole('button', { name: /escolher aulas/i })).toBeVisible();
    await expect(page.getByRole('button', { name: /cancelar reservas/i })).toBeVisible();
    await expect(page.getByRole('button', { name: /agendamentos efetuados/i })).toBeVisible();

    // Open booking modal
    await page.getByRole('button', { name: /escolher aulas/i }).click();
    const modal = page.locator('ion-modal');
    await expect(modal).toBeVisible();

    // The 3 buttons remain mounted in the page behind the modal
    await expect(page.locator('#btnEscolherAulasEq')).toBeAttached();
    await expect(page.locator('#btnCancelarReservasEq')).toBeAttached();
    await expect(page.locator('#btnAgendamentosEfetuadosEq')).toBeAttached();

    // Choose Aula 03 inside modal
    await modal.locator('#eqAulasSelect').evaluate((el) => {
      (el as unknown as { value: string[] }).value = ['Aula 03'];
      el.dispatchEvent(
        new CustomEvent('ionChange', { detail: { value: ['Aula 03'] }, bubbles: true })
      );
    });

    // Choose only projector P2 (no speaker)
    await modal.locator('#eqProjectorSelect').evaluate((el) => {
      (el as unknown as { value: number }).value = 2;
      el.dispatchEvent(new CustomEvent('ionChange', { detail: { value: 2 }, bubbles: true }));
    });

    await modal.locator('#confirmarReservaEquipamentoBtn').click();
    await expect(modal).toBeHidden();

    // Open Agendamentos efetuados table
    await page.getByRole('button', { name: /agendamentos efetuados/i }).click();
    const table = page.locator('table.schedule-table');
    await expect(table).toBeVisible();
    await expect(table.getByRole('columnheader', { name: 'Aula' })).toBeVisible();
    await expect(table.getByRole('columnheader', { name: 'Projetor' })).toBeVisible();
    await expect(table.getByRole('columnheader', { name: 'Caixa' })).toBeVisible();
    await expect(table.getByRole('columnheader', { name: 'Professor' })).toBeVisible();
    await expect(table.getByText('Prof. Savita')).toBeVisible();
    await expect(table.getByText('Prof. Maria')).toBeVisible();
    await expect(table.getByText('P2')).toBeVisible();
  });

  test('admin can access /onlab/gestao/gerenciar-equipamentos and list equipments', async ({
    page,
  }) => {
    const adminUser = {
      id: 1,
      name: 'Coord. Carlos',
      email: 'carlos@etedaf.edu.br',
      role: 'admin',
      approved: 1,
    };

    await page.route('**/api/auth/me', (route) =>
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify(adminUser),
      })
    );
    await page.route('**/api/equipments*', (route) =>
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify([
          { id: 1, code: 'P1', name: 'Projetor 1', type: 'projector', active: 1 },
          { id: 2, code: 'C1', name: 'Caixa de Som 1', type: 'speaker', active: 1 },
        ]),
      })
    );

    await page.goto('/onlab/gestao/gerenciar-equipamentos');
    await expect(page).toHaveURL(/\/onlab\/gestao\/gerenciar-equipamentos/);
    await expect(page.getByText(/P1 — Projetor 1/)).toBeVisible();
    await expect(page.getByText(/C1 — Caixa de Som 1/)).toBeVisible();
  });
});
