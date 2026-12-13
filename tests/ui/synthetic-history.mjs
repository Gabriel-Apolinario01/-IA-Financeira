// Requires the isolated local stack (synthetic provider, ephemeral database).
import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { mkdir } from "node:fs/promises";
import { chromium } from "playwright-core";

const app = "http://127.0.0.1:5174";
const browser = await chromium.launch({ channel: process.env.LAS_BROWSER || "chrome" });
const failures = [];
try {
  await mkdir("outputs/ui02", { recursive: true });
  const context = await browser.newContext({ locale: "pt-BR", reducedMotion: "reduce", serviceWorkers: "block",
    viewport: { width: 1440, height: 900 } });
  await context.route("**/*", route => {
    const url = new URL(route.request().url());
    if (url.origin === app && !/^\/api\/(chat|diagnosis|classify)/.test(url.pathname)) return route.continue();
    failures.push("Destino inesperado");
    return route.abort();
  });
  const login = await context.request.post(app + "/api/auth/sign-up/email", {
    headers: { origin: app },
    data: { name: "Exemplo", email: randomBytes(12).toString("hex") + "@example.test", password: randomBytes(20).toString("base64") },
  });
  assert.ok(login.ok(), "Cadastro sintético HTTP " + login.status());
  assert.ok((await context.request.get(app + "/api/state")).ok());
  const check = await context.request.get(app + "/api/banking");
  assert.equal((await check.json()).profile, "synthetic");
  const page = await context.newPage();
  page.setDefaultTimeout(10000);
  page.on("pageerror", error => failures.push(error.name));
  const btn = name => page.getByRole("button", { name, exact: true }).filter({ visible: true }).first();
  const snap = async key => {
    if (await btn("Fechar confirmação").isVisible()) await btn("Fechar confirmação").click();
    await page.evaluate(() => document.fonts.ready);
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), key);
    await page.screenshot({ path: "outputs/ui02/depois-" + key + ".png", animations: "disabled" });
  };
  const month = page.getByLabel("Mês de referência");
  const rows = page.locator(".fp-history-table tbody tr");
  const indicator = tone => page.locator('.fp-indicator[data-tone="' + tone + '"] strong');
  const value = (tone, text) => indicator(tone).filter({ hasText: text }).waitFor();
  const bank = page.getByRole("heading", { name: "Instituição Fictícia LAS" });
  const bankRow = btn("Ver detalhes de Compra fictícia");
  const manual = btn("Ver detalhes de Almoço de teste");
  await page.goto(app + "/?mode=account", { timeout: 60000 });
  await btn("Agora não").click();
  await btn("Agora não").waitFor({ state: "hidden" });
  await value("primary", "Não informado");
  await value("expense", "Sem dados");
  await snap("vazia-1440");
  await btn("Conectar conta").click();
  await page.getByRole("region", { name: "Minhas contas bancárias" })
    .getByRole("button", { name: "Conectar conta", exact: true }).click();
  await btn("Conectar instituição de teste").click();
  await bank.waitFor();
  for (let i = 0; i < 2; i++) {
    const refresh = page.waitForResponse(r => r.url() === app + "/api/banking" && r.request().method() === "GET");
    await btn("Atualizar lista").click();
    assert.equal((await refresh).status(), 200);
  }
  await btn("Visão geral").click();
  await month.fill("2026-12");
  await value("primary", "100,25");
  await value("expense", "25,30");
  await value("neutral", "-R$");
  await page.locator(".fp-slices button").first().click();
  await bankRow.waitFor();
  assert.equal(await rows.count(), 1);
  await bankRow.click();
  await page.getByText(/Somente leitura/).waitFor();
  for (const action of ["Editar", "Excluir"]) assert.equal(await btn(action).count(), 0);
  await snap("banco-detalhe-1440");
  await btn("Fechar").click();
  await btn("Limpar filtros").click();
  console.log("OK · conexão, duas leituras, saldo, categoria, movimento único e somente leitura");

  await btn("Novo lançamento").click();
  await page.locator(".fp-entry input[name=description]").fill("Almoço de teste");
  await page.locator(".fp-entry input[name=amount]").fill("12,00");
  await page.locator(".fp-entry input[name=date]").fill("2026-12-03");
  await btn("Salvar").click();
  await manual.waitFor();
  assert.equal(await rows.count(), 2);
  await btn("Filtros").click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("Origem").selectOption("bank");
  await dialog.getByLabel("Conta", { exact: false }).first().selectOption({ index: 1 });
  await btn("Aplicar filtros").click();
  assert.equal(await rows.count(), 1);
  await bankRow.waitFor();
  await btn("Limpar filtros").click();
  await page.getByLabel("Ordenar lançamentos").selectOption("smaller");
  assert.match(await rows.first().innerText(), /Almoço/);
  await page.getByLabel("Buscar lançamento").fill("almoco");
  assert.equal(await rows.count(), 1);
  await btn("Limpar filtros").click();
  await btn("Visão geral").click();
  await value("primary", "100,25");
  await value("expense", "12,00");
  await value("neutral", "Sem dados");
  await btn("Banco simulado").click();
  await value("expense", "25,30");
  await value("primary", "100,25");
  await page.locator(".fp-plot svg.recharts-surface").first().waitFor();
  await snap("banco-1440");
  await btn("Meus registros").click();
  await value("expense", "12,00");
  await page.setViewportSize({ width: 390, height: 844 });
  await snap("registros-390");
  await btn("Lançamentos").click();
  await bankRow.waitFor();
  await snap("banco-historico-390");
  await page.setViewportSize({ width: 1440, height: 900 });
  await snap("banco-historico-1440");
  console.log("OK · histórico, filtros, conta, ordenação e totais de origens distintas");

  await manual.click();
  await btn("Editar").click();
  await page.locator(".fp-entry input[name=amount]").fill("18,00");
  await page.locator(".fp-entry select[name=category]").selectOption("lazer");
  await btn("Salvar").click();
  await rows.filter({ hasText: "18,00" }).filter({ hasText: "Lazer" }).waitFor();
  await manual.click();
  await btn("Excluir").click();
  await btn("Cancelar").click();
  await manual.click();
  await btn("Excluir").click();
  await btn("Confirmar").click();
  await manual.waitFor({ state: "hidden" });
  assert.equal(await rows.count(), 1);
  await btn("Contas").click();
  await bank.waitFor();
  await page.route("**/api/banking", r => r.fulfill({ status: 503, json: {} }), { times: 1 });
  await btn("Visão geral").click();
  await value("primary", "Indisponível");
  await page.route("**/api/banking", async route => {
    const response = await route.fetch();
    await route.fulfill({ response, json: { ...await response.json(), generation: randomBytes(16).toString("hex") } });
  }, { times: 1 });
  await btn("Tentar novamente").click();
  await value("primary", "Indisponível");
  assert.equal(await page.locator(".fp-source").count(), 0);
  await btn("Tentar novamente").click();
  await value("primary", "100,25");
  await btn("Contas").click();
  await bank.waitFor();
  page.once("dialog", prompt => prompt.accept());
  await btn("Revogar conexão").click();
  await bank.waitFor({ state: "detached" });
  await btn("Visão geral").click();
  await value("primary", "Não informado");
  await btn("Lançamentos").click();
  await page.locator(".fp-history").waitFor();
  await page.getByText("Consultando contas…").waitFor({ state: "hidden" });
  assert.equal(await rows.count(), 0);
  await btn("Configurações").click();
  await page.getByRole("heading", { name: "Central de privacidade" }).waitFor();
  assert.equal(await page.getByRole("link", { name: "Segurança", exact: true }).first().isVisible(), true);
  assert.deepEqual(failures, []);
  console.log("OK · edição, cancelamento, exclusão, erro 503, nova tentativa, revogação e privacidade");
} finally {
  await browser.close();
}
