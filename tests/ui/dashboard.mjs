// Visual regression evidence for the synthetic demo. Run with the isolated local server on port 5174.
import { finpilotEnv } from '../../lib/finpilot-env.mjs';
import { chromium } from "playwright-core";
import assert from "node:assert/strict";
import { mkdir } from "node:fs/promises";

const app = "http://127.0.0.1:5174";
const screens = [[1920,1080], [1440,900], [1366,768], [768,1024], [390,844], [320,700]];
const output = "outputs/ui02";
const errors = [];
const browser = await chromium.launch({ channel: finpilotEnv('BROWSER') || "chrome" });
await mkdir(output, { recursive: true });
try {
  const page = await browser.newPage({ locale: "pt-BR", reducedMotion: "reduce", colorScheme: "light", serviceWorkers: "block" });
  page.setDefaultTimeout(8000);
  await page.route("**/*", route => {
    const url = new URL(route.request().url());
    if (url.origin === app && !url.pathname.startsWith("/api/")) return route.continue();
    errors.push("Requisição inesperada na demonstração");
    return route.abort();
  });
  page.on("pageerror", err => errors.push(err.message.slice(0,120)));
  page.on("console", msg => { if (msg.type() === "error") errors.push(msg.text().slice(0,120)); });
  const btn = name => page.getByRole("button", { name, exact: true }).filter({ visible: true }).first();
  const snap = async key => {
    await page.evaluate(() => document.fonts.ready);
    await page.screenshot({ path: output + "/depois-" + key + ".png", animations: "disabled" });
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
    if (overflow > 1) errors.push(key + ": " + overflow + "px");
  };
  const choose = theme => page.getByLabel("Tema", { exact: true }).selectOption(theme);
  const details = () => btn("Ver detalhes de Compras de mercado").click();
  await page.goto(app + "/?mode=demo", { timeout: 60000 });
  await page.locator(".fp-plot .recharts-surface").first().waitFor();
  for (const [width, height] of screens) {
    await page.setViewportSize({ width, height });
    for (const theme of ["light", "dark"]) {
      await choose(theme);
      const suffix = (theme === "light" ? "" : "dark-") + width;
      const extra = [1440,390,320].includes(width);
      await btn("Visão geral").click();
      await page.locator(".fp-plot path.recharts-curve").first().waitFor();
      await page.waitForFunction(() => {
        const el = document.querySelector(".fp-plot");
        const graph = el?.querySelector("svg.recharts-surface");
        return graph && Math.abs(el.clientWidth - graph.getBoundingClientRect().width) < 2;
      });
      await snap("overview-" + suffix);
      await btn("Novo lançamento").click();
      await page.locator(".fp-entry input[name=amount]").waitFor();
      assert.ok(await page.locator(".fp-entry").evaluate(el => !el.scrollLeft && el.scrollWidth <= el.clientWidth + 1), "Formulário íntegro em " + suffix);
      if (extra) await snap("manual-" + suffix);
      await btn("Cancelar").click();
      await btn("Lançamentos").click();
      assert.equal(await page.locator(".import-panel:visible,.fp-accounts:visible").count(), 0);
      const row = page.locator(".fp-history-table tbody tr").first();
      await row.waitFor();
      const box = await row.boundingBox();
      assert.ok(box && box.y + box.height < height, "Primeiro registro visível em " + suffix);
      await snap("ledger-" + suffix);
      await details();
      if (extra) await snap("detail-" + suffix);
      await btn("Fechar").click();
      const search = page.getByLabel("Buscar lançamento");
      await search.fill("mercado");
      assert.equal(await page.locator(".fp-history-table tbody tr").count(), 1);
      if (extra) await snap("search-" + suffix);
      await btn("Filtros").click();
      if (extra) await snap("filter-" + suffix);
      await page.getByRole("dialog").getByLabel("Categoria").selectOption("alimentacao");
      await btn("Aplicar filtros").click();
      await search.fill("inexistente");
      if (extra) await snap("empty-" + suffix);
      await btn("Limpar filtros").click();
      assert.equal(await page.locator(".fp-history-table tbody tr").count(), 9);
      await btn("Importar").click();
      await page.getByLabel("Extrato, foto ou PDF", {exact:true}).waitFor();
      if (extra) await snap("import-" + suffix);
      await btn("Histórico").click();
      if (width === 390 && theme === "light") {
        await btn("Abrir menu").click();
        await snap("menu-390");
        await page.keyboard.press("Escape");
      }
      console.log("OK", suffix);
    }
  }
  assert.deepEqual(errors, []);
} finally {
  if (errors.length) console.log(errors.slice(0, 12));
  await browser.close();
}
