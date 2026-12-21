import assert from "node:assert/strict";
import test from "node:test";
import { applyCommand } from "../lib/commands";
import { emptyState } from "../lib/demo";
import { resolveProfileName } from "../lib/profile-name";

test("resolves financial profile name before the current account name", () => {
  assert.equal(resolveProfileName("  Nome escolhido  ", "Nome do Cadastro"), "Nome escolhido");
  assert.equal(resolveProfileName(" \t ", "  Nome do Cadastro  "), "Nome do Cadastro");
  assert.equal(resolveProfileName("", " "), "");
  assert.equal(resolveProfileName("Você"), "Você");
});

test("account fallback never mutates the profile and an empty update restores it", () => {
  const accountName = "Nome do Cadastro";
  const state = emptyState();
  assert.equal(resolveProfileName(state.profile.name, accountName), accountName);
  assert.equal(state.profile.name, "");
  assert.equal(state.profile.onboardingDone, false);

  const custom = applyCommand(state, {
    id: "custom-name", type: "profile.update",
    payload: { name: "Apelido", initialObjective: "Organizar o mês", onboardingDone: true },
  });
  assert.equal(resolveProfileName(custom.profile.name, accountName), "Apelido");
  const restored = applyCommand(custom, {
    id: "restore-name", type: "profile.update", payload: { name: "" },
  });
  assert.deepEqual(restored.profile, { ...custom.profile, name: "" });
  assert.equal(resolveProfileName(restored.profile.name, "Outro Nome de Cadastro"), "Outro Nome de Cadastro");
});
