import { Component, OnInit, ChangeDetectionStrategy } from '@angular/core';
import { Location } from '@angular/common';
import { ModalController } from '@ionic/angular/lazy';
import { format } from 'date-fns';
import { finalize } from 'rxjs/operators';
import { forkJoin } from 'rxjs';
import { ApiService } from 'src/app/services/api.service';
import { NotificationService } from 'src/app/services/notification.service';
import { Sala } from 'src/app/models/sala.model';
import { Reservation } from 'src/app/models/reservation.model';
import { formatIsoDateBr, getMonthIsoDates } from 'src/app/utils/date.util';
import { DetalhesModalComponent } from './detalhes-modal/detalhes-modal.component';

@Component({
  selector: 'app-agendamentos',
  templateUrl: './agendamentos.page.html',
  styleUrls: ['./agendamentos.page.scss'],
  changeDetection: ChangeDetectionStrategy.Eager,
  standalone: false,
})
export class AgendamentosPage implements OnInit {
  salas: Sala[] = [];
  reservas: Reservation[] = [];
  diasDoMes: string[] = [];
  salaAbertaId: number | null = null;
  selectedDateRef = new Date();
  searchTerm = '';
  isLoading = false;
  errorMessage = '';

  constructor(
    private api: ApiService,
    private modalController: ModalController,
    private location: Location,
    private notificationService: NotificationService
  ) {}

  ngOnInit() {
    this.carregarDadosMes();
  }

  get mesAtualLabel(): string {
    return new Intl.DateTimeFormat('pt-BR', { month: 'long', year: 'numeric' }).format(
      this.selectedDateRef
    );
  }

  get reservasFiltradas(): Reservation[] {
    const query = this.searchTerm.trim().toLowerCase();
    if (!query) {
      return this.reservas;
    }

    return this.reservas.filter((r) =>
      [r.teacherName, r.subject, r.classYear, r.objective, r.className, r.time]
        .filter(Boolean)
        .some((value) => String(value).toLowerCase().includes(query))
    );
  }

  carregarDadosMes() {
    const mes = this.selectedDateRef.getMonth();
    const ano = this.selectedDateRef.getFullYear();
    const monthParam = format(this.selectedDateRef, 'yyyy-MM');

    this.diasDoMes = getMonthIsoDates(mes, ano);
    this.isLoading = true;
    this.errorMessage = '';

    forkJoin({
      salas: this.api.getSalas(),
      reservas: this.api.getReservations({ month: monthParam }),
    })
      .pipe(finalize(() => (this.isLoading = false)))
      .subscribe({
        next: ({ salas, reservas }) => {
          this.salas = salas;
          this.reservas = reservas;
        },
        error: () => {
          this.errorMessage =
            'Não foi possível carregar os agendamentos. O servidor pode estar iniciando, tente novamente.';
        },
      });
  }

  alterarMes(delta: number) {
    this.selectedDateRef = new Date(
      this.selectedDateRef.getFullYear(),
      this.selectedDateRef.getMonth() + delta,
      1
    );
    this.carregarDadosMes();
  }

  formatarData(dataISO: string): string {
    return formatIsoDateBr(dataISO);
  }

  contarReservasDia(salaId: number, dia: string): number {
    return this.reservasFiltradas.filter((r) => r.classId === salaId && r.date === dia).length;
  }

  toggleSala(salaId: number) {
    this.salaAbertaId = this.salaAbertaId === salaId ? null : salaId;
  }

  voltar() {
    this.location.back();
  }

  exportarCsv() {
    const lista = this.reservasFiltradas;
    if (!lista.length) {
      void this.notificationService.showToast(
        'Não há reservas neste mês para exportar.',
        'warning'
      );
      return;
    }

    const header = ['Data', 'Sala', 'Horários', 'Professor', 'Disciplina', 'Turma', 'Objetivo'];
    const escapeCsv = (val: unknown) => {
      const raw = String(val ?? '');
      const safe = /^[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw;
      return `"${safe.replace(/"/g, '""')}"`;
    };
    const rows = lista.map((r) => {
      const salaNome = r.className || this.salas.find((s) => s.id === r.classId)?.name || r.classId;
      return [
        this.formatarData(r.date),
        salaNome,
        r.time,
        r.teacherName || `#${r.teacherId}`,
        r.subject,
        r.classYear,
        r.objective,
      ]
        .map(escapeCsv)
        .join(';');
    });

    const csvContent = `\uFEFF${[header.join(';'), ...rows].join('\n')}`;
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `agendamentos-${format(this.selectedDateRef, 'yyyy-MM')}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  }

  async abrirModal(sala: Sala, data: string) {
    const modal = await this.modalController.create({
      component: DetalhesModalComponent,
      componentProps: {
        sala,
        data,
        reservas: this.reservasFiltradas,
      },
    });
    await modal.present();
  }
}
