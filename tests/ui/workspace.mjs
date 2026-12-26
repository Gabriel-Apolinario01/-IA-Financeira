// Run against the local Next server. A fresh browser context uses only the public demo.
import { finpilotEnv } from '../../lib/finpilot-env.mjs';
import assert from "node:assert/strict";
import { mkdir } from "node:fs/promises";
import { chromium } from "playwright-core";

const app = "http://127.0.0.1:5174";
const output = "outputs/ui02/workspace";
const sizes = [[1920, 1080], [1440, 900], [1366, 768], [768, 1024], [390, 844]];
const failures = [];
const browser = await chromium.launch({ channel: finpilotEnv('BROWSER') || "chrome" });

try {
  await mkdir(output, { recursive: true });
  const context = await browser.newContext({ locale: "pt-BR", reducedMotion: "reduce", colorScheme: "light" });
  await context.route("**/*", route => {
    const url = new URL(route.request().url());
    if (url.protocol.startsWith("http") && url.origin !== app) {
      failures.push("Origem externa bloqueada");
      return route.abort();
    }
    return route.continue();
  });
  const page = await context.newPage();
  page.on("pageerror", error => failures.push(error.name));
  page.on("console", message => { if (message.type() === "error") failures.push("Erro de console"); });
  page.on("response", response => { if (response.status() >= 400) failures.push(response.status()); });
  page.setDefaultTimeout(12000);

  const button = name => page.getByRole("button", { name, exact: true }).filter({ visible: true }).first();
  const title = name => page.getByRole("heading", { name, level: 1, exact: true }).waitFor();
  const viewport = (width, height) => page.setViewportSize({ width, height });
  async function fits(label) {
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), label);
  }
  async function capture(name) {
    await page.evaluate(() => document.fonts.ready);
    await fits(name);
    await page.screenshot({
      path: output + "/" + name + ".png", animations: "disabled",
    });
  }

  await page.goto(app + "/?mode=demo", { timeout: 60000 });
  await title("Visão geral");
  for (const [width, height] of sizes) {
    await viewport(width, height);
    await capture("depois-" + width);
    assert.ok(await button("Contas").isVisible());
    assert.ok(await button("Novo lançamento").isVisible());
  }

  await page.evaluate(() => scrollTo({ top: 170, behavior: "instant" }));
  assert.ok(await page.locator(".fp-title .fp-status").evaluate(el => el.getBoundingClientRect().bottom < 0));
  await button("Contas").click();
  await title("Contas");
  await page.getByRole("link", { name: "Entrar para conectar" }).waitFor();
  await button("Abrir menu").click();
  await page.getByRole("dialog", { name: "Menu principal" }).waitFor();
  await capture("menu-390");
  await page.keyboard.press("Escape");
  assert.ok(await button("Abrir menu").evaluate(el => document.activeElement === el));
  await button("Abrir menu").click();
  await button("Assistente").click();
  await title("Assistente");
  await page.locator('[data-tour="financial-chat"]').waitFor();
  await button("Visão geral").click();
  await title("Visão geral");

  const month = page.getByLabel("Mês de referência");
  const initial = await month.inputValue();
  await button("Mês anterior").click();
  assert.notEqual(await month.inputValue(), initial);
  await page.locator('[data-tone="income"]').getByText("Sem dados", { exact: true }).waitFor();
  await capture("parcial-390");
  await button("Próximo mês").click();
  assert.equal(await month.inputValue(), initial);
  await button("Ver cálculo").click();
  await page.locator("#fp-calculation").waitFor();
  await fits("memória de cálculo");
  await button("Ocultar cálculo").click();

  await viewport(1440, 900);
  await button("Recolher menu").click();
  await page.getByLabel("Tema", { exact: true }).selectOption("dark");
  await page.reload();
  await title("Visão geral");
  await button("Expandir menu").waitFor();
  assert.equal(await page.getByLabel("Tema", { exact: true }).inputValue(), "dark");
  await capture("escuro-1440");
  await button("Expandir menu").click();
  await button("Novo lançamento").click();
  await page.getByRole("dialog", { name: "Adicionar lançamento" }).waitFor();
  await capture("formulario");
  await page.locator('input[name="description"]').fill("Exemplo sintético UI");
  await page.locator('input[name="amount"]').fill("12,00");
  await button("Salvar").click();
  await page.getByRole("dialog").waitFor({ state: "hidden" });
  await button("Lançamentos").click();
  await page.getByText("Exemplo sintético UI", { exact: true }).first().waitFor();
  console.log("OK · navegação, mês, cálculo, tema, preferências e lançamento sintético");

  for (const [name, view] of [
    ["Lançamentos", "transactions"], ["Contas", "accounts"], ["Economizar", "savings"],
    ["Metas", "goals"], ["Aprender", "learn"], ["Assistente", "assistant"], ["Configurações", "settings"],
  ]) {
    await viewport(1440, 900);
    await button(name).click();
    await title(name);
    assert.equal(new URL(page.url()).searchParams.get("view"), view);
    if (view === "learn" || view === "assistant") {
      assert.equal(await page.locator('[data-tour="financial-chat"]:visible').count(), view === "assistant" ? 1 : 0);
      assert.equal(await page.locator('[data-tour="learn-guides"]:visible').count(), view === "learn" ? 1 : 0);
      assert.equal(await page.getByRole("tab", { name: "Chat financeiro" }).count(), 0);
    }
    await capture("tema-" + name);
    for (const [width, height] of [...sizes, [320, 700]]) {
      await viewport(width, height);
      await fits(name + " em " + width);
    }
    console.log("OK · " + name + " em seis larguras");
  }
  await viewport(1366, 768);
  await page.getByLabel("Tema", { exact: true }).selectOption("system");
  await page.emulateMedia({ colorScheme: "dark" });
  assert.equal(await page.locator(".fp-shell").evaluate(el => getComputedStyle(el).backgroundColor), "rgb(13, 23, 24)");
  await page.getByLabel("Tema", { exact: true }).selectOption("light");
  await button("Visão geral").click();
  await button("Precisa de uma mão?").click();
  await button("Fazer tour pelo site").click();
  await page.locator(".driver-popover").waitFor();
  await page.keyboard.press("Escape");
  await page.locator(".driver-popover").waitFor({ state: "detached" });
  await viewport(390, 844);
  await button("Precisa de uma mão?").click();
  await button("Fazer tour pelo site").click();
  for (let step = 1; step < 15; step++) {
    const popover = page.locator(".driver-popover");
    await popover.getByText(step + " de 15", { exact: true }).waitFor();
    const target = { 7: "page-accounts", 8: "nav-savings", 9: "nav-goals", 11: "nav-assistant" }[step];
    if (target) await page.locator(`[data-tour="${target}"].driver-active-element`).waitFor();
    await popover.locator(".driver-popover-next-btn").click();
  }
  await page.locator(".driver-popover").getByText("Finalizar", { exact: true }).click();
  await page.locator(".driver-popover").waitFor({ state: "detached" });
  await viewport(1440, 900);
  const other = await context.newPage();
  await other.goto(app + "/?mode=demo&view=transactions");
  await other.getByText("Exemplo sintético UI", { exact: true }).first().waitFor();
  await button("Configurações").click();
  await button("Restaurar exemplos").click();
  const reset = other.waitForEvent("load", { timeout: 12000 });
  await button("Confirmar").click();
  await reset;
  await other.getByRole("heading", { name: "Lançamentos", level: 1, exact: true }).waitFor();
  assert.equal(await other.getByText("Exemplo sintético UI", { exact: true }).count(), 0);
  assert.ok(await other.evaluate(() => !localStorage.getItem("ia-financeira:demo:v1").includes("Exemplo sintético UI")));
  await other.close();
  console.log("OK · restauração da demonstração invalida a cópia aberta em outra aba");
  await page.getByRole("link", { name: "FinPilot, início" }).filter({ visible: true }).click();
  await page.locator(".landing").waitFor();
  await page.evaluate(() => localStorage.setItem("ia-financeira:demo:v1", "{"));
  await page.goto(app + "/?mode=demo");
  const warning = page.getByRole("main").getByRole("alert");
  await warning.waitFor();
  await button("Fechar aviso").click();
  await warning.waitFor({ state: "detached" });
  assert.deepEqual(failures, []);
  console.log("OK · tema do sistema, tour móvel, início, dispensa do erro, console e rede");
} finally {
  await browser.close();
}
