import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable, throwError } from 'rxjs';
import { environment } from 'src/environments/environment';
import { UserRole, UserSummary } from '../models/user.model';

@Injectable({
  providedIn: 'root',
})
export class UserService {
  private apiUrl = `${environment.apiUrl}/users`;
  private validRoles: UserRole[] = ['admin', 'teacher'];

  constructor(private http: HttpClient) {}

  getPendingUsers(): Observable<UserSummary[]> {
    return this.http.get<UserSummary[]>(`${this.apiUrl}/pending`, { withCredentials: true });
  }

  approveUser(userId: number | string): Observable<{ message: string }> {
    return this.http.put<{ message: string }>(
      `${this.apiUrl}/approve/${userId}`,
      {},
      { withCredentials: true }
    );
  }

  rejectUser(userId: number | string): Observable<{ message: string }> {
    return this.http.delete<{ message: string }>(`${this.apiUrl}/reject/${userId}`, {
      withCredentials: true,
    });
  }

  getApprovedUsers(includeInactive = false): Observable<UserSummary[]> {
    const query = includeInactive ? '?includeInactive=true' : '';
    return this.http.get<UserSummary[]>(`${this.apiUrl}/approved${query}`, {
      withCredentials: true,
    });
  }

  changeUserRole(userId: number | string, role: string): Observable<{ message: string }> {
    if (!this.validRoles.includes(role.toLowerCase() as UserRole)) {
      return throwError(() => new Error('Função inválida'));
    }

    return this.http.put<{ message: string }>(
      `${this.apiUrl}/change-role/${userId}`,
      { role },
      { withCredentials: true }
    );
  }

  deactivateUser(userId: number | string): Observable<{ message: string }> {
    return this.http.put<{ message: string }>(
      `${this.apiUrl}/${userId}/deactivate`,
      {},
      { withCredentials: true }
    );
  }

  reactivateUser(userId: number | string): Observable<{ message: string }> {
    return this.http.put<{ message: string }>(
      `${this.apiUrl}/${userId}/reactivate`,
      {},
      { withCredentials: true }
    );
  }

  anonymizeUser(userId: number | string): Observable<{ message: string }> {
    return this.http.post<{ message: string }>(
      `${this.apiUrl}/${userId}/anonymize`,
      {},
      { withCredentials: true }
    );
  }
}
