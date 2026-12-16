export interface ProfilePresetItem {
  id: string;
  label: string;
  src: string;
}

export interface AccentPalette {
  hex: string;
  label: string;
}

export const AVATAR_PRESETS: ProfilePresetItem[] = [
  { id: 'preset:stack-books', label: 'Pilha de livros', src: '/avatars/presets/stack-books.svg' },
  { id: 'preset:quill-ink', label: 'Pena e tinteiro', src: '/avatars/presets/quill-ink.svg' },
  { id: 'preset:coffee-book', label: 'Café e leitura', src: '/avatars/presets/coffee-book.svg' },
  { id: 'preset:owl-reader', label: 'Coruja leitora', src: '/avatars/presets/owl-reader.svg' },
  { id: 'preset:magnifying-glass', label: 'Lupa literária', src: '/avatars/presets/magnifying-glass.svg' },
  { id: 'preset:bookmarks', label: 'Marcadores', src: '/avatars/presets/bookmarks.svg' },
  { id: 'preset:open-book', label: 'Livro aberto', src: '/avatars/presets/open-book.svg' },
  { id: 'preset:candle-scroll', label: 'Vela de leitura', src: '/avatars/presets/candle-scroll.svg' },
  { id: 'preset:typewriter', label: 'Máquina de escrever', src: '/avatars/presets/typewriter.svg' },
  { id: 'preset:glasses-leaf', label: 'Óculos e folha', src: '/avatars/presets/glasses-leaf.svg' },
];

export const BANNER_PRESETS: ProfilePresetItem[] = [
  { id: 'preset:banner-forest', label: 'Floresta Editorial', src: '/banners/presets/banner-forest.svg' },
  { id: 'preset:banner-paper', label: 'Papel Pautado', src: '/banners/presets/banner-paper.svg' },
  { id: 'preset:banner-terracotta', label: 'Terracota', src: '/banners/presets/banner-terracotta.svg' },
  { id: 'preset:banner-midnight', label: 'Noite Literária', src: '/banners/presets/banner-midnight.svg' },
  { id: 'preset:banner-gold', label: 'Ouro Velho', src: '/banners/presets/banner-gold.svg' },
  { id: 'preset:banner-plum', label: 'Ameixa Clássica', src: '/banners/presets/banner-plum.svg' },
];

export const ACCENT_PALETTES: AccentPalette[] = [
  { hex: '#163A28', label: 'Verde Floresta' },
  { hex: '#9C4A33', label: 'Terracota' },
  { hex: '#1E3A5F', label: 'Azul Marinho' },
  { hex: '#8C6D2E', label: 'Ouro Velho' },
  { hex: '#5B2C4A', label: 'Ameixa' },
];

export const FAVORITE_GENRE_OPTIONS: string[] = [
  'Clássicos',
  'Ficção Literária',
  'Filosofia',
  'Ficção Científica',
  'Fantasia',
  'História',
  'Poesia',
  'Suspense',
  'Biografia',
  'Ensaios',
  'Psicologia',
  'Literatura Brasileira',
];

export const DEFAULT_ACCENT_COLOR = '#163A28';

const AVATAR_MAP = new Map(AVATAR_PRESETS.map((p) => [p.id, p.src]));
const BANNER_MAP = new Map(BANNER_PRESETS.map((p) => [p.id, p.src]));

export function resolveAvatarSrc(avatarUrl?: string | null): string | null {
  if (!avatarUrl) return null;
  const trimmed = avatarUrl.trim();
  if (!trimmed) return null;
  if (trimmed.startsWith('preset:')) {
    return AVATAR_MAP.get(trimmed) ?? null;
  }
  return trimmed;
}

export function resolveBannerSrc(bannerUrl?: string | null): string | null {
  if (!bannerUrl) return null;
  const trimmed = bannerUrl.trim();
  if (!trimmed) return null;
  if (trimmed.startsWith('preset:')) {
    return BANNER_MAP.get(trimmed) ?? null;
  }
  return trimmed;
}
