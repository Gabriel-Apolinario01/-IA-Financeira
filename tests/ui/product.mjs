// Use only with the isolated loopback fixture and a disposable synthetic database.
import { finpilotEnv } from '../../lib/finpilot-env.mjs';
import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { mkdir } from "node:fs/promises";
import { chromium } from "playwright-core";

const app = finpilotEnv('HTTP_TEST_PORT') === "5175" ? "http://127.0.0.1:5175" : "http://127.0.0.1:5174";
const stage = process.argv[2];
assert.ok(["03", "04", "05", "06", "07", "08", "09"].includes(stage), "Informe o incremento a validar");
const output = "docs/v2/evidencias/produto";
const failures = [];
const browser = await chromium.launch({ channel: finpilotEnv('BROWSER') || "chrome" });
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
    const [dashboard] = await Promise.all([
      page.waitForResponse(r => r.url() === app + "/api/banking" && r.request().method() === "GET", { timeout: 60000 }),
      page.goto(app + "/?mode=account"),
    ]);
    assert.equal((await dashboard.json()).profile, "synthetic", "Exige banco sintético");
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
    const institution = region.getByRole("heading", { name: "Instituição de teste FinPilot" });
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
    await button("Revogar conexão").click();
    await permission.getByRole("button", { name: "Cancelar" }).click();
    await institution.waitFor();
    await button("Revogar conexão").click();
    await permission.getByRole("button", { name: "Confirmar revogação" }).click();
    await institution.waitFor({ state: "detached" });
    await connect.waitFor();
    await page.reload();
    await connect.waitFor();
    assert.equal(await institution.count(), 0);
  }
  if (stage === "04") {
    const landing = page.locator(".landing");
    const demo = landing.getByRole("link", { name: "Experimentar demonstração", exact: true }).first();
    const signin = landing.getByRole("link", { name: "Entrar", exact: true }).first();
    await page.goto(app + "/");
    await demo.waitFor();
    await capture("04-inicio");
    await demo.click();
    await title("Visão geral");
    assert.equal(new URL(page.url()).searchParams.get("mode"), "demo");
    await page.goto(app + "/");
    await signin.click();
    await page.locator("#login-email").waitFor();
    await page.emulateMedia({ colorScheme: "dark" });
    await viewport(320, 844);
    await capture("04-login-320");
    await viewport(1440, 900);
    await page.emulateMedia({ colorScheme: "light" });
    await page.locator("button.login-provider-button").click();
    const email = randomBytes(12).toString("hex") + "@example.test";
    const password = randomBytes(20).toString("hex");
    async function credentials() {
      await page.locator("#login-email").fill(email);
      await page.locator("#login-password").fill(password);
    }
    await page.locator("#login-name").fill("Exemplo");
    await credentials();
    await page.locator("#login-confirmation").fill(password + "x");
    await button("Criar conta").click();
    await page.getByRole("alert").filter({ hasText: /senhas não coincidem/i }).waitFor();
    await page.locator("#login-confirmation").fill(password);
    await button("Criar conta").click();
    const setup = button("Configurar meu perfil");
    await setup.waitFor({ timeout: 30000 });
    await setup.click();
    const panel = page.getByRole("dialog");
    await panel.locator('input[name="name"]').fill("Exemplo");
    await panel.locator('input[name="initialObjective"]').fill("Organizar a reserva");
    const income = panel.locator('input[name="expectedIncome"]');
    assert.equal(await income.isVisible(), false);
    await panel.locator("summary").filter({ hasText: "Estimativas do mês" }).click();
    await income.fill("3200,00");
    await panel.locator('input[name="essentialExpenses"]').fill("1500,00");
    await capture("04-perfil");
    await button("Salvar").click();
    await panel.waitFor({ state: "hidden" });
    await setup.waitFor({ state: "hidden" });
    await button("Configurações").click();
    await page.getByText("Organizar a reserva", { exact: true }).waitFor();
    await button("Sair da conta").click();
    await signin.click();
    await credentials();
    await button("Entrar").click();
    await title("Visão geral");
    assert.equal(await setup.count(), 0);
    await button("Configurações").click();
    await page.getByText("Organizar a reserva", { exact: true }).waitFor();
    await page.getByText(/3\.200,00/).first().waitFor();
    await button("Sair da conta").click();
    await demo.waitFor();
  }
  if (stage === "05") {
    await page.goto(app + "/?mode=demo");
    await title("Visão geral");
    await button("Economizar").click();
    await title("Economizar");
    const slider = page.getByRole("slider", { name: /Cenário de redução/i });
    const impact = page.locator(".fp-savings-impact");
    const original = await impact.innerText();
    const start = await slider.inputValue();
    await slider.press(start === "100" ? "ArrowLeft" : "ArrowRight");
    assert.notEqual(await slider.inputValue(), start);
    assert.notEqual(await impact.innerText(), original);
    await capture("05-economizar");
    await button("Salvar cenário").click();
    await button("Atualizar cenário").waitFor();
    const remove = page.getByRole("button", { name: /Remover cenário de / });
    await remove.click();
    await remove.waitFor({ state: "hidden" });
    await button("Salvar cenário").waitFor();
    await button("Ver orçamento").click();
    await title("Lançamentos");
    await button("Definir limite").waitFor();
    await button("Dívidas").click();
    await button("Adicionar dívida").waitFor();
    await button("Metas").click();
    await title("Metas");
    const name = "Curso de fotografia";
    const panel = page.getByRole("dialog");
    const goal = page.getByRole("article").filter({ has: page.getByRole("heading", { name, exact: true }) });
    await button("Criar nova meta").click();
    await panel.locator('input[name="name"]').fill(name);
    await panel.locator('input[name="target"]').fill("800,00");
    await button("Salvar").click();
    await goal.getByRole("button", { name: "Registrar movimentação" }).click();
    await panel.locator('select[name="type"]').selectOption("deposit");
    await panel.locator('input[name="amount"]').fill("200,00");
    await panel.locator('input[name="note"]').fill("Primeira contribuição");
    await button("Salvar").click();
    await panel.waitFor({ state: "hidden" });
    await goal.getByText(/200,00/).first().waitFor();
    await page.reload();
    await goal.getByRole("button", { name: "Ver histórico" }).click();
    await goal.getByText(/Primeira contribuição/).waitFor();
    await page.evaluate(() => window.scrollTo({ top: 0, behavior: "instant" }));
    await capture("05-metas");
    await page.emulateMedia({ colorScheme: "dark" });
    await viewport(390, 844);
    await goal.evaluate(node => node.scrollIntoView({ block: "start", behavior: "instant" }));
    await capture("05-meta-390");
    await button("Arquivar meta " + name).click();
    await goal.waitFor({ state: "hidden" });
    await page.getByRole("checkbox", { name: "Mostrar metas arquivadas" }).check();
    await button("Reativar meta " + name).click();
    await button("Arquivar meta " + name).waitFor();
    await page.reload();
    await goal.getByText(/200,00/).first().waitFor();
  }
  if (stage === "06") {
    await signup();
    await button("Assistente").click();
    await title("Assistente");
    const chat = page.locator('[data-tour="financial-chat"]');
    const draft = chat.getByRole("textbox", { name: "Sua pergunta" });
    const turns = chat.locator(".chat-turn");
    const suggestion = "Como planejar minha reserva?";
    const send = button("Enviar pergunta");
    const metrics = chat.getByRole("checkbox", { name: /Usar os totais do mês/ });
    async function checkReply(submit, includeMetrics) {
      const reply = page.waitForResponse(r => r.url() === app + "/api/chat" && r.request().method() === "POST");
      await submit();
      const response = await reply;
      assert.equal(response.status(), 200);
      assert.ok(response.request().headers()["x-las-generation"]);
      const body = response.request().postDataJSON();
      assert.equal(body.shareMessages, false);
      assert.equal(body.shareMetrics, includeMetrics);
      assert.deepEqual(body.history, []);
      assert.deepEqual(body.previousAnswers, []);
      assert.equal((await response.json()).mode, "local");
      await turns.first().waitFor();
      assert.equal(await turns.count(), 1);
      assert.equal(await draft.inputValue(), "");
    }
    await draft.waitFor();
    const dismiss = button("Fechar confirmação");
    if (await dismiss.isVisible()) await dismiss.click();
    assert.equal(await metrics.isChecked(), false);
    await capture("06-assistente");
    await button(suggestion).click();
    assert.equal(await draft.inputValue(), suggestion);
    await draft.press("End");
    await draft.press("Shift+Enter");
    assert.equal(await draft.inputValue(), suggestion + "\n");
    assert.equal(await turns.count(), 0);
    await checkReply(() => draft.press("Enter"), false);
    await metrics.check();
    await turns.first().waitFor({ state: "detached" });
    await draft.fill("Como posso organizar este mês?");
    await checkReply(() => send.click(), true);
    await page.emulateMedia({ colorScheme: "dark" });
    await viewport(390, 844);
    await draft.focus();
    await capture("06-conversa-390");
    assert.ok(await chat.locator(".source-link").first().evaluate(el =>
      el.getBoundingClientRect().bottom <= el.closest('[role="log"]').getBoundingClientRect().bottom + 1
    ), "A referência da resposta curta deve caber no histórico");
    assert.ok(await page.evaluate(() => document.querySelector(".fp-compose").getBoundingClientRect().bottom
      <= document.querySelector(".fp-dock").getBoundingClientRect().top), "O aviso do chat deve ficar acima do menu");
    await button("Nova conversa").click();
    await turns.first().waitFor({ state: "detached" });
    // Supply a malformed local response once, without contacting a provider.
    await page.route(app + "/api/chat", route => route.fulfill({
      status: 200, contentType: "application/json", body: "{",
    }), { times: 1 });
    await draft.fill(suggestion);
    await send.click();
    await chat.getByRole("alert").waitFor();
    assert.equal(await turns.count(), 0);
    assert.equal(await draft.inputValue(), suggestion);
    await checkReply(() => send.click(), await metrics.isChecked());
    await chat.getByRole("alert").waitFor({ state: "hidden" });
    // A second tab changes the login while the original page still has context.
    const initialWorkspace = (await (await context.request.get(app + "/api/account")).json()).generation;
    const other = await context.newPage();
    await other.goto(app + "/");
    const logout = await other.request.post(app + "/api/logout", { headers: { origin: app }, data: {} });
    assert.ok(logout.ok());
    const second = await other.request.post(app + "/api/auth/sign-up/email", {
      headers: { origin: app },
      data: { name: "Teste B", email: randomBytes(12).toString("hex") + "@example.test", password: randomBytes(20).toString("hex") },
    });
    assert.ok(second.ok());
    const current = await context.request.get(app + "/api/account");
    assert.ok(current.ok(), "Nova sessão deve ter uma conta ativa");
    assert.ok(initialWorkspace && initialWorkspace !== (await current.json()).generation, "A segunda identidade deve ter outro espaço");
    await page.bringToFront();
    await draft.waitFor();
    const sent = [];
    page.on("request", request => {
      if (request.url() === app + "/api/chat") sent.push(request.postDataJSON());
    });
    // A full reload in dev can already have switched the page to the new identity.
    if (await turns.count()) {
      await draft.fill("Outra dúvida");
      await send.click();
      await chat.getByText("Sua sessão mudou").waitFor();
      assert.equal(sent.length, 0);
    } else {
      assert.equal(await draft.inputValue(), "");
      assert.equal(await metrics.isChecked(), false);
      await draft.fill("Outra dúvida");
      await checkReply(() => send.click(), false);
      assert.equal(sent.length, 1);
      assert.deepEqual(sent[0].history, []);
    }
    await other.close();
    // Separately ensure a stale view cannot submit history, even without navigation.
    await page.reload();
    await draft.waitFor();
    await draft.fill(suggestion);
    await checkReply(() => send.click(), false);
    const count = sent.length;
    await page.route(app + "/api/account", route => route.fulfill({
      json: { generation: "changed", closing: false },
    }), { times: 1 });
    await draft.fill("Mensagem que não deve ser enviada");
    await send.click();
    await chat.getByText("Sua sessão mudou").waitFor();
    assert.equal(sent.length, count);
    assert.equal(await turns.count(), 0);
    assert.equal(await draft.count(), 0);
  }
  if (stage === "07") {
    await page.goto(app + "/?mode=demo");
    await button("Aprender").click();
    await title("Aprender");
    const quiz = page.locator(".fp-quiz");
    const options = quiz.getByRole("button");
    const progress = n => page.locator(".fp-course aside").getByText(n + " de 8 lições concluídas");
    await progress(0).waitFor();
    assert.equal(await options.count(), 3);
    await capture("07-trilha");
    await options.nth(0).press("Enter");
    await quiz.getByRole("status").filter({ hasText: /Tente de novo/ }).waitFor();
    await progress(0).waitFor();
    await options.nth(1).click();
    await progress(1).waitFor();
    await page.emulateMedia({ colorScheme: "dark" });
    await viewport(390, 844);
    await quiz.evaluate(el => el.scrollIntoView({ behavior: "instant", block: "center" }));
    await capture("07-quiz-390");
    await button("Próxima lição").click();
    await page.getByRole("heading", { name: /Dívida total e parcela/ }).waitFor();
    await viewport(1440, 900);
    await page.emulateMedia({ colorScheme: "light" });
    await button("Simulador").click();
    const simulator = page.locator(".simulator");
    for (const [name, value] of Object.entries({ initial: "100,00", monthly: "50,00", months: "12", rate: "0" })) {
      await simulator.locator('input[name="' + name + '"]').fill(value);
    }
    await button("Simular cenário").click();
    await simulator.getByText(/R\$\s*700,00/).first().waitFor();
    await page.evaluate(() => window.scrollTo({ top: 0, behavior: "instant" }));
    await capture("07-simulador");
    await button("Comparação educativa").click();
    await button("Comparar cenário hipotético").click();
    await page.locator(".educational-comparison").getByText(/1\.200,00/).first().waitFor();
    await button("Guias para o dia a dia").click();
    await progress(1).waitFor();
    for (const [i, correct] of [0, 2, 1, 0, 2, 0, 1].entries()) {
      await options.nth(correct).click();
      await progress(i + 2).waitFor();
      if (i < 6) await button("Próxima lição").click();
    }
    await page.getByText("Trilha concluída.").waitFor();
    await page.reload();
    await title("Aprender");
    await progress(0).waitFor();
  }
  if (stage === "08") {
    await signup();
    await button("Configurações").click();
    const operation = page.getByLabel("Operação");
    await operation.waitFor();
    await button("Escuro").click();
    await page.reload();
    await operation.waitFor();
    assert.equal(await page.getByLabel("Tema", { exact: true }).inputValue(), "dark");
    await button("Claro").click();
    await page.evaluate(() => window.scrollTo({ top: 0, behavior: "instant" }));
    await capture("08-preferencias");
    const deletion = [];
    page.on("request", r => { if (r.method() === "DELETE") deletion.push(r.method()); });
    for (const [action, suffix, label] of [["clear", "DADOS", "Excluir dados financeiros"], ["delete-account", "CONTA", "Excluir minha conta"]]) {
      await operation.selectOption(action);
      await page.getByLabel("Digite EXCLUIR " + suffix + " para confirmar").fill("incompleto");
      assert.ok(await button(label).isDisabled());
      assert.ok(await page.getByLabel("Senha atual").evaluate(input => input.required));
      await page.locator("#fp-data").getByRole("alert").waitFor();
    }
    await operation.selectOption("export");
    assert.deepEqual(deletion, []);
    await page.getByLabel("Formato", { exact: false }).selectOption("csv");
    await button("Escuro").click();
    await page.getByRole("link", { name: "Segurança da conta e sessões" }).click();
    await title("Segurança da conta");
    await page.getByRole("heading", { name: "Sessões ativas" }).waitFor();
    assert.equal(await page.locator(".fp-security").evaluate(el => getComputedStyle(el).colorScheme), "dark");
    await button("Configurar autenticador").click();
    assert.ok(await page.getByLabel("Senha atual").evaluate(input => input.required));
    await button("Cancelar").click();
    await viewport(390, 844);
    await page.emulateMedia({ colorScheme: "dark" });
    await capture("08-seguranca-390");
    await page.getByRole("link", { name: "Voltar à conta" }).click();
    await title("Visão geral");
    await button("Configurações").click();
    await button("Sair da conta").click();
    await page.locator(".landing").waitFor();
  }
  if (stage === "09") {
    const sizes = [[1920, 1080], [1440, 900], [1366, 768], [768, 1024], [390, 844], [320, 700]];
    let checks = 0;
    const matrix = async (screen, shot) => {
      for (const [width, height] of sizes) {
        await viewport(width, height);
        for (const colorScheme of ["light", "dark"]) {
          await page.emulateMedia({ colorScheme });
          await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))));
          const ui = await page.evaluate(() => {
            const surface = document.querySelector(".fp-shell, .fp-public");
            const bad = Array.from(document.querySelectorAll("button, a, input, summary, select, textarea"))
              .filter(el => {
                const rect = el.getBoundingClientRect();
                if (!rect.width || !rect.height || el.closest(".table-scroll,[hidden],.fp-drawer,.fp-skip")) return false;
                return rect.left < -1 || rect.right > innerWidth + 1;
              }).map(el => el.className || el.tagName).slice(0, 4);
            const luminance = color => {
              const [r, g, b] = color.match(/\d+/g).slice(0, 3).map(channel => {
                const x = Number(channel) / 255;
                return x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4;
              });
              return r * 0.2126 + g * 0.7152 + b * 0.0722;
            };
            const style = getComputedStyle(surface);
            const paper = luminance(style.backgroundColor);
            const ink = luminance(style.color);
            return {
              overflow: document.documentElement.scrollWidth - innerWidth,
              controls: bad, theme: paper < ink ? "dark" : "light",
              contrast: (Math.max(paper, ink) + 0.05) / (Math.min(paper, ink) + 0.05),
            };
          });
          const key = [screen, width, colorScheme].join("-");
          if (ui.overflow > 1 || ui.controls.length) failures.push([key, ui.overflow, ui.controls]);
          if (colorScheme !== ui.theme || !(ui.contrast >= 4.5)) failures.push([key, ui.theme, ui.contrast]);
          if (shot === width + "-" + colorScheme) await capture("09-" + key);
          checks++;
        }
      }
      await viewport(1440, 900);
      await page.emulateMedia({ colorScheme: "light" });
      console.log(screen, "·", checks, "verificações acumuladas");
    };
    await page.goto(app + "/");
    await page.locator(".fp-home").waitFor();
    await matrix("inicio", "390-dark");
    await page.locator(".fp-home-nav").getByRole("link", { name: "Entrar" }).click();
    await page.locator("#login-email").waitFor();
    await matrix("login", "1440-light");
    await page.locator("button.login-provider-button").click();
    await page.locator("#login-confirmation").waitFor();
    await matrix("cadastro");
    await page.goto(app + "/login/conta/recuperar");
    await page.getByText(/serviço de e-mail está indisponível/i).waitFor();
    await matrix("recuperacao-indisponivel");
    await page.goto(app + "/?mode=demo");
    await title("Visão geral");
    await page.locator(".fp-plot svg.recharts-surface").first().waitFor();
    await matrix("painel", "1920-light");
    for (const name of ["Lançamentos", "Economizar", "Metas", "Aprender", "Configurações"]) {
      await button(name).click();
      await title(name);
      await matrix(name);
    }
    await button("Aprender").click();
    await button("Simulador").click();
    await button("Simular cenário").click();
    await page.locator(".simulator-number").waitFor();
    await matrix("simulador");
    await button("Comparação educativa").click();
    await button("Comparar cenário hipotético").click();
    await page.locator(".comparison-strip").waitFor();
    await matrix("comparacao");
    await signup();
    await button("Contas").click();
    await button("Conectar conta").click();
    await page.getByRole("dialog").waitFor();
    await matrix("autorizacao");
    await button("Conectar instituição de teste").click();
    await page.getByRole("heading", { name: "Instituição de teste FinPilot" }).waitFor();
    await page.locator(".fp-institution summary").filter({ hasText: "Movimentações" }).click();
    await matrix("contas", "768-dark");
    await button("Assistente").click();
    await page.locator("#chat-question").waitFor();
    await matrix("assistente");
    await button("Configurações").click();
    await page.getByLabel("Operação").waitFor();
    await matrix("privacidade");
    await page.getByRole("link", { name: "Segurança da conta e sessões" }).click();
    await page.getByRole("heading", { name: "Sessões ativas" }).waitFor();
    await matrix("seguranca");
    assert.equal(checks, 17 * sizes.length * 2);
  }
  assert.deepEqual(failures, []);
} finally {
  await browser.close();
}
