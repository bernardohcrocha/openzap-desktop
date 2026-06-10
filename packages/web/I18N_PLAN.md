# Plano de Internacionalização (i18n) - WA Bulk Sender

## Visão Geral

O WA Bulk Sender é um SaaS de marketing via WhatsApp. O WhatsApp tem **2+ bilhões de usuários** em 180+ países. A internacionalização não é um "nice-to-have" — é um multiplicador de mercado.

---

## Idiomas Recomendados (Priorizados por Mercado)

### Tier 1: Must-Have (Lançamento)

| Idioma | Mercado Principal | Usuários WhatsApp | Por que priorizar |
|--------|------------------|-------------------|-----------------|
| **Inglês** | Global (default) | 1B+ | Base para todos os outros mercados |
| **Português** | Brasil, Portugal, Angola, Moçambique | 200M+ | Mercado inicial e core |
| **Espanhol** | México, Colômbia, Argentina, Espanha | 400M+ | Segundo maior mercado WhatsApp |
| **Árabe** | Egito, Arábia Saudita, Emirados, Marrocos | 300M+ | WhatsApp é o app #1 no Oriente Médio |
| **Hindi** | Índia | 500M+ | Maior mercado WhatsApp do mundo |

### Tier 2: Should-Have (3 meses após lançamento)

| Idioma | Mercado Principal | Usuários WhatsApp | Por que priorizar |
|--------|------------------|-------------------|-----------------|
| **Francês** | França, Senegal, Costa do Marfim, Camarões | 200M+ | África francófona = WhatsApp dominante |
| **Indonésio** | Indonésia, Malásia | 180M+ | WhatsApp é o app de comunicação #1 |
| **Chinês (Simplificado)** | China | 200M+ | Mercado enorme, WhatsApp Business crescente |
| **Alemão** | Alemanha, Áustria, Suíça | 80M+ | Mercado europeu de alto valor |
| **Italiano** | Itália | 50M+ | Alto poder aquisitivo |

### Tier 3: Nice-to-Have (6 meses após lançamento)

| Idioma | Mercado | Por que incluir |
|--------|---------|---------------|
| **Russo** | Rússia, Ucrânia, CIS | 150M+ usuários |
| **Japonês** | Japão | Mercado premium, alto valor |
| **Turco** | Turquia | 80M+ usuários, mercado em crescimento |
| **Coreano** | Coreia do Sul | Mercado tech-savvy |
| **Vietnamita** | Vietnã | 70M+ usuários WhatsApp |
| **Tailandês** | Tailândia | 60M+ usuários |
| **Polonês** | Polônia | 40M+ usuários |

### Idiomas que você pediu: análise

| Idioma | Recomendação | Justificativa |
|--------|-------------|---------------|
| Português | ✅ **Tier 1** | Core market |
| Inglês | ✅ **Tier 1** | Global default |
| Espanhol | ✅ **Tier 1** | Segundo maior mercado |
| Francês | ✅ **Tier 2** | Mercado importante |
| Alemão | ✅ **Tier 2** | Mercado premium |
| Japonês | ⚠️ **Tier 3** | Mercado pequeno, alto custo de tradução |
| Russo | ⚠️ **Tier 3** | Complexo, mercado com sanções |
| Italiano | ✅ **Tier 2** | Mercado premium |

### Idiomas adicionais que sugiro fortemente:

1. **Árabe** — WhatsApp é literalmente a internet no Oriente Médio
2. **Hindi** — Índia é o país com mais usuários WhatsApp do mundo
3. **Indonésio** — 4º país com mais usuários WhatsApp
4. **Chinês** — Mercado inexplorado para SaaS internacional

### Idiomas que sugiro remover da lista inicial:

- **Japonês** — Mercado muito fechado, custo de tradução alto (~$0.20/palavra), preferem produtos locais
- **Russo** — Sanções, dificuldade de pagamento, complexidade técnica (alfabeto cirílico)

---

## Arquitetura Técnica

### Biblioteca: `next-intl`

A melhor opção para Next.js App Router. Suporta:
- React Server Components (RSC)
- Streaming
- SEO com hreflang
- Formatação de data/hora/número
- Pluralização
- Rich text (HTML em traduções)

