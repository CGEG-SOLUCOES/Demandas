
// ── Progresso automático por status ──────────────────────
function autoProgressoPorStatus(status) {
  const pctEl = document.getElementById('fm-pct');
  const pctDisplay = document.getElementById('fm-pct-display');
  const mapa = {
    'Não Iniciada':          0,
    'Em Revisão':            25,
    'Em Andamento':          50,
    'Parcialmente Concluída': 75,
    'Concluída':             100
  };
  if (mapa[status] !== undefined) {
    if (pctEl) pctEl.value = mapa[status];
    if (pctDisplay) pctDisplay.textContent = mapa[status] + '%';
  }
}


// ── Popular select de Tipo com valores do banco ────────────
function popularTipos() {
  const tiposFixos = ['Projeto', 'Relatório', 'Análise', 'Desenvolvimento', 'Reunião', 'Suporte', 'Planejamento'];
  
  // Pega tipos únicos do banco que não estão na lista fixa
  const tiposCustom = [...new Set(
    allDemandas
      .map(d => d.tipo)
      .filter(t => t && !tiposFixos.includes(t))
  )].sort();

  const select = document.getElementById('fm-tipo');
  if (!select) return;

  // Salva valor atual antes de repopular
  const valorAtual = select.value;

  // Reconstrói as opções
  select.innerHTML = `
    <option value="">Selecione…</option>
    ${tiposFixos.map(t => `<option value="${t}">${t}</option>`).join('')}
    ${tiposCustom.map(t => `<option value="${t}">${t}</option>`).join('')}
    <option value="Outros">Outros…</option>
  `;

  // Restaura valor se possível
  if (valorAtual) select.value = valorAtual;
}


// ── Tipo "Outros" ──────────────────────────────────────────
function toggleTipoOutros(val) {
  const outrosInput = document.getElementById('fm-tipo-outros');
  if (!outrosInput) return;
  if (val === 'Outros') {
    outrosInput.style.display = 'block';
    outrosInput.focus();
  } else {
    outrosInput.style.display = 'none';
    outrosInput.value = '';
  }
}


