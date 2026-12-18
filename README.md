# Lumeli Ateliê

App desktop (Windows) para calcular custos e preço de venda de peças impressas em 3D.
Baseado na planilha "Custos e Precificação - Impressão 3D" (markup divisor com as faixas de taxa da Shopee).

**Stack:** Tauri v2 · React + TypeScript (Vite) · SQLite (`tauri-plugin-sql`)

## Funcionalidades

- Produtos (peças avulsas, kits e lotes) com preço recalculado enquanto você digita
- Materiais (filamento, pintura, embalagem) com custo por uso a partir do preço de compra e do rendimento
- Configurações: energia, hora-máquina, mão de obra, margem, reserva para falhas, canais de venda e faixas de taxa
- Salvamento automático e backup/restauração em JSON

## Desenvolvimento

Pré-requisitos: Node.js, Rust (`rustup`) e Visual Studio Build Tools (C++).

```sh
npm install
npm run tauri dev      # abre o app em modo desenvolvimento
npm run tauri build    # gera o instalador em src-tauri/target/release/bundle/nsis/
```

Os dados ficam em `%APPDATA%\com.loja3d.app\loja3d.db`.

## Estrutura

| Caminho | Conteúdo |
|---|---|
| `src/lib/pricing.ts` | Motor de cálculo (custos, markup divisor por faixas) |
| `src/lib/store.ts` | Persistência (SQLite no app; localStorage no navegador) |
| `src/lib/seed.ts` | Configurações padrão e materiais de exemplo do primeiro uso |
| `src/pages/` | Telas: Produtos, Editor de produto, Materiais, Configurações |
| `src-tauri/` | Parte nativa (Rust): banco, diálogos e comandos de backup |
