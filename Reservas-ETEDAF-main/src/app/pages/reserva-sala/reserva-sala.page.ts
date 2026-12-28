import { Component, OnInit, ChangeDetectionStrategy } from '@angular/core';
import { Router } from '@angular/router';
import { Location } from '@angular/common';
import { finalize } from 'rxjs/operators';
import { ApiService } from '../../services/api.service';
import { NotificationService } from '../../services/notification.service';
import { Sala } from '../../models/sala.model';

@Component({
  selector: 'app-reserva-sala',
  templateUrl: './reserva-sala.page.html',
  styleUrls: ['./reserva-sala.page.scss'],
  changeDetection: ChangeDetectionStrategy.Eager,
  standalone: false,
})
export class ReservaSalaPage implements OnInit {
  salas: Sala[] = [];
  carregando = true;
  erroCarregamento = '';

  constructor(
    private apiService: ApiService,
    private router: Router,
    private location: Location,
    private notificationService: NotificationService
  ) {}

  ngOnInit() {
    this.carregarSalas();
  }

  carregarSalas() {
    this.carregando = true;
    this.erroCarregamento = '';
    this.apiService
      .getSalas(true)
      .pipe(finalize(() => (this.carregando = false)))
      .subscribe({
        next: (data) => {
          this.salas = data;
        },
        error: () => {
          this.erroCarregamento =
            'Não foi possível carregar as salas. O servidor pode estar iniciando.';
          void this.notificationService.showToast(
            'Erro ao buscar salas. O servidor pode estar iniciando, tente novamente.',
            'danger'
          );
        },
      });
  }

  selecionarSala(id: number, nome: string) {
    this.router.navigateByUrl(`/onlab/home/reserva-sala/${id}/calendario`, { state: { nome } });
  }

  voltar() {
    this.location.back();
  }
}
