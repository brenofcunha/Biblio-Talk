import test from "node:test";
import assert from "node:assert/strict";
import {
  initial,
  samples,
  next,
  progress,
  toggle,
  scoreBook,
  dedupeBooksByWork,
  formatLanguageBadge,
  applyEditionToBook,
  sanitizeDisplayText,
  inferWorkLanguage,
  looksEnglishProse,
  hasValidCoverUrl,
} from "./model.ts";
const book = samples[0],
  state = { ...initial, now: book, position: 20 };
test("automático por padrão e metas livres", () => {
  assert.equal(initial.theme, "auto");
  assert.equal(initial.pages + initial.year, 0);
});
test("roteiro por perfil", () => {
  assert.equal(next("Iniciante"), "Metas");
  for (const p of ["Casual", "Assíduo"]) assert.equal(next(p), "Já lidos");
});
test("seleção reversível", () =>
  assert.deepEqual(toggle(toggle([], book), book), []));
test("página deve avançar e respeitar limites", () => {
  for (const n of [0, 10, 20, 21.5, 321, NaN])
    assert.throws(() => progress(state, n));
  assert.deepEqual(progress(state, 21), { position: 21 });
});
test("conclusão sem duplicar o livro", () =>
  assert.deepEqual(progress({ ...state, read: [book] }, 320), {
    position: 0,
    now: null,
    read: [book],
  }));

test("scoreBook segue pontuação de autor, capa, idioma PT e metadados", () => {
  assert.equal(
    scoreBook({
      title: "O Pequeno Príncipe",
      authors: ["Antoine de Saint-Exupéry"],
      coverUrl: "https://books.googleusercontent.com/capa.jpg",
      language: "pt-BR",
      isbn13: "9788595081512",
    }),
    9,
  );
  assert.equal(
    scoreBook({
      title: "Pequeno príncipe",
      authors: ["Autor não informado"],
      coverUrl: "https://example.com/placeholder.png",
    }),
    0,
  );
});

test("dedupeBooksByWork consolida Pequeno Príncipe em 1 obra com edição PT principal", () => {
  const results = dedupeBooksByWork(
    [
      {
        id: "local-1",
        title: "Pequeno príncipe",
        authors: ["Autor não informado"],
      },
      {
        id: "demo-ol-es",
        title: "El pequeño Príncipe",
        authors: ["Antoine de Saint-Exupéry"],
        coverUrl: "https://covers.openlibrary.org/b/id/99-M.jpg",
        language: "es",
        publisher: "Salamandra",
      },
      {
        id: "demo-gb-pt",
        title: "O Pequeno Príncipe",
        authors: ["Antoine de Saint-Exupéry"],
        coverUrl: "https://books.googleusercontent.com/pt.jpg",
        language: "pt-BR",
        publisher: "HarperCollins",
        isbn13: "9788595081512",
      },
    ],
    "Pequeno príncipe",
  );
  assert.equal(results.length, 1);
  assert.equal(results[0].id, "local-1");
  assert.equal(results[0].title, "O Pequeno Príncipe");
  assert.deepEqual(results[0].authors, ["Antoine de Saint-Exupéry"]);
  assert.equal(results[0].language, "pt-BR");
  assert.ok((results[0].editions?.length || 0) >= 2);
});

test("formatLanguageBadge oculta PT e destaca idiomas estrangeiros", () => {
  assert.equal(formatLanguageBadge("pt"), null);
  assert.equal(formatLanguageBadge("pt-BR"), null);
  assert.equal(formatLanguageBadge(""), null);
  assert.equal(formatLanguageBadge("es"), "ES");
  assert.equal(formatLanguageBadge("eng"), "EN");
});

test("applyEditionToBook troca capa e editora mantendo id da obra", () => {
  const updated = applyEditionToBook(
    {
      id: "work-1",
      title: "O Pequeno Príncipe",
      authors: ["Antoine de Saint-Exupéry"],
      coverUrl: "https://example.com/old.jpg",
      language: "pt",
    },
    {
      id: "ed-2",
      title: "O Pequeno Príncipe (Edição Especial)",
      publisher: "Agir",
      isbn13: "9788522031443",
      language: "pt-BR",
      coverUrl: "https://example.com/new.jpg",
    },
  );
  assert.equal(updated.id, "work-1");
  assert.equal(updated.selectedEditionId, "ed-2");
  assert.equal(updated.coverUrl, "https://example.com/new.jpg");
  assert.equal(updated.publisher, "Agir");
});

test("sanitizeDisplayText remove caracteres de controle MARC-8 e inferWorkLanguage identifica idioma pelo título", () => {
  assert.equal(
    sanitizeDisplayText("\u0098O \u009cHobbit ou ida e volta"),
    "O Hobbit ou ida e volta",
  );
  assert.equal(inferWorkLanguage("The Hobbit", ["eng", "por"], true), "en");
  assert.equal(inferWorkLanguage("Le petit prince", ["fre", "por"], true), "fr");
  assert.equal(inferWorkLanguage("O Pequeno Príncipe", ["eng", "por"], true), "pt");
  assert.equal(
    looksEnglishProse(
      "One evening just lately, as I was coming back from town to Engenho Novo on the Central line train, I met a young man from this neighborhood.",
    ),
    true,
  );
  assert.equal(
    hasValidCoverUrl("http://localhost:3000/uploads/book-covers/123.jpg"),
    false,
  );
});

test("dedupeBooksByWork prioriza clássico com múltiplas edições sobre homônimo sem capa", () => {
  const results = dedupeBooksByWork(
    [
      {
        id: "demo-valerie",
        title: "Pequeno príncipe",
        authors: ["Valérie Latour-Burney"],
        language: "pt",
        isbn13: "9780000000001",
      },
      {
        id: "saint-1",
        title: "O Pequeno Príncipe",
        authors: ["Antoine de Saint-Exupéry"],
        coverUrl: "https://books.googleusercontent.com/pp.jpg",
        language: "pt-BR",
        isbn13: "9788595081512",
        editionsCount: 3,
      },
    ],
    "Pequeno príncipe",
  );
  assert.equal(results[0].authors[0], "Antoine de Saint-Exupéry");
});