// Remove acentos para comparação
function normalizar(str) {
  return (str || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
}

// ── EmailJS — Notificações por e-mail ─────────────────────
const EMAILJS_SERVICE_ID  = 'service_s90pafg';
const EMAILJS_TEMPLATE_ID = 'template_orev5qf';
const EMAILJS_PUBLIC_KEY  = 'Q51XuWiEPnyj0dG_4';

// ============================================================
//  app.js — lógica principal do CGEG Controle de Demandas
// ============================================================

// ── Estado global ──────────────────────────────────────────
let currentUser   = null;
let allDemandas   = [];
let editingId     = null;
let chartStatus   = null;
let chartArea     = null;

// ── Lista de e-mails autorizados ───────────────────────────
const EMAILS_AUTORIZADOS = [
  'crromero@sp.gov.br',
  'bcmartins@sp.gov.br',
  'darruda@sp.gov.br',
  'gdcampos@sp.gov.br',
  'tboliveira@sp.gov.br',
  'tpfranca@sp.gov.br',
  'mdtalves@sp.gov.br',
  'jvmartins@sp.gov.br',
  'rpugliese@sp.gov.br',
  'matheus@sp.gov.br',
  'lizandraapo@sp.gov.br'
];

// ── Dados completos da equipe ──────────────────────────────
const EQUIPE = [
  { nome: 'Cássia Regina Donato Romero',    email: 'crromero@sp.gov.br',  primeiro: 'Cassia'    },
  { nome: 'Joao Victor de Jesus Martins Silva', email: 'jvmartins@sp.gov.br', primeiro: 'Joao Victor' },
  { nome: 'Thais Barbosa de Oliveira',       email: 'tboliveira@sp.gov.br', primeiro: 'Thais'    },
  { nome: 'Maria Deusliene Teixeira Alves',  email: 'mdtalves@sp.gov.br',  primeiro: 'Maria'     },
  { nome: 'Tatiane de Paula França',         email: 'tpfranca@sp.gov.br',  primeiro: 'Tatiane'   },
  { nome: 'Diego Nascimento de Arruda',      email: 'darruda@sp.gov.br',   primeiro: 'Diego'     },
  { nome: 'Bernardo Campos Martins',         email: 'bcmartins@sp.gov.br', primeiro: 'Bernardo'  },
  { nome: 'Giovanna Doretto de Campos',      email: 'gdcampos@sp.gov.br',  primeiro: 'Giovanna'  },
  { nome: 'R. Pugliese',                     email: 'rpugliese@sp.gov.br', primeiro: 'R. Pugliese' },
  { nome: 'Matheus',                         email: 'matheus@sp.gov.br',     primeiro: 'Matheus'   },
  { nome: 'Lizandra Aguiar',                 email: 'lizandraapo@sp.gov.br', primeiro: 'Lizandra'  },
];

// ── Utilitários ────────────────────────────────────────────
function fmt(date) {
  if (!date) return '—';
  if (date.toDate) date = date.toDate();
  return new Intl.DateTimeFormat('pt-BR').format(new Date(date));
}

function diasEmAberto(criadoEm) {
  if (!criadoEm) return '—';
  const inicio = criadoEm.toDate ? criadoEm.toDate() : new Date(criadoEm);
  const diff = Math.floor((new Date() - inicio) / (1000 * 60 * 60 * 24));
  return diff + ' dia' + (diff !== 1 ? 's' : '');
}

function diasParaVencer(prazo, status) {
  if (!prazo || status === 'Concluída') return '—';
  const p = prazo.toDate ? prazo.toDate() : new Date(prazo);
  const diff = Math.floor((p - new Date()) / (1000 * 60 * 60 * 24));
  if (diff < 0) return `<span style="color:var(--red)">${Math.abs(diff)}d atrasado</span>`;
  if (diff === 0) return `<span style="color:var(--amber)">Vence hoje</span>`;
  if (diff <= 3) return `<span style="color:var(--amber)">${diff} dia${diff !== 1 ? 's' : ''}</span>`;
  return `${diff} dias`;
}

function toast(msg, type = 'success') {
  const el = document.createElement('div');
  el.className = `toast ${type}`;
  el.innerHTML = `<span>${type === 'success' ? '✓' : '✕'}</span> ${msg}`;
  document.getElementById('toast-container').appendChild(el);
  setTimeout(() => el.remove(), 3500);
}

function badgeSituacao(prazo, status) {
  if (status === 'Concluída') return '<span class="badge badge-concluida">✓ Concluída</span>';
  if (!prazo) return status === 'Não Iniciada' ? '<span class="badge badge-naoiniciada">⚪ A iniciar</span>' : '<span class="badge badge-naoiniciada">—</span>';
  const p = prazo.toDate ? prazo.toDate() : new Date(prazo);
  const diff = Math.floor((p - new Date()) / (1000 * 60 * 60 * 24));
  if (diff < 0) return '<span class="badge badge-urgente">🔴 Atrasada</span>';
  if (diff <= 3) return '<span class="badge badge-media">🟡 Urgente</span>';
  if (status === 'Não Iniciada') return '<span class="badge badge-naoiniciada">⚪ A iniciar</span>';
  return '<span class="badge badge-andamento">🔵 Em dia</span>';
}

function badgePrioridade(p) {
  const map = { Urgente: 'urgente', Alta: 'alta', 'Média': 'media', Baixa: 'baixa' };
  return `<span class="badge badge-${map[p] || 'baixa'}">${p || '—'}</span>`;
}

function badgeStatus(s) {
  const map = {
    'Concluída':             'concluida',
    'Parcialmente Concluída':'parcial',
    'Em Andamento':          'andamento',
    'Em Revisão':            'revisao',
    'Pausada':               'pausada',
    'Não Iniciada':          'naoiniciada'
  };
  return `<span class="badge badge-${map[s] || 'pausada'}">${s || '—'}</span>`;
}

function progressBar(pct) {
  const v = Math.round((pct || 0) * 100);
  const color = v >= 100 ? 'var(--green)' : v >= 50 ? 'var(--accent)' : 'var(--amber)';
  return `
    <div class="progress-wrap">
      <div class="progress-bar">
        <div class="progress-fill" style="width:${v}%;background:${color}"></div>
      </div>
      <span class="progress-pct">${v}%</span>
    </div>`;
}

function dotColor(status) {
  const map = {
    'Concluída': 'var(--green)',
    'Em Andamento': 'var(--accent)',
    'Em Revisão': 'var(--purple)',
    'Pausada': 'var(--text3)'
  };
  return map[status] || 'var(--text3)';
}

function estrelas(n) {
  if (!n) return '—';
  return '★'.repeat(n) + '☆'.repeat(5 - n);
}

// ── Navegação ──────────────────────────────────────────────
function navigate(pageId) {
  document.querySelectorAll('.page').forEach(p => p.classList.remove('active'));
  document.querySelectorAll('.nav-item').forEach(n => n.classList.remove('active'));
  document.getElementById('page-' + pageId)?.classList.add('active');
  document.querySelector(`[data-page="${pageId}"]`)?.classList.add('active');
  if (pageId === 'dashboard') renderDashboard();
  if (pageId === 'demandas') {
    const fb = document.getElementById('f-busca'); if(fb) fb.value = '';
    const fa = document.getElementById('f-area'); if(fa) fa.selectedIndex = 0;
    const fs = document.getElementById('f-status'); if(fs) fs.selectedIndex = 0;
    const fp = document.getElementById('f-prioridade'); if(fp) fp.selectedIndex = 0;
    const fr = document.getElementById('f-responsavel'); if(fr) fr.selectedIndex = 0;
    const fsi = document.getElementById('f-situacao'); if(fsi) fsi.selectedIndex = 0;
    renderTabela({busca:'',area:'',status:'',prioridade:'',situacao:''});
  }
  if (pageId === 'minhas')    renderMinhas();
  if (pageId === 'equipe')    renderEquipe();
  if (pageId === 'relatorios') renderRelatorios();
  if (pageId === 'projetos')   {} // formulário estático, não precisa render
  if (pageId === 'projetos-hub') {} // cards estáticos
  if (pageId === 'calendario') renderCalendario();
  if (pageId === 'reuniao')    montarPreview();
  if (pageId === 'apoio')      renderApoio();
  if (pageId === 'ferias')     ferOnPageShow();
  if (pageId === 'presenca')   presOnPageShow();
}

// ── Equipe ─────────────────────────────────────────────────
function renderEquipe() {
  // Resumo por status
  const statusList = ['Em Andamento','Em Revisão','Concluída','Pausada','Cancelada'];
  const statusColors = {
    'Em Andamento': 'var(--accent)',
    'Em Revisão':   'var(--purple)',
    'Concluída':    'var(--green)',
    'Pausada':      'var(--text3)',
    'Cancelada':    'var(--red)'
  };
  const total = allDemandas.length;
  const statusResumo = document.getElementById('eq-status-resumo');
  statusResumo.innerHTML = statusList.map(s => {
    const qtd = allDemandas.filter(d => d.status === s).length;
    const pct = total ? Math.round(qtd / total * 100) : 0;
    return `
      <div style="display:flex;align-items:center;gap:10px;padding:8px 0;border-bottom:1px solid var(--border)">
        <div style="width:10px;height:10px;border-radius:50%;background:${statusColors[s]};flex-shrink:0"></div>
        <span style="flex:1;font-size:13px">${s}</span>
        <span style="font-size:13px;font-weight:500;min-width:24px;text-align:right">${qtd}</span>
        <span style="font-size:12px;color:var(--text3);min-width:36px;text-align:right">${pct}%</span>
      </div>`;
  }).join('') + `
    <div style="display:flex;align-items:center;gap:10px;padding:10px 0">
      <span style="flex:1;font-size:13px;font-weight:500">Total</span>
      <span style="font-size:15px;font-weight:600">${total}</span>
    </div>`;

  // Resumo por área
  const areas = {};
  allDemandas.forEach(d => { const a = d.area || 'Sem área'; areas[a] = (areas[a]||0)+1; });
  const areaResumo = document.getElementById('eq-area-resumo');
  areaResumo.innerHTML = Object.entries(areas).map(([area, qtd]) => {
    const pct = total ? Math.round(qtd / total * 100) : 0;
    return `
      <div style="display:flex;align-items:center;gap:10px;padding:8px 0;border-bottom:1px solid var(--border)">
        <span style="flex:1;font-size:13px">${area}</span>
        <div style="width:80px;height:4px;background:var(--bg4);border-radius:99px;overflow:hidden">
          <div style="width:${pct}%;height:100%;background:var(--accent);border-radius:99px"></div>
        </div>
        <span style="font-size:13px;font-weight:500;min-width:24px;text-align:right">${qtd}</span>
      </div>`;
  }).join('');

  // Tabela por funcionário
  const tbody = document.getElementById('eq-tabela-body');
  tbody.innerHTML = EQUIPE.map(p => {
    const demandas   = allDemandas.filter(d => (d.responsavel||'').toLowerCase().includes(p.primeiro.toLowerCase()));
    const concluidas = demandas.filter(d => d.status === 'Concluída').length;
    const andamento  = demandas.filter(d => d.status === 'Em Andamento').length;
    const revisao    = demandas.filter(d => d.status === 'Em Revisão').length;
    const pausadas   = demandas.filter(d => d.status === 'Pausada').length;
    const pctConc    = demandas.length ? Math.round(concluidas / demandas.length * 100) : 0;
    const avals      = demandas.filter(d => d.avaliacao > 0).map(d => d.avaliacao);
    const mediaAval  = avals.length ? (avals.reduce((a,b)=>a+b,0)/avals.length).toFixed(1) : '—';
    return `
      <tr>
        <td style="font-weight:500">${p.nome}</td>
        <td style="color:var(--accent);font-size:12px">${p.email}</td>
        <td style="text-align:center;font-family:'DM Mono',monospace">${demandas.length}</td>
        <td style="text-align:center;color:var(--green);font-family:'DM Mono',monospace">${concluidas}</td>
        <td style="text-align:center;color:var(--accent);font-family:'DM Mono',monospace">${andamento}</td>
        <td style="text-align:center;color:var(--purple);font-family:'DM Mono',monospace">${revisao}</td>
        <td style="text-align:center;color:var(--text3);font-family:'DM Mono',monospace">${pausadas}</td>
        <td style="text-align:center">
          <div class="progress-wrap">
            <div class="progress-bar"><div class="progress-fill" style="width:${pctConc}%"></div></div>
            <span class="progress-pct">${pctConc}%</span>
          </div>
        </td>
        <td style="text-align:center;color:var(--amber)">${mediaAval === '—' ? '—' : '★ ' + mediaAval}</td>
      </tr>`;
  }).join('');

  // Tabela demandas por responsável detalhado
  const respBody = document.getElementById('eq-resp-body');
  respBody.innerHTML = EQUIPE.map(p => {
    const demandas   = allDemandas.filter(d => (d.responsavel||'').toLowerCase().includes(p.primeiro.toLowerCase()));
    const andamento  = demandas.filter(d => d.status === 'Em Andamento').length;
    const revisao    = demandas.filter(d => d.status === 'Em Revisão').length;
    const concluidas = demandas.filter(d => d.status === 'Concluída').length;
    const pausadas   = demandas.filter(d => d.status === 'Pausada').length;
    const pctConc    = demandas.length ? Math.round(concluidas / demandas.length * 100) : 0;
    return `
      <tr>
        <td style="font-weight:500">${p.primeiro}</td>
        <td style="text-align:center;font-family:'DM Mono',monospace">${demandas.length}</td>
        <td style="text-align:center;color:var(--accent);font-family:'DM Mono',monospace">${andamento}</td>
        <td style="text-align:center;color:var(--purple);font-family:'DM Mono',monospace">${revisao}</td>
        <td style="text-align:center;color:var(--green);font-family:'DM Mono',monospace">${concluidas}</td>
        <td style="text-align:center;color:var(--text3);font-family:'DM Mono',monospace">${pausadas}</td>
        <td style="text-align:center">
          <div class="progress-wrap">
            <div class="progress-bar"><div class="progress-fill" style="width:${pctConc}%"></div></div>
            <span class="progress-pct">${pctConc}%</span>
          </div>
        </td>
      </tr>`;
  }).join('');
}

// ── Autenticação ───────────────────────────────────────────
function initAuth() {
  auth.onAuthStateChanged(user => {
    if (user) {
      if (!EMAILS_AUTORIZADOS.includes(user.email.toLowerCase())) {
        auth.signOut();
        mostrarErroLogin('Acesso não autorizado. Entre em contato com o administrador.');
        return;
      }
      currentUser = user;
      document.getElementById('login-page').style.display = 'none';
      document.getElementById('app-page').style.display   = 'grid';
      document.getElementById('user-name').textContent    = user.email;
      document.getElementById('user-photo').src = 'https://ui-avatars.com/api/?name=' + encodeURIComponent(user.email.split('@')[0]) + '&background=5b8fff&color=fff&size=60';
      loadDemandas();
    } else {
      document.getElementById('login-page').style.display = 'flex';
      document.getElementById('app-page').style.display   = 'none';
    }
  });
}

function mostrarErroLogin(msg) {
  const erro = document.getElementById('login-erro');
  if (erro) { erro.style.display = 'block'; erro.textContent = msg; }
}

function loginEmail() {
  const email = document.getElementById('login-email').value.trim();
  const senha = document.getElementById('login-senha').value;
  const erro  = document.getElementById('login-erro');
  const btn   = document.getElementById('btn-login');

  if (!email || !senha) {
    erro.style.display = 'block';
    erro.textContent = 'Preencha o e-mail e a senha.';
    return;
  }

  btn.disabled = true;
  btn.textContent = 'Entrando…';
  erro.style.display = 'none';

  auth.signInWithEmailAndPassword(email, senha)
    .catch(err => {
      erro.style.display = 'block';
      erro.textContent = 'E-mail ou senha incorretos. Tente novamente.';
      btn.disabled = false;
      btn.textContent = 'Entrar';
    });
}

function logout() {
  auth.signOut();
}

// ── Firestore: carregar em tempo real ─────────────────────
function loadDemandas() {
  db.collection('demandas')
    .limit(500)
    .onSnapshot(snap => {
      allDemandas = snap.docs.map(doc => ({ id: doc.id, ...doc.data() }))
        .sort((a,b) => { const at = a.criadoEm?.toDate?.() || new Date(0); const bt = b.criadoEm?.toDate?.() || new Date(0); return bt - at; });
      const activePage = document.querySelector('.page.active')?.id?.replace('page-', '');
      if (activePage === 'dashboard') renderDashboard();
      if (activePage === 'demandas')  renderTabela();
      if (activePage === 'minhas')    renderMinhas();
      if (activePage === 'calendario') renderCalendario();
      if (activePage === 'equipe')    renderEquipe();
      if (activePage === 'relatorios') renderRelatorios();
      if (activePage === 'reuniao')   montarPreview();
    }, err => {
      toast('Erro ao carregar dados: ' + err.message, 'error');
    });
}

// ── Dashboard ──────────────────────────────────────────────
function renderDashboard() {
  const total      = allDemandas.length;
  const concluidas = allDemandas.filter(d => d.status === 'Concluída').length;
  const andamento  = allDemandas.filter(d => d.status === 'Em Andamento').length;
  const atrasadas  = allDemandas.filter(d => {
    if (!d.prazo || d.status === 'Concluída') return false;
    const p = d.prazo.toDate ? d.prazo.toDate() : new Date(d.prazo);
    return p < new Date();
  }).length;

  document.getElementById('m-total').textContent      = total;
  document.getElementById('m-concluidas').textContent = concluidas;
  document.getElementById('m-andamento').textContent  = andamento;
  document.getElementById('m-atrasadas').textContent  = atrasadas;

  renderCharts();
  renderRecentes();
}

function renderCharts() {
  if (!window.Chart) return;

  const statusCounts = { 'Concluída': 0, 'Em Andamento': 0, 'Em Revisão': 0, 'Pausada': 0 };
  allDemandas.forEach(d => { if (statusCounts[d.status] !== undefined) statusCounts[d.status]++; });

  const ctxStatus = document.getElementById('chart-status').getContext('2d');
  if (chartStatus) chartStatus.destroy();
  chartStatus = new Chart(ctxStatus, {
    type: 'doughnut',
    data: {
      labels: Object.keys(statusCounts),
      datasets: [{
        data: Object.values(statusCounts),
        backgroundColor: ['#3ecf8e','#5b8fff','#a78bfa','#555b6e'],
        borderWidth: 0, hoverOffset: 6
      }]
    },
    options: {
      responsive: true, maintainAspectRatio: false,
      plugins: { legend: { position: 'right', labels: { color: '#8b90a0', font: { size: 12, family: 'DM Sans' }, boxWidth: 12, padding: 12 } } },
      cutout: '70%'
    }
  });

  const areaCounts = {};
  allDemandas.forEach(d => { areaCounts[d.area || 'Sem área'] = (areaCounts[d.area || 'Sem área'] || 0) + 1; });

  const ctxArea = document.getElementById('chart-area').getContext('2d');
  if (chartArea) chartArea.destroy();
  chartArea = new Chart(ctxArea, {
    type: 'bar',
    data: {
      labels: Object.keys(areaCounts),
      datasets: [{ data: Object.values(areaCounts), backgroundColor: 'rgba(91,143,255,0.25)', borderColor: '#5b8fff', borderWidth: 1.5, borderRadius: 6 }]
    },
    options: {
      responsive: true, maintainAspectRatio: false,
      plugins: { legend: { display: false } },
      scales: {
        x: { ticks: { color: '#8b90a0', font: { size: 12 } }, grid: { color: 'rgba(255,255,255,0.04)' } },
        y: { ticks: { color: '#8b90a0', font: { size: 12 }, stepSize: 1 }, grid: { color: 'rgba(255,255,255,0.04)' } }
      }
    }
  });
}

function renderRecentes() {
  const lista = [...allDemandas]
    .filter(d => d.status !== 'Concluída')
    .sort((a, b) => {
      const ap = a.prazo?.toDate ? a.prazo.toDate() : new Date(a.prazo || 0);
      const bp = b.prazo?.toDate ? b.prazo.toDate() : new Date(b.prazo || 0);
      return ap - bp;
    })
    .slice(0, 6);

  const el = document.getElementById('lista-recentes');
  if (!lista.length) { el.innerHTML = '<div class="empty-state"><p>Nenhuma demanda em aberto</p></div>'; return; }

  el.innerHTML = lista.map(d => `
    <div class="recente-item" onclick="abrirDetalhe('${d.id}')">
      <div class="recente-dot" style="background:${dotColor(d.status)}"></div>
      <div class="recente-info">
        <div class="recente-titulo">${d.titulo || '—'}</div>
        <div class="recente-meta">${d.responsavel || '—'} · Prazo: ${fmt(d.prazo)} · ${diasParaVencer(d.prazo, d.status)}</div>
      </div>
      ${badgePrioridade(d.prioridade)}
    </div>
  `).join('');
}

// ── Lista de demandas ──────────────────────────────────────
function renderTabela(filtros) {
  filtros = filtros || getFiltros();
  let lista = [...allDemandas];

  if (filtros.busca) {
    const b = filtros.busca.toLowerCase();
    lista = lista.filter(d =>
      (d.titulo || '').toLowerCase().includes(b) ||
      (d.atividade || '').toLowerCase().includes(b) ||
      (d.responsavel || '').toLowerCase().includes(b)
    );
  }
  if (filtros.area)         lista = lista.filter(d => d.area === filtros.area);
  if (filtros.responsavel)  lista = lista.filter(d => normalizar(d.responsavel).includes(normalizar(filtros.responsavel)));
  if (filtros.status)       lista = lista.filter(d => d.status === filtros.status);
  if (filtros.prioridade)   lista = lista.filter(d => d.prioridade === filtros.prioridade);
  if (filtros.situacao)     lista = lista.filter(d => calcSituacao(d.prazo, d.status) === filtros.situacao);

  // Ordenação
  const ordenar = document.getElementById('f-ordenar')?.value || '';
  if (ordenar === 'prazo') {
    lista.sort((a,b) => {
      const ap = a.prazo?.toDate ? a.prazo.toDate() : new Date(a.prazo || '9999');
      const bp = b.prazo?.toDate ? b.prazo.toDate() : new Date(b.prazo || '9999');
      return ap - bp;
    });
  } else if (ordenar === 'prazo-desc') {
    lista.sort((a,b) => {
      const ap = a.prazo?.toDate ? a.prazo.toDate() : new Date(a.prazo || '0');
      const bp = b.prazo?.toDate ? b.prazo.toDate() : new Date(b.prazo || '0');
      return bp - ap;
    });
  } else if (ordenar === 'prioridade') {
    const ord = { 'Urgente':0, 'Alta':1, 'Média':2, 'Baixa':3 };
    lista.sort((a,b) => (ord[a.prioridade]??4) - (ord[b.prioridade]??4));
  } else if (ordenar === 'abertura') {
    lista.sort((a,b) => {
      const at = a.criadoEm?.toDate ? a.criadoEm.toDate() : new Date(a.criadoEm || '0');
      const bt = b.criadoEm?.toDate ? b.criadoEm.toDate() : new Date(b.criadoEm || '0');
      return bt - at;
    });
  } else if (ordenar === 'titulo') {
    lista.sort((a,b) => (a.titulo||'').localeCompare(b.titulo||'', 'pt-BR'));
  }

  const tbody = document.getElementById('tabela-body');
  document.getElementById('tabela-count').textContent = lista.length + ' demanda' + (lista.length !== 1 ? 's' : '');

  if (!lista.length) {
    tbody.innerHTML = `<tr><td colspan="8"><div class="empty-state">
      <svg width="40" height="40" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1"><circle cx="11" cy="11" r="8"/><path d="m21 21-4.35-4.35"/></svg>
      <p>Nenhuma demanda encontrada</p></div></td></tr>`;
    return;
  }

  tbody.innerHTML = lista.map(d => `
    <tr onclick="abrirDetalhe('${d.id}')">
      <td>
        <div class="demanda-titulo">${d.titulo || '—'}</div>
        <div class="demanda-atividade">${d.atividade || ''}</div>
      </td>
      <td><span class="badge badge-${(d.area || '').toLowerCase().replace(/[^a-z]/g,'')} ">${d.area || '—'}</span></td>
      <td>${badgePrioridade(d.prioridade)}</td>
      <td>${badgeStatus(d.status)}</td>
      <td style="color:var(--text2);font-size:13px">${d.responsavel || '—'}</td>
      <td style="color:var(--text2);font-size:13px">${fmt(d.inicioEfetivo || d.criadoEm)}</td>
      <td style="color:var(--text2);font-size:13px">${fmt(d.prazo)}</td>
      <td style="font-size:12px">${diasParaVencer(d.prazo, d.status)}</td>
      <td style="font-size:12px">${badgeSituacao(d.prazo, d.status)}</td>
    </tr>
  `).join('');
}

function getFiltros() {
  return {
    busca:        document.getElementById('f-busca')?.value || '',
    area:         document.getElementById('f-area')?.value || '',
    status:       document.getElementById('f-status')?.value || '',
    prioridade:   document.getElementById('f-prioridade')?.value || '',
    responsavel:  document.getElementById('f-responsavel')?.value || '',
    situacao:     document.getElementById('f-situacao')?.value || ''
  };
}

function calcSituacao(prazo, status) {
  if (status === 'Concluída') return 'concluida';
  if (!prazo) return 'a-iniciar';
  const p = prazo.toDate ? prazo.toDate() : new Date(prazo);
  const diff = Math.floor((p - new Date()) / (1000 * 60 * 60 * 24));
  if (diff < 0) return 'atrasada';
  if (diff <= 3) return 'urgente';
  if (status === 'Não Iniciada') return 'a-iniciar';
  return 'em-dia';
}

// ── Minhas demandas ────────────────────────────────────────
function renderMinhas() {
  const email = (currentUser?.email || '').toLowerCase();
  const pessoa = EQUIPE.find(p => p.email.toLowerCase() === email);
  const minhas = allDemandas.filter(d =>
    pessoa && normalizar(d.responsavel).includes(normalizar(pessoa.primeiro))
  );

  const el = document.getElementById('minhas-lista');
  if (!minhas.length) {
    el.innerHTML = '<div class="empty-state"><p>Nenhuma demanda aberta para você</p></div>';
    return;
  }

  // Ordenação
  const ordenarMinhas = document.getElementById('minhas-ordenar')?.value || '';
  if (ordenarMinhas === 'prazo') {
    minhas.sort((a,b) => {
      const ap = a.prazo?.toDate ? a.prazo.toDate() : new Date(a.prazo || '9999');
      const bp = b.prazo?.toDate ? b.prazo.toDate() : new Date(b.prazo || '9999');
      return ap - bp;
    });
  } else if (ordenarMinhas === 'prazo-desc') {
    minhas.sort((a,b) => {
      const ap = a.prazo?.toDate ? a.prazo.toDate() : new Date(a.prazo || '0');
      const bp = b.prazo?.toDate ? b.prazo.toDate() : new Date(b.prazo || '0');
      return bp - ap;
    });
  } else if (ordenarMinhas === 'prioridade') {
    const ord = { 'Urgente':0, 'Alta':1, 'Média':2, 'Baixa':3 };
    minhas.sort((a,b) => (ord[a.prioridade]??4) - (ord[b.prioridade]??4));
  }

  el.innerHTML = `<div class="table-wrap"><table class="demandas-table">
    <thead><tr>
      <th>Demanda</th><th>Prioridade</th><th>Status</th><th>Prazo</th><th>Dias p/ Vencer</th><th>Situação</th><th>Progresso</th>
    </tr></thead>
    <tbody>
    ${minhas.map(d => `
      <tr onclick="abrirDetalhe('${d.id}')">
        <td>
          <div class="demanda-titulo">${d.titulo || '—'}</div>
          <div class="demanda-atividade">${d.atividade || ''}</div>
        </td>
        <td>${badgePrioridade(d.prioridade)}</td>
        <td>${badgeStatus(d.status)}</td>
        <td style="color:var(--text2);font-size:13px">${fmt(d.prazo)}</td>
        <td style="font-size:12px">${diasParaVencer(d.prazo, d.status)}</td>
        <td style="font-size:12px">${badgeSituacao(d.prazo, d.status)}</td>
        <td>${progressBar(d.porcentoConcluido)}</td>
      </tr>
    `).join('')}
    </tbody>
  </table></div>`;
}

// ── Formulário: novo / editar ──────────────────────────────
function abrirFormulario(id) {
  editingId = id || null;
  const d = id ? allDemandas.find(x => x.id === id) : null;
  document.getElementById('modal-form-title').textContent = d ? 'Editar demanda' : 'Nova demanda';

  const campos = ['titulo','descricao','atividade','area','prioridade','status','responsavel','apoio','prazo','inicioefetivodatainicio','dataconclusaoreal','entregavel','observacoes'];
  campos.forEach(c => {
    const fieldMap = { inicioefetivodatainicio: 'fm-inicioefetivodatainicio' };
    const el = document.getElementById(fieldMap[c] || 'fm-' + c);
    if (!el) return;
    if ((c === 'prazo' || c === 'dataconclusaoreal' || c === 'inicioefetivodatainicio') && d?.[c]) {
      const dt = d[c].toDate ? d[c].toDate() : new Date(d[c]);
      el.value = dt.toISOString().split('T')[0];
    } else {
      el.value = d?.[c] || '';
    }
  });

  const pct = Math.round((d?.porcentoConcluido || 0) * 100);
  // Preenche Data de Início Efetivo
  const inicioEfetivoEl = document.getElementById('fm-inicioefetivodatainicio');
  if (inicioEfetivoEl && d?.inicioEfetivo) {
    const dt = d.inicioEfetivo.toDate ? d.inicioEfetivo.toDate() : new Date(d.inicioEfetivo);
    inicioEfetivoEl.value = dt.toISOString().split('T')[0];
  } else if (inicioEfetivoEl) {
    inicioEfetivoEl.value = '';
  }

  // Trata campo Tipo separadamente (suporte a "Outros")
  const tiposFixos = ['', 'Projeto', 'Relatório', 'Análise', 'Desenvolvimento', 'Reunião', 'Suporte', 'Planejamento'];
  const tipoVal = d?.tipo || '';
  const tipoSelect = document.getElementById('fm-tipo');
  const tipoOutros = document.getElementById('fm-tipo-outros');
  if (tipoSelect) {
  // Verifica se o tipo está disponível no select (incluindo customizados)
    const opcoes = Array.from(tipoSelect.options).map(o => o.value);
    if (!tipoVal || tiposFixos.includes(tipoVal)) {
      tipoSelect.value = tipoVal;
      if (tipoOutros) { tipoOutros.style.display = 'none'; tipoOutros.value = ''; }
    } else if (opcoes.includes(tipoVal)) {
      // Tipo customizado já está na lista
      tipoSelect.value = tipoVal;
      if (tipoOutros) { tipoOutros.style.display = 'none'; tipoOutros.value = ''; }
    } else {
      // Tipo não está na lista — usa campo Outros
      tipoSelect.value = 'Outros';
      if (tipoOutros) { tipoOutros.style.display = 'block'; tipoOutros.value = tipoVal; }
    }
  }

  const pctEl = document.getElementById('fm-pct');
  const pctDisplay = document.getElementById('fm-pct-display');
  if (pctEl) pctEl.value = pct;
  if (pctDisplay) pctDisplay.textContent = pct + '%';

  // Mostra data de abertura no formulário de edição
  const aberturaEl = document.getElementById('fm-abertura-display');
  if (aberturaEl) aberturaEl.textContent = d ? fmt(d.criadoEm) : 'Gerada automaticamente ao salvar';

  popularTipos();
  document.getElementById('modal-form').classList.add('open');
}


// ── Enviar e-mail de notificação ──────────────────────────
async function enviarNotificacao(demanda) {
  // Descobre e-mails dos destinatários (responsável + apoio)
  const destinatarios = [];

  // Adiciona responsável
  const pessoaResp = EQUIPE.find(p => p.primeiro.toLowerCase() === (demanda.responsavel || '').toLowerCase());
  if (pessoaResp) destinatarios.push(pessoaResp.email);

  // Adiciona pessoas do apoio
  if (demanda.apoio) {
    demanda.apoio.split(',').forEach(nome => {
      const p = EQUIPE.find(x => x.primeiro.toLowerCase() === nome.trim().toLowerCase());
      if (p && !destinatarios.includes(p.email)) destinatarios.push(p.email);
    });
  }

  if (!destinatarios.length) return;

  // Formata prazo
  let prazoFmt = '—';
  if (demanda.prazo) {
    const d = demanda.prazo.toDate ? demanda.prazo.toDate() : new Date(demanda.prazo);
    prazoFmt = new Intl.DateTimeFormat('pt-BR').format(d);
  }

  // Envia um e-mail para cada destinatário
  for (const email of destinatarios) {
    try {
      await emailjs.send(EMAILJS_SERVICE_ID, EMAILJS_TEMPLATE_ID, {
        email_destinatario: email,
        titulo:        demanda.titulo || '—',
        area:          demanda.area || '—',
        tipo:          demanda.tipo || '—',
        prioridade:    demanda.prioridade || '—',
        prazo:         prazoFmt,
        responsavel:   demanda.responsavel || '—',
        apoio:         demanda.apoio || '—',
        atividade:     demanda.atividade || '—',
        cadastrado_por: currentUser?.email || '—'
      }, EMAILJS_PUBLIC_KEY);
      console.log('E-mail enviado para:', email);
    } catch(err) {
      console.warn('Erro ao enviar e-mail para', email, err);
    }
  }
}

async function salvarDemanda() {
  const titulo = document.getElementById('fm-titulo').value.trim();
  if (!titulo) { toast('O título é obrigatório', 'error'); return; }

  const prazoVal       = document.getElementById('fm-prazo').value;
  const conclusaoVal   = document.getElementById('fm-dataconclusaoreal').value;
  const pct            = parseInt(document.getElementById('fm-pct').value) / 100;
  const statusAtual    = document.getElementById('fm-status').value;

  const data = {
    titulo,
    descricao:          document.getElementById('fm-descricao').value,
    atividade:          document.getElementById('fm-atividade').value,
    area:               document.getElementById('fm-area').value,
    tipo:               (() => {
      const sel = document.getElementById('fm-tipo');
      const outros = document.getElementById('fm-tipo-outros');
      if (sel?.value === 'Outros') {
        return outros?.value?.trim() || 'Outros';
      }
      return sel?.value || '';
    })(),
    prioridade:         document.getElementById('fm-prioridade').value,
    status:             statusAtual,
    responsavel:        document.getElementById('fm-responsavel').value,
    apoio:              document.getElementById('fm-apoio').value,
    prazo:              prazoVal ? firebase.firestore.Timestamp.fromDate(new Date(prazoVal + 'T12:00:00')) : null,
    dataConclusaoReal:  conclusaoVal ? firebase.firestore.Timestamp.fromDate(new Date(conclusaoVal + 'T12:00:00')) : null,
    entregavel:         document.getElementById('fm-entregavel').value,
    observacoes:        document.getElementById('fm-observacoes').value,
    porcentoConcluido:  pct,
    inicioEfetivo:      (() => {
      const v = document.getElementById('fm-inicioefetivodatainicio')?.value;
      return v ? firebase.firestore.Timestamp.fromDate(new Date(v + 'T12:00:00')) : null;
    })(),
    atualizadoEm:       firebase.firestore.FieldValue.serverTimestamp(),
    atualizadoPor:      currentUser?.email
  };

  // Se status for Concluída e não tiver data de conclusão real, preenche automaticamente
  if (statusAtual === 'Concluída' && !conclusaoVal) {
    data.dataConclusaoReal = firebase.firestore.FieldValue.serverTimestamp();
  }

  try {
    const btn = document.getElementById('btn-salvar');
    btn.disabled = true; btn.textContent = 'Salvando…';

    if (editingId) {
      await db.collection('demandas').doc(editingId).update(data);
      toast('Demanda atualizada com sucesso!');
    } else {
      const dataInicioEfetivoVal = document.getElementById('fm-inicioefetivodatainicio')?.value;
      if (dataInicioEfetivoVal) {
        data.inicioEfetivo = firebase.firestore.Timestamp.fromDate(new Date(dataInicioEfetivoVal + 'T12:00:00'));
      }
      data.criadoEm  = firebase.firestore.FieldValue.serverTimestamp();
      data.criadoPor = currentUser?.email;
      await db.collection('demandas').add(data);
      toast('Demanda criada com sucesso!');
      enviarNotificacao(data);
    }
    fecharModal('modal-form');
  } catch (err) {
    toast('Erro ao salvar: ' + err.message, 'error');
  } finally {
    const btn = document.getElementById('btn-salvar');
    btn.disabled = false; btn.textContent = 'Salvar';
  }
}

// ── Detalhe ────────────────────────────────────────────────
function abrirDetalhe(id) {
  const d = allDemandas.find(x => x.id === id);
  if (!d) return;

  document.getElementById('det-titulo').textContent      = d.titulo || '—';
  document.getElementById('det-atividade').textContent   = d.atividade || '—';
  document.getElementById('det-descricao').textContent   = d.descricao || '—';
  document.getElementById('det-area').textContent        = d.area || '—';
  document.getElementById('det-tipo').textContent        = d.tipo || '—';
  document.getElementById('det-responsavel').textContent = d.responsavel || '—';
  document.getElementById('det-apoio').textContent       = d.apoio || '—';
  document.getElementById('det-abertura').textContent    = d.criadoEm ? fmt(d.criadoEm) : '—';
  const detInicioEl = document.getElementById('det-inicioefetivodatainicio');
  if (detInicioEl) detInicioEl.textContent = d.inicioEfetivo ? fmt(d.inicioEfetivo) : '—';
  document.getElementById('det-prazo').textContent       = fmt(d.prazo);
  document.getElementById('det-conclusao').textContent   = fmt(d.dataConclusaoReal);
  document.getElementById('det-entregavel').textContent  = d.entregavel || '—';
  document.getElementById('det-obs').textContent         = d.observacoes || '—';
  document.getElementById('det-diasaberto').textContent  = diasEmAberto(d.criadoEm);
  document.getElementById('det-diasvencer').innerHTML    = diasParaVencer(d.prazo, d.status);
  document.getElementById('det-avaliacao').textContent   = estrelas(d.avaliacao);
  document.getElementById('det-prioridade').innerHTML    = badgePrioridade(d.prioridade);
  document.getElementById('det-status').innerHTML        = badgeStatus(d.status);

  const pct = Math.round((d.porcentoConcluido || 0) * 100);
  const color = pct >= 100 ? 'var(--green)' : pct >= 50 ? 'var(--accent)' : 'var(--amber)';
  document.getElementById('det-progress-fill').style.width = pct + '%';
  document.getElementById('det-progress-fill').style.background = color;
  document.getElementById('det-progress-pct').textContent = pct + '%';

  document.getElementById('btn-det-editar').onclick  = () => { fecharModal('modal-detalhe'); abrirFormulario(id); };
  document.getElementById('btn-det-excluir').onclick = () => confirmarExcluir(id, d.titulo);

  document.getElementById('modal-detalhe').classList.add('open');
}

async function confirmarExcluir(id, titulo) {
  if (!confirm(`Excluir a demanda "${titulo}"? Esta ação não pode ser desfeita.`)) return;
  try {
    await db.collection('demandas').doc(id).delete();
    fecharModal('modal-detalhe');
    toast('Demanda excluída');
  } catch (err) {
    toast('Erro ao excluir: ' + err.message, 'error');
  }
}

function fecharModal(id) {
  document.getElementById(id)?.classList.remove('open');
}


// ── Sou Apoio ──────────────────────────────────────────────
function renderApoio() {
  const email = (currentUser?.email || '').toLowerCase();
  const pessoa = EQUIPE.find(p => p.email.toLowerCase() === email);
  
  const minhasApoio = allDemandas.filter(d => {
    if (!d.apoio || !pessoa) return false;
    const apoioNorm = normalizar(d.apoio);
    // Busca pelo primeiro nome E por variações (ex: "João" → "joao", "Joao Victor" → "joao")
    const primeiroNorm = normalizar(pessoa.primeiro.split(' ')[0]);
    return apoioNorm.includes(primeiroNorm);
  });

  const el = document.getElementById('apoio-lista');

  if (!minhasApoio.length) {
    el.innerHTML = '<div class="empty-state"><p>Você não está como apoio em nenhuma demanda</p></div>';
    return;
  }

  el.innerHTML = `<div class="table-wrap"><table class="demandas-table">
    <thead><tr>
      <th>Demanda</th><th>Área</th><th>Prioridade</th><th>Status</th><th>Responsável</th><th>Prazo</th><th>Progresso</th>
    </tr></thead>
    <tbody>
    ${minhasApoio.map(d => `
      <tr onclick="abrirDetalhe('${d.id}')">
        <td>
          <div class="demanda-titulo">${d.titulo || '—'}</div>
          <div class="demanda-atividade">${d.atividade || ''}</div>
        </td>
        <td><span style="font-size:14px;color:#e0e2ea">${d.area || '—'}</span></td>
        <td>${badgePrioridade(d.prioridade)}</td>
        <td>${badgeStatus(d.status)}</td>
        <td style="font-size:14px;color:#e0e2ea">${d.responsavel || '—'}</td>
        <td style="font-size:14px;color:#e0e2ea">${fmt(d.prazo)}</td>
        <td>${progressBar(d.porcentoConcluido)}</td>
      </tr>
    `).join('')}
    </tbody>
  </table></div>`;
}

// ── Init ───────────────────────────────────────────────────
document.addEventListener('DOMContentLoaded', () => {
  initAuth();

  document.querySelectorAll('.nav-item').forEach(el => {
    el.addEventListener('click', () => navigate(el.dataset.page));
  });

  document.getElementById('f-busca')?.addEventListener('input', () => renderTabela());
  ['r-filtro-resp','r-filtro-status','r-filtro-area','r-filtro-prio'].forEach(id => {
    document.getElementById(id)?.addEventListener('change', () => montarPreview());
  });
  document.getElementById('f-area')?.addEventListener('change', () => renderTabela());
  document.getElementById('f-responsavel')?.addEventListener('change', () => renderTabela());
  document.getElementById('f-status')?.addEventListener('change', () => renderTabela());
  document.getElementById('f-prioridade')?.addEventListener('change', () => renderTabela());
  document.getElementById('f-situacao')?.addEventListener('change', () => renderTabela());

  document.getElementById('fm-pct')?.addEventListener('input', function() {
    const d = document.getElementById('fm-pct-display');
    if (d) d.textContent = this.value + '%';
  });

  // Só fecha o modal de detalhe ao clicar fora — formulário NÃO fecha
  document.getElementById('modal-detalhe')?.addEventListener('click', e => {
    if (e.target === document.getElementById('modal-detalhe')) fecharModal('modal-detalhe');
  });
});

// ── Relatórios ─────────────────────────────────────────────
let chartEvolucao = null;

function renderRelatorios() {
  renderRelKPIs();
  renderRelPorTipo();
  renderRelPorPrioridade();
  renderRelCarga();
  renderRelTempo();
  renderRelSemPrazo();
  renderRelAtrasadas();
  renderRelQualidade();
  renderRelEvolucao();
}

function barRow(label, val, max, color, suffix='') {
  const pct = max ? Math.round(val/max*100) : 0;
  return `
    <div style="display:flex;align-items:center;gap:12px;padding:9px 0;border-bottom:1px solid var(--border)">
      <span style="min-width:140px;font-size:14px;color:#e0e2ea">${label}</span>
      <div style="flex:1;height:6px;background:var(--bg4);border-radius:99px;overflow:hidden">
        <div style="width:${pct}%;height:100%;background:${color};border-radius:99px;transition:width 0.5s"></div>
      </div>
      <span style="min-width:40px;text-align:right;font-size:14px;font-weight:600;color:#e0e2ea;font-family:'DM Mono',monospace">${val}${suffix}</span>
    </div>`;
}

function renderRelKPIs() {
  const total     = allDemandas.length;
  const concluidas = allDemandas.filter(d => d.status === 'Concluída').length;
  const abertas   = allDemandas.filter(d => d.status !== 'Concluída').length;
  const atrasadas = allDemandas.filter(d => {
    if (!d.prazo || d.status === 'Concluída') return false;
    const p = d.prazo.toDate ? d.prazo.toDate() : new Date(d.prazo);
    return p < new Date();
  }).length;
  const semPrazo = allDemandas.filter(d => !d.prazo && d.status !== 'Concluída').length;
  const taxaConclusao = total ? Math.round(concluidas/total*100) : 0;

  document.getElementById('rel-kpis').innerHTML = `
    <div class="metric-card"><div class="metric-label">Total</div><div class="metric-value" style="color:#e8eaf0">${total}</div></div>
    <div class="metric-card green"><div class="metric-label">Concluídas</div><div class="metric-value">${concluidas}</div></div>
    <div class="metric-card"><div class="metric-label">Em aberto</div><div class="metric-value" style="color:#5b8fff">${abertas}</div></div>
    <div class="metric-card red"><div class="metric-label">Atrasadas</div><div class="metric-value">${atrasadas}</div></div>
    <div class="metric-card amber"><div class="metric-label">Sem prazo</div><div class="metric-value">${semPrazo}</div></div>
    <div class="metric-card green"><div class="metric-label">Taxa conclusão</div><div class="metric-value">${taxaConclusao}%</div></div>
  `;
}

function renderRelPorTipo() {
  const tipos = {};
  allDemandas.forEach(d => { const t = d.tipo || 'Sem tipo'; tipos[t] = (tipos[t]||0)+1; });
  const sorted = Object.entries(tipos).sort((a,b)=>b[1]-a[1]);
  const max = sorted[0]?.[1] || 1;
  document.getElementById('rel-por-tipo').innerHTML =
    sorted.map(([t,v]) => barRow(t, v, max, 'var(--accent)')).join('') || '<p style="color:var(--text3);font-size:13px;padding:12px 0">Sem dados</p>';
}

function renderRelPorPrioridade() {
  const cores = { Urgente: 'var(--red)', Alta: 'var(--amber)', 'Média': 'var(--accent)', Baixa: 'var(--text3)' };
  const prios = { Urgente:0, Alta:0, 'Média':0, Baixa:0, 'Sem prioridade':0 };
  allDemandas.forEach(d => {
    const p = d.prioridade || 'Sem prioridade';
    if (prios[p] !== undefined) prios[p]++; else prios['Sem prioridade']++;
  });
  const max = Math.max(...Object.values(prios));
  document.getElementById('rel-por-prioridade').innerHTML =
    Object.entries(prios).map(([p,v]) => barRow(p, v, max, cores[p]||'var(--text3)')).join('');
}

function renderRelCarga() {
  const abertas = allDemandas.filter(d => d.status !== 'Concluída');
  const max = Math.max(...EQUIPE.map(p => abertas.filter(d => normalizar(d.responsavel).includes(normalizar(p.primeiro))).length)) || 1;
  document.getElementById('rel-carga').innerHTML = `
    <div style="display:grid;grid-template-columns:1fr 1fr;gap:0 24px">
    ${EQUIPE.map(p => {
      const qtd = abertas.filter(d => normalizar(d.responsavel).includes(normalizar(p.primeiro))).length;
      const cor = qtd > 20 ? 'var(--red)' : qtd > 10 ? 'var(--amber)' : 'var(--green)';
      return barRow(p.primeiro, qtd, max, cor);
    }).join('')}
    </div>`;
}

function renderRelTempo() {
  const el = document.getElementById('rel-tempo');
  const rows = EQUIPE.map(p => {
    const concluidas = allDemandas.filter(d =>
      d.status === 'Concluída' &&
      normalizar(d.responsavel).includes(normalizar(p.primeiro)) &&
      d.criadoEm && d.dataConclusaoReal
    );
    if (!concluidas.length) return { nome: p.primeiro, media: null, total: 0 };
    const tempos = concluidas.map(d => {
      const ini = d.criadoEm.toDate ? d.criadoEm.toDate() : new Date(d.criadoEm);
      const fim = d.dataConclusaoReal.toDate ? d.dataConclusaoReal.toDate() : new Date(d.dataConclusaoReal);
      return Math.max(0, Math.floor((fim - ini) / (1000*60*60*24)));
    });
    return { nome: p.primeiro, media: Math.round(tempos.reduce((a,b)=>a+b,0)/tempos.length), total: concluidas.length };
  }).filter(r => r.media !== null).sort((a,b) => a.media - b.media);

  const max = rows[rows.length-1]?.media || 1;
  el.innerHTML = rows.length ? rows.map(r =>
    barRow(r.primeiro || r.nome, r.media, max, 'var(--purple)', ' dias')
  ).join('') : '<p style="color:var(--text3);font-size:13px;padding:12px 0">Dados insuficientes para calcular</p>';
}

function renderRelSemPrazo() {
  const lista = allDemandas.filter(d => !d.prazo && d.status !== 'Concluída').slice(0,8);
  const el = document.getElementById('rel-sem-prazo');
  if (!lista.length) { el.innerHTML = '<p style="color:var(--green);font-size:13px;padding:12px 0">✓ Todas as demandas abertas têm prazo!</p>'; return; }
  el.innerHTML = lista.map(d => `
    <div style="display:flex;align-items:center;gap:10px;padding:9px 0;border-bottom:1px solid var(--border);cursor:pointer" onclick="abrirDetalhe('${d.id}')">
      <div style="flex:1;font-size:14px;color:#e0e2ea;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${d.titulo||'—'}</div>
      <span style="font-size:12px;color:var(--text3)">${d.responsavel||'—'}</span>
    </div>`).join('') + (allDemandas.filter(d=>!d.prazo&&d.status!=='Concluída').length > 8 ? `<p style="font-size:12px;color:var(--text3);margin-top:8px">+${allDemandas.filter(d=>!d.prazo&&d.status!=='Concluída').length-8} mais</p>` : '');
}

function renderRelAtrasadas() {
  const lista = allDemandas.filter(d => {
    if (!d.prazo || d.status === 'Concluída') return false;
    const p = d.prazo.toDate ? d.prazo.toDate() : new Date(d.prazo);
    return p < new Date();
  }).slice(0,8);
  const el = document.getElementById('rel-atrasadas');
  if (!lista.length) { el.innerHTML = '<p style="color:var(--green);font-size:13px;padding:12px 0">✓ Nenhuma demanda atrasada!</p>'; return; }
  el.innerHTML = lista.map(d => {
    const p = d.prazo.toDate ? d.prazo.toDate() : new Date(d.prazo);
    const dias = Math.floor((new Date()-p)/(1000*60*60*24));
    return `
    <div style="display:flex;align-items:center;gap:10px;padding:9px 0;border-bottom:1px solid var(--border);cursor:pointer" onclick="abrirDetalhe('${d.id}')">
      <div style="flex:1;font-size:14px;color:#e0e2ea;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${d.titulo||'—'}</div>
      <span style="font-size:12px;color:var(--red);font-weight:500">${dias}d atraso</span>
    </div>`;
  }).join('');
}

function renderRelQualidade() {
  const rows = EQUIPE.map(p => {
    const avals = allDemandas.filter(d => normalizar(d.responsavel).includes(normalizar(p.primeiro)) && d.avaliacao > 0).map(d => d.avaliacao);
    const media = avals.length ? (avals.reduce((a,b)=>a+b,0)/avals.length) : null;
    return { nome: p.primeiro, media, total: avals.length };
  }).filter(r => r.media !== null).sort((a,b) => b.media - a.media);

  const el = document.getElementById('rel-qualidade');
  if (!rows.length) { el.innerHTML = '<p style="color:var(--text3);font-size:13px;padding:12px 0">Nenhuma avaliação registrada ainda</p>'; return; }
  el.innerHTML = `<div style="display:grid;grid-template-columns:1fr 1fr;gap:0 24px">` +
    rows.map(r => `
    <div style="display:flex;align-items:center;gap:12px;padding:9px 0;border-bottom:1px solid var(--border)">
      <span style="min-width:140px;font-size:14px;color:#e0e2ea">${r.nome}</span>
      <span style="color:var(--amber);font-size:16px">${'★'.repeat(Math.round(r.media))}${'☆'.repeat(5-Math.round(r.media))}</span>
      <span style="font-size:13px;color:var(--text2);margin-left:4px">${r.media.toFixed(1)} (${r.total} aval.)</span>
    </div>`).join('') + '</div>';
}

function renderRelEvolucao() {
  if (!window.Chart) return;

  const meses = {};
  const hoje = new Date();
  for (let i = 5; i >= 0; i--) {
    const d = new Date(hoje.getFullYear(), hoje.getMonth()-i, 1);
    const key = `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}`;
    meses[key] = { label: d.toLocaleDateString('pt-BR',{month:'short',year:'2-digit'}), abertas: 0, concluidas: 0 };
  }

  allDemandas.forEach(d => {
    if (d.criadoEm) {
      const dt = d.criadoEm.toDate ? d.criadoEm.toDate() : new Date(d.criadoEm);
      const key = `${dt.getFullYear()}-${String(dt.getMonth()+1).padStart(2,'0')}`;
      if (meses[key]) meses[key].abertas++;
    }
    if (d.dataConclusaoReal) {
      const dt = d.dataConclusaoReal.toDate ? d.dataConclusaoReal.toDate() : new Date(d.dataConclusaoReal);
      const key = `${dt.getFullYear()}-${String(dt.getMonth()+1).padStart(2,'0')}`;
      if (meses[key]) meses[key].concluidas++;
    }
  });

  const labels  = Object.values(meses).map(m => m.label);
  const abertas = Object.values(meses).map(m => m.abertas);
  const concluidas = Object.values(meses).map(m => m.concluidas);

  const ctx = document.getElementById('chart-evolucao').getContext('2d');
  if (chartEvolucao) chartEvolucao.destroy();
  chartEvolucao = new Chart(ctx, {
    type: 'bar',
    data: {
      labels,
      datasets: [
        { label: 'Abertas', data: abertas, backgroundColor: 'rgba(91,143,255,0.4)', borderColor: '#5b8fff', borderWidth: 1.5, borderRadius: 4 },
        { label: 'Concluídas', data: concluidas, backgroundColor: 'rgba(62,207,142,0.4)', borderColor: '#3ecf8e', borderWidth: 1.5, borderRadius: 4 }
      ]
    },
    options: {
      responsive: true, maintainAspectRatio: false,
      plugins: { legend: { labels: { color: '#8b90a0', font: { size: 12, family: 'DM Sans' } } } },
      scales: {
        x: { ticks: { color: '#8b90a0' }, grid: { color: 'rgba(255,255,255,0.04)' } },
        y: { ticks: { color: '#8b90a0', stepSize: 1 }, grid: { color: 'rgba(255,255,255,0.04)' } }
      }
    }
  });
}

// ── Exportar Excel ─────────────────────────────────────────
function exportarExcel() {
  // Cria CSV com todos os dados
  const headers = ['ID','Título','Atividade','Área','Tipo','Prioridade','Status','Responsável','Apoio/Equipe','Data Abertura','Prazo','Data Conclusão Real','% Concluído','Entregável','Observações','Avaliação','Dias em Aberto','Cadastrado Por'];

  const rows = allDemandas.map((d,i) => {
    const abertura = d.criadoEm ? fmt(d.criadoEm) : '';
    const prazo    = d.prazo ? fmt(d.prazo) : '';
    const conclusao = d.dataConclusaoReal ? fmt(d.dataConclusaoReal) : '';
    const pct = Math.round((d.porcentoConcluido||0)*100) + '%';
    const diasAb = d.criadoEm ? Math.floor((new Date() - (d.criadoEm.toDate?d.criadoEm.toDate():new Date(d.criadoEm)))/(1000*60*60*24)) : '';

    return [
      i+1,
      `"${(d.titulo||'').replace(/"/g,'""')}"`,
      `"${(d.atividade||'').replace(/"/g,'""')}"`,
      d.area||'',
      d.tipo||'',
      d.prioridade||'',
      d.status||'',
      d.responsavel||'',
      `"${(d.apoio||'').replace(/"/g,'""')}"`,
      abertura, prazo, conclusao, pct,
      `"${(d.entregavel||'').replace(/"/g,'""')}"`,
      `"${(d.observacoes||'').replace(/"/g,'""')}"`,
      d.avaliacao||'',
      diasAb,
      d.criadoPor||''
    ].join(',');
  });

  const csv = '\uFEFF' + [headers.join(','), ...rows].join('\n');
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url  = URL.createObjectURL(blob);
  const a    = document.createElement('a');
  a.href     = url;
  a.download = `CGEG_Demandas_${new Date().toISOString().slice(0,10)}.csv`;
  a.click();
  URL.revokeObjectURL(url);
  toast('Arquivo exportado com sucesso!');
}

// ── Fichas de Projeto ──────────────────────────────────────
function limparFicha() {
  const ids = ['pj-nome','pj-patrocinador','pj-setor-sol','pj-nome-sol','pj-area-executora',
    'pj-alinhamento','pj-data-sol','pj-como-chegou',
    'pj-necessidade','pj-descricao',
    'pj-setor-dest','pj-publico',
    'pj-inicio','pj-termino',
    'pj-premissas','pj-restricoes','pj-dependencias',
    'pj-indicadores','pj-beneficios','pj-criterios-aceite',
    'pj-gestor','pj-coordenadora','pj-responsavel'];
  ids.forEach(id => {
    const el = document.getElementById(id);
    if (el) el.value = '';
  });
  toast('Campos limpos!');
}

function fmtData(val) {
  if (!val) return '—';
  const d = new Date(val + 'T12:00:00');
  return new Intl.DateTimeFormat('pt-BR').format(d);
}

function pj(id) {
  return document.getElementById(id)?.value?.trim() || '—';
}

async function gerarFichaWord() {
  const nome = document.getElementById('pj-nome')?.value?.trim();
  if (!nome) { toast('Preencha o nome do projeto!', 'error'); return; }

  if (!window.docx) { toast('Biblioteca de Word ainda carregando, tente novamente!', 'error'); return; }

  const { Document, Packer, Paragraph, TextRun, Table, TableRow, TableCell,
          AlignmentType, BorderStyle, WidthType, ShadingType, VerticalAlign,
          HeadingLevel } = window.docx;

  const corPrimaria = '1F3D6E'; // azul escuro PGE
  const corSecundaria = 'E8EEF7'; // azul claro fundo

  const border = { style: BorderStyle.SINGLE, size: 1, color: 'CCCCCC' };
  const borders = { top: border, bottom: border, left: border, right: border };
  const noBorder = { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' };
  const noBorders = { top: noBorder, bottom: noBorder, left: noBorder, right: noBorder };

  function titulo(texto) {
    return new Paragraph({
      spacing: { before: 320, after: 120 },
      children: [new TextRun({
        text: texto.toUpperCase(),
        bold: true,
        size: 22,
        color: corPrimaria,
        font: 'Arial'
      })],
      border: { bottom: { style: BorderStyle.SINGLE, size: 6, color: corPrimaria, space: 4 } }
    });
  }

  function labelValor(label, valor, largLabel = 3000, largValor = 6026) {
    return new TableRow({
      children: [
        new TableCell({
          borders,
          width: { size: largLabel, type: WidthType.DXA },
          shading: { fill: corSecundaria, type: ShadingType.CLEAR },
          margins: { top: 80, bottom: 80, left: 120, right: 120 },
          children: [new Paragraph({
            children: [new TextRun({ text: label, bold: true, size: 20, font: 'Arial', color: '333333' })]
          })]
        }),
        new TableCell({
          borders,
          width: { size: largValor, type: WidthType.DXA },
          margins: { top: 80, bottom: 80, left: 120, right: 120 },
          children: [new Paragraph({
            children: [new TextRun({ text: valor || '—', size: 20, font: 'Arial' })]
          })]
        })
      ]
    });
  }

  function tabelaSecao(rows) {
    return new Table({
      width: { size: 9026, type: WidthType.DXA },
      columnWidths: [3000, 6026],
      rows
    });
  }

  function espacamento() {
    return new Paragraph({ spacing: { before: 80, after: 80 }, children: [new TextRun('')] });
  }

  const doc = new Document({
    sections: [{
      properties: {
        page: {
          size: { width: 11906, height: 16838 },
          margin: { top: 1134, right: 1134, bottom: 1134, left: 1134 }
        }
      },
      children: [

        // Cabeçalho
        new Paragraph({
          alignment: AlignmentType.CENTER,
          spacing: { before: 0, after: 80 },
          children: [new TextRun({ text: 'PROCURADORIA GERAL DO ESTADO DE SÃO PAULO', bold: true, size: 22, font: 'Arial', color: corPrimaria })]
        }),
        new Paragraph({
          alignment: AlignmentType.CENTER,
          spacing: { before: 0, after: 80 },
          children: [new TextRun({ text: 'Coordenadoria de Gestão Estratégica e Governança — CGEG', size: 20, font: 'Arial', color: '555555' })]
        }),
        new Paragraph({
          alignment: AlignmentType.CENTER,
          spacing: { before: 0, after: 280 },
          children: [new TextRun({ text: 'TERMO DE ABERTURA DE PROJETO', bold: true, size: 28, font: 'Arial', color: corPrimaria })]
        }),

        // 1. Identificação
        titulo('1. Identificação'),
        tabelaSecao([
          labelValor('Nome do projeto', pj('pj-nome')),
          labelValor('Patrocinador', pj('pj-patrocinador')),
          labelValor('Setor solicitante', pj('pj-setor-sol')),
          labelValor('Nome do solicitante', pj('pj-nome-sol')),
          labelValor('Área executora', pj('pj-area-executora')),
          labelValor('Alinhamento estratégico', pj('pj-alinhamento')),
          labelValor('Data da solicitação', fmtData(document.getElementById('pj-data-sol')?.value)),
          labelValor('Origem da demanda', pj('pj-como-chegou')),
        ]),
        espacamento(),

        // 2. Contexto e Justificativa
        titulo('2. Contexto e Justificativa'),
        tabelaSecao([
          labelValor('Necessidade do negócio', pj('pj-necessidade')),
          labelValor('Descrição do Projeto', pj('pj-descricao')),
        ]),
        espacamento(),

        // 3. Usuários / Beneficiários
        titulo('3. Usuários / Beneficiários'),
        tabelaSecao([
          labelValor('Setor que vai receber/usar', pj('pj-setor-dest')),
          labelValor('Público beneficiado', pj('pj-publico')),
        ]),
        espacamento(),

        // 4. Prazos
        titulo('4. Prazos'),
        tabelaSecao([
          labelValor('Previsão de início', fmtData(document.getElementById('pj-inicio')?.value)),
          labelValor('Previsão de término', fmtData(document.getElementById('pj-termino')?.value)),
        ]),
        espacamento(),

        // 5. Premissas e Restrições
        titulo('5. Premissas e Restrições'),
        tabelaSecao([
          labelValor('Premissas', pj('pj-premissas')),
          labelValor('Restrições', pj('pj-restricoes')),
          labelValor('Dependências', pj('pj-dependencias')),
        ]),
        espacamento(),

        // 6. Critérios de Sucesso
        titulo('6. Critérios de Sucesso'),
        tabelaSecao([
          labelValor('Indicadores', pj('pj-indicadores')),
          labelValor('Benefícios esperados', pj('pj-beneficios')),
          labelValor('Critérios de aceite', pj('pj-criterios-aceite')),
        ]),
        espacamento(),

        // 7. Aprovação
        titulo('7. Aprovação'),
        new Table({
          width: { size: 9026, type: WidthType.DXA },
          columnWidths: [4513, 4513],
          rows: [
            new TableRow({
              children: [
                new TableCell({
                  borders,
                  width: { size: 4513, type: WidthType.DXA },
                  margins: { top: 400, bottom: 400, left: 120, right: 120 },
                  children: [
                    new Paragraph({ alignment: AlignmentType.CENTER, children: [new TextRun({ text: '_______________________________', size: 20, font: 'Arial' })] }),
                    new Paragraph({ alignment: AlignmentType.CENTER, spacing: { before: 80 }, children: [new TextRun({ text: 'Gestor do Projeto', bold: true, size: 20, font: 'Arial' })] }),
                    new Paragraph({ alignment: AlignmentType.CENTER, children: [new TextRun({ text: pj('pj-gestor'), size: 18, font: 'Arial', color: '555555' })] }),
                    new Paragraph({ alignment: AlignmentType.CENTER, spacing: { before: 80 }, children: [new TextRun({ text: 'Data: ___/___/______', size: 18, font: 'Arial', color: '888888' })] }),
                  ]
                }),
                new TableCell({
                  borders,
                  width: { size: 4513, type: WidthType.DXA },
                  margins: { top: 400, bottom: 400, left: 120, right: 120 },
                  children: [
                    new Paragraph({ alignment: AlignmentType.CENTER, children: [new TextRun({ text: '_______________________________', size: 20, font: 'Arial' })] }),
                    new Paragraph({ alignment: AlignmentType.CENTER, spacing: { before: 80 }, children: [new TextRun({ text: 'Coordenadora CGEG', bold: true, size: 20, font: 'Arial' })] }),
                    new Paragraph({ alignment: AlignmentType.CENTER, children: [new TextRun({ text: pj('pj-coordenadora'), size: 18, font: 'Arial', color: '555555' })] }),
                    new Paragraph({ alignment: AlignmentType.CENTER, spacing: { before: 80 }, children: [new TextRun({ text: 'Data: ___/___/______', size: 18, font: 'Arial', color: '888888' })] }),
                  ]
                })
              ]
            }),
            new TableRow({
              children: [
                new TableCell({
                  borders,
                  columnSpan: 2,
                  width: { size: 9026, type: WidthType.DXA },
                  margins: { top: 400, bottom: 400, left: 120, right: 120 },
                  children: [
                    new Paragraph({ alignment: AlignmentType.CENTER, children: [new TextRun({ text: '_______________________________', size: 20, font: 'Arial' })] }),
                    new Paragraph({ alignment: AlignmentType.CENTER, spacing: { before: 80 }, children: [new TextRun({ text: 'Responsável do Projeto', bold: true, size: 20, font: 'Arial' })] }),
                    new Paragraph({ alignment: AlignmentType.CENTER, children: [new TextRun({ text: pj('pj-responsavel'), size: 18, font: 'Arial', color: '555555' })] }),
                    new Paragraph({ alignment: AlignmentType.CENTER, spacing: { before: 80 }, children: [new TextRun({ text: 'Data: ___/___/______', size: 18, font: 'Arial', color: '888888' })] }),
                  ]
                })
              ]
            })
          ]
        }),

        // Rodapé
        espacamento(),
        new Paragraph({
          alignment: AlignmentType.CENTER,
          children: [new TextRun({
            text: `Gerado em ${new Intl.DateTimeFormat('pt-BR', {dateStyle:'full'}).format(new Date())} — CGEG/PGE-SP`,
            size: 16, font: 'Arial', color: '999999', italics: true
          })]
        }),

      ]
    }]
  });

  const buffer = await Packer.toBlob(doc);
  const url = URL.createObjectURL(buffer);
  const a = document.createElement('a');
  const nomeArq = (pj('pj-nome')).replace(/[^a-zA-Z0-9\s]/g,'').replace(/\s+/g,'_').slice(0,40);
  a.href = url;
  a.download = `TAP_${nomeArq}_${new Date().toISOString().slice(0,10)}.docx`;
  a.click();
  URL.revokeObjectURL(url);
  toast('Ficha gerada com sucesso!');
}

// ── Calendário ─────────────────────────────────────────────
let calAno  = new Date().getFullYear();
let calMes  = new Date().getMonth();

const MESES = ['Janeiro','Fevereiro','Março','Abril','Maio','Junho',
               'Julho','Agosto','Setembro','Outubro','Novembro','Dezembro'];

const COR_PRIORIDADE = {
  'Urgente': 'var(--red)',
  'Alta':    'var(--amber)',
  'Média':   'var(--accent)',
  'Baixa':   'var(--text3)',
  '—':       'var(--text3)'
};

function mudarMes(delta) {
  calMes += delta;
  if (calMes > 11) { calMes = 0; calAno++; }
  if (calMes < 0)  { calMes = 11; calAno--; }
  renderCalendario();
}

function irParaHoje() {
  calAno = new Date().getFullYear();
  calMes = new Date().getMonth();
  renderCalendario();
}

function renderCalendario() {
  document.getElementById('cal-titulo').textContent = `${MESES[calMes]} ${calAno}`;

  const hoje = new Date();
  const primeiroDia = new Date(calAno, calMes, 1).getDay();
  const ultimoDia   = new Date(calAno, calMes + 1, 0).getDate();

  // Monta mapa de demandas por dia
  const demandaPorDia = {};
  allDemandas.forEach(d => {
    if (!d.prazo) return;
    const p = d.prazo.toDate ? d.prazo.toDate() : new Date(d.prazo);
    if (p.getFullYear() === calAno && p.getMonth() === calMes) {
      const dia = p.getDate();
      if (!demandaPorDia[dia]) demandaPorDia[dia] = [];
      demandaPorDia[dia].push(d);
    }
  });

  const grid = document.getElementById('cal-grid');
  grid.innerHTML = '';

  // Dias vazios antes do primeiro dia
  for (let i = 0; i < primeiroDia; i++) {
    grid.innerHTML += `<div style="min-height:100px;border-right:1px solid var(--border);border-bottom:1px solid var(--border);background:var(--bg3);opacity:0.4"></div>`;
  }

  // Dias do mês
  for (let dia = 1; dia <= ultimoDia; dia++) {
    const isHoje = hoje.getDate() === dia && hoje.getMonth() === calMes && hoje.getFullYear() === calAno;
    const demandas = demandaPorDia[dia] || [];
    const temAtrasada = demandas.some(d => d.status !== 'Concluída');

    const diaDiv = document.createElement('div');
    diaDiv.style.cssText = `
      min-height:100px;
      border-right:1px solid var(--border);
      border-bottom:1px solid var(--border);
      padding:8px;
      cursor:${demandas.length ? 'pointer' : 'default'};
      transition:background 0.15s;
      position:relative;
      background:${isHoje ? 'rgba(62,207,142,0.06)' : 'transparent'};
      ${isHoje ? 'box-shadow:inset 0 0 0 1px rgba(62,207,142,0.3);' : ''}
    `;

    // Número do dia — ANTES do onclick para não apagar o evento
    diaDiv.innerHTML = `
      <div style="font-size:13px;font-weight:${isHoje ? '700' : '500'};color:${isHoje ? 'var(--green)' : '#c0c4d0'};margin-bottom:6px">${dia}</div>
    `;

    if (demandas.length) {
      diaDiv.onmouseover = () => diaDiv.style.background = 'var(--bg3)';
      diaDiv.onmouseout  = () => diaDiv.style.background = isHoje ? 'rgba(62,207,142,0.06)' : 'transparent';
      diaDiv.style.cursor = 'pointer';
      const _dia = dia;
      const _dem = demandas.slice();
      diaDiv.onclick = function() { abrirCalModal(_dia, _dem); };
    }

    // Demandas do dia (máx 3 visíveis)
    const visiveis = demandas.slice(0, 3);
    visiveis.forEach(d => {
      const cor = COR_PRIORIDADE[d.prioridade] || 'var(--text3)';
      const concluida = d.status === 'Concluída';
      const item = document.createElement('div');
      item.style.cssText = `
        font-size:11px;
        padding:2px 6px;
        border-radius:4px;
        margin-bottom:3px;
        background:${cor}22;
        border-left:2px solid ${cor};
        color:${concluida ? 'var(--text3)' : '#e0e2ea'};
        white-space:nowrap;
        overflow:hidden;
        text-overflow:ellipsis;
        text-decoration:${concluida ? 'line-through' : 'none'};
      `;
      item.textContent = d.titulo || d.atividade || '—';
      diaDiv.appendChild(item);
    });

    // "+X mais"
    if (demandas.length > 3) {
      const mais = document.createElement('div');
      mais.style.cssText = 'font-size:11px;color:var(--text3);margin-top:2px;padding:0 2px';
      mais.textContent = `+${demandas.length - 3} mais`;
      diaDiv.appendChild(mais);
    }

    grid.appendChild(diaDiv);
  }

  // Preenche o resto da última semana
  const totalCelulas = primeiroDia + ultimoDia;
  const resto = totalCelulas % 7 === 0 ? 0 : 7 - (totalCelulas % 7);
  for (let i = 0; i < resto; i++) {
    grid.innerHTML += `<div style="min-height:100px;border-right:1px solid var(--border);border-bottom:1px solid var(--border);background:var(--bg3);opacity:0.4"></div>`;
  }
}

function abrirCalModal(dia, demandas) {
  const dataFmt = new Intl.DateTimeFormat('pt-BR', {day:'2-digit',month:'long',year:'numeric'})
    .format(new Date(calAno, calMes, dia));
  
  document.getElementById('cal-modal-titulo').textContent = `Prazos — ${dataFmt}`;
  
  document.getElementById('cal-modal-lista').innerHTML = demandas.map(d => {
    const cor = COR_PRIORIDADE[d.prioridade] || 'var(--text3)';
    const concluida = d.status === 'Concluída';
    return `
      <div onclick="fecharCalModal();abrirDetalhe('${d.id}')"
        style="display:flex;gap:12px;align-items:flex-start;padding:12px;margin-bottom:8px;
               background:var(--bg3);border-radius:8px;cursor:pointer;border:1px solid var(--border);
               transition:border-color 0.15s"
        onmouseover="this.style.borderColor='${cor}'"
        onmouseout="this.style.borderColor='var(--border)'">
        <div style="width:3px;min-height:40px;border-radius:99px;background:${cor};flex-shrink:0;margin-top:2px"></div>
        <div style="flex:1;min-width:0">
          <div style="font-size:14px;font-weight:500;color:${concluida ? 'var(--text3)' : '#ffffff'};
                      text-decoration:${concluida ? 'line-through' : 'none'};margin-bottom:4px">
            ${d.titulo || '—'}
          </div>
          ${d.atividade ? `<div style="font-size:12px;color:var(--text3);margin-bottom:4px">${d.atividade}</div>` : ''}
          <div style="display:flex;gap:8px;flex-wrap:wrap">
            <span style="font-size:11px;color:#a0a4b0">${d.responsavel || '—'}</span>
            ${d.prioridade ? `<span style="font-size:11px;color:${cor};font-weight:500">${d.prioridade}</span>` : ''}
            <span style="font-size:11px;color:${concluida ? 'var(--green)' : 'var(--text3)'}">${d.status || '—'}</span>
          </div>
        </div>
      </div>`;
  }).join('');

  const modal = document.getElementById('cal-modal');
  modal.style.cssText = 'display:flex;position:fixed;inset:0;background:rgba(0,0,0,0.7);backdrop-filter:blur(4px);z-index:2000;align-items:center;justify-content:center;padding:20px';
  modal.onclick = e => { if (e.target === modal) fecharCalModal(); };
}

function fecharCalModal() {
  const modal = document.getElementById('cal-modal');
  modal.style.cssText = 'display:none;position:fixed;inset:0;z-index:2000';
}

// ── Modo Reunião ────────────────────────────────────────────
let pautaReuniao = [];
let pautaIndex   = 0;
let pautaNotas   = {};
let pautaUpdates = {};

function montarPreview() {
  const pauta = filtrarPauta();
  const el = document.getElementById('r-preview');
  if (el) el.textContent = pauta.length
    ? `${pauta.length} demanda${pauta.length !== 1 ? 's' : ''} na pauta — ordenadas por prioridade e atraso`
    : 'Nenhuma demanda encontrada com esses filtros';
}

function filtrarPauta() {
  const resp   = document.getElementById('r-filtro-resp')?.value || '';
  const status = document.getElementById('r-filtro-status')?.value || '';
  const area   = document.getElementById('r-filtro-area')?.value || '';
  const prio   = document.getElementById('r-filtro-prio')?.value || '';

  let lista = allDemandas.filter(d => d.status !== 'Concluída');

  if (status === 'atrasadas') {
    lista = lista.filter(d => {
      if (!d.prazo) return false;
      const p = d.prazo.toDate ? d.prazo.toDate() : new Date(d.prazo);
      return p < new Date();
    });
  } else if (status) {
    lista = lista.filter(d => d.status === status);
  }

  if (resp)   lista = lista.filter(d => normalizar(d.responsavel).includes(normalizar(resp)));
  if (area)   lista = lista.filter(d => d.area === area);
  if (prio)   lista = lista.filter(d => d.prioridade === prio);

  // Ordena: atrasadas > urgente > alta > média > baixa
  const ordemPrio = { 'Urgente': 0, 'Alta': 1, 'Média': 2, 'Baixa': 3 };
  lista.sort((a, b) => {
    const aAt = isAtrasada(a) ? -1 : 0;
    const bAt = isAtrasada(b) ? -1 : 0;
    if (aAt !== bAt) return aAt - bAt;
    return (ordemPrio[a.prioridade] ?? 4) - (ordemPrio[b.prioridade] ?? 4);
  });

  return lista;
}

function isAtrasada(d) {
  if (!d.prazo || d.status === 'Concluída') return false;
  const p = d.prazo.toDate ? d.prazo.toDate() : new Date(d.prazo);
  return p < new Date();
}

function iniciarReuniao() {
  pautaReuniao = filtrarPauta();
  if (!pautaReuniao.length) { toast('Nenhuma demanda encontrada com esses filtros!', 'error'); return; }
  pautaIndex   = 0;
  pautaNotas   = {};
  pautaUpdates = {};

  document.getElementById('reuniao-config').style.display = 'none';
  document.getElementById('reuniao-ativa').style.display  = 'block';

  const mes = new Intl.DateTimeFormat('pt-BR', { month: 'long', year: 'numeric' }).format(new Date());
  document.getElementById('r-mes-label').textContent = `Reunião mensal — ${mes}`;

  renderCardReuniao();
}

function sairReuniao() {
  if (!confirm('Sair do modo reunião? As notas não salvas serão perdidas.')) return;
  document.getElementById('reuniao-config').style.display = 'block';
  document.getElementById('reuniao-ativa').style.display  = 'none';
}

function navReuniao(delta) {
  // Salva nota atual antes de navegar
  salvarNotaAtual();

  pautaIndex += delta;
  if (pautaIndex < 0) pautaIndex = 0;
  if (pautaIndex >= pautaReuniao.length) pautaIndex = pautaReuniao.length - 1;
  renderCardReuniao();
}

function salvarNotaAtual() {
  const nota = document.getElementById('r-nota-input')?.value;
  const novoStatus = document.getElementById('r-novo-status')?.value;
  const novoPct = document.getElementById('r-novo-pct')?.value;
  const d = pautaReuniao[pautaIndex];
  if (!d) return;
  if (nota) pautaNotas[d.id] = nota;
  if (novoStatus || novoPct) {
    pautaUpdates[d.id] = { status: novoStatus, pct: novoPct };
  }
}

async function salvarEAvancar() {
  salvarNotaAtual();
  const d = pautaReuniao[pautaIndex];
  const upd = pautaUpdates[d.id];

  if (upd && (upd.status || upd.pct)) {
    try {
      const data = {};
      if (upd.status) data.status = upd.status;
      if (upd.pct !== undefined) data.porcentoConcluido = parseInt(upd.pct) / 100;
      data.atualizadoEm  = firebase.firestore.FieldValue.serverTimestamp();
      data.atualizadoPor = currentUser?.email;
      await db.collection('demandas').doc(d.id).update(data);
      toast('Demanda atualizada!');
    } catch(e) {
      toast('Erro ao salvar: ' + e.message, 'error');
    }
  }

  if (pautaIndex < pautaReuniao.length - 1) {
    navReuniao(1);
  } else {
    toast('Fim da pauta! Reunião concluída.');
  }
}

function aplicarFiltroLive() {
  // Filtra a lista sem reiniciar a reunião
  const resp   = document.getElementById('r-live-resp')?.value || '';
  const status = document.getElementById('r-live-status')?.value || '';
  const area   = document.getElementById('r-live-area')?.value || '';
  const prio   = document.getElementById('r-live-prio')?.value || '';

  let lista = [...pautaReuniao];
  if (resp)   lista = lista.filter(d => normalizar(d.responsavel).includes(normalizar(resp)));
  if (status) lista = lista.filter(d => d.status === status);
  if (area)   lista = lista.filter(d => d.area === area);
  if (prio)   lista = lista.filter(d => d.prioridade === prio);

  document.getElementById('r-total-badge').textContent = lista.length + ' demandas';
  renderListaPauta(lista);
}

function renderCardReuniao() {
  const total = pautaReuniao.length;
  const atual = pautaIndex + 1;
  const pct   = Math.round(pautaIndex / total * 100);

  document.getElementById('r-prog-txt').textContent  = `Demanda ${atual} de ${total}`;
  document.getElementById('r-prog-fill').style.width = pct + '%';
  document.getElementById('r-total-badge').textContent = total + ' demandas';

  const d = pautaReuniao[pautaIndex];
  if (!d) return;

  const atrasada = isAtrasada(d);
  const corPrio  = { Urgente: 'var(--red)', Alta: 'var(--amber)', 'Média': 'var(--accent)', Baixa: 'var(--text3)' };
  const pctAtual = Math.round((d.porcentoConcluido || 0) * 100);
  const notaSalva = pautaNotas[d.id] || '';
  const updSalvo  = pautaUpdates[d.id] || {};

  document.getElementById('r-card-demanda').innerHTML = `
    <div style="font-size:12px;color:#a0a4b0;margin-bottom:8px">Demanda ${atual} de ${total}</div>
    <div style="font-size:18px;font-weight:600;color:#fff;margin-bottom:4px">${d.titulo || '—'}</div>
    <div style="font-size:13px;color:#a0a4b0;margin-bottom:14px">${d.atividade || ''}</div>

    <div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:14px">
      ${atrasada ? '<span class="badge badge-urgente">Atrasada</span>' : ''}
      ${badgeStatus(d.status)}
      ${badgePrioridade(d.prioridade)}
      ${d.area ? `<span class="badge badge-pausada">${d.area}</span>` : ''}
    </div>

    <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px;margin-bottom:14px">
      <div style="background:var(--bg3);border-radius:var(--radius-sm);padding:10px">
        <div style="font-size:11px;color:#555b6e;text-transform:uppercase;letter-spacing:0.04em;margin-bottom:3px">Responsável</div>
        <div style="font-size:14px;font-weight:500;color:#e0e2ea">${d.responsavel || '—'}</div>
      </div>
      <div style="background:var(--bg3);border-radius:var(--radius-sm);padding:10px">
        <div style="font-size:11px;color:#555b6e;text-transform:uppercase;letter-spacing:0.04em;margin-bottom:3px">Apoio</div>
        <div style="font-size:14px;font-weight:500;color:#e0e2ea">${d.apoio || '—'}</div>
      </div>
      <div style="background:var(--bg3);border-radius:var(--radius-sm);padding:10px">
        <div style="font-size:11px;color:#555b6e;text-transform:uppercase;letter-spacing:0.04em;margin-bottom:3px">Prazo</div>
        <div style="font-size:14px;font-weight:500;color:${atrasada ? 'var(--red)' : '#e0e2ea'}">${fmt(d.prazo)}</div>
      </div>
      <div style="background:var(--bg3);border-radius:var(--radius-sm);padding:10px">
        <div style="font-size:11px;color:#555b6e;text-transform:uppercase;letter-spacing:0.04em;margin-bottom:3px">Dias em aberto</div>
        <div style="font-size:14px;font-weight:500;color:#e0e2ea">${diasEmAberto(d.criadoEm)}</div>
      </div>
    </div>

    <div style="margin-bottom:14px">
      <div style="display:flex;justify-content:space-between;font-size:12px;color:#a0a4b0;margin-bottom:5px">
        <span>Progresso atual</span><span>${pctAtual}%</span>
      </div>
      <div style="height:8px;background:var(--bg4);border-radius:99px;overflow:hidden">
        <div style="width:${pctAtual}%;height:100%;background:var(--accent);border-radius:99px"></div>
      </div>
    </div>

    <div style="background:var(--bg3);border-radius:var(--radius-sm);padding:14px;margin-bottom:14px">
      <div style="font-size:12px;color:#a0a4b0;text-transform:uppercase;letter-spacing:0.05em;margin-bottom:10px">Atualizar na reunião</div>
      <div style="margin-bottom:10px">
        <div style="font-size:12px;color:#a0a4b0;margin-bottom:6px">Novo status</div>
        <select class="form-select" id="r-novo-status" style="width:100%">
          <option value="">Manter atual (${d.status})</option>
          <option value="Em Andamento" ${updSalvo.status==='Em Andamento'?'selected':''}>Em Andamento</option>
          <option value="Em Revisão" ${updSalvo.status==='Em Revisão'?'selected':''}>Em Revisão</option>
          <option value="Pausada" ${updSalvo.status==='Pausada'?'selected':''}>Pausada</option>
          <option value="Concluída" ${updSalvo.status==='Concluída'?'selected':''}>Concluída</option>
        </select>
      </div>
      <div>
        <div style="display:flex;justify-content:space-between;font-size:12px;color:#a0a4b0;margin-bottom:6px">
          <span>Novo progresso</span>
          <span id="r-pct-display">${updSalvo.pct ?? pctAtual}%</span>
        </div>
        <input type="range" id="r-novo-pct" min="0" max="100" value="${updSalvo.pct ?? pctAtual}"
          style="width:100%;accent-color:var(--accent)"
          oninput="document.getElementById('r-pct-display').textContent=this.value+'%'" />
      </div>
    </div>

    <div style="margin-bottom:14px">
      <div style="font-size:12px;color:#a0a4b0;margin-bottom:6px">Nota da reunião</div>
      <textarea id="r-nota-input" class="form-textarea" placeholder="Registre o que foi discutido, decisões, próximos passos...">${notaSalva}</textarea>
    </div>

    <div style="display:flex;justify-content:space-between;align-items:center;padding-top:14px;border-top:1px solid var(--border)">
      <span style="font-size:12px;color:#a0a4b0">Atualizado por: ${d.atualizadoPor || d.criadoPor || '—'}</span>
      <div style="display:flex;gap:8px">
        <button class="btn btn-ghost btn-sm" onclick="abrirDetalhe('${d.id}')">Ver completo</button>
        <button class="btn btn-primary btn-sm" onclick="salvarEAvancar()">
          ${pautaIndex < pautaReuniao.length - 1 ? 'Salvar e avançar →' : 'Salvar e concluir ✓'}
        </button>
      </div>
    </div>
  `;

  renderListaPauta(pautaReuniao);
  renderResumo();
}

function renderListaPauta(lista) {
  const el = document.getElementById('r-lista-pauta');
  if (!el) return;
  el.innerHTML = lista.map((d, i) => {
    const isAtual = d.id === pautaReuniao[pautaIndex]?.id;
    const temNota = !!pautaNotas[d.id];
    const atrasada = isAtrasada(d);
    const cor = atrasada ? 'var(--red)' : d.prioridade === 'Urgente' ? 'var(--red)' : d.prioridade === 'Alta' ? 'var(--amber)' : 'var(--accent)';
    return `
      <div style="display:flex;align-items:center;gap:8px;padding:7px 0;border-bottom:1px solid var(--border);cursor:pointer"
           onclick="pautaIndex=${pautaReuniao.indexOf(d)};renderCardReuniao()">
        <div style="width:20px;height:20px;border-radius:50%;background:${isAtual ? 'var(--accent)' : 'var(--bg4)'};
                    font-size:11px;display:flex;align-items:center;justify-content:center;
                    color:${isAtual ? '#fff' : '#a0a4b0'};flex-shrink:0">${pautaReuniao.indexOf(d)+1}</div>
        <div style="width:7px;height:7px;border-radius:50%;background:${cor};flex-shrink:0"></div>
        <div style="flex:1;min-width:0">
          <div style="font-size:12px;color:${isAtual ? '#fff' : '#c0c4d0'};font-weight:${isAtual?'500':'400'};
                      white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${d.titulo || '—'}</div>
          <div style="font-size:11px;color:#a0a4b0">${d.responsavel || '—'}</div>
        </div>
        ${temNota ? '<span style="font-size:10px;color:var(--green)">✓</span>' : ''}
      </div>`;
  }).join('');
}

function renderResumo() {
  const el = document.getElementById('r-resumo');
  if (!el) return;
  const total      = pautaReuniao.length;
  const discutidas = pautaIndex;
  const atualizadas = Object.keys(pautaUpdates).length;
  const atrasadas  = pautaReuniao.filter(isAtrasada).length;
  el.innerHTML = `
    <div style="background:var(--bg3);border-radius:var(--radius-sm);padding:8px;text-align:center">
      <div style="font-size:11px;color:#a0a4b0;margin-bottom:3px">Discutidas</div>
      <div style="font-size:18px;font-weight:600;color:var(--green)">${discutidas}</div>
    </div>
    <div style="background:var(--bg3);border-radius:var(--radius-sm);padding:8px;text-align:center">
      <div style="font-size:11px;color:#a0a4b0;margin-bottom:3px">Restantes</div>
      <div style="font-size:18px;font-weight:600;color:#e0e2ea">${total - discutidas}</div>
    </div>
    <div style="background:var(--bg3);border-radius:var(--radius-sm);padding:8px;text-align:center">
      <div style="font-size:11px;color:#a0a4b0;margin-bottom:3px">Atualizadas</div>
      <div style="font-size:18px;font-weight:600;color:var(--accent)">${atualizadas}</div>
    </div>
    <div style="background:var(--bg3);border-radius:var(--radius-sm);padding:8px;text-align:center">
      <div style="font-size:11px;color:#a0a4b0;margin-bottom:3px">Atrasadas</div>
      <div style="font-size:18px;font-weight:600;color:var(--red)">${atrasadas}</div>
    </div>`;
}
// ============================================================
//  MÓDULO FÉRIAS — integrado ao CGEG Demandas + Firebase
//  Adicionar ao final do app_v6.js
// ============================================================

// ── Constantes ───────────────────────────────────────────────
const FER_YEAR  = 2027;
const FER_MAX   = 30;
const FER_MESES = ['Janeiro','Fevereiro','Março','Abril','Maio','Junho',
                   'Julho','Agosto','Setembro','Outubro','Novembro','Dezembro'];
const FER_HOL   = {
  '01-01':'Confraternização','01-25':'Aniv. São Paulo',
  '02-08':'Carnaval*','02-09':'Carnaval*',
  '03-26':'Paixão de Cristo','04-21':'Tiradentes',
  '05-01':'Dia do Trabalho','05-27':'Corpus Christi*',
  '07-09':'Rev. Constitucionalista','09-07':'Independência',
  '10-12':'N. Sra. Aparecida','11-02':'Finados',
  '11-15':'Proclamação da República','11-20':'Consciência Negra',
  '12-25':'Natal'
};
const FER_PAL = [
  '#6a4bc4','#0b7d6f','#2a9bb8','#1f5f99','#3fae7c',
  '#c2610f','#b8336a','#e0a31a','#8a5a2b','#4f7a1f',
  '#d1495b','#00798c','#7d5ba6','#5c6b73'
];

// ── Estado local ─────────────────────────────────────────────
let ferSetores  = [];   // [{id, name, color}]
let ferMembros  = [];   // [{id, name, sector, subOf, exit, color, role}]
let ferPeriodos = {};   // { memberId: [{id, s, e}] }
let ferLog      = [];
let ferView     = 'm';
let ferMonth    = new Date().getMonth();
let ferSel      = null; // { mid, a }  — seleção de período pelo calendário
let ferHidS     = new Set();
let ferSelP     = new Set();

// ── Referências Firestore ─────────────────────────────────────
function ferCol(name) { return db.collection(name); }

// ── Inicialização ─────────────────────────────────────────────
async function ferInit() {
  const sumEl = document.getElementById('fer-sum');
  try {
    await ferCarregarDados();
    ferRenderFilters();
    ferRender();
    ferEscutarMudancas();
  } catch(err) {
    console.error('[Férias] Erro na inicialização:', err);
    if (sumEl) sumEl.textContent = 'Erro ao carregar: ' + err.message;
  }
}

async function ferCarregarDados() {
  // Setores
  try {
    const sSnap = await ferCol('ferias_setores').orderBy('order').get();
    ferSetores = sSnap.docs.map(d => ({ id: d.id, ...d.data() }));
  } catch(e) {
    const sSnap = await ferCol('ferias_setores').get();
    ferSetores = sSnap.docs.map(d => ({ id: d.id, ...d.data() }));
  }

  // Membros
  const mSnap = await ferCol('ferias_membros').get();
  ferMembros = mSnap.docs.map(d => ({ id: d.id, ...d.data() }));

  // Períodos
  const pSnap = await ferCol('ferias_periodos').get();
  ferPeriodos = {};
  pSnap.docs.forEach(d => {
    const { memberId, s, e } = d.data();
    if (!ferPeriodos[memberId]) ferPeriodos[memberId] = [];
    ferPeriodos[memberId].push({ id: d.id, s, e });
  });

  // Log (sem orderBy pra não exigir índice)
  try {
    const lSnap = await ferCol('ferias_log').get();
    ferLog = lSnap.docs.map(d => d.data().txt);
  } catch(e) { ferLog = []; }

  // Se banco vazio, popula com dados iniciais
  if (ferSetores.length === 0) await ferPopularDadosIniciais();
}

function ferEscutarMudancas() {
  // Escuta em tempo real
  ferCol('ferias_setores').onSnapshot(() => ferCarregarDados().then(() => ferRender()));
  ferCol('ferias_membros').onSnapshot(() => ferCarregarDados().then(() => ferRender()));
  ferCol('ferias_periodos').onSnapshot(() => ferCarregarDados().then(() => ferRender()));
}

// ── Popular dados iniciais ────────────────────────────────────
async function ferPopularDadosIniciais() {
  const batch = db.batch();

  // Setores
  const setoresIniciais = [
    { id: 'chefia', name: 'Coordenadoria de Gestão Estratégica e Governança', color: '#5b3fa8', order: 0 },
    { id: 'proc',   name: 'Departamento de Processos',  color: '#0b7d6f', order: 1 },
    { id: 'proj',   name: 'Departamento de Projetos',   color: '#c2610f', order: 2 },
  ];
  setoresIniciais.forEach(s => {
    const ref = ferCol('ferias_setores').doc(s.id);
    batch.set(ref, s);
  });

  // Membros
  const membrosIniciais = [
    { id: 'm0', name: 'Maria Deusilene', sector: 'chefia', subOf: null, exit: null, color: '#6a4bc4', role: 'Chefe de Coordenadoria' },
    { id: 'm1', name: 'Diego',           sector: 'proc',  subOf: null, exit: null, color: '#0b7d6f', role: '' },
    { id: 'm2', name: 'João',            sector: 'proc',  subOf: null, exit: null, color: '#2a9bb8', role: '' },
    { id: 'm3', name: 'Tatiane',         sector: 'proc',  subOf: 'm4', exit: null, color: '#1f5f99', role: '' },
    { id: 'm4', name: 'Thais',           sector: 'proc',  subOf: 'm0', exit: null, color: '#3fae7c', role: 'Chefe de Departamento' },
    { id: 'm5', name: 'Bernardo',        sector: 'proj',  subOf: null, exit: null, color: '#c2610f', role: '' },
    { id: 'm6', name: 'Cassia',          sector: 'proj',  subOf: null, exit: null, color: '#b8336a', role: 'Chefe de Departamento' },
    { id: 'm7', name: 'Giovanna',        sector: 'proj',  subOf: 'm6', exit: null, color: '#e0a31a', role: '' },
    { id: 'm8', name: 'Lizandra',        sector: 'proj',  subOf: null, exit: null, color: '#8a5a2b', role: '' },
  ];
  membrosIniciais.forEach(m => {
    const ref = ferCol('ferias_membros').doc(m.id);
    batch.set(ref, m);
  });

  // Períodos iniciais (do sisteminha original)
  const periodosIniciais = [
    { memberId:'m1', s:'2027-07-05', e:'2027-07-14' },
    { memberId:'m1', s:'2027-09-08', e:'2027-09-24' },
    { memberId:'m1', s:'2027-12-06', e:'2027-12-08' },
    { memberId:'m2', s:'2027-04-12', e:'2027-04-20' },
    { memberId:'m2', s:'2027-06-14', e:'2027-06-18' },
    { memberId:'m2', s:'2027-11-16', e:'2027-12-01' },
    { memberId:'m3', s:'2027-02-01', e:'2027-02-05' },
    { memberId:'m3', s:'2027-02-10', e:'2027-02-19' },
    { memberId:'m3', s:'2027-08-20', e:'2027-09-03' },
    { memberId:'m4', s:'2027-03-18', e:'2027-03-25' },
    { memberId:'m4', s:'2027-07-12', e:'2027-07-23' },
    { memberId:'m4', s:'2027-10-13', e:'2027-10-22' },
    { memberId:'m5', s:'2027-07-12', e:'2027-07-19' },
    { memberId:'m5', s:'2027-08-09', e:'2027-08-20' },
    { memberId:'m5', s:'2027-11-03', e:'2027-11-12' },
    { memberId:'m6', s:'2027-07-19', e:'2027-08-02' },
    { memberId:'m6', s:'2027-12-06', e:'2027-12-20' },
    { memberId:'m7', s:'2027-03-01', e:'2027-03-12' },
    { memberId:'m7', s:'2027-05-24', e:'2027-05-26' },
    { memberId:'m7', s:'2027-10-13', e:'2027-10-27' },
    { memberId:'m8', s:'2027-03-22', e:'2027-03-25' },
    { memberId:'m8', s:'2027-06-14', e:'2027-07-03' },
    { memberId:'m8', s:'2027-11-16', e:'2027-11-21' },
  ];
  periodosIniciais.forEach(p => {
    const ref = ferCol('ferias_periodos').doc();
    batch.set(ref, p);
  });

  // Log inicial
  const logRef = ferCol('ferias_log').doc();
  batch.set(logRef, { txt: 'Dados iniciais importados do sisteminha de férias.', ts: new Date() });

  await batch.commit();
  await ferCarregarDados();
}

// ── Helpers de data ───────────────────────────────────────────
function ferDi(iso) {
  const T0 = Date.UTC(FER_YEAR,0,1);
  const [a,b,c] = iso.split('-').map(Number);
  return Math.round((Date.UTC(a,b-1,c)-T0)/864e5);
}
function ferDow(iso) { return new Date(iso+'T12:00:00Z').getUTCDay(); }
function ferLen(p)   { return ferDi(p.e)-ferDi(p.s)+1; }
function ferFmt(iso) { return iso.slice(8,10)+'/'+iso.slice(5,7); }
function ferWk(iso)  { const w=ferDow(iso); return w===0||w===6; }
function ferPad(n)   { return String(n).padStart(2,'0'); }
function ferIso(m,d) { return `${FER_YEAR}-${ferPad(m+1)}-${ferPad(d)}`; }
function ferOv(a,b)  { return ferDi(a.s)<=ferDi(b.e)&&ferDi(b.s)<=ferDi(a.e); }

// ── Helpers de estado ─────────────────────────────────────────
function ferMem(id)  { return ferMembros.find(m=>m.id===id); }
function ferSec(id)  { return ferSetores.find(s=>s.id===id)||{name:'—',color:'#888'}; }
function ferPers(m) {
  const list = ferPeriodos[m.id] || [];
  return list;
}
function ferTotal(m) { return ferPers(m).reduce((a,p)=>a+ferLen(p),0); }

function ferPartners(m) {
  const r = [];
  const sub = ferMem(m.subOf);
  if (sub) r.push({ m: sub, txt: `${m.name} substitui ${sub.name}` });
  ferMembros.forEach(o => { if (o.subOf===m.id) r.push({ m:o, txt:`${o.name} substitui ${m.name}` }); });
  return r;
}
function ferSubTxt(m) { return ferPartners(m).map(x=>x.txt).join(' · '); }
function ferPconf(m,p) { return ferPartners(m).filter(x=>(ferPeriodos[x.m.id]||[]).some(q=>ferOv(p,q))); }

function ferVis(m) {
  if (ferHidS.has(m.sector)) return false;
  if (ferSelP.size && !ferSelP.has(m.id)) return false;
  const fs = document.getElementById('fer-filtro-setor')?.value;
  const fm = document.getElementById('fer-filtro-membro')?.value;
  if (fs && m.sector !== fs) return false;
  if (fm && m.id !== fm) return false;
  return true;
}

// ── Validação ─────────────────────────────────────────────────
function ferValidate(m, p, skipId) {
  const e = [], w = [];
  if (!m) return { e:['Selecione o integrante.'], w };
  if (!p.s||!p.e) return { e:['Informe início e término.'], w };
  if (p.e < p.s) e.push('Término anterior ao início.');
  if (!p.s.startsWith(FER_YEAR+'-')||!p.e.startsWith(FER_YEAR+'-'))
    e.push(`O período deve estar dentro de ${FER_YEAR}.`);
  if (e.length) return { e, w };
  if (m.exit && p.e > m.exit) e.push(`Ultrapassa a saída (${ferFmt(m.exit)}).`);
  const pers = ferPers(m);
  pers.forEach(q => { if (q.id!==skipId && ferOv(p,q)) e.push(`Sobrepõe período ${ferFmt(q.s)}–${ferFmt(q.e)}.`); });
  const t = pers.reduce((a,q)=>q.id===skipId?a:a+ferLen(q),0)+ferLen(p);
  if (t > FER_MAX) e.push(`Total de ${t} dias — limite é ${FER_MAX}.`);
  ferPconf(m,p).forEach(x => e.push(`Sobrepõe férias de ${x.m.name} (${x.txt}).`));
  if (ferWk(p.s)) w.push(`Início em fim de semana (${ferFmt(p.s)}).`);
  if (ferWk(p.e)) w.push(`Término em fim de semana (${ferFmt(p.e)}).`);
  return { e, w, t };
}

// ── Issues ────────────────────────────────────────────────────
function ferIssues() {
  let over=0,cf=0,we=0;
  ferMembros.forEach(m=>{
    if(ferTotal(m)>FER_MAX) over++;
    ferPers(m).forEach(p=>{
      if(ferWk(p.s)||ferWk(p.e)) we++;
      if(ferPconf(m,p).length) cf++;
    });
  });
  return {over,cf,we};
}

// ── Render principal ──────────────────────────────────────────
function ferRender() {
  if (!document.getElementById('page-ferias')) return;
  ferRenderTop();
  ferRenderFilters();
  ferRenderView();
  ferRenderTabela();
  ferRenderSetores();
}

function ferRenderTop() {
  const I = ferIssues();
  const totalDias = ferMembros.reduce((a,m)=>a+ferTotal(m),0);
  const pend = ferMembros.filter(m=>!m.exit&&!ferPers(m).length).map(m=>m.name);
  const parts = [];
  if (I.over) parts.push(`${I.over} acima do limite`);
  if (I.cf)   parts.push(`${I.cf} sobreposição com substituto`);
  if (I.we)   parts.push(`${I.we} com fim de semana`);

  const sumEl = document.getElementById('fer-sum');
  if (sumEl) {
    sumEl.textContent = (parts.length ? 'Pendências: '+parts.join('; ')+'.' : 'Sem pendências bloqueantes.')
      + (pend.length ? ` Aguardando: ${pend.join(', ')}.` : '');
  }

  const kpisEl = document.getElementById('fer-kpis');
  if (kpisEl) {
    kpisEl.innerHTML = `
      <div class="metric-card"><div class="metric-label">Integrantes ativos</div>
        <div class="metric-value">${ferMembros.filter(m=>!m.exit).length}</div></div>
      <div class="metric-card"><div class="metric-label">Dias programados</div>
        <div class="metric-value">${totalDias}</div></div>
      <div class="metric-card ${I.over+I.cf?'red':''}"><div class="metric-label">Bloqueios</div>
        <div class="metric-value">${I.over+I.cf}</div></div>
      <div class="metric-card ${I.we?'':''}" style="${I.we?'border-color:var(--amber)':''}">
        <div class="metric-label">Alertas fim de semana</div>
        <div class="metric-value" style="${I.we?'color:var(--amber)':''}">${I.we}</div></div>
    `;
  }
}

function ferRenderFilters() {
  const selSetor  = document.getElementById('fer-filtro-setor');
  const selMembro = document.getElementById('fer-filtro-membro');
  if (!selSetor || !selMembro) return;

  const vs = selSetor.value, vm = selMembro.value;

  selSetor.innerHTML = '<option value="">Todos os setores</option>'
    + ferSetores.map(s=>`<option value="${s.id}">${s.name}</option>`).join('');
  selMembro.innerHTML = '<option value="">Todos os integrantes</option>'
    + ferMembros.filter(m=>!m.exit).map(m=>`<option value="${m.id}">${m.name}</option>`).join('');

  if (vs) selSetor.value = vs;
  if (vm) selMembro.value = vm;
}

// ── Calendário ────────────────────────────────────────────────
function ferSetView(v) {
  ferView = v;
  document.getElementById('fer-vM').style.background = v==='m' ? 'var(--accent)' : 'var(--bg2)';
  document.getElementById('fer-vM').style.color      = v==='m' ? '#fff' : 'var(--text)';
  document.getElementById('fer-vY').style.background = v==='y' ? 'var(--accent)' : 'var(--bg2)';
  document.getElementById('fer-vY').style.color      = v==='y' ? '#fff' : 'var(--text)';
  document.getElementById('fer-nav').style.visibility = v==='m' ? 'visible' : 'hidden';
  ferRenderView();
}

function ferNav(dir) {
  ferMonth = (ferMonth + 12 + dir) % 12;
  ferRenderView();
}

function ferRenderView() {
  const lbl = document.getElementById('fer-mlabel');
  if (lbl) lbl.textContent = `${FER_MESES[ferMonth]} ${FER_YEAR}`;
  if (ferView === 'm') ferRenderMes();
  else ferRenderAno();
  ferRenderSel();
}

function ferAbsences(iso) {
  const out=[], bySec={};
  ferMembros.forEach(m=>{
    (ferPeriodos[m.id]||[]).forEach((p,i)=>{
      if (iso>=p.s && iso<=p.e) {
        bySec[m.sector]=(bySec[m.sector]||0)+1;
        if (ferVis(m)) out.push({m,p,i});
      }
    });
  });
  const crowd = Object.entries(bySec).some(([k,n])=>n>=2&&!ferHidS.has(k));
  return {out, crowd};
}

function ferRenderMes() {
  const off = new Date(Date.UTC(FER_YEAR,ferMonth,1)).getUTCDay();
  const nd  = new Date(Date.UTC(FER_YEAR,ferMonth+1,0)).getUTCDate();
  const dias = ['Dom','Seg','Ter','Qua','Qui','Sex','Sáb'];

  let h = `<div style="display:grid;grid-template-columns:repeat(7,minmax(0,1fr));border:1px solid var(--border);border-radius:12px;overflow:hidden;background:var(--border);gap:1px">`;
  h += dias.map(d=>`<div style="background:var(--bg3);font-size:12px;color:#a0a4b0;padding:6px 8px;text-align:center;font-weight:600;text-transform:uppercase;letter-spacing:0.04em">${d}</div>`).join('');

  for (let i=0;i<off;i++) h+=`<div style="background:var(--bg);min-height:100px"></div>`;

  for (let d=1;d<=nd;d++) {
    const iso=ferIso(ferMonth,d), w=ferDow(iso), {out,crowd}=ferAbsences(iso), hol=FER_HOL[iso.slice(5)];
    const we=w===0||w===6;
    h+=`<div style="background:var(--bg2);min-height:100px;padding:5px;display:flex;flex-direction:column;gap:3px;cursor:pointer;position:relative${crowd?';outline:2px solid var(--red);outline-offset:-2px':''}" data-ferd="${iso}" onclick="ferDayClick('${iso}')">`;
    h+=`<div style="font-size:13px;font-weight:600;display:flex;justify-content:space-between;color:${we?'#a0a4b0':'var(--text)'}"><span>${d}</span>${crowd?`<span style="font-size:11px;color:var(--red)">2+</span>`:''}</div>`;
    if (hol) h+=`<div style="font-size:11px;color:var(--amber);line-height:1.2">${hol}</div>`;
    h += out.map(({m,p,i})=>{
      const edge=(iso===p.s||iso===p.e)&&(w===0||w===6);
      const cf=ferPconf(m,p).length;
      const st=ferSubTxt(m);
      return `<button onclick="event.stopPropagation();ferOpenPeriodo('${m.id}',${i})"
        style="font-size:12px;line-height:1.25;padding:2px 5px;border-radius:4px;background:color-mix(in srgb,${m.color} 18%,var(--bg2));border:0;border-left:3px solid ${m.color};white-space:nowrap;overflow:hidden;text-overflow:ellipsis;cursor:pointer;text-align:left;width:100%;color:var(--text)${cf?';outline:1.5px dashed var(--red)':''}"
        title="${m.name}: ${ferFmt(p.s)} a ${ferFmt(p.e)} (${ferLen(p)} dias)${st?' · '+st:''}"
        >${edge?'⚠️ ':''}<span>${m.name}</span></button>`;
    }).join('');
    h+='</div>';
  }

  const rest=(7-(off+nd)%7)%7;
  for(let i=0;i<rest;i++) h+=`<div style="background:var(--bg);min-height:100px"></div>`;
  h+='</div>';
  document.getElementById('fer-view').innerHTML=h;
}

function ferRenderAno() {
  let h='<div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(250px,1fr));gap:14px">';
  for(let k=0;k<12;k++){
    const off=new Date(Date.UTC(FER_YEAR,k,1)).getUTCDay();
    const nd=new Date(Date.UTC(FER_YEAR,k+1,0)).getUTCDate();
    h+=`<div class="card"><h3 style="font-size:14px;margin-bottom:8px;cursor:pointer" onclick="ferGoMes(${k})">${FER_MESES[k]}</h3>`;
    h+=`<div style="display:grid;grid-template-columns:repeat(7,minmax(0,1fr));gap:2px">`;
    ['D','S','T','Q','Q','S','S'].forEach(x=>{ h+=`<div style="font-size:11px;color:#a0a4b0;text-align:center">${x}</div>`; });
    for(let i=0;i<off;i++) h+='<div></div>';
    for(let d=1;d<=nd;d++){
      const iso=ferIso(k,d), w=ferDow(iso), {out,crowd}=ferAbsences(iso), hol=FER_HOL[iso.slice(5)];
      const dots=out.slice(0,5).map(o=>`<span style="width:5px;height:5px;border-radius:50%;background:${o.m.color};display:inline-block"></span>`).join('');
      h+=`<div style="min-height:30px;border-radius:4px;padding:1px;text-align:center;font-size:12px;cursor:pointer;display:flex;flex-direction:column;align-items:center;gap:1px${w===0||w===6?';opacity:.6':''}${hol?';color:var(--amber);font-weight:600':''}${crowd?';box-shadow:inset 0 0 0 1.5px var(--red)':''}" onclick="ferGoMes(${k})">${d}<span style="display:flex;gap:1px;flex-wrap:wrap;justify-content:center">${dots}</span></div>`;
    }
    h+='</div></div>';
  }
  h+='</div>';
  document.getElementById('fer-view').innerHTML=h;
}

function ferGoMes(k) { ferMonth=k; ferSetView('m'); }

// ── Seleção de período pelo calendário ────────────────────────
function ferDayClick(iso) {
  if (!ferSel) {
    ferSel = { mid: null, a: iso };
    ferRenderSel();
    return;
  }
  if (!ferSel.a) { ferSel.a = iso; ferRenderSel(); return; }
  const s = ferSel.a < iso ? ferSel.a : iso;
  const e = ferSel.a < iso ? iso : ferSel.a;
  const mid = ferSel.mid;
  ferSel = null; ferRenderSel();
  ferOpenPeriodoPre(mid||'', { s, e });
}

function ferCancelSel() { ferSel=null; ferRenderSel(); }

function ferRenderSel() {
  const bar = document.getElementById('fer-selbar');
  const txt = document.getElementById('fer-seltxt');
  if (!bar||!txt) return;
  if (!ferSel) { bar.style.display='none'; return; }
  bar.style.display='flex';
  txt.textContent = ferSel.a
    ? `Início: ${ferFmt(ferSel.a)}. Clique no último dia do período.`
    : 'Clique no primeiro dia do período.';
}

// ── Tabela de gestão ──────────────────────────────────────────
function ferRenderTabela() {
  const tb = document.getElementById('fer-tabela');
  if (!tb) return;
  const rows = ferMembros.filter(m=>ferVis(m)).map(m=>{
    const t=ferTotal(m), pers=ferPers(m), st=ferSubTxt(m);
    const chips = pers.map((p,i)=>{
      const cf=ferPconf(m,p).length;
      return `<button onclick="ferOpenPeriodo('${m.id}',${i})"
        style="display:inline-flex;align-items:center;gap:4px;min-height:28px;padding:0 8px;border-radius:6px;border:1px solid ${cf?'var(--red)':'var(--border)'};background:var(--bg3);cursor:pointer;font-size:12px;color:${cf?'var(--red)':'var(--text)'};white-space:nowrap;margin:2px"
        >${ferWk(p.s)||ferWk(p.e)?'⚠️ ':''} ${ferFmt(p.s)}–${ferFmt(p.e)} · ${ferLen(p)}d</button>`;
    }).join('') || '<span style="font-size:13px;color:#a0a4b0">sem períodos</span>';

    return `<tr ${m.exit?'style="opacity:.55"':''}>
      <td><span style="font-weight:600;display:flex;align-items:center;gap:6px">
        <span style="width:10px;height:10px;border-radius:50%;background:${m.color};flex:none"></span>
        ${m.name}${st?` <span style="font-size:11px;color:#a0a4b0" title="${st}">↔</span>`:''}
      </span>${m.role?`<div style="font-size:12px;color:#a0a4b0">${m.role}</div>`:''}</td>
      <td style="font-size:13px">${ferSec(m.sector).name}</td>
      <td style="text-align:right">
        <span style="font-size:13px;padding:2px 8px;border-radius:99px;background:${t>FER_MAX?'var(--red)':t===FER_MAX?'rgba(62,207,142,0.2)':'var(--bg3)'};color:${t>FER_MAX?'#fff':t===FER_MAX?'var(--green)':'var(--text2)'}">${t}/${FER_MAX}</span>
      </td>
      <td>${chips}</td>
      <td>
        <div style="display:flex;gap:6px;flex-wrap:wrap">
          ${!m.exit?`
            <button class="btn btn-ghost btn-sm" onclick="ferOpenPeriodo('${m.id}',null)">+ Período</button>
            <button class="btn btn-ghost btn-sm" onclick="ferOpenMembro('${m.id}')">Editar</button>
          `:`<button class="btn btn-ghost btn-sm" onclick="ferReativar('${m.id}')">Reativar</button>`}
          <button class="btn btn-sm" style="color:var(--red);border-color:var(--red);background:transparent;min-height:28px;padding:0 8px;border-radius:6px;border:1px solid;cursor:pointer;font-size:13px" onclick="ferExcluirMembro('${m.id}')">Excluir</button>
        </div>
      </td>
    </tr>`;
  });
  tb.innerHTML = rows.join('') || '<tr><td colspan="5" style="text-align:center;color:#a0a4b0;padding:20px">Nenhum integrante no filtro.</td></tr>';
}

function ferRenderSetores() {
  const el = document.getElementById('fer-setores');
  if (!el) return;
  el.innerHTML = ferSetores.map(s=>{
    const ms=ferMembros.filter(m=>m.sector===s.id&&!m.exit);
    return `<div class="card" style="border-left:4px solid ${s.color}">
      <div style="font-weight:600;margin-bottom:4px">${s.name}</div>
      <div style="font-size:13px;color:#a0a4b0">${ms.length} integrante${ms.length!==1?'s':''} ativo${ms.length!==1?'s':''}</div>
      <div style="font-size:13px;margin-top:4px">${ms.map(m=>m.name+(m.role?` (${m.role})`:'')).join(', ')||'—'}</div>
      <div style="display:flex;gap:6px;margin-top:10px">
        <button class="btn btn-ghost btn-sm" onclick="ferOpenSetor('${s.id}')">Editar</button>
        ${!ferMembros.some(m=>m.sector===s.id)?`<button class="btn btn-sm" style="color:var(--red);border-color:var(--red);background:transparent;min-height:28px;padding:0 8px;border-radius:6px;border:1px solid;cursor:pointer;font-size:13px" onclick="ferExcluirSetor('${s.id}')">Excluir</button>`:''}
      </div>
    </div>`;
  }).join('');
}

// ── Modal ─────────────────────────────────────────────────────
function ferOpenModal(title, bodyHtml) {
  document.getElementById('fer-modal-title').textContent = title;
  document.getElementById('fer-modal-body').innerHTML = bodyHtml;
  document.getElementById('fer-modal').style.display = 'flex';
}
function ferCloseModal() {
  document.getElementById('fer-modal').style.display = 'none';
  document.getElementById('fer-modal-body').innerHTML = '';
}

// ── Modal Período ─────────────────────────────────────────────
function ferOpenPeriodoPre(mid, pre) {
  _ferOpenPeriodoInterno(mid, null, null, pre);
}
function ferOpenPeriodo(mid, idx) {
  const p = mid && idx!==null ? (ferPeriodos[mid]||[])[idx] : null;
  _ferOpenPeriodoInterno(mid, idx, p ? p.id : null, p);
}

function _ferOpenPeriodoInterno(mid, idx, pid, pre) {
  const isEdit = pid != null;
  const p0 = pre || { s:'', e:'' };

  const membOpts = ferMembros.filter(m=>!m.exit).map(m=>
    `<option value="${m.id}"${m.id===mid?' selected':''}>${m.name} — ${ferSec(m.sector).name}</option>`
  ).join('');

  ferOpenModal(isEdit ? 'Editar período' : 'Programar férias', `
    <div class="form-group">
      <label class="form-label">Integrante</label>
      <select class="form-select" id="fp-m" ${isEdit?'disabled':''}>
        ${!mid?'<option value="">Selecione…</option>':''}
        ${membOpts}
      </select>
    </div>
    <div style="display:grid;grid-template-columns:1fr 1fr;gap:12px">
      <div class="form-group">
        <label class="form-label">Início</label>
        <input class="form-input" type="date" id="fp-s" min="${FER_YEAR}-01-01" max="${FER_YEAR}-12-31" value="${p0.s||''}">
      </div>
      <div class="form-group">
        <label class="form-label">Término</label>
        <input class="form-input" type="date" id="fp-e" min="${FER_YEAR}-01-01" max="${FER_YEAR}-12-31" value="${p0.e||''}">
      </div>
    </div>
    <div id="fp-fb" style="font-size:13px;margin-bottom:12px"></div>
    <div class="form-actions">
      ${isEdit?`<button class="btn btn-ghost btn-sm" style="color:var(--red)" onclick="ferExcluirPeriodo('${mid}','${pid}')">Excluir período</button>`:''}
      <button class="btn btn-ghost" onclick="ferCloseModal()">Cancelar</button>
      <button class="btn btn-primary" id="fp-ok" onclick="ferSalvarPeriodo('${mid||''}','${pid||''}')">Salvar</button>
    </div>
  `);

  ['fp-m','fp-s','fp-e'].forEach(id=>{
    const el=document.getElementById(id);
    if(el) el.addEventListener('input', ()=>ferChkPeriodo(pid));
  });
  ferChkPeriodo(pid);
}

function ferChkPeriodo(skipId) {
  const m = ferMem(document.getElementById('fp-m')?.value);
  const s = document.getElementById('fp-s')?.value;
  const e = document.getElementById('fp-e')?.value;
  const fb = document.getElementById('fp-fb');
  const ok = document.getElementById('fp-ok');
  if (!fb||!ok) return;
  if (!m||!s||!e) { fb.innerHTML=''; ok.disabled=true; return; }
  const r = ferValidate(m,{s,e},skipId);
  let h = r.e.map(x=>`<div style="color:var(--red);margin-bottom:4px">⛔ ${x}</div>`).join('')
        + r.w.map(x=>`<div style="color:var(--amber);margin-bottom:4px">⚠️ ${x}</div>`).join('');
  if (!r.e.length && r.t) h+=`<div style="color:var(--green)">✓ ${ferLen({s,e})} dias · total ${r.t}/${FER_MAX}</div>`;
  fb.innerHTML=h;
  ok.disabled=r.e.length>0;
}

async function ferSalvarPeriodo(mid, pid) {
  const mId = mid || document.getElementById('fp-m')?.value;
  const s   = document.getElementById('fp-s')?.value;
  const e   = document.getElementById('fp-e')?.value;
  const m   = ferMem(mId);
  if (!m||!s||!e) return;
  const r = ferValidate(m,{s,e},pid||null);
  if (r.e.length) return;

  if (pid) {
    await ferCol('ferias_periodos').doc(pid).update({ s, e });
    await ferCommit(`${m.name}: período alterado para ${ferFmt(s)}–${ferFmt(e)}`);
  } else {
    await ferCol('ferias_periodos').add({ memberId: mId, s, e });
    await ferCommit(`${m.name}: férias programadas ${ferFmt(s)}–${ferFmt(e)}`);
  }
  ferCloseModal();
  toast('Período salvo com sucesso!');
}

async function ferExcluirPeriodo(mid, pid) {
  if (!confirm('Excluir este período?')) return;
  const m = ferMem(mid);
  await ferCol('ferias_periodos').doc(pid).delete();
  await ferCommit(`${m?.name||mid}: período excluído`);
  ferCloseModal();
  toast('Período excluído.');
}

// ── Modal Membro ──────────────────────────────────────────────
function ferOpenMembro(mid) {
  const m = mid ? ferMem(mid) : { name:'', sector: ferSetores[0]?.id||'', subOf:null, role:'' };
  const setOpts = ferSetores.map(s=>`<option value="${s.id}"${s.id===m?.sector?' selected':''}>${s.name}</option>`).join('');
  const memOpts = (none) => (none?`<option value="">${none}</option>`:'')
    + ferMembros.filter(o=>!o.exit&&o.id!==mid).map(o=>`<option value="${o.id}"${o.id===m?.subOf?' selected':''}>${o.name}</option>`).join('');
  const curSub = mid ? ferMembros.find(o=>o.subOf===mid) : null;
  const memOptsB = (none) => (none?`<option value="">${none}</option>`:'')
    + ferMembros.filter(o=>!o.exit&&o.id!==mid).map(o=>`<option value="${o.id}"${o.id===curSub?.id?' selected':''}>${o.name}</option>`).join('');

  ferOpenModal(mid ? 'Editar integrante' : 'Incluir integrante', `
    <div class="form-group"><label class="form-label">Nome</label>
      <input class="form-input" id="fm2-n" value="${m?.name||''}" autocomplete="off"></div>
    <div class="form-group"><label class="form-label">Cargo / função (opcional)</label>
      <input class="form-input" id="fm2-r" value="${m?.role||''}" placeholder="Ex.: Chefe de Departamento" autocomplete="off"></div>
    <div class="form-group"><label class="form-label">Setor</label>
      <select class="form-select" id="fm2-s">${setOpts}</select></div>
    <div class="form-group"><label class="form-label">Substitui quem? (opcional)</label>
      <select class="form-select" id="fm2-u">${memOpts('Ninguém')}</select></div>
    <div class="form-group"><label class="form-label">Quem substitui esta pessoa? (opcional)</label>
      <select class="form-select" id="fm2-b">${memOptsB('Ninguém')}</select></div>
    <div id="fm2-fb" style="font-size:13px;margin-bottom:12px"></div>
    <div class="form-actions">
      <button class="btn btn-ghost" onclick="ferCloseModal()">Cancelar</button>
      <button class="btn btn-primary" id="fm2-ok" onclick="ferSalvarMembro('${mid||''}')">Salvar</button>
    </div>
  `);
  ['fm2-n','fm2-s','fm2-u','fm2-b'].forEach(id=>{
    document.getElementById(id)?.addEventListener('input', ferChkMembro);
  });
  ferChkMembro();
}

function ferChkMembro() {
  const n = document.getElementById('fm2-n')?.value.trim();
  const fb = document.getElementById('fm2-fb');
  const ok = document.getElementById('fm2-ok');
  if (!fb||!ok) return;
  const e=[];
  if (!n) e.push('Informe o nome.');
  fb.innerHTML = e.map(x=>`<div style="color:var(--red)">${x}</div>`).join('');
  ok.disabled = e.length>0;
}

async function ferSalvarMembro(mid) {
  const n    = document.getElementById('fm2-n')?.value.trim();
  const role = document.getElementById('fm2-r')?.value.trim()||'';
  const sid  = document.getElementById('fm2-s')?.value;
  const u    = document.getElementById('fm2-u')?.value||null;
  const b    = document.getElementById('fm2-b')?.value||null;
  if (!n||!sid) return;

  const usedColors = new Set(ferMembros.map(o=>o.color));
  const color = mid ? (ferMem(mid)?.color||FER_PAL[0]) : (FER_PAL.find(c=>!usedColors.has(c))||FER_PAL[ferMembros.length%FER_PAL.length]);

  if (mid) {
    await ferCol('ferias_membros').doc(mid).update({ name:n, role, sector:sid, subOf:u });
  } else {
    const newRef = ferCol('ferias_membros').doc();
    await newRef.set({ name:n, role, sector:sid, subOf:u, exit:null, color });
    if (b) await ferCol('ferias_membros').doc(b).update({ subOf: newRef.id });
  }
  if (b && mid) await ferCol('ferias_membros').doc(b).update({ subOf: mid });

  await ferCommit(mid ? `${n}: cadastro atualizado` : `${n}: incluído(a)`);
  ferCloseModal();
  toast(mid ? 'Integrante atualizado.' : 'Integrante incluído.');
}

async function ferReativar(mid) {
  const m = ferMem(mid);
  await ferCol('ferias_membros').doc(mid).update({ exit: null });
  await ferCommit(`${m?.name||mid}: reativado(a)`);
  toast('Integrante reativado.');
}

async function ferExcluirMembro(mid) {
  const m = ferMem(mid);
  if (!confirm(`Excluir ${m?.name||mid} e todos seus períodos?`)) return;
  const batch = db.batch();
  batch.delete(ferCol('ferias_membros').doc(mid));
  // excluir períodos
  (ferPeriodos[mid]||[]).forEach(p=>batch.delete(ferCol('ferias_periodos').doc(p.id)));
  await batch.commit();
  await ferCommit(`${m?.name||mid}: excluído(a)`);
  toast('Integrante excluído.');
}

// ── Modal Setor ───────────────────────────────────────────────
function ferOpenSetor(sid) {
  const s = sid ? ferSec(sid) : { name:'', color: FER_PAL[(ferSetores.length*3)%FER_PAL.length] };
  let col = s.color;
  ferOpenModal(sid ? 'Editar setor' : 'Incluir setor', `
    <div class="form-group"><label class="form-label">Nome do setor</label>
      <input class="form-input" id="fs2-n" value="${s.name||''}" autocomplete="off"></div>
    <div class="form-group"><label class="form-label">Cor</label>
      <div style="display:flex;flex-wrap:wrap;gap:8px" id="fs2-pal">
        ${FER_PAL.map(c=>`<button onclick="ferSelCor('${c}')" data-fc="${c}" style="width:32px;height:32px;border-radius:50%;background:${c};border:${c===col?'3px solid var(--text)':'3px solid transparent'};cursor:pointer"></button>`).join('')}
      </div>
    </div>
    <div id="fs2-fb" style="font-size:13px;margin-bottom:12px"></div>
    <div class="form-actions">
      <button class="btn btn-ghost" onclick="ferCloseModal()">Cancelar</button>
      <button class="btn btn-primary" id="fs2-ok" onclick="ferSalvarSetor('${sid||''}')">Salvar</button>
    </div>
  `);
  document.getElementById('fs2-n')?.addEventListener('input', ferChkSetor);
  ferChkSetor();
}

function ferSelCor(c) {
  document.querySelectorAll('[data-fc]').forEach(b=>{
    b.style.border = b.dataset.fc===c?'3px solid var(--text)':'3px solid transparent';
  });
}
function ferChkSetor() {
  const n=document.getElementById('fs2-n')?.value.trim();
  const ok=document.getElementById('fs2-ok');
  const fb=document.getElementById('fs2-fb');
  if(!ok||!fb) return;
  const e=[];
  if(!n) e.push('Informe o nome.');
  fb.innerHTML=e.map(x=>`<div style="color:var(--red)">${x}</div>`).join('');
  ok.disabled=e.length>0;
}
async function ferSalvarSetor(sid) {
  const n=document.getElementById('fs2-n')?.value.trim();
  const col=document.querySelector('[data-fc][style*="solid var(--text)"]')?.dataset.fc
           || document.querySelector('[data-fc]')?.dataset.fc;
  if(!n) return;
  if(sid){
    await ferCol('ferias_setores').doc(sid).update({name:n,color:col});
    await ferCommit(`Setor ${n}: atualizado`);
  } else {
    await ferCol('ferias_setores').add({name:n,color:col,order:ferSetores.length});
    await ferCommit(`Setor ${n}: incluído`);
  }
  ferCloseModal();
  toast('Setor salvo.');
}
async function ferExcluirSetor(sid) {
  const s=ferSec(sid);
  if(!confirm(`Excluir setor "${s.name}"?`)) return;
  await ferCol('ferias_setores').doc(sid).delete();
  await ferCommit(`Setor ${s.name}: excluído`);
  toast('Setor excluído.');
}

// ── Log / Commit ──────────────────────────────────────────────
async function ferCommit(txt) {
  await ferCol('ferias_log').add({ txt, ts: firebase.firestore.FieldValue.serverTimestamp() });
}

// ── CSV ───────────────────────────────────────────────────────
function ferCopiarCSV() {
  const rows = [['Integrante','Setor','Substitui','Início','Fim','Dias','Alerta fim de semana']];
  ferMembros.forEach(m=>{
    const pers=ferPers(m), sub=ferMem(m.subOf)?.name||'';
    if(!pers.length) rows.push([m.name,ferSec(m.sector).name,sub,'','','','']);
    pers.forEach(p=>rows.push([m.name,ferSec(m.sector).name,sub,ferFmt(p.s),ferFmt(p.e),ferLen(p),ferWk(p.s)||ferWk(p.e)?'sim':'']));
  });
  const txt=rows.map(r=>r.map(c=>`"${String(c).replace(/"/g,'""')}"`).join(';')).join('\n');
  navigator.clipboard.writeText(txt)
    .then(()=>toast('Dados copiados! Cole no Excel.'))
    .catch(()=>toast('Não foi possível copiar.','error'));
}

// ── Hook na navegação do site ─────────────────────────────────
// Chama ferInit() quando o usuário clica em "Férias" pela primeira vez
let ferIniciado = false;
function ferOnPageShow() {
  if (!ferIniciado) { ferIniciado=true; ferInit(); }
  else ferRender();
}

// ============================================================
//  MÓDULO PRESENÇA — Escala de Home/Presencial
//  Coleção Firestore: presenca_registros
//  Documento: {memberId}_{YYYY-MM-DD}  →  { mid, date, status:'p'|'h' }
// ============================================================

const PRES_MEMBROS = [
  {id:'bernardo', nome:'Bernardo', cor:'#3498db'},
  {id:'cassia',   nome:'Cássia',   cor:'#8e44ad'},
  {id:'diego',    nome:'Diego',    cor:'#9b59b6'},
  {id:'giovanna', nome:'Giovanna', cor:'#e67e22'},
  {id:'joao',     nome:'João',     cor:'#1db97a'},
  {id:'lizandra', nome:'Lizandra', cor:'#f39c12'},
  {id:'maria',    nome:'Maria',    cor:'#e91e63'},
  {id:'matheus',  nome:'Matheus',  cor:'#e74c3c'},
  {id:'tatiane',  nome:'Tatiane',  cor:'#1abc9c'},
  {id:'thais',    nome:'Thais',    cor:'#3b5bff'},
];

const PRES_FERIADOS = {
  '2026-12-25':'Natal',
  '2027-01-01':'Ano Novo',
  '2027-01-25':'Aniversário de SP',
  '2027-02-08':'Carnaval',
  '2027-02-09':'Carnaval',
  '2027-02-10':'Carnaval',
  '2027-03-26':'Sexta-Feira Santa',
  '2027-04-21':'Tiradentes',
  '2027-05-01':'Dia do Trabalho',
  '2027-05-27':'Corpus Christi',
  '2027-07-09':'Revolução Constitucionalista',
  '2027-09-07':'Independência do Brasil',
  '2027-10-12':'N. Sra. Aparecida',
  '2027-10-28':'Dia do Servidor Público',
  '2027-11-02':'Finados',
  '2027-11-15':'Proclamação da República',
  '2027-11-20':'Consciência Negra',
  '2027-12-25':'Natal',
};

// ── Estado interno ───────────────────────────────────────────
let presIniciado   = false;
let presAno        = new Date().getFullYear();
presMes            = new Date().getMonth();   // 0-based
let presEstado     = {};   // key: `${mid}_${YYYY-MM-DD}` → 'p'|'h'
let presUnsubscribe = null;

// helpers
function presDS(d) {
  // Date → 'YYYY-MM-DD'
  return d.toISOString().slice(0,10);
}
function presHoje() { return presDS(new Date()); }
function presIsFds(d) { const dw=d.getDay(); return dw===0||dw===6; }
function presIsFer(ds) { return !!PRES_FERIADOS[ds]; }
function presIsUtil(ds) {
  const d = new Date(ds + 'T12:00:00');
  return !presIsFds(d) && !presIsFer(ds);
}

// ── Férias helper: verifica se membro está de férias num dia ──
function presIsEmFerias(presMid, ds) {
  // presMid = id do PRES_MEMBROS (ex: 'joao', 'cassia'…)
  // Normaliza removendo acentos para comparar com ferMembros.name
  if (!ferMembros || !ferMembros.length) return false;
  const norm = s => s.normalize('NFD').replace(/[̀-ͯ]/g,'').toLowerCase();
  const idNorm = norm(presMid);
  const fm = ferMembros.find(m => m.name && norm(m.name).includes(idNorm));
  if (!fm) return false;
  const periodos = ferPeriodos[fm.id] || [];
  return periodos.some(p => p.s <= ds && ds <= p.e);
}

// ── Firestore helpers ─────────────────────────────────────────
function presCol() {
  return db.collection('presenca_registros');
}

async function presToggle(mid, ds) {
  // Bloqueia clique se o membro estiver de férias
  if (presIsEmFerias(mid, ds)) return;
  const cur = presEstado[`${mid}_${ds}`] || '';
  let prox = '';
  if (cur === '')  prox = 'p';
  else if (cur === 'p') prox = 'h';
  else prox = '';   // 'h' → remove

  const docId = `${mid}_${ds}`;
  if (prox === '') {
    await presCol().doc(docId).delete();
  } else {
    await presCol().doc(docId).set({ mid, date: ds, status: prox });
  }
  // onSnapshot atualiza presEstado e re-renderiza automaticamente
}

// ── Init: carrega mês atual via onSnapshot ─────────────────────
function presInit() {
  presEscutarMes();
  presRenderHeader();
}

function presEscutarMes() {
  if (presUnsubscribe) presUnsubscribe();
  const mesStr = String(presMes + 1).padStart(2,'0');
  const prefixo = `${presAno}-${mesStr}`;
  // Escuta todos os docs deste mês (key começa com 'XXX_YYYY-MM-')
  presUnsubscribe = presCol()
    .where('date', '>=', `${prefixo}-01`)
    .where('date', '<=', `${prefixo}-31`)
    .onSnapshot(snap => {
      // Mantém apenas registros de outros meses + atualiza este
      const keysDoMes = new Set();
      snap.forEach(doc => {
        const { mid, date, status } = doc.data();
        const k = `${mid}_${date}`;
        presEstado[k] = status;
        keysDoMes.add(k);
      });
      // Remove do estado local os que foram deletados no Firebase
      Object.keys(presEstado).forEach(k => {
        const ds = k.split('_')[1];
        if (ds && ds.startsWith(prefixo) && !keysDoMes.has(k)) {
          delete presEstado[k];
        }
      });
      presRenderTabela();
      presRenderLegendaFeriados();
      presUpdateKPIs();
    }, err => {
      console.error('Presença onSnapshot erro:', err);
    });
}

// ── Render cabeçalho (mês label) ─────────────────────────────
function presRenderHeader() {
  const nomes = ['Janeiro','Fevereiro','Março','Abril','Maio','Junho',
                 'Julho','Agosto','Setembro','Outubro','Novembro','Dezembro'];
  const lbl = document.getElementById('pres-mlabel');
  if (lbl) lbl.textContent = `${nomes[presMes]} ${presAno}`;
}

// ── Render tabela ─────────────────────────────────────────────
function presRenderTabela() {
  const thead = document.getElementById('pres-thead');
  const tbody = document.getElementById('pres-tbody');
  if (!thead || !tbody) return;

  const hoje = presHoje();
  const diasDoMes = new Date(presAno, presMes + 1, 0).getDate();

  // Coleta dias do mês
  const dias = [];
  for (let d = 1; d <= diasDoMes; d++) {
    const dt = new Date(presAno, presMes, d);
    const ds = presDS(dt);
    dias.push({ d, ds, dt });
  }

  // ── CABEÇALHO ────────────────────────────────────────────
  const nomeDia = ['Dom','Seg','Ter','Qua','Qui','Sex','Sáb'];
  const thStyle = `padding:6px 4px;text-align:center;font-size:11px;font-weight:600;
    white-space:nowrap;border-bottom:1px solid var(--border);color:var(--text2);
    border-right:1px solid var(--border);min-width:38px;`;
  const thNomeStyle = `padding:8px 14px;text-align:left;font-size:12px;font-weight:600;
    color:var(--text2);border-bottom:1px solid var(--border);border-right:1px solid var(--border);
    position:sticky;left:0;background:var(--bg2);z-index:2;white-space:nowrap;min-width:100px;`;

  let headerHTML = `<tr><th style="${thNomeStyle}">Membro</th>`;
  dias.forEach(({ d, ds, dt }) => {
    const fds = presIsFds(dt);
    const fer = presIsFer(ds);
    const isHoje = ds === hoje;
    let bg = '';
    if (isHoje) bg = 'background:rgba(91,143,255,0.18);color:var(--accent);';
    else if (fds) bg = 'background:rgba(0,0,0,0.15);color:var(--text3);';
    else if (fer) bg = 'background:rgba(240,101,101,0.1);color:var(--red);';
    const title = fer ? ` title="${PRES_FERIADOS[ds]}"` : '';
    headerHTML += `<th style="${thStyle}${bg}"${title}>${d}<br><span style="font-size:9px;font-weight:400">${nomeDia[dt.getDay()]}</span></th>`;
  });
  headerHTML += '</tr>';
  thead.innerHTML = headerHTML;

  // ── BODY ─────────────────────────────────────────────────
  const tdBase = `border-right:1px solid var(--border);border-bottom:1px solid var(--border);padding:3px;text-align:center;`;
  const tdNomeBase = `padding:6px 14px;font-size:13px;border-bottom:1px solid var(--border);
    border-right:1px solid var(--border);position:sticky;left:0;background:var(--bg2);z-index:1;
    white-space:nowrap;`;

  let bodyHTML = '';
  PRES_MEMBROS.forEach(m => {
    bodyHTML += `<tr>`;
    bodyHTML += `<td style="${tdNomeBase}">
      <span style="display:inline-flex;align-items:center;gap:7px">
        <span style="width:8px;height:8px;border-radius:50%;background:${m.cor};flex-shrink:0"></span>
        ${m.nome}
      </span>
    </td>`;
    dias.forEach(({ ds, dt }) => {
      const fds = presIsFds(dt);
      const fer = presIsFer(ds);
      const util = !fds && !fer;
      const isHoje = ds === hoje;
      const emFerias = util && presIsEmFerias(m.id, ds);
      const status = presEstado[`${m.id}_${ds}`] || '';

      if (!util) {
        // fim de semana / feriado — sem botão
        let bg = fds ? 'background:rgba(0,0,0,0.12)' : 'background:rgba(240,101,101,0.07)';
        if (isHoje) bg = 'background:rgba(91,143,255,0.1)';
        bodyHTML += `<td style="${tdBase}${bg}"></td>`;
      } else if (emFerias) {
        // ── DIA DE FÉRIAS — exibe "F" bloqueado ──
        const tdBg = isHoje ? 'background:rgba(91,143,255,0.07);' : 'background:rgba(243,156,18,0.08);';
        bodyHTML += `<td style="${tdBase}${tdBg}" title="${m.nome} — Férias">
          <button disabled
            style="width:30px;height:24px;border-radius:5px;border:none;cursor:not-allowed;
              font-size:11px;font-weight:700;background:#f39c12;color:#fff;
              opacity:0.85;font-family:inherit"
            title="${m.nome} — Férias">
            F
          </button>
        </td>`;
      } else {
        // dia útil normal — botão clicável
        let btnBg, btnColor, btnTxt;
        if (status === 'p') {
          btnBg = '#27ae60'; btnColor = '#fff'; btnTxt = 'P';
        } else if (status === 'h') {
          btnBg = '#e67e22'; btnColor = '#fff'; btnTxt = 'H';
        } else {
          btnBg = 'transparent'; btnColor = 'var(--text3)'; btnTxt = '·';
        }
        const tdBg = isHoje ? 'background:rgba(91,143,255,0.07);' : '';
        bodyHTML += `<td style="${tdBase}${tdBg}">
          <button id="pb_${m.id}_${ds}"
            onclick="presToggle('${m.id}','${ds}')"
            style="width:30px;height:24px;border-radius:5px;border:none;cursor:pointer;
              font-size:11px;font-weight:700;background:${btnBg};color:${btnColor};
              transition:all 0.15s;font-family:inherit"
            title="${m.nome} — ${ds}">
            ${btnTxt}
          </button>
        </td>`;
      }
    });
    bodyHTML += '</tr>';
  });
  tbody.innerHTML = bodyHTML;
}

// ── KPIs ──────────────────────────────────────────────────────
function presUpdateKPIs() {
  const kpis = document.getElementById('pres-kpis');
  const sub  = document.getElementById('pres-sub');
  if (!kpis) return;

  const mesStr = String(presMes + 1).padStart(2,'0');
  const prefixo = `${presAno}-${mesStr}`;
  const diasDoMes = new Date(presAno, presMes + 1, 0).getDate();

  let totalP = 0, totalH = 0, diasUteis = 0;
  for (let d = 1; d <= diasDoMes; d++) {
    const dt = new Date(presAno, presMes, d);
    const ds = `${prefixo}-${String(d).padStart(2,'0')}`;
    if (presIsUtil(ds)) diasUteis++;
  }

  Object.entries(presEstado).forEach(([k, v]) => {
    if (k.includes(`_${prefixo}-`)) {
      if (v === 'p') totalP++;
      else if (v === 'h') totalH++;
    }
  });

  const hoje = presHoje();
  let presenteHoje = [], homeHoje = [];
  PRES_MEMBROS.forEach(m => {
    const st = presEstado[`${m.id}_${hoje}`] || '';
    if (st === 'p') presenteHoje.push(m.nome);
    else if (st === 'h') homeHoje.push(m.nome);
  });

  kpis.innerHTML = `
    <div class="metric-card green">
      <div class="metric-label">Presenciais hoje</div>
      <div class="metric-value" style="font-size:28px">${presenteHoje.length}</div>
      <div style="font-size:11px;color:var(--text3);margin-top:4px">${presenteHoje.join(', ') || '—'}</div>
    </div>
    <div class="metric-card">
      <div class="metric-label">Home office hoje</div>
      <div class="metric-value" style="font-size:28px">${homeHoje.length}</div>
      <div style="font-size:11px;color:var(--text3);margin-top:4px">${homeHoje.join(', ') || '—'}</div>
    </div>
    <div class="metric-card">
      <div class="metric-label">Reg. Presencial no mês</div>
      <div class="metric-value" style="font-size:28px">${totalP}</div>
    </div>
    <div class="metric-card">
      <div class="metric-label">Reg. Home no mês</div>
      <div class="metric-value" style="font-size:28px">${totalH}</div>
    </div>
  `;

  const nomes = ['Janeiro','Fevereiro','Março','Abril','Maio','Junho',
                 'Julho','Agosto','Setembro','Outubro','Novembro','Dezembro'];
  if (sub) sub.textContent = `${nomes[presMes]} ${presAno} · ${diasUteis} dias úteis`;
}

// ── Navegação de mês ──────────────────────────────────────────
function presNavMes(delta) {
  presMes += delta;
  if (presMes < 0)  { presMes = 11; presAno--; }
  if (presMes > 11) { presMes = 0;  presAno++; }
  presRenderHeader();
  presRenderLegendaFeriados();
  presEscutarMes();
}

function presIrHoje() {
  const ag = new Date();
  presAno = ag.getFullYear();
  presMes = ag.getMonth();
  presRenderHeader();
  presRenderLegendaFeriados();
  presEscutarMes();
}

// ── Legenda de feriados do mês ────────────────────────────────
function presRenderLegendaFeriados() {
  const el = document.getElementById('pres-feriados-legenda');
  if (!el) return;
  const mesStr = String(presMes + 1).padStart(2,'0');
  const prefixo = `${presAno}-${mesStr}`;
  const ferDoMes = Object.entries(PRES_FERIADOS)
    .filter(([ds]) => ds.startsWith(prefixo))
    .sort(([a],[b]) => a.localeCompare(b));
  if (!ferDoMes.length) { el.innerHTML = ''; return; }
  el.innerHTML = ferDoMes.map(([ds, nome]) => {
    const dia = parseInt(ds.split('-')[2]);
    return `<span style="display:inline-flex;align-items:center;gap:5px;font-size:12px;
      background:rgba(240,101,101,0.1);border:1px solid rgba(240,101,101,0.25);
      color:var(--red);padding:3px 10px;border-radius:99px;">
      <strong>${dia}</strong> ${nome}
    </span>`;
  }).join('');
}

// ── Hook de navegação ─────────────────────────────────────────
function presOnPageShow() {
  // Garante que os dados de férias estejam carregados (para exibir "F")
  if (!ferIniciado) { ferIniciado = true; ferInit(); }

  if (!presIniciado) {
    presIniciado = true;
    presInit();
  } else {
    presRenderHeader();
    presRenderTabela();
    presRenderLegendaFeriados();
    presUpdateKPIs();
  }
}
