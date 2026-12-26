// Run against the disposable local Better Auth and PostgreSQL fixture.
import { finpilotEnv } from '../../lib/finpilot-env.mjs';
import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { mkdir } from "node:fs/promises";
import { chromium } from "playwright-core";

const app = "http://127.0.0.1:5174";
const output = "outputs/ui/profile";
const browser = await chromium.launch({ channel: finpilotEnv('BROWSER') || "chrome" });
const failures = [];
const account = name => ({
  name,
  email: randomBytes(12).toString("hex") + "@example.test",
  password: randomBytes(20).toString("hex"),
});
const first = account("Marina Exemplo");
const second = account("Rafael Exemplo");
const customName = "Mari do Teste";
const savedObjective = "Objetivo privado sintético FinPilot";
const privateDraft = "Rascunho privado sintético FinPilot";

try {
  await mkdir(output, { recursive: true });
  const context = await browser.newContext({
    locale: "pt-BR", reducedMotion: "reduce", colorScheme: "light",
    viewport: { width: 1440, height: 900 },
  });
  await context.route("**/*", route => {
    const url = new URL(route.request().url());
    if (url.protocol.startsWith("http") && url.origin !== app) {
      failures.push("Origem externa bloqueada");
      return route.abort();
    }
    return route.continue();
  });
  const page = await context.newPage();
  page.setDefaultTimeout(12000);
  const expiredResponses = [];
  let testingExpiredSession = false;
  const expectedExpiry = url => testingExpiredSession
    && [app + "/api/command", app + "/api/state"].includes(url);
  page.on("pageerror", error => failures.push(error.name));
  page.on("console", message => {
    if (message.type() === "error" && !(expectedExpiry(message.location().url) && /\b401\b/.test(message.text()))) {
      failures.push("Erro de console");
    }
  });
  page.on("response", response => {
    if (response.status() === 401 && expectedExpiry(response.url())) {
      expiredResponses.push(new URL(response.url()).pathname);
    } else if (response.status() >= 400) failures.push(response.status());
  });

  const button = name => page.getByRole("button", { name, exact: true }).filter({ visible: true }).first();
  const title = name => page.getByRole("heading", { name, level: 1, exact: true }).waitFor();
  const profile = page.locator("#fp-profile");
  const value = profile.getByRole("definition").first();
  const dialog = page.getByRole("dialog", { name: "Um pouco sobre você" });
  const nameInput = dialog.getByRole("textbox", { name: "Como podemos chamar você?" });
  const edit = profile.getByRole("button", { name: "Editar" });

  async function capture(name, width, height) {
    await page.setViewportSize({ width, height });
    await page.evaluate(() => document.fonts.ready);
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), name);
    await page.screenshot({ path: output + "/" + name + ".png", animations: "disabled" });
  }

  async function authenticate(identity, creating) {
    await page.goto(app + "/login");
    if (creating) {
      await button("Ainda não tenho conta — cadastrar").click();
      await page.getByLabel("Seu nome", { exact: true }).fill(identity.name);
      await page.getByLabel("Confirme a senha", { exact: true }).fill(identity.password);
    }
    await page.getByLabel("Seu e-mail", { exact: true }).fill(identity.email);
    await page.getByLabel("Senha", { exact: true }).fill(identity.password);
    await button(creating ? "Criar conta" : "Entrar").click();
    await title("Visão geral");
  }

  async function assertState(identity, name, onboardingDone) {
    const response = await context.request.get(app + "/api/state");
    assert.equal(response.status(), 200);
    const data = await response.json();
    assert.equal(data.identity.displayName, identity.name);
    assert.equal(data.state.profile.name, name);
    assert.equal(data.state.profile.onboardingDone, onboardingDone);
    return data.state.profile;
  }

  async function showSettings() {
    await button("Configurações").click();
    await title("Configurações");
  }

  async function savedName(expected) {
    const command = page.waitForRequest(request =>
      new URL(request.url()).pathname === "/api/command" && request.method() === "POST");
    await button("Salvar").click();
    assert.equal((await command).postDataJSON().command.payload.name, expected);
    await dialog.waitFor({ state: "hidden" });
    await page.getByRole("status").filter({ hasText: "Seus registros foram atualizados" }).waitFor();
  }

  async function assertPrivateDataCleared() {
    const clean = await page.evaluate(privateValues => {
      const content = document.body.outerHTML;
      const inputs = Array.from(document.querySelectorAll("input, textarea"), input => input.value);
      const storage = Object.entries(localStorage).flat();
      return privateValues.every(value =>
        !content.includes(value) && [...inputs, ...storage].every(item => !item.includes(value)));
    }, [first.name, second.name, customName, savedObjective, privateDraft, first.email, second.email]);
    assert.ok(clean, "A tela e o armazenamento local devem descartar o nome, os dados e o rascunho da conta");
  }

  await authenticate(first, true);
  await assertState(first, "", false);
  await page.getByText("Olá, " + first.name + "!", { exact: false }).waitFor();
  await button("Editar perfil").getByText(first.name, { exact: true }).waitFor();
  await button("Configurar meu perfil").click();
  await dialog.waitFor();
  assert.equal(await nameInput.inputValue(), "");
  assert.equal(await nameInput.getAttribute("placeholder"), first.name);
  await dialog.getByRole("textbox", { name: "O que você quer organizar primeiro?" }).fill(savedObjective);
  await savedName("");
  assert.equal((await assertState(first, "", true)).initialObjective, savedObjective);
  await showSettings();
  assert.equal(await value.textContent(), first.name);
  await capture("cadastro-1440", 1440, 900);

  await edit.focus();
  await page.keyboard.press("Enter");
  await dialog.waitFor();
  assert.ok(await nameInput.evaluate(input => input === document.activeElement));
  await page.keyboard.press("Escape");
  await dialog.waitFor({ state: "hidden" });
  assert.ok(await edit.evaluate(control => control === document.activeElement));

  await edit.click();
  await nameInput.fill(customName);
  await savedName(customName);
  assert.equal(await value.textContent(), customName);
  await button("Editar perfil").getByText(customName, { exact: true }).waitFor();
  await page.reload();
  await title("Configurações");
  assert.equal(await value.textContent(), customName);
  await assertState(first, customName, true);

  await capture("personalizado-390", 390, 844);
  await button("Abrir menu").click();
  await page.getByRole("dialog", { name: "Menu principal" })
    .getByText(customName, { exact: true }).waitFor();
  await page.keyboard.press("Escape");
  await edit.click();
  assert.equal(await nameInput.inputValue(), customName);
  await nameInput.fill("");
  await capture("restaurar-390", 390, 844);
  await savedName("");
  assert.equal(await value.textContent(), first.name);
  assert.equal((await assertState(first, "", true)).initialObjective, savedObjective);
  const secondTab = await context.newPage();
  const loadingGate = Promise.withResolvers();
  await secondTab.route(app + "/api/state", async route => {
    await loadingGate.promise;
    await route.continue();
  }, { times: 1 });
  try {
    await secondTab.goto(app + "/?mode=account&view=settings");
    await secondTab.getByText("Carregando seu espaço…", { exact: true }).waitFor();
    assert.equal(await secondTab.getByText(first.name, { exact: true }).count(), 0);
  } finally {
    loadingGate.resolve();
  }
  await secondTab.locator("#fp-profile").getByText(first.name, { exact: true }).waitFor();
  await button("Sair da conta").click();
  await page.waitForURL(app + "/");
  await secondTab.getByRole("heading", { name: "Vamos abrir seu espaço." }).waitFor();
  assert.equal(await secondTab.getByText(first.name, { exact: true }).count(), 0);

  await authenticate(second, true);
  await assertState(second, "", false);
  await showSettings();
  assert.equal(await value.textContent(), second.name);
  assert.equal(await page.getByText(first.name, { exact: true }).count(), 0);
  assert.equal(await page.getByText(customName, { exact: true }).count(), 0);
  await secondTab.locator("#fp-profile").getByText(second.name, { exact: true }).waitFor();

  const security = await context.newPage();
  const securityURL = app + "/api/security";
  let securityWrites = 0;
  security.on("request", request => {
    if (request.url() === securityURL && request.method() === "POST") securityWrites++;
  });
  await security.goto(app + "/conta/seguranca");
  const setupAuthenticator = security.getByRole("button", { name: "Configurar autenticador" });
  await setupAuthenticator.click();
  const mfaForm = security.getByRole("heading", { name: "Confirme sua senha para iniciar" });
  await mfaForm.waitFor();
  assert.equal(await security.getByLabel("Senha atual").inputValue(), "");
  const updatedSecurity = security.waitForResponse(response =>
    response.url() === securityURL && response.request().method() === "GET");
  await authenticate(first, false);
  assert.equal((await updatedSecurity).status(), 200);
  await mfaForm.waitFor({ state: "detached" });
  await setupAuthenticator.waitFor();
  assert.ok(await setupAuthenticator.isEnabled());
  assert.equal(await security.getByLabel("Senha atual").count(), 0);
  assert.equal(securityWrites, 0);
  await security.close();

  await assertState(first, "", true);
  await showSettings();
  assert.equal(await value.textContent(), first.name);
  assert.equal(await page.getByText(second.name, { exact: true }).count(), 0);
  await secondTab.locator("#fp-profile").getByText(first.name, { exact: true }).waitFor();
  assert.equal(await secondTab.getByText(second.name, { exact: true }).count(), 0);
  await secondTab.close();

  await edit.click();
  await nameInput.fill(privateDraft);
  await context.clearCookies();
  testingExpiredSession = true;
  await button("Salvar").click();
  await title("Vamos abrir seu espaço.");
  await page.getByRole("alert").filter({ hasText: "Entre com sua conta para acessar seus registros." }).waitFor();
  await assertPrivateDataCleared();
  await button("Abrir a prévia").click();
  await title("Visão geral");
  testingExpiredSession = false;
  assert.equal(new URL(page.url()).searchParams.get("mode"), "demo");
  assert.equal(await dialog.count(), 0);
  await assertPrivateDataCleared();
  assert.deepEqual(expiredResponses, ["/api/command", "/api/state"]);
  assert.deepEqual(failures, []);
  console.log("OK · perfil, teclado, restauração, troca entre abas, MFA e prévia após expiração");
} finally {
  await browser.close();
}
