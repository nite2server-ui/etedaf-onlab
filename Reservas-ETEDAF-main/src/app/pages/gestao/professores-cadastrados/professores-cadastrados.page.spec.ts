import { ComponentFixture, TestBed } from '@angular/core/testing';
import { CUSTOM_ELEMENTS_SCHEMA } from '@angular/core';
import { IonicModule } from '@ionic/angular/lazy';
import { of } from 'rxjs';

import { ProfessoresCadastradosPage } from './professores-cadastrados.page';
import { UserService } from 'src/app/services/user.service';
import { NotificationService } from 'src/app/services/notification.service';

describe('ProfessoresCadastradosPage', () => {
  let component: ProfessoresCadastradosPage;
  let fixture: ComponentFixture<ProfessoresCadastradosPage>;
  let userServiceSpy: jasmine.SpyObj<UserService>;
  let notificationServiceSpy: jasmine.SpyObj<NotificationService>;

  beforeEach(async () => {
    userServiceSpy = jasmine.createSpyObj('UserService', ['getApprovedUsers', 'changeUserRole']);
    userServiceSpy.getApprovedUsers.and.returnValue(of([]));
    userServiceSpy.changeUserRole.and.returnValue(of({ message: 'OK' }));

    notificationServiceSpy = jasmine.createSpyObj('NotificationService', ['confirm', 'showToast']);
    notificationServiceSpy.confirm.and.resolveTo(true);
    notificationServiceSpy.showToast.and.resolveTo();

    await TestBed.configureTestingModule({
      declarations: [ProfessoresCadastradosPage],
      imports: [IonicModule.forRoot()],
      providers: [
        { provide: UserService, useValue: userServiceSpy },
        { provide: NotificationService, useValue: notificationServiceSpy },
      ],
      schemas: [CUSTOM_ELEMENTS_SCHEMA],
    }).compileComponents();

    fixture = TestBed.createComponent(ProfessoresCadastradosPage);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('should ignore role change attempts for primary owner admin', async () => {
    await component.changeRole({
      id: 4,
      name: 'Savita Leal',
      email: 'savita@example.com',
      role: 'admin',
      approved: 1,
      isOwner: true,
    });

    expect(notificationServiceSpy.confirm).not.toHaveBeenCalled();
    expect(userServiceSpy.changeUserRole).not.toHaveBeenCalled();
  });
});