### Estrutura de Diretórios

```
src/
├── app/
│   ├── [locale]/                    # ← Rota dinâmica de idioma
│   │   ├── page.tsx                 # Homepage (redirect baseado em locale)
│   │   ├── campaigns/
│   │   ├── contacts/
│   │   ├── connections/
│   │   └── layout.tsx               # Layout com LocaleProvider
│   └── api/                         # APIs (sem locale, internacionalizadas via headers)
├── i18n/
│   ├── config.ts                    # Configuração de idiomas suportados
│   ├── routing.ts                   # Middleware de locale
│   └── get-messages.ts              # Loader de mensagens
├── messages/                        # ← Arquivos de tradução (JSON)
│   ├── en.json                      # Inglês (fallback)
│   ├── pt.json                      # Português
│   ├── es.json                      # Espanhol
│   ├── ar.json                      # Árabe (RTL)
│   ├── hi.json                      # Hindi
│   ├── fr.json                      # Francês
│   ├── de.json                      # Alemão
│   ├── id.json                      # Indonésio
│   ├── zh.json                      # Chinês
│   └── it.json                      # Italiano
└── components/
    ├── locale-switcher.tsx          # Toggle de idioma
    └── direction-provider.tsx       # RTL support
```

### Exemplo de Arquivo de Tradução (pt.json)

```json
{
  "metadata": {
    "title": "WA Bulk Sender",
    "description": "Crie e gerencie campanhas de WhatsApp em grande escala"
  },
  "navbar": {
    "campaigns": "Campanhas",
    "lists": "Listas",
    "connections": "WhatsApp",
    "profile": "Perfil",
    "logout": "Sair"
  },
  "campaigns": {
    "pageTitle": "Campanhas",
    "pageDescription": "Gerencie suas campanhas de WhatsApp",
    "newCampaign": "Nova Campanha",
    "table": {
      "name": "Nome",
      "status": "Status",
      "recipients": "Destinatários",
      "sentBy": "Enviado por",
      "progress": "Progresso",
      "actions": "Ações"
    },
    "status": {
      "active": "Ativa",
      "paused": "Pausada",
      "draft": "Rascunho",
      "completed": "Concluída"
    },
    "empty": {
      "title": "Nenhuma campanha",
      "description": "Crie sua primeira campanha para começar",
      "action": "Criar Campanha"
    },
    "toast": {
      "created": "Campanha criada com sucesso!",
      "started": "Campanha iniciada com sucesso!",
      "paused": "Campanha pausada com sucesso!",
      "resumed": "Campanha retomada com sucesso!",
      "deleted": "Campanha removida com sucesso!",
      "error": {
        "start": "Não foi possível iniciar a campanha",
        "pause": "Não foi possível pausar a campanha",
        "delete": "Não foi possível remover esta campanha"
      }
    }
  },
  "forms": {
    "campaignName": {
      "label": "Nome da campanha",
      "placeholder": "Ex: Promoção de Janeiro",
      "required": "Nome é obrigatório"
    },
    "whatsappAccount": {
      "label": "Conta do WhatsApp",
      "placeholder": "Escolha um WhatsApp",
      "required": "Escolha uma conta do WhatsApp"
    },
    "recipients": {
      "label": "Destinatários",
      "placeholder": "Selecione uma lista",
      "required": "Selecione uma lista de destinatários"
    },
    "interval": {
      "min": {
        "label": "Tempo mínimo entre envios (segundos)",
        "placeholder": "300"
      },
      "max": {
        "label": "Tempo máximo entre envios (segundos)",
        "placeholder": "600"
      },
      "help": "Quanto tempo entre uma mensagem e outra. Isso ajuda a evitar bloqueios."
    },
    "message": {
      "label": "Mensagem",
      "placeholder": "Escreva sua mensagem...",
      "required": "Digite uma mensagem"
    },
    "submit": "Criar Campanha",
    "cancel": "Cancelar",
    "save": "Salvar"
  },
  "validation": {
    "required": "Campo obrigatório",
    "email": "Email inválido",
    "minLength": "Mínimo de {count} caracteres",
    "intervalError": "O tempo mínimo deve ser menor que o máximo"
  }
}
```

