# Mural dos Sonhos

## Versão do app

O número fica em `package.json` e aparece em "Sobre o app", no aviso de atualização e nas mensagens de "Erros e sugestões".

**Antes de abrir qualquer PR, mostre o que mudou e pergunte ao dono se a versão muda e para qual número.** Sugira pela regra combinada:

- correção ou ajuste de texto: 1.0.**1**
- novidade (recurso ou tela nova): 1.**1**.0
- mudança grande (visual novo, app reformulado): **2**.0.0
- só página de vendas, banco ou documentos: manter

Ao mudar, use `npm version <número> --no-git-tag-version`, que atualiza também o `package-lock.json`.
