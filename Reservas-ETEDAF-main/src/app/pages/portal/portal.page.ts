import { ChangeDetectionStrategy, Component, OnDestroy, OnInit } from '@angular/core';

export interface PortalSlide {
  src: string;
  alt: string;
}

export type PortalSectionId = 'inicio' | 'nite2' | 'estagiarios' | 'sobre';
export type PortalFontScale = 0 | 1 | 2;

const THEME_KEY = 'etedaf_hub_dark';
const FONT_SCALE_KEY = 'etedaf_hub_font_scale';

@Component({
  selector: 'app-portal',
  templateUrl: './portal.page.html',
  styleUrls: ['./portal.page.scss'],
  changeDetection: ChangeDetectionStrategy.Eager,
  standalone: false,
})
export class PortalPage implements OnInit, OnDestroy {
  readonly tagUrl = 'https://tag.etedaf.com.br';
  readonly navItems: ReadonlyArray<{ id: PortalSectionId; label: string }> = [
    { id: 'inicio', label: 'Início' },
    { id: 'nite2', label: 'NITE²' },
    { id: 'estagiarios', label: 'Estagiários' },
    { id: 'sobre', label: 'Sobre' },
  ];
  readonly slides: ReadonlyArray<PortalSlide> = [
    {
      src: 'assets/escola-foto-1.webp',
      alt: 'Vista da Escola Técnica Estadual Deputado Afonso Ferraz',
    },
    {
      src: 'assets/escola-foto-2.webp',
      alt: 'Espaço interno e fachada da ETE Deputado Afonso Ferraz',
    },
    {
      src: 'assets/escola-foto-3.webp',
      alt: 'Entrada principal da ETE Deputado Afonso Ferraz',
    },
  ];

  activeSection: PortalSectionId = 'inicio';
  currentSlide = 0;
  isDarkMode = false;
  isMenuOpen = false;
  fontScale: PortalFontScale = 0;
  private isPaused = false;
  private slideTimer: ReturnType<typeof setInterval> | null = null;

  ngOnInit(): void {
    this.restorePreferences();
    this.startAutoSlide();
  }

  ngOnDestroy(): void {
    this.stopAutoSlide();
  }

  toggleDarkMode(): void {
    this.isDarkMode = !this.isDarkMode;
    this.savePreference(THEME_KEY, String(this.isDarkMode));
  }

  toggleMenu(): void {
    this.isMenuOpen = !this.isMenuOpen;
  }

  increaseFontSize(): void {
    if (this.fontScale < 2) {
      this.fontScale = (this.fontScale + 1) as PortalFontScale;
      this.savePreference(FONT_SCALE_KEY, String(this.fontScale));
    }
  }

  decreaseFontSize(): void {
    if (this.fontScale > 0) {
      this.fontScale = (this.fontScale - 1) as PortalFontScale;
      this.savePreference(FONT_SCALE_KEY, String(this.fontScale));
    }
  }

  nextSlide(): void {
    this.currentSlide = (this.currentSlide + 1) % this.slides.length;
  }

  prevSlide(): void {
    this.currentSlide = (this.currentSlide - 1 + this.slides.length) % this.slides.length;
  }

  goToSlide(index: number): void {
    if (index >= 0 && index < this.slides.length) {
      this.currentSlide = index;
    }
  }

  pauseAutoSlide(): void {
    this.isPaused = true;
  }

  resumeAutoSlide(): void {
    this.isPaused = false;
  }

  scrollToSection(sectionId: PortalSectionId, event?: Event): void {
    event?.preventDefault();
    this.activeSection = sectionId;
    this.isMenuOpen = false;
    const target = document.getElementById(sectionId);
    target?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  private restorePreferences(): void {
    try {
      this.isDarkMode = localStorage.getItem(THEME_KEY) === 'true';
      const savedScale = Number(localStorage.getItem(FONT_SCALE_KEY));
      if (savedScale === 1 || savedScale === 2) {
        this.fontScale = savedScale;
      }
    } catch {
      // Ignora erro caso armazenamento local esteja indisponível
    }
  }

  private savePreference(key: string, value: string): void {
    try {
      localStorage.setItem(key, value);
    } catch {
      // Ignora erro caso armazenamento local esteja indisponível
    }
  }

  private startAutoSlide(): void {
    this.stopAutoSlide();
    if (
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches
    ) {
      return;
    }
    this.slideTimer = setInterval(() => {
      if (!this.isPaused) {
        this.nextSlide();
      }
    }, 5000);
  }

  private stopAutoSlide(): void {
    if (this.slideTimer !== null) {
      clearInterval(this.slideTimer);
      this.slideTimer = null;
    }
  }
}