---

## Considerações Técnicas Importantes

### 1. RTL (Right-to-Left) — Árabe

O árabe é escrito da direita para a esquerda. Isso afeta:
- Layout da navbar (invertido)
- Direção do texto
- Posição de ícones (check, arrows)
- Tabelas (colunas espelhadas)
- Formulários (labels à direita)

**Implementação:**
```tsx
// layout.tsx
<html lang={locale} dir={getDirection(locale)}>

// getDirection
const rtlLocales = ['ar', 'he', 'ur', 'fa'];
const getDirection = (locale: string) => rtlLocales.includes(locale) ? 'rtl' : 'ltr';
```

### 2. Formatação de Data/Número

| Locale | Formato Data | Separador Decimal | Moeda |
|--------|-------------|-----------------|-------|
| pt-BR | 24/05/2026 | `,` | R$ |
| en-US | 05/24/2026 | `.` | $ |
| de-DE | 24.05.2026 | `,` | € |
| ar-SA | ٢٤/٠٥/٢٠٢٦ | `٫` | ر.س |

**Uso `next-intl`:**
```tsx
const t = useTranslations('campaigns');
t('createdAt', { date: new Date() }); // "24 de maio de 2026" (pt) / "May 24, 2026" (en)
```

### 3. Pluralização

```json
{
  "contacts": {
    "one": "{count} contato",
    "other": "{count} contatos",
    "zero": "Nenhum contato"
  }
}
```

Russo e árabe têm regras de pluralização complexas (1, 2-4, 5+). O `next-intl` suporta CLDR nativamente.

### 4. Texto Rico (HTML em traduções)

```json
{
  "deleteWarning": "Quer mesmo remover <strong>{name}</strong>? Esta ação não pode ser desfeita."
}
```

```tsx
t.rich('deleteWarning', { name: campaignName, strong: (chunks) => <strong>{chunks}</strong> })
```

---

## SEO Multi-idioma

### Estrutura de URL

```
/wabulksender.com/en/campaigns
/wabulksender.com/pt/campanhas
/wabulksender.com/es/campanas
/wabulksender.com/ar/حملات
```

**Ou subdomínio (recomendado para SEO):**
```
app.wabulksender.com     (default: detecta idioma)
app.wabulksender.com/en  (inglês)
app.wabulksender.com/pt  (português)
app.wabulksender.com/es  (espanhol)
```

### Hreflang

```html
<link rel="alternate" hreflang="pt" href="https://app.wabulksender.com/pt/campanhas" />
<link rel="alternate" hreflang="en" href="https://app.wabulksender.com/en/campaigns" />
<link rel="alternate" hreflang="es" href="https://app.wabulksender.com/es/campanas" />
<link rel="alternate" hreflang="x-default" href="https://app.wabulksender.com/en/campaigns" />
```

### Sitemap Multi-idioma

Gerar sitemap.xml com todas as combinações de rotas × idiomas.

---

## Processo de Extração e Tradução

### Fase 1: Extração (Semana 1)

1. **Identificar todas as strings** no código
   ```bash
   # Script para extrair strings hardcoded
   grep -r "[\"']" src/app --include="*.tsx" | grep -E "(>.*[a-zA-Z].*<|label=|placeholder=|toast\.)" > strings-to-translate.txt
   ```

2. **Organizar em namespaces**:
   - `metadata` — SEO, títulos
   - `navbar` — Navegação
   - `campaigns` — Página de campanhas
   - `contacts` — Página de contatos
   - `connections` — Página de WhatsApp
   - `forms` — Labels, placeholders, validações
   - `errors` — Mensagens de erro
   - `common` — Botões, ações genéricas

3. **Criar arquivo base** (`en.json`)

### Fase 2: Tradução (Semana 2-3)

**Opção A: Tradução Profissional (Recomendado)**
- Plataforma: **Lokalise**, **Crowdin**, ou **Phrase**
- Custo: ~$0.10-0.15/palavra para Tier 1 idiomas
- Para ~500 strings × 8 idiomas = ~$3.000-5.000
- Vantagem: Qualidade, contexto, revisão

