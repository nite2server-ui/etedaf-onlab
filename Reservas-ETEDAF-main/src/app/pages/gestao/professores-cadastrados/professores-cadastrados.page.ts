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
      .getApprovedUsers()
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

  async changeRole(user: UserSummary) {
    if (user.isOwner) {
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

  voltar() {
    this.location.back();
  }
}
