export type Book = {
  id: string;
  title: string;
  authors: string[];
  pageCount?: number | null;
};
export const samples: Book[] = [
  "O Caminho do Norte",
  "Órbita",
  "Raízes",
  "Maré",
].map((title, i) => ({
  id: "demo-" + i,
  title,
  authors: [],
  pageCount: [320, 208, 276, 192][i],
}));
export type Screen =
  | "Acesso"
  | "Aparência"
  | "Perfil de leitor"
  | "Já lidos"
  | "Leitura atual"
  | "Metas"
  | "Início"
  | "Configurações"
  | "Busca"
  | "Biblioteca"
  | "Perfil"
  | "Resenha"
  | "Registro";
export const profiles = ["Iniciante", "Casual", "Assíduo"] as const;
export type State = {
  theme: "auto" | "light" | "dark";
  profile: (typeof profiles)[number] | null;
  read: Book[];
  now: Book | null;
  pages: number;
  year: number;
  position: number;
  done: boolean;
  reviews: Record<string, { rating: number; body: string }>;
};
export const initial: State = {
  theme: "auto",
  profile: null,
  read: [],
  now: null,
  pages: 0,
  year: 0,
  position: 0,
  done: false,
  reviews: {},
};
export function toggle(list: Book[], book: Book) {
  return list.some((b) => b.id === book.id)
    ? list.filter((b) => b.id !== book.id)
    : list.concat(book);
}
export function next(profile: State["profile"]): Screen {
  return profile === "Iniciante" ? "Metas" : "Já lidos";
}
export function progress(s: State, n: number): Partial<State> {
  if (
    !s.now ||
    !Number.isInteger(n) ||
    n <= s.position ||
    (s.now.pageCount && n > s.now.pageCount)
  )
    throw Error("Confira o número da página.");
  if (n === s.now.pageCount)
    return {
      now: null,
      position: 0,
      read: [s.now, ...s.read.filter((b) => b.id !== s.now?.id)],
    };
  return { position: n };
}
