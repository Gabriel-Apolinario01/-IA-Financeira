// Use only with the isolated loopback fixture and a disposable synthetic database.
import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { mkdir } from "node:fs/promises";
import { chromium } from "playwright-core";

const app = process.env.LAS_HTTP_TEST_PORT === "5175" ? "http://127.0.0.1:5175" : "http://127.0.0.1:5174";
const stage = process.argv[2];
assert.ok(["03"].includes(stage), "Informe o incremento a validar");
const output = "docs/v2/evidencias/produto";
const failures = [];
const browser = await chromium.launch({ channel: process.env.LAS_BROWSER || "chrome" });
try {
  await mkdir(output, { recursive: true });
  const context = await browser.newContext({ locale: "pt-BR", colorScheme: "light", reducedMotion: "reduce",
    serviceWorkers: "block", viewport: { width: 1366, height: 768 } });
  await context.route("**/*", route => {
    const url = new URL(route.request().url());
    if (url.origin === app) return route.continue();
    failures.push("Origem externa bloqueada");
    return route.abort();
  });
  const page = await context.newPage();
  page.setDefaultTimeout(12000);
  page.setDefaultNavigationTimeout(60000);
  page.on("pageerror", error => failures.push(error.name));
  page.on("console", message => { if (message.type() === "error") failures.push("Erro de console"); });
  page.on("response", response => { if (response.status() >= 400) failures.push(response.status()); });
  const button = name => page.getByRole("button", { name, exact: true }).filter({ visible: true }).first();
  const title = name => page.getByRole("heading", { name, exact: true, level: 1 }).waitFor();
  const viewport = (width, height) => page.setViewportSize({ width, height });
  const bankRead = () => page.waitForResponse(r => r.url() === app + "/api/banking" && r.request().method() === "GET");
  async function capture(name) {
    await page.evaluate(() => document.fonts.ready);
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), name);
    await page.screenshot({ path: output + "/" + name + ".png", animations: "disabled" });
    console.log(name);
  }
  async function signup() {
    const response = await context.request.post(app + "/api/auth/sign-up/email", {
      headers: { origin: app },
      data: { name: "Exemplo", email: randomBytes(12).toString("hex") + "@example.test", password: randomBytes(20).toString("base64") },
    });
    assert.ok(response.ok(), "Cadastro sintético HTTP " + response.status());
    const dashboard = bankRead();
    await page.goto(app + "/?mode=account");
    assert.equal((await (await dashboard).json()).profile, "synthetic", "Exige banco sintético");
    await button("Agora não").click();
    await button("Agora não").waitFor({ state: "hidden" });
    await title("Visão geral");
  }

  if (stage === "03") {
    await signup();
    await button("Contas").click();
    await title("Contas");
    const region = page.getByRole("region", { name: "Minhas contas bancárias" });
    const connect = button("Conectar conta");
    await connect.waitFor();
    await capture("03-contas-vazio");
    await connect.focus();
    await page.keyboard.press("Enter");
    const permission = page.getByRole("dialog");
    await permission.waitFor();
    await page.keyboard.press("Escape");
    await permission.waitFor({ state: "hidden" });
    assert.ok(await connect.evaluate(node => document.activeElement === node), "Foco após cancelar");
    await connect.click();
    await permission.getByRole("button", { name: "Conectar instituição de teste", exact: true }).click();
    const institution = region.getByRole("heading", { name: "Instituição Fictícia LAS" });
    await institution.waitFor();
    await page.reload();
    await institution.waitFor();
    const update = bankRead();
    await button("Atualizar lista").click();
    assert.equal((await update).status(), 200);
    await region.getByText(/100,25/).first().waitFor();
    await region.locator("summary").filter({ hasText: "Movimentações" }).click();
    await region.getByText(/25,30/).first().waitFor();
    await capture("03-contas");
    await page.emulateMedia({ colorScheme: "dark" });
    await viewport(390, 844);
    await capture("03-contas-390");
    // Change only the response in this browser to cover expiry and account changes.
    const transformNextSnapshot = transform => page.route("**/api/banking", async route => {
      const response = await route.fetch();
      await route.fulfill({ response, json: transform(await response.json()) });
    }, { times: 1 });
    await transformNextSnapshot(snapshot => ({
      ...snapshot, connections: snapshot.connections.map(item => ({ ...item, expires: "2001-01-01T00:00:00Z" })),
    }));
    await button("Atualizar lista").click();
    await region.getByText("Autorização expirada").waitFor();
    assert.equal(await region.getByText(/100,25|25,30/).count(), 0);
    await transformNextSnapshot(snapshot => ({ ...snapshot, generation: "invalid" }));
    await button("Atualizar lista").click();
    await region.getByRole("alert").waitFor();
    assert.equal(await institution.count(), 0);
    await button("Atualizar lista").click();
    await institution.waitFor();
    page.once("dialog", dialog => dialog.dismiss());
    await button("Revogar conexão").click();
    await institution.waitFor();
    page.once("dialog", dialog => dialog.accept());
    await button("Revogar conexão").click();
    await institution.waitFor({ state: "detached" });
    await connect.waitFor();
    await page.reload();
    await connect.waitFor();
    assert.equal(await institution.count(), 0);
  }
  assert.deepEqual(failures, []);
} finally {
  await browser.close();
}
