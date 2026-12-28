import { ActivatedRoute, Router } from '@angular/router';
import {
  Component,
  ElementRef,
  OnDestroy,
  OnInit,
  ViewChild,
  ChangeDetectionStrategy,
} from '@angular/core';
import { Location } from '@angular/common';
import {
  EMPTY,
  catchError,
  finalize,
  forkJoin,
  map,
  Subject,
  switchMap,
  take,
  takeUntil,
} from 'rxjs';
import { format } from 'date-fns';
import { ptBR } from 'date-fns/locale';
import { Keyboard } from '@capacitor/keyboard';
import { Capacitor, PluginListenerHandle } from '@capacitor/core';
import { IonContent } from '@ionic/angular/lazy';
import { ApiService } from 'src/app/services/api.service';
import { AuthService } from 'src/app/services/auth.service';
import { NotificationService } from 'src/app/services/notification.service';
import { AULAS_DISPONIVEIS, TURMAS_DISPONIVEIS } from 'src/app/constants/horarios.constants';
import { Reservation } from 'src/app/models/reservation.model';
import {
  getSaoPauloTimestamp,
  getWeeklyBookingWindow,
  parseTimeSlots,
} from 'src/app/utils/date.util';

@Component({
  selector: 'app-calendario',
  templateUrl: './calendario.page.html',
  styleUrls: ['./calendario.page.scss'],
  changeDetection: ChangeDetectionStrategy.Eager,
  standalone: false,
})
export class CalendarioPage implements OnInit, OnDestroy {
  keyboardHeight = 0;
  breadcrumb = 'ETEDAF > Reserva de Salas';
  salaId = 0;
  selectedDate = '';
  salaNome: string | null = null;

  minDate = '';
  maxDate = '';

  exibirAulas = false;
  exibirAulasReservadas = false;
  aulasReservadasUsuario: string[] = [];
  aulasSelecionadasParaCancelar: string[] = [];

  aulasDisponiveis: string[] = [...AULAS_DISPONIVEIS];
  aulasOcupadasPorOutros: { aula: string; professor: string }[] = [];
  aulasSelecionadas: string[] = [];
  carregandoHorarios = false;
  erroHorarios = '';
  componenteCurricular = '';
  anoTurma = '';
  objetivo = '';

  aulasExibidas: { nome: string; reservada: boolean }[] = [];
  turmas: string[] = [...TURMAS_DISPONIVEIS];

  private dateRefreshTimer: ReturnType<typeof setInterval> | null = null;
  private keyboardListeners: PluginListenerHandle[] = [];
  private dateSelection$ = new Subject<string>();
  private destroy$ = new Subject<void>();

  @ViewChild('componenteCurricularInput', { read: ElementRef })
  componenteCurricularInput!: ElementRef;
  @ViewChild('selectedDatePanel', { read: ElementRef })
  selectedDatePanel?: ElementRef<HTMLElement>;
  @ViewChild('bookingPanel', { read: ElementRef })
  bookingPanel?: ElementRef<HTMLElement>;
  @ViewChild('cancelPanel', { read: ElementRef })
  cancelPanel?: ElementRef<HTMLElement>;
  @ViewChild('bookingForm', { read: ElementRef })
  bookingForm?: ElementRef<HTMLElement>;
  @ViewChild(IonContent) ionContent!: IonContent;

  constructor(
    private route: ActivatedRoute,
    private router: Router,
    private location: Location,
    private apiService: ApiService,
    private authService: AuthService,
    private notificationService: NotificationService
  ) {}

