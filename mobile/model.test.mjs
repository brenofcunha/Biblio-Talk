import test from "node:test";
import assert from "node:assert/strict";
import { initial, samples, next, progress, toggle } from "./model.ts";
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
