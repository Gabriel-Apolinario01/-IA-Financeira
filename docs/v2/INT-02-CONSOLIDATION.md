# INT-02 · Consolidação e privacidade bancária

## Integração local

A base comum é `c7b77b967f93fb814e9cd75223595b7cdc0e0c38`. O fetch de 06/12/2026 confirmou `origin/main` em `e0c59a17fceaa8bb6c01565153370307f2ef2f50`. A branch local `v2/int-02-consolidacao` partiu da DEV-01 em `3e7160141c39100527c6a72a819818ccf8891297`. Sua ancestralidade inclui T00 (`5a1407e`), T01.1 (`9a922ef`, `72c7b51`), T01.2 (`baa841b`), T01.3 (`d04802b`) e T01.4 (`a7b7fb7`). A segunda linha do merge traz o serviço Python, o adaptador Pluggy, o schema bancário e o teste com PostgreSQL. A main local conserva seu próprio histórico.

O merge combina o aviso sobre o Sandbox com o link para segurança e sessões em `components/finance-app.tsx`. O bucket bancário em `lib/repository.ts` usa o limitador da T01.2. O lock preserva os pacotes corrigidos e adiciona o widget. O workflow reúne as duas auditorias npm, os testes bancários, a geração de ZIP e a condição explícita para publicação manual. A referência aos módulos de e-mail foi conferida no empacotamento. O runner bancário usa pg_ctl no Windows, encerra seu próprio cluster e passa uma lista restrita de variáveis ao processo Python.

## Recuperação da T01.5

O checkout de origem permanece em `a7b7fb783a70879c0a7101d73e54d9e8395ed696`, com stage vazio, 25 arquivos rastreados alterados e cinco novos. O diretório local ignorado `outputs/int-02-recovery` do checkout de origem contém cópias byte a byte dos 30 arquivos em `files/` e um manifesto com base, caminhos, situação e SHA-256. SHA-256 do manifesto: `9519b2508f31a0df19a965efeb128c9d38a4f639820efd5125dc305371c9c9da`.

Para reconstruir o estado parcial, abra um worktree novo na base indicada, confira o hash do manifesto e cada hash em `files/`, copie somente os caminhos do manifesto para o novo worktree e confira novamente os hashes dos destinos. O resultado deve reproduzir os 25 modificados e cinco novos com stage vazio. Para retomar a integração, use o worktree `outputs/int-02`. A aplicação desse material sobre a base consolidada precisa conservar os dois lados das sobreposições.

## Evidência do primeiro checkpoint

`npm ci` instalou 644 pacotes no worktree. `npm run validate:security` aprovou as auditorias completa e de produção com zero vulnerabilidades. Cinco testes de `banking.test_service` passaram com Python 3.12.13, provider simulado e PostgreSQL local. Esse ensaio de origem usou o papel administrativo. A primeira execução no sandbox falhou ao conectar no loopback (Windows 10013). A repetição autorizada, com porta isolada, passou. Foram encontradas as 14 referências estáticas do script de empacotamento, incluindo a fixture de OCR. A execução Ubuntu, o ZIP descompactado da árvore integrada, o Sandbox externo e a hospedagem permanecem sem homologação.
`npm run validate` passou com 201 testes unitários, três cenários PostgreSQL e dez subtestes, lint, TypeScript e build. Logs locais em `outputs/validation/2026-12-07T02-47-18-414Z-1616/`. A tentativa anterior em sandbox atingiu o limite de tempo da integração. A execução aprovada usou porta própria em loopback.
