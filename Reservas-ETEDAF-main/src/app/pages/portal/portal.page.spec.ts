import { CUSTOM_ELEMENTS_SCHEMA } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { RouterTestingModule } from '@angular/router/testing';
import { IonicModule } from '@ionic/angular/lazy';
import { PortalPage } from './portal.page';

describe('PortalPage', () => {
  let component: PortalPage;
  let fixture: ComponentFixture<PortalPage>;

  beforeEach(async () => {
    localStorage.clear();
    await TestBed.configureTestingModule({
      declarations: [PortalPage],
      imports: [IonicModule.forRoot(), RouterTestingModule],
      schemas: [CUSTOM_ELEMENTS_SCHEMA],
    }).compileComponents();

    fixture = TestBed.createComponent(PortalPage);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  afterEach(() => {
    component.ngOnDestroy();
    localStorage.clear();
  });

  it('should create and expose both school portal links', () => {
    expect(component).toBeTruthy();
    const compiled = fixture.nativeElement as HTMLElement;
    const links = Array.from(compiled.querySelectorAll('a.portal-card'));
    expect(links.length).toBe(2);
    expect(links[0].getAttribute('href')).toContain('/onlab/login');
    expect(links[1].getAttribute('href')).toBe('https://tag.etedaf.com.br');
  });

  it('should cycle through the 3 school photos via arrows and dots', () => {
    expect(component.currentSlide).toBe(0);
    component.nextSlide();
    expect(component.currentSlide).toBe(1);
    component.nextSlide();
    expect(component.currentSlide).toBe(2);
    component.nextSlide();
    expect(component.currentSlide).toBe(0);
    component.prevSlide();
    expect(component.currentSlide).toBe(2);
    component.goToSlide(1);
    expect(component.currentSlide).toBe(1);
  });

  it('should render navigation items and the NITE², Estagiários and Sobre sections', () => {
    const compiled = fixture.nativeElement as HTMLElement;
    expect(compiled.querySelectorAll('nav.hub-nav a').length).toBe(4);
    expect(compiled.querySelector('#nite2')).toBeTruthy();
    expect(compiled.querySelector('#estagiarios')).toBeTruthy();
    expect(compiled.querySelector('#sobre')).toBeTruthy();
  });

  it('should toggle dark mode and clamp font scale between 0 and 2', () => {
    expect(component.isDarkMode).toBeFalse();
    component.toggleDarkMode();
    expect(component.isDarkMode).toBeTrue();
    component.toggleDarkMode();
    expect(component.isDarkMode).toBeFalse();

    expect(component.fontScale).toBe(0);
    component.decreaseFontSize();
    expect(component.fontScale).toBe(0);
    component.increaseFontSize();
    expect(component.fontScale).toBe(1);
    component.increaseFontSize();
    expect(component.fontScale).toBe(2);
    component.increaseFontSize();
    expect(component.fontScale).toBe(2);
    component.decreaseFontSize();
    expect(component.fontScale).toBe(1);
  });

  it('should toggle mobile menu and close it when navigating to a section', () => {
    expect(component.isMenuOpen).toBeFalse();
    component.toggleMenu();
    expect(component.isMenuOpen).toBeTrue();
    component.scrollToSection('nite2');
    expect(component.isMenuOpen).toBeFalse();
    expect(component.activeSection).toBe('nite2');
  });
});