  ngOnInit() {
    this.calcularDatas();
    void this.setupKeyboardListeners();

    const navigationState = this.router.getCurrentNavigation()?.extras.state;
    this.salaNome = navigationState?.['nome'] || null;
    if (this.salaNome) {
      this.breadcrumb += ` > ${this.salaNome}`;
    }

    const id = this.route.snapshot.paramMap.get('id');
    if (id) {
      this.salaId = Number(id);
    }

    this.dateSelection$
      .pipe(
        switchMap((dateIso) => {
          this.carregandoHorarios = true;
          this.erroHorarios = '';
          this.aulasDisponiveis = [];
          this.aulasReservadasUsuario = [];
          this.aulasOcupadasPorOutros = [];

          return this.authService.getCurrentUser().pipe(
            take(1),
            switchMap((user) => {
              if (!user) {
                return EMPTY;
              }
              return this.apiService.getReservationsByDate(dateIso, this.salaId).pipe(
                map((reservas) => ({ reservas, userId: user.id, dateIso })),
                catchError(() => {
                  this.erroHorarios = 'Não foi possível consultar os horários para esta data.';
                  void this.notificationService.showToast(
                    'Erro ao consultar horários disponíveis para esta data.',
                    'danger'
                  );
                  return EMPTY;
                }),
                finalize(() => {
                  this.carregandoHorarios = false;
                })
              );
            })
          );
        }),
        takeUntil(this.destroy$)
      )
      .subscribe(({ reservas, userId, dateIso }) => {
        if (dateIso !== this.selectedDate) {
          return;
        }
        const reservasDoDia = reservas.filter(
          (reserva: Reservation) => reserva.date === dateIso && reserva.classId === this.salaId
        );

        const aulasReservadasUsuario = reservasDoDia
          .filter((reserva) => reserva.teacherId === userId)
          .flatMap((reserva) => parseTimeSlots(reserva.time));

        const ocupadasOutros: { aula: string; professor: string }[] = [];
        for (const reserva of reservasDoDia.filter((r) => r.teacherId !== userId)) {
          const professor = reserva.teacherName || `Professor #${reserva.teacherId}`;
          for (const slot of parseTimeSlots(reserva.time)) {
            ocupadasOutros.push({ aula: slot, professor });
          }
        }
        const aulasReservadasOutros = ocupadasOutros.map((item) => item.aula);

        this.aulasReservadasUsuario = aulasReservadasUsuario;
        this.aulasOcupadasPorOutros = ocupadasOutros;
        this.aulasDisponiveis = AULAS_DISPONIVEIS.filter(
          (aula) => !aulasReservadasOutros.includes(aula) && !aulasReservadasUsuario.includes(aula)
        );

        this.aulasExibidas = this.aulasDisponiveis.map((aula) => ({
          nome: aula,
          reservada: aulasReservadasUsuario.includes(aula),
        }));
      });

    this.dateRefreshTimer = setInterval(() => {
      this.calcularDatas();
    }, 60000);
  }

  ngOnDestroy() {
    if (this.dateRefreshTimer) {
      clearInterval(this.dateRefreshTimer);
      this.dateRefreshTimer = null;
    }

    for (const listener of this.keyboardListeners) {
      void listener.remove();
    }
    this.keyboardListeners = [];
    document.documentElement.style.removeProperty('--keyboard-height');

    this.destroy$.next();
    this.destroy$.complete();
  }

  private async setupKeyboardListeners() {
    if (!Capacitor.isNativePlatform()) {
      return;
    }

    try {
      const showListener = await Keyboard.addListener('keyboardWillShow', (info) => {
        this.keyboardHeight = info.keyboardHeight;
        document.documentElement.style.setProperty('--keyboard-height', `${info.keyboardHeight}px`);
      });
      const hideListener = await Keyboard.addListener('keyboardWillHide', () => {
        document.documentElement.style.removeProperty('--keyboard-height');
      });
      this.keyboardListeners.push(showListener, hideListener);
    } catch {
      // Ignore on unsupported environments
    }
  }

  calcularDatas() {
    const windowRange = getWeeklyBookingWindow();
    this.minDate = windowRange.minDate;
    this.maxDate = windowRange.maxDate;
  }

  onDateSelected(event: { detail?: { value?: string | string[] | null } }) {
    const rawDateStr = event?.detail?.value;
    if (!rawDateStr || typeof rawDateStr !== 'string') {
      return;
    }

    const dateOnlyStr = rawDateStr.split('T')[0];
    const [year, month, day] = dateOnlyStr.split('-').map(Number);
    const rawDate = new Date(year, month - 1, day);

    this.selectedDate = format(rawDate, 'yyyy-MM-dd', { locale: ptBR });
    this.exibirAulas = false;
    this.exibirAulasReservadas = false;
    this.aulasSelecionadas = [];
    this.aulasSelecionadasParaCancelar = [];
    this.componenteCurricular = '';
    this.anoTurma = '';
    this.objetivo = '';
    this.scrollToSection(() => this.selectedDatePanel);
    this.dateSelection$.next(this.selectedDate);
  }

  recarregarHorarios() {
    if (this.selectedDate) {
      this.dateSelection$.next(this.selectedDate);
    }
  }

