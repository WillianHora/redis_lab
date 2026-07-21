# Redis Lab

Aplicação web interativa que demonstra como o Redis acelera aplicações e resolve problemas comuns com suas estruturas de dados.

## O que a aplicação demonstra

- **Cache-aside:** diferença visível entre cache miss (~650 ms) e cache hit, com TTL.
- **Sessões:** dados de login em Hash com expiração automática.
- **Rate limiting:** contador atômico com `INCR` e janela de tempo.
- **Ranking:** placar em tempo real usando Sorted Set.
- **Filas e eventos:** publicação de tarefas em um Stream.
- **Invalidação:** endpoint de atualização de produto remove o cache antigo.
- **Produção:** memória limitada, política LRU e AOF configurados no Docker Compose.

## Executar

Pré-requisitos: Docker, Docker Compose, Node.js 20+ e npm.

```bash
docker compose up -d
npm install
npm run dev
```

Acesse [http://localhost:3000](http://localhost:3000).

## Arquitetura

```text
Navegador → API Express → Redis
                         ↓ (cache miss)
                    Banco simulado
```

O banco principal é simulado em memória com 650 ms de latência em `src/database.js`. Essa espera intencional deixa clara, em uma apresentação ao vivo, a diferença entre buscar na fonte e responder pelo cache.

## Chaves criadas

| Caso de uso | Chave | Estrutura |
|---|---|---|
| Cache | `cache:product:{id}` | String (JSON) |
| Sessão | `session:{id}` | Hash |
| Rate limit | `ratelimit:{identity}` | String / contador |
| Ranking | `ranking:players` | Sorted Set |
| Eventos | `stream:jobs` | Stream |

## Configuração

Copie `.env.example` para `.env` se quiser personalizar porta, URL do Redis ou TTL. As variáveis também podem ser fornecidas diretamente no ambiente.
