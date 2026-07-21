import express from 'express';
import { randomUUID } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { connectRedis, redis } from './redis.js';
import { findProduct, listProducts, updateProduct } from './database.js';

const app = express();
const port = Number(process.env.PORT || 3000);
const cacheTtl = Number(process.env.CACHE_TTL_SECONDS || 120);
const __dirname = dirname(fileURLToPath(import.meta.url));

app.use(express.json());
app.use(express.static(join(__dirname, '..', 'public')));

function asyncRoute(handler) {
  return (req, res, next) => Promise.resolve(handler(req, res, next)).catch(next);
}

app.get('/api/status', asyncRoute(async (_req, res) => {
  const started = performance.now();
  const pong = await redis.ping();
  const info = await redis.info('memory');
  const used = Number(info.match(/used_memory:(\d+)/)?.[1] || 0);
  res.json({ connected: pong === 'PONG', latency: Math.round(performance.now() - started), usedMemory: used, ttl: cacheTtl });
}));

app.get('/api/products', (_req, res) => res.json(listProducts()));

app.get('/api/products/:id', asyncRoute(async (req, res) => {
  const started = performance.now();
  const key = `cache:product:${req.params.id}`;
  const cached = await redis.get(key);
  if (cached) {
    return res.json({ product: JSON.parse(cached), source: 'redis', cache: 'hit', duration: Math.round(performance.now() - started), ttl: await redis.ttl(key) });
  }
  const product = await findProduct(req.params.id);
  if (!product) return res.status(404).json({ error: 'Produto não encontrado' });
  await redis.set(key, JSON.stringify(product), { EX: cacheTtl });
  res.json({ product, source: 'database', cache: 'miss', duration: Math.round(performance.now() - started), ttl: cacheTtl });
}));

app.patch('/api/products/:id', asyncRoute(async (req, res) => {
  const product = await updateProduct(req.params.id, req.body);
  if (!product) return res.status(404).json({ error: 'Produto não encontrado' });
  const invalidated = await redis.del(`cache:product:${req.params.id}`);
  res.json({ product, invalidated: invalidated === 1 });
}));

app.post('/api/sessions', asyncRoute(async (req, res) => {
  const id = randomUUID().slice(0, 8);
  const key = `session:${id}`;
  const session = { userId: req.body.userId || 'user-42', name: req.body.name || 'Willian', role: req.body.role || 'admin' };
  await redis.hSet(key, session);
  await redis.expire(key, 120);
  res.status(201).json({ id, session, ttl: 120, redisType: 'Hash' });
}));

app.get('/api/sessions/:id', asyncRoute(async (req, res) => {
  const key = `session:${req.params.id}`;
  const session = await redis.hGetAll(key);
  if (!Object.keys(session).length) return res.status(404).json({ error: 'Sessão expirada ou inexistente' });
  res.json({ session, ttl: await redis.ttl(key) });
}));

app.post('/api/rate-limit', asyncRoute(async (req, res) => {
  const identity = String(req.body.identity || 'demo-user').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 40) || 'demo-user';
  const key = `ratelimit:${identity}`;
  const count = await redis.incr(key);
  if (count === 1) await redis.expire(key, 20);
  const ttl = await redis.ttl(key);
  const limit = 5;
  res.status(count > limit ? 429 : 200).json({ allowed: count <= limit, count, limit, remaining: Math.max(0, limit - count), ttl, redisType: 'String + INCR' });
}));

app.post('/api/ranking/score', asyncRoute(async (req, res) => {
  const player = String(req.body.player || 'Jogador').slice(0, 30);
  const increment = Math.max(1, Math.min(500, Number(req.body.points) || 10));
  const score = await redis.zIncrBy('ranking:players', increment, player);
  res.json({ player, score, redisType: 'Sorted Set' });
}));

app.get('/api/ranking', asyncRoute(async (_req, res) => {
  const entries = await redis.zRangeWithScores('ranking:players', 0, 9, { REV: true });
  res.json(entries.map((entry, index) => ({ position: index + 1, player: entry.value, score: entry.score })));
}));

app.post('/api/jobs', asyncRoute(async (req, res) => {
  const job = { type: req.body.type || 'email', payload: req.body.payload || 'Relatório semanal', createdAt: new Date().toISOString() };
  const id = await redis.xAdd('stream:jobs', '*', job);
  res.status(201).json({ id, job, redisType: 'Stream' });
}));

app.get('/api/jobs', asyncRoute(async (_req, res) => {
  const messages = await redis.xRevRange('stream:jobs', '+', '-', { COUNT: 8 });
  res.json(messages.map((item) => ({ id: item.id, ...item.message })));
}));

app.delete('/api/reset', asyncRoute(async (_req, res) => {
  let cursor = '0';
  let deleted = 0;
  do {
    const result = await redis.scan(cursor, { MATCH: '*', COUNT: 100 });
    cursor = result.cursor;
    if (result.keys.length) deleted += await redis.del(result.keys);
  } while (cursor !== '0');
  res.json({ deleted });
}));

app.use((error, _req, res, _next) => {
  console.error(error);
  res.status(500).json({ error: 'Não foi possível concluir a operação no Redis.' });
});

connectRedis()
  .then(() => app.listen(port, () => console.log(`Redis Lab em http://localhost:${port}`)))
  .catch((error) => {
    console.error(`Não foi possível conectar ao Redis em ${process.env.REDIS_URL || 'redis://localhost:6379'}: ${error.message}`);
    process.exit(1);
  });
