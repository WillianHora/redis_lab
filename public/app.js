const $ = (selector) => document.querySelector(selector);
const $$ = (selector) => document.querySelectorAll(selector);
const money = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });
let sessionTimer;

async function api(path, options = {}) {
  const response = await fetch(path, { headers: { 'Content-Type': 'application/json' }, ...options });
  const data = await response.json();
  if (!response.ok && response.status !== 429) throw new Error(data.error || 'Falha na operação');
  return { data, status: response.status };
}

function toast(message) {
  const element = $('#toast');
  element.textContent = message;
  element.classList.add('show');
  setTimeout(() => element.classList.remove('show'), 2400);
}

function loading(button, active) {
  button.disabled = active;
  if (!button.dataset.label) button.dataset.label = button.innerHTML;
  button.innerHTML = active ? 'Executando…' : button.dataset.label;
}

async function checkStatus() {
  try {
    const { data } = await api('/api/status');
    $('#statusDot').classList.add('online');
    $('#statusText').textContent = `Redis online · ${data.latency}ms`;
  } catch { $('#statusText').textContent = 'Redis offline'; }
}

$$('.tab').forEach((tab) => tab.addEventListener('click', () => {
  $$('.tab').forEach((item) => item.classList.remove('active'));
  $$('.panel').forEach((item) => item.classList.remove('active'));
  tab.classList.add('active');
  $(`#panel-${tab.dataset.tab}`).classList.add('active');
  if (tab.dataset.tab === 'ranking') loadRanking();
  if (tab.dataset.tab === 'queue') loadJobs();
}));

$('#productSelect').addEventListener('change', (event) => { $('#cacheCommand').textContent = `GET cache:product:${event.target.value}`; });
$('#fetchProduct').addEventListener('click', async () => {
  const button = $('#fetchProduct'); loading(button, true);
  try {
    const { data } = await api(`/api/products/${$('#productSelect').value}`);
    const result = $('#cacheResult'); result.className = 'result';
    result.innerHTML = `<div class="product-result"><span class="emoji">${data.product.emoji}</span><div><h4>${data.product.name}</h4><p>${data.product.category} · ${money.format(data.product.price)} · ${data.product.stock} em estoque</p></div><div class="result-meta"><span class="badge ${data.cache}">CACHE ${data.cache.toUpperCase()}</span><strong class="duration">${data.duration}ms</strong><small>TTL ${data.ttl}s</small></div></div><div class="ttl-line"><i></i></div>`;
    toast(data.cache === 'hit' ? 'Cache hit: resposta veio do Redis' : 'Cache miss: dado salvo no Redis');
  } catch (error) { toast(error.message); } finally { loading(button, false); }
});

$('#createSession').addEventListener('click', async () => {
  const button = $('#createSession'); loading(button, true); clearInterval(sessionTimer);
  try {
    const { data } = await api('/api/sessions', { method: 'POST', body: JSON.stringify({ name: $('#sessionName').value }) });
    let ttl = data.ttl; const result = $('#sessionResult'); result.className = 'result';
    const render = () => { result.innerHTML = `<div class="session-box"><div class="avatar">${data.session.name.charAt(0).toUpperCase()}</div><div><h4>${data.session.name}</h4><p>session:${data.id} · ${data.session.role}</p></div><div class="countdown"><b>${ttl}s</b><small>TTL restante</small></div></div>`; };
    render(); sessionTimer = setInterval(() => { ttl -= 1; render(); if (ttl <= 0) clearInterval(sessionTimer); }, 1000);
    toast('Hash criado com expiração automática');
  } catch (error) { toast(error.message); } finally { loading(button, false); }
});

$('#sendRequest').addEventListener('click', async () => {
  const button = $('#sendRequest'); loading(button, true);
  try {
    const { data, status } = await api('/api/rate-limit', { method: 'POST', body: JSON.stringify({ identity: $('#rateIdentity').value }) });
    $('#rateCount').textContent = data.count;
    $('.gauge').style.setProperty('--progress', `${Math.min(100, data.count / data.limit * 100)}%`);
    $('#rateStatus').textContent = data.allowed ? 'Requisição permitida' : 'Limite excedido — HTTP 429';
    $('#rateDetails').textContent = `${data.remaining} restantes · contador expira em ${data.ttl}s`;
    if (status === 429) toast('Bloqueada: muitas requisições');
  } catch (error) { toast(error.message); } finally { loading(button, false); }
});

async function loadRanking() {
  try {
    const { data } = await api('/api/ranking');
    $('#rankingResult').innerHTML = data.length ? data.map((item) => `<div class="rank-row"><span class="rank-pos">#${item.position}</span><b>${item.player}</b><strong>${item.score} pts</strong></div>`).join('') : '<p class="placeholder">Adicione o primeiro jogador</p>';
  } catch (error) { toast(error.message); }
}
$('#addScore').addEventListener('click', async () => {
  const button = $('#addScore'); loading(button, true);
  try { await api('/api/ranking/score', { method: 'POST', body: JSON.stringify({ player: $('#playerName').value, points: Number($('#playerPoints').value) }) }); await loadRanking(); toast('Pontuação atualizada atomicamente'); }
  catch (error) { toast(error.message); } finally { loading(button, false); }
});

async function loadJobs() {
  try {
    const { data } = await api('/api/jobs');
    const labels = { email: 'Enviar e-mail', report: 'Gerar relatório', notification: 'Disparar notificação' };
    $('#jobsResult').innerHTML = data.length ? data.map((job) => `<div class="job-row"><i>${job.type === 'email' ? '✉' : job.type === 'report' ? '▤' : '●'}</i><b>${labels[job.type] || job.type}</b><small>${job.id}</small></div>`).join('') : '<p class="placeholder">Nenhum evento publicado</p>';
  } catch (error) { toast(error.message); }
}
$('#addJob').addEventListener('click', async () => {
  const button = $('#addJob'); loading(button, true);
  try { await api('/api/jobs', { method: 'POST', body: JSON.stringify({ type: $('#jobType').value, payload: 'Criado pelo Redis Lab' }) }); await loadJobs(); toast('Evento adicionado ao Stream'); }
  catch (error) { toast(error.message); } finally { loading(button, false); }
});

$('#resetDemo').addEventListener('click', async () => {
  try { const { data } = await api('/api/reset', { method: 'DELETE' }); clearInterval(sessionTimer); await loadRanking(); await loadJobs(); $('#cacheResult').className = 'result empty'; $('#cacheResult').innerHTML = '<span>⌁</span><p>O resultado aparecerá aqui</p>'; $('#rateCount').textContent = '0'; $('.gauge').style.setProperty('--progress', '0%'); $('#rateStatus').textContent = 'Pronto para testar'; $('#rateDetails').textContent = 'Clique para simular uma chamada à API.'; toast(`${data.deleted} chaves removidas`); } catch (error) { toast(error.message); }
});

checkStatus();
