import { Component, OnInit, ChangeDetectionStrategy } from '@angular/core';
import { Location } from '@angular/common';
import { finalize } from 'rxjs/operators';
import { UserService } from 'src/app/services/user.service';
import { NotificationService } from 'src/app/services/notification.service';
import { UserSummary } from 'src/app/models/user.model';

@Component({
  selector: 'app-professores-cadastrados',
  templateUrl: './professores-cadastrados.page.html',
  styleUrls: ['./professores-cadastrados.page.scss'],
  changeDetection: ChangeDetectionStrategy.Eager,
  standalone: false,
})
export class ProfessoresCadastradosPage implements OnInit {
  approvedUsers: UserSummary[] = [];
  searchTerm = '';
  showInactive = false;
  isLoading = false;
  errorMessage = '';

  constructor(
    private userService: UserService,
    private location: Location,
    private notificationService: NotificationService
  ) {}

  ngOnInit() {
    this.loadApprovedUsers();
  }

  get filteredUsers(): UserSummary[] {
    const query = this.searchTerm.trim().toLowerCase();
    if (!query) {
      return this.approvedUsers;
    }

    return this.approvedUsers.filter(
      (u) => u.name.toLowerCase().includes(query) || u.email.toLowerCase().includes(query)
    );
  }

  loadApprovedUsers() {
    this.isLoading = true;
    this.errorMessage = '';
    this.userService
      .getApprovedUsers(this.showInactive)
      .pipe(finalize(() => (this.isLoading = false)))
      .subscribe({
        next: (users) => {
          this.approvedUsers = users;
        },
        error: () => {
          this.errorMessage = 'Não foi possível carregar os professores aprovados.';
        },
      });
  }

  toggleShowInactive() {
    this.showInactive = !this.showInactive;
    this.loadApprovedUsers();
  }

  getRoleLabel(role: string): string {
    return role === 'admin' ? 'Administrador' : 'Professor';
  }

  async changeRole(user: UserSummary) {
    if (user.isOwner || user.active === false) {
      return;
    }

    const newRole = user.role === 'teacher' ? 'admin' : 'teacher';
    const confirmed = await this.notificationService.confirm({
      header: 'Alterar perfil',
      message: `Deseja alterar o perfil de ${user.name} para ${newRole === 'admin' ? 'Administrador' : 'Professor'}?`,
      confirmText: 'Alterar',
    });

    if (!confirmed) {
      return;
    }

    this.userService.changeUserRole(user.id, newRole).subscribe({
      next: async () => {
        await this.notificationService.showToast('Função alterada com sucesso!', 'success');
        this.loadApprovedUsers();
      },
      error: async (err) => {
        const message =
          err?.error?.message || err?.error?.error || 'Não foi possível alterar o perfil.';
        await this.notificationService.showToast(message, 'danger');
      },
    });
  }

  async deactivateUser(user: UserSummary) {
    if (user.isOwner) {
      return;
    }

    const confirmed = await this.notificationService.confirm({
      header: 'Desativar conta',
      message: `Deseja desativar o acesso de ${user.name}? O login será bloqueado imediatamente, mas o histórico de reservas será preservado.`,
      confirmText: 'Desativar',
      destructive: true,
    });

    if (!confirmed) {
      return;
    }

    this.userService.deactivateUser(user.id).subscribe({
      next: async (res) => {
        await this.notificationService.showToast(
          res.message || 'Conta desativada com sucesso.',
          'success'
        );
        this.loadApprovedUsers();
      },
      error: async (err) => {
        const message =
          err?.error?.message || err?.error?.error || 'Não foi possível desativar a conta.';
        await this.notificationService.showToast(message, 'danger');
      },
    });
  }

  async reactivateUser(user: UserSummary) {
    const confirmed = await this.notificationService.confirm({
      header: 'Reativar conta',
      message: `Deseja reativar o acesso de ${user.name}?`,
      confirmText: 'Reativar',
    });

    if (!confirmed) {
      return;
    }

    this.userService.reactivateUser(user.id).subscribe({
      next: async (res) => {
        await this.notificationService.showToast(
          res.message || 'Conta reativada com sucesso.',
          'success'
        );
        this.loadApprovedUsers();
      },
      error: async (err) => {
        const message =
          err?.error?.message || err?.error?.error || 'Não foi possível reativar a conta.';
        await this.notificationService.showToast(message, 'danger');
      },
    });
  }

  async anonymizeUser(user: UserSummary) {
    if (user.isOwner || user.isAnonymized) {
      return;
    }

    const confirmed = await this.notificationService.confirm({
      header: 'Anonimizar dados (LGPD)',
      message: `Ação irreversível: nome, e-mail e credenciais de ${user.name} serão apagados permanentemente, preservando apenas o histórico anônimo de reservas. Deseja continuar?`,
      confirmText: 'Anonimizar definitivamente',
      destructive: true,
    });

    if (!confirmed) {
      return;
    }

    this.userService.anonymizeUser(user.id).subscribe({
      next: async (res) => {
        await this.notificationService.showToast(
          res.message || 'Conta anonimizada com sucesso.',
          'success'
        );
        this.loadApprovedUsers();
      },
      error: async (err) => {
        const message =
          err?.error?.message || err?.error?.error || 'Não foi possível anonimizar a conta.';
        await this.notificationService.showToast(message, 'danger');
      },
    });
  }

  voltar() {
    this.location.back();
  }
}
