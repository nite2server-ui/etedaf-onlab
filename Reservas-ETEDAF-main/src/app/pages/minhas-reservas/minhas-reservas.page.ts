import { Component, OnInit, ChangeDetectionStrategy } from '@angular/core';
import { Location } from '@angular/common';
import { forkJoin, of } from 'rxjs';
import { catchError, finalize } from 'rxjs/operators';
import { ApiService } from 'src/app/services/api.service';
import { NotificationService } from 'src/app/services/notification.service';
import { Reservation } from 'src/app/models/reservation.model';
import { EquipmentReservation } from 'src/app/models/equipment.model';
import { formatIsoDateBr, getTodayIsoDate } from 'src/app/utils/date.util';

@Component({
  selector: 'app-minhas-reservas',
  templateUrl: './minhas-reservas.page.html',
  styleUrls: ['./minhas-reservas.page.scss'],
  changeDetection: ChangeDetectionStrategy.Eager,
  standalone: false,
})
export class MinhasReservasPage implements OnInit {
  activeSegment: 'salas' | 'equipamentos' = 'salas';
  reservas: Reservation[] = [];
  reservasEquipamentos: EquipmentReservation[] = [];
  isLoading = false;
  salasError = '';
  equipamentosError = '';

  get todayIso(): string {
    return getTodayIsoDate();
  }

  get proximasSalas(): Reservation[] {
    return this.reservas
      .filter((r) => r.date >= this.todayIso)
      .sort((a, b) => a.date.localeCompare(b.date));
  }

  get anterioresSalas(): Reservation[] {
    return this.reservas
      .filter((r) => r.date < this.todayIso)
      .sort((a, b) => b.date.localeCompare(a.date));
  }

  get proximasEquipamentos(): EquipmentReservation[] {
    return this.reservasEquipamentos
      .filter((r) => r.date >= this.todayIso)
      .sort((a, b) => a.date.localeCompare(b.date));
  }

  get anterioresEquipamentos(): EquipmentReservation[] {
    return this.reservasEquipamentos
      .filter((r) => r.date < this.todayIso)
      .sort((a, b) => b.date.localeCompare(a.date));
  }

  constructor(
    private apiService: ApiService,
    private location: Location,
    private notificationService: NotificationService
  ) {}

  ngOnInit() {
    this.carregarMinhasReservas();
  }

  carregarMinhasReservas() {
    this.isLoading = true;
    this.salasError = '';
    this.equipamentosError = '';

    forkJoin({
      salas: this.apiService.getMyReservations().pipe(
        catchError(() => {
          this.salasError = 'Não foi possível carregar suas reservas de salas.';
          return of([] as Reservation[]);
        })
      ),
      equipamentos: this.apiService.getMyEquipmentReservations().pipe(
        catchError(() => {
          this.equipamentosError = 'Não foi possível carregar suas reservas de equipamentos.';
          return of([] as EquipmentReservation[]);
        })
      ),
    })
      .pipe(finalize(() => (this.isLoading = false)))
      .subscribe({
        next: ({ salas, equipamentos }) => {
          this.reservas = salas;
          this.reservasEquipamentos = equipamentos;
        },
      });
  }

  formatarData(dataISO: string): string {
    return formatIsoDateBr(dataISO);
  }

  getEquipmentTitle(reserva: EquipmentReservation): string {
    const items: string[] = [];
    if (reserva.projectorCode || reserva.projectorName) {
      items.push(
        reserva.projectorCode
          ? `${reserva.projectorCode}${reserva.projectorName ? ` (${reserva.projectorName})` : ''}`
          : String(reserva.projectorName)
      );
    }
    if (reserva.speakerCode || reserva.speakerName) {
      items.push(
        reserva.speakerCode
          ? `${reserva.speakerCode}${reserva.speakerName ? ` (${reserva.speakerName})` : ''}`
          : String(reserva.speakerName)
      );
    }
    return items.join(' + ') || 'Equipamento';
  }

  async cancelarReserva(reserva: Reservation) {
    const confirmed = await this.notificationService.confirm({
      header: 'Cancelar reserva',
      message: `Deseja excluir a reserva de ${reserva.className || 'Sala #' + reserva.classId} em ${this.formatarData(reserva.date)} (${reserva.time})?`,
      confirmText: 'Excluir',
      destructive: true,
    });

    if (!confirmed) {
      return;
    }

    this.apiService.deleteReservation(reserva.id).subscribe({
      next: async () => {
        await this.notificationService.showToast('Reserva cancelada com sucesso!', 'success');
        this.carregarMinhasReservas();
      },
      error: async (err) => {
        const msg = err?.error?.message || 'Erro ao cancelar reserva.';
        await this.notificationService.showToast(msg, 'danger');
      },
    });
  }

  async cancelarReservaEquipamento(reserva: EquipmentReservation) {
    const confirmed = await this.notificationService.confirm({
      header: 'Cancelar reserva',
      message: `Deseja excluir a reserva de ${this.getEquipmentTitle(reserva)} em ${this.formatarData(reserva.date)} (${reserva.time})?`,
      confirmText: 'Excluir',
      destructive: true,
    });

    if (!confirmed) {
      return;
    }

    this.apiService.deleteEquipmentReservation(reserva.id).subscribe({
      next: async () => {
        await this.notificationService.showToast(
          'Reserva de equipamento cancelada com sucesso!',
          'success'
        );
        this.carregarMinhasReservas();
      },
      error: async (err) => {
        const msg = err?.error?.message || 'Erro ao cancelar reserva de equipamento.';
        await this.notificationService.showToast(msg, 'danger');
      },
    });
  }

  voltar() {
    this.location.back();
  }
}
