// Requires the isolated local stack with a synthetic provider and ephemeral database.
import { finpilotEnv } from '../../lib/finpilot-env.mjs';
import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { mkdir } from "node:fs/promises";
import { chromium } from "playwright-core";

const app = "http://127.0.0.1:5174";
const output = "outputs/conexao";
const browser = await chromium.launch({ channel: finpilotEnv('BROWSER') || "chrome" });
const layouts = [
  { width: 320, height: 720 },
  { width: 390, height: 844 },
  { width: 768, height: 1024 },
  { width: 1440, height: 900 },
];
const failures = [];
try {
  await mkdir(output, { recursive: true });
  const context = await browser.newContext({
    locale: "pt-BR", reducedMotion: "reduce", serviceWorkers: "block", viewport: layouts.at(-1),
  });
  let simulateDisabled = false;
  let disabledResponses = 0;
  await context.route("**/*", route => {
    const request = route.request();
    const url = new URL(request.url());
    if (url.origin !== app) {
      failures.push("Requisição a uma origem externa");
      return route.abort();
    }
    if (/^\/api\/(banking(?:\/|$)|chat(?:\/|$)|diagnosis(?:\/|$)|import-classification(?:\/|$))/.test(url.pathname) &&
      request.method() !== "GET") {
      failures.push("Operação bancária ou assistida inesperada");
      return route.abort();
    }
    if (simulateDisabled && url.pathname === "/api/banking" && request.method() === "GET" &&
      new URL(request.frame().url()).searchParams.get("view") === "accounts") {
      simulateDisabled = false;
      disabledResponses += 1;
      return route.fulfill({ json: { enabled: false, connections: [] } });
    }
    return route.continue();
  });
  const signup = await context.request.post(app + "/api/auth/sign-up/email", {
    headers: { origin: app },
    data: {
      name: "Pessoa de teste",
      email: randomBytes(12).toString("hex") + "@example.test",
      password: randomBytes(20).toString("base64"),
    },
  });
  assert.ok(signup.ok(), "Cadastro sintético HTTP " + signup.status());
  const state = await context.request.get(app + "/api/state");
  assert.ok(state.ok(), "Inicialização do espaço sintético HTTP " + state.status());
  const banking = await context.request.get(app + "/api/banking");
  assert.ok(banking.ok(), "Verificação do provedor HTTP " + banking.status());
  assert.equal((await banking.json()).profile, "synthetic", "Execute com o provedor sintético");

  const page = await context.newPage();
  page.setDefaultTimeout(10000);
  page.on("pageerror", error => failures.push("Erro JavaScript: " + error.name));
  page.on("console", message => {
    if (message.type() === "error") failures.push("Erro no console do navegador");
  });
  const button = (name, within = page) =>
    within.getByRole("button", { name, exact: true }).filter({ visible: true }).first();
  const heading = name => page.getByRole("heading", { name, exact: true });
  const modal = page.getByRole("dialog", { name: "Conexão indisponível" });
  const accounts = page.getByRole("region", { name: "Minhas contas bancárias" });
  const panel = page.getByRole("region", { name: "Importar extrato" });
  const history = page.getByRole("table", { name: "Lançamentos do período" });
  const rows = history.locator("tbody tr");
  const imported = "Padaria de teste";
  const manual = "Café registrado manualmente";
  const fileName = "extrato-sintetico.csv";
  const month = "2026-12";
  const upload = () => panel.getByLabel("Extrato, foto ou PDF", { exact: true }).setInputFiles({
    name: fileName, mimeType: "text/csv",
    buffer: Buffer.from("data;descricao;valor\n" + month + "-03;" + imported + ";-9,90\n"),
  });
  const capture = async (key, surface) => {
    await page.evaluate(() => document.fonts.ready);
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1),
      "Rolagem horizontal na página: " + key);
    assert.ok(await surface.evaluate(el => {
      const { left, right } = el.getBoundingClientRect();
      return left >= -1 && right <= innerWidth + 1 && el.scrollWidth <= el.clientWidth + 1;
    }), "Conteúdo fora da largura da tela: " + key);
    await surface.screenshot({ path: output + "/" + key + ".png", animations: "disabled" });
  };
  const captureLayouts = async (name, surface, afterCapture) => {
    for (const viewport of layouts) {
      await page.setViewportSize(viewport);
      for (const theme of ["light", "dark"]) {
        await page.getByLabel("Tema", { exact: true }).selectOption(theme);
        const layout = viewport.width + "-" + theme;
        await page.locator('.fp-shell[data-theme="' + theme + '"]').waitFor();
        await capture(name + "-" + layout, surface);
        await afterCapture?.(layout);
      }
    }
  };

  await page.goto(app + "/?mode=account", { timeout: 60000 });
  await button("Agora não").click();
  await button("Agora não").waitFor({ state: "hidden" });
  await page.locator(".toast").waitFor({ state: "hidden" });
  await page.getByLabel("Mês de referência").fill(month);
  const overviewConnect = button("Conectar conta");
  await overviewConnect.waitFor();
  simulateDisabled = true;
  await overviewConnect.click();
  await heading("Contas").waitFor();
  await accounts.getByText("A conexão bancária ainda não está disponível para esta conta.", { exact: true }).waitFor();
  assert.equal(disabledResponses, 1, "O estado desativado deve ser simulado apenas em Contas");
  const connection = button("Conectar conta", accounts);
  const directImport = button("Importar extrato", accounts);
  await directImport.waitFor();
  const technicalCopy = /Pluggy|Passport|Sandbox|\bAPI\b|token|credencia(?:l|is)|variável de ambiente|pareamento/i;
  assert.doesNotMatch(await accounts.innerText(), technicalCopy);
  await captureLayouts("contas", accounts, async layout => {
    await connection.focus();
    await page.keyboard.press("Enter");
    await modal.waitFor();
    assert.ok(await modal.evaluate(el => el.contains(document.activeElement)), "Foco inicial dentro do diálogo");
    assert.doesNotMatch(await modal.innerText(), technicalCopy);
    const modalImport = button("Importar extrato", modal);
    await modalImport.waitFor();
    for (let tab = 0; tab < 3 && !await modalImport.evaluate(el => el === document.activeElement); tab++) {
      await page.keyboard.press("Tab");
    }
    assert.ok(await modalImport.evaluate(el => el === document.activeElement), "Tab alcança Importar extrato");
    await capture("dialogo-" + layout, modal);
    await page.keyboard.press("Escape");
    await modal.waitFor({ state: "hidden" });
    assert.ok(await connection.evaluate(el => el === document.activeElement), "Escape devolve o foco ao botão de conexão");
  });
  await page.setViewportSize(layouts[1]);
  await connection.click();
  await button("Importar extrato", modal).click();
  await panel.waitFor();
  await button("Contas").click();
  await directImport.focus();
  await page.keyboard.press("Enter");
  await heading("Lançamentos").waitFor();
  await panel.waitFor();
  console.log("OK · Contas sem configuração, diálogo por teclado e entrada em Importar extrato");

  await upload();
  await panel.getByRole("heading", { name: "Prévia de " + fileName }).waitFor();
  await panel.getByText(/Colunas reconhecidas.*Data: data.*Descrição: descricao.*Valor: valor/i).waitFor();
  const accountName = panel.getByLabel("Apelido da conta", { exact: true });
  await accountName.fill("Conta de teste");
  const description = panel.getByLabel("Descrição linha 2");
  assert.equal(await description.inputValue(), imported);
  assert.ok(await button("Confirmar 0 linhas", panel).isDisabled(), "A prévia exige confirmação explícita");
  await panel.getByLabel("Natureza linha 2").selectOption({ label: "Despesa" });
  await panel.getByLabel("Categoria linha 2").selectOption({ label: "Alimentação" });
  await panel.getByLabel("Confirmar linha 2").check();
  await captureLayouts("previa", panel, async layout => {
    assert.ok(await panel.locator(".import-table").evaluate(el => el.scrollWidth <= el.clientWidth + 1), "Tabela acessível sem corte");
    const status = panel.locator(".import-status").first();
    assert.ok(await status.evaluate(el => {
      const luminance = color => {
        const [r, g, b] = color.match(/\d+/g).slice(0, 3).map(value => Number(value) / 255)
          .map(v => v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
        return .2126 * r + .7152 * g + .0722 * b;
      };
      let surface = el;
      while (surface.parentElement && getComputedStyle(surface).backgroundColor === "rgba(0, 0, 0, 0)") surface = surface.parentElement;
      const paper = luminance(getComputedStyle(surface).backgroundColor);
      const ink = luminance(getComputedStyle(el).color);
      return (Math.max(paper, ink) + .05) / (Math.min(paper, ink) + .05) >= 4.5;
    }), "Contraste do status de revisão em " + layout);
    if (!layout.startsWith("390") && !layout.startsWith("320")) return;
    await description.focus();
    await description.evaluate(el => el.scrollIntoView({ block: "center" }));
    assert.ok(await description.evaluate(el => {
      const rect = el.getBoundingClientRect();
      return document.elementFromPoint(rect.x + rect.width / 2, rect.y + rect.height / 2) === el;
    }), "O campo precisa estar acessível sem sobreposição");
    await page.screenshot({ path: output + "/campo-" + layout + ".png", animations: "disabled" });
  });
  await button("Confirmar 1 linha", panel).click();
  await panel.getByRole("status").filter({ hasText: /1 importado\b/ }).waitFor();

  const expense = page.locator('.fp-indicator[data-tone="expense"] strong');
  await button("Visão geral").click();
  await expense.filter({ hasText: "9,90" }).waitFor();
  const confirmedTotal = await expense.innerText();
  await button("Lançamentos").click();
  await button("Importar").click();
  await upload();
  await accountName.fill("Conta de teste");
  await panel.getByText("Já importada", { exact: true }).waitFor();
  assert.ok(await panel.getByLabel("Confirmar linha 2").isDisabled(), "O mesmo CSV não pode ser confirmado novamente");
  assert.ok(await button("Confirmar 0 linhas", panel).isDisabled());
  await button("Cancelar", panel).click();
  await button("Histórico").click();
  await button("Ver detalhes de " + imported).waitFor();
  assert.equal(await rows.count(), 1);
  assert.match(await rows.first().innerText(), /Extrato/);
  await button("Visão geral").click();
  await expense.filter({ hasText: "9,90" }).waitFor();
  assert.equal(await expense.innerText(), confirmedTotal);
  console.log("OK · revisão de CSV, confirmação, reenvio bloqueado e total preservado");

  await button("Lançamentos").click();
  await button("Novo lançamento").click();
  await page.locator(".fp-entry input[name=description]").fill(manual);
  await page.locator(".fp-entry input[name=amount]").fill("5,10");
  await page.locator(".fp-entry input[name=date]").fill(month + "-04");
  await button("Salvar").click();
  await button("Ver detalhes de " + manual).waitFor();
  assert.equal(await rows.count(), 2);
  assert.match(await rows.filter({ hasText: manual }).innerText(), /Manual/);
  await button("Visão geral").click();
  await expense.filter({ hasText: "15,00" }).waitFor();
  await button("Lançamentos").click();
  await button("Importar").click();
  await panel.getByLabel("Extrato, foto ou PDF", { exact: true }).setInputFiles({
    name: "colunas.csv", mimeType: "text/csv",
    buffer: Buffer.from("Dia;Texto;BRL\n05/12/2026;Transferência sintética;-10,50\n"),
  });
  for (const [index, label] of ["Data", "Descrição", "Valor"].entries()) {
    await panel.getByLabel("Coluna de " + label).selectOption(String(index));
  }
  await panel.getByText(/Colunas escolhidas/).waitFor();
  await accountName.fill("Conta de teste");
  await panel.getByLabel("Natureza linha 2").selectOption("transfer");
  await panel.getByLabel("Confirmar linha 2").check();
  await button("Confirmar 1 linha", panel).click();
  await panel.getByRole("status").filter({ hasText: /1 importado\b/ }).waitFor();
  await button("Visão geral").click();
  await expense.filter({ hasText: "15,00" }).waitFor();
  console.log("OK · colunas escolhidas manualmente e transferência fora das despesas");
  assert.deepEqual(failures, []);
  console.log("OK · registro manual após importação e total de R$ 15,00");
} finally {
  await browser.close();
}