  async cancelarAulasSelecionadas() {
    if (!this.selectedDate || !this.salaId || this.aulasSelecionadasParaCancelar.length === 0) {
      await this.notificationService.showToast(
        'Selecione ao menos um horário para cancelar.',
        'warning'
      );
      return;
    }

    const confirmed = await this.notificationService.confirm({
      header: 'Cancelar reserva',
      message: `Deseja cancelar os horários selecionados (${this.aulasSelecionadasParaCancelar.join(', ')})?`,
      confirmText: 'Cancelar horários',
      destructive: true,
    });

    if (!confirmed) {
      return;
    }

    this.authService
      .getCurrentUser()
      .pipe(
        take(1),
        switchMap((user) => {
          if (!user) {
            return EMPTY;
          }
          return this.apiService
            .getReservationsByDate(this.selectedDate, this.salaId)
            .pipe(map((reservas) => ({ reservas, userId: user.id })));
        }),
        takeUntil(this.destroy$)
      )
      .subscribe({
        next: ({ reservas, userId }) => {
          const reservasUsuario = reservas.filter(
            (reserva) => reserva.date === this.selectedDate && reserva.teacherId === userId
          );

          if (!reservasUsuario.length) {
            void this.notificationService.showToast(
              'Nenhuma reserva do usuário foi encontrada para este dia.',
              'warning'
            );
            return;
          }

          const operations = reservasUsuario
            .map((reservaUsuario) => {
              const slots = parseTimeSlots(reservaUsuario.time);
              const novasAulas = slots.filter(
                (aula) => !this.aulasSelecionadasParaCancelar.includes(aula)
              );

              if (novasAulas.length === slots.length) {
                return null;
              }

              if (novasAulas.length > 0) {
                return this.apiService.updateReservation(reservaUsuario.id, {
                  time: novasAulas.join(', '),
                });
              }

              return this.apiService.deleteReservation(reservaUsuario.id);
            })
            .filter((op): op is NonNullable<typeof op> => op !== null);

          if (!operations.length) {
            return;
          }

          forkJoin(operations)
            .pipe(takeUntil(this.destroy$))
            .subscribe({
              next: async () => {
                await this.notificationService.showToast(
                  'Reserva atualizada/cancelada com sucesso!',
                  'success'
                );
                this.resetForm();
              },
              error: async (err) => {
                const msg = err?.error?.message || 'Erro ao cancelar reserva.';
                await this.notificationService.showToast(msg, 'danger');
              },
            });
        },
        error: async () => {
          await this.notificationService.showToast('Erro ao buscar reservas.', 'danger');
        },
      });
  }

  abrirOpcoesAulas() {
    this.exibirAulas = true;
    this.exibirAulasReservadas = false;
    this.aulasSelecionadasParaCancelar = [];
    this.scrollToSection(() => this.bookingPanel);
  }

  abrirOpcoesCancelamento() {
    this.exibirAulasReservadas = true;
    this.exibirAulas = false;
    this.scrollToSection(() => this.cancelPanel);
  }

  onAulasSelecionadasChange() {
    if (this.aulasSelecionadas.length > 0) {
      this.scrollToSection(() => this.bookingForm);
    }
  }

  agendar() {
    const reserva = {
      classId: this.salaId,
      date: this.selectedDate,
      time: this.aulasSelecionadas.join(', '),
      subject: this.componenteCurricular.trim(),
      classYear: this.anoTurma,
      objective: this.objetivo.trim(),
      createdAt: getSaoPauloTimestamp(),
    };

    this.apiService
      .createReservation(reserva)
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: async () => {
          await this.notificationService.showToast('Reserva realizada com sucesso!', 'success');
          this.resetForm();
        },
        error: async (error) => {
          const msg =
            error?.error?.message ||
            error?.error?.error ||
            'Erro ao realizar a reserva. Tente novamente.';
          await this.notificationService.showToast(msg, 'danger');
        },
      });
  }

  voltar() {
    this.location.back();
  }

  resetForm() {
    this.selectedDate = '';
    this.exibirAulas = false;
    this.aulasSelecionadas = [];
    this.componenteCurricular = '';
    this.anoTurma = '';
    this.objetivo = '';
    this.exibirAulasReservadas = false;
    this.aulasReservadasUsuario = [];
    this.aulasSelecionadasParaCancelar = [];
  }

  async scrollToInput() {
    if (!this.componenteCurricularInput?.nativeElement) {
      return;
    }

    setTimeout(async () => {
      const inputElement = this.componenteCurricularInput.nativeElement;
      const scrollEl = await this.ionContent.getScrollElement();
      const inputRect = inputElement.getBoundingClientRect();
      const inputPosition = inputRect.top + scrollEl.scrollTop;
      this.ionContent.scrollToPoint(0, inputPosition - 150, 300);
    }, 300);
  }

  private scrollToSection(getElement: () => ElementRef<HTMLElement> | undefined) {
    setTimeout(async () => {
      const target = getElement()?.nativeElement;
      if (!target || !this.ionContent) {
        return;
      }

      const scrollElement = await this.ionContent.getScrollElement();
      const targetRect = target.getBoundingClientRect();
      const targetPosition = targetRect.top + scrollElement.scrollTop;
      this.ionContent.scrollToPoint(0, Math.max(targetPosition - 96, 0), 400);
    }, 250);
  }
}