**Opção B: IA + Revisão Humana**
- Tradução inicial: GPT-4 / Claude
- Revisão: Nativos por plataforma (Gengo, OneHourTranslation)
- Custo: ~30-40% do preço profissional
- Risco: Terminologia técnica pode sair errada

**Opção C: Comunidade (Open Source)**
- Lança com en + pt
- Comunidade traduz os outros via GitHub / Crowdin
- Funciona se a base de usuários for engajada

### Fase 3: Implementação (Semana 3-4)

1. Instalar `next-intl`
2. Configurar middleware de locale
3. Mover rotas para `[locale]/`
4. Substituir strings hardcoded por `t('key')`
5. Implementar `LocaleSwitcher`
6. Testar cada idioma
7. Validar RTL (árabe)

---

## Custo Estimado

### Desenvolvimento (1 desenvolvedor, 4 semanas)

| Item | Tempo | Custo |
|------|-------|-------|
| Extração de strings | 8h | — |
| Configuração next-intl | 16h | — |
| Migração de componentes | 24h | — |
| Testes QA por idioma | 16h | — |
| **Total dev** | **64h (~2 semanas)** | **~$3.200** |

### Tradução (Tier 1 + Tier 2 = 9 idiomas)

| Método | Custo | Qualidade |
|--------|-------|-----------|
| Profissional (Lokalise) | $4.000-6.000 | ⭐⭐⭐⭐⭐ |
| IA + Revisão | $1.500-2.500 | ⭐⭐⭐⭐ |
| Comunidade | $0 | ⭐⭐⭐ |

### Infraestrutura Adicional

| Item | Custo Mensal | Por que |
|------|-------------|---------|
| CDN (Vercel/Cloudflare) | $20-50 | Serve assets localizados |
| Plataforma i18n (Crowdin) | $0-50/mês | Gestão de traduções |
| **Total infra i18n** | **~$30-100/mês** | |

---

## Roadmap de Implementação

### Mês 1: Foundation
- [ ] Semana 1: Instalar next-intl, extrair strings, criar `en.json`
- [ ] Semana 2: Migrar todas as rotas para `[locale]/`, testar
- [ ] Semana 3: Traduzir para **es + pt** (Tier 1)
- [ ] Semana 4: QA, testes, lançamento beta multi-idioma

### Mês 2-3: Expansão
- [ ] Semana 5-6: Traduzir para **ar + hi + fr + de + id** (Tier 2)
- [ ] Semana 7-8: Implementar RTL, testes com usuários beta
- [ ] Lançar com 8 idiomas

### Mês 4-6: Polimento
- [ ] Monitorar erros de tradução
- [ ] Coletar feedback
- [ ] Traduzir Tier 3 (it, zh, tr, etc.)
- [ ] Otimizar SEO hreflang

---

## Recomendação Final

**NÃO traduza para 8 idiomas de uma vez.**

**Comece com 3:**
1. **Inglês** (fallback global)
2. **Português** (seu core, já está pronto)
3. **Espanhol** (mercado mais próximo e maior)

**Depois de 2 meses, adicione:**
4. **Árabe** (mercado inexplorado, WhatsApp dominante)

**Comprovou que funciona, expande para:**
5-8. Hindi, Francês, Indonésio, Alemão

**Isso reduz risco, custo inicial, e permite validar demanda real.**

---

## Ferramentas Recomendadas

| Categoria | Ferramenta | Por que |
|-----------|-----------|---------|
| Framework | `next-intl` | Melhor para Next.js App Router |
| Gestão | Crowdin (open source gratuito) | Sync com GitHub, colaborativo |
| Tradução IA | DeepL API | Melhor que Google Translate |
| Revisão | Phrase / Lokalise | Profissional, context-aware |
| QA | Tolgee (open source) | Visual in-context editing |
| RTL Teste | BrowserStack | Testa árabe em devices reais |

---

Quer que eu **comece a implementar**? Posso:
1. Instalar `next-intl` e configurar a arquitetura
2. Extrair todas as strings do código atual
3. Criar o `en.json` base
4. Configurar o middleware de locale

Ou prefere ajustar o plano primeiro?
