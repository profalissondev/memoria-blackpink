/* =========================================================
   script.js — Lógica do Jogo da Memória BLACKPINK
   ========================================================= */

import { salvarPontuacao, carregarTop10 } from './firebase.js';

/* ---------------------------------------------------------
   Definição das 8 cartas (cada uma vira um par)
   tipo "integrante": mostra inicial + nome
   tipo "simbolo": mostra emoji + legenda
   tipo "lightstick": desenhado em CSS
   --------------------------------------------------------- */
const CARTAS = [
  { id: 'jisoo',      tipo: 'integrante', texto: 'Jisoo' },
  { id: 'jennie',     tipo: 'integrante', texto: 'Jennie' },
  { id: 'rose',       tipo: 'integrante', texto: 'Rosé' },
  { id: 'lisa',       tipo: 'integrante', texto: 'Lisa' },
  { id: 'coroa',      tipo: 'simbolo',    texto: 'Coroa',      emoji: '👑' },
  { id: 'coracao',    tipo: 'simbolo',    texto: 'Coração',    emoji: '💖' },
  { id: 'lightstick', tipo: 'lightstick', texto: 'Lightstick' },
  { id: 'microfone',  tipo: 'simbolo',    texto: 'Microfone',  emoji: '🎤' },
];

const TEMPO_DESVIRAR_MS = 1000;

/* ---------------------------------------------------------
   Elementos da página
   --------------------------------------------------------- */
const $ = (id) => document.getElementById(id);

const telaInicial = $('tela-inicial');
const telaJogo = $('tela-jogo');
const formJogador = $('form-jogador');
const inputNome = $('nome-jogador');
const listaRanking = $('lista-ranking');
const avisoRanking = $('ranking-aviso');
const tabuleiro = $('tabuleiro');
const contadorJogadas = $('contador-jogadas');
const cronometro = $('cronometro');
const modal = $('modal-vitoria');

/* ---------------------------------------------------------
   Estado da partida
   --------------------------------------------------------- */
const estado = {
  nome: '',
  primeira: null,     // primeira carta virada da jogada
  segunda: null,      // segunda carta virada da jogada
  bloqueado: false,   // true enquanto 2 cartas estão viradas
  jogadas: 0,
  pares: 0,
  segundos: 0,
  inicio: 0,          // Date.now() do primeiro clique (0 = cronômetro parado)
  intervalo: null,    // id do setInterval do cronômetro
  partida: 0,         // muda a cada partida (invalida timeouts antigos)
  salvando: null,     // promessa do salvamento em andamento
  pedidoRanking: 0,   // descarta respostas antigas do ranking
};

/* ---------------------------------------------------------
   Utilitários
   --------------------------------------------------------- */

// Embaralhamento de Fisher–Yates (distribuição uniforme)
function embaralhar(lista) {
  const copia = [...lista];
  for (let i = copia.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copia[i], copia[j]] = [copia[j], copia[i]];
  }
  return copia;
}

// 75 → "01:15"
function formatarTempo(totalSegundos) {
  const min = String(Math.floor(totalSegundos / 60)).padStart(2, '0');
  const seg = String(totalSegundos % 60).padStart(2, '0');
  return `${min}:${seg}`;
}

// Alterna entre a tela inicial e a do jogo
function mostrarTela(tela) {
  telaInicial.classList.toggle('ativa', tela === telaInicial);
  telaJogo.classList.toggle('ativa', tela === telaJogo);
  window.scrollTo(0, 0);
}

/* ---------------------------------------------------------
   Ranking (tela inicial)
   --------------------------------------------------------- */
async function atualizarRanking() {
  const pedido = ++estado.pedidoRanking;
  listaRanking.innerHTML = '<li class="vazio">Carregando ranking…</li>';
  await estado.salvando; // garante que a última pontuação já entrou no ranking
  const { lista, mensagem } = await carregarTop10();
  if (pedido !== estado.pedidoRanking) return; // chegou uma resposta mais nova

  // Mensagem amigável quando o Firebase falha
  avisoRanking.hidden = !mensagem;
  avisoRanking.textContent = mensagem;

  listaRanking.innerHTML = '';
  if (lista.length === 0) {
    listaRanking.innerHTML = '<li class="vazio">Ninguém jogou ainda. Seja a primeira Blink! 💖</li>';
    return;
  }

  // textContent evita que nomes com HTML sejam interpretados (segurança)
  for (const item of lista) {
    const li = document.createElement('li');
    const nome = document.createElement('span');
    nome.className = 'ranking-nome';
    nome.textContent = item.nome;
    const jogadas = document.createElement('span');
    jogadas.className = 'ranking-info';
    jogadas.textContent = `${item.jogadas} jog.`;
    const tempo = document.createElement('span');
    tempo.className = 'ranking-info';
    tempo.textContent = formatarTempo(item.tempo);
    li.append(nome, jogadas, tempo);
    listaRanking.append(li);
  }
}

/* ---------------------------------------------------------
   Criação das cartas
   --------------------------------------------------------- */

// Monta o conteúdo da frente conforme o tipo da carta
function criarFrente(carta) {
  const frente = document.createElement('div');
  frente.className = 'carta-face carta-frente';

  if (carta.tipo === 'integrante') {
    frente.classList.add('integrante');
    frente.innerHTML = `<span class="carta-inicial">${carta.texto[0]}</span>`;
  } else if (carta.tipo === 'lightstick') {
    // Martelo-lightstick: cabeça com corações + cabo, tudo em CSS
    frente.innerHTML = `
      <div class="lightstick" aria-hidden="true">
        <div class="cabeca">💗💗</div>
        <div class="cabo"></div>
      </div>`;
  } else {
    frente.innerHTML = `<span class="carta-emoji" aria-hidden="true">${carta.emoji}</span>`;
  }

  const legenda = document.createElement('span');
  legenda.className = 'carta-texto';
  legenda.textContent = carta.texto;
  frente.append(legenda);
  return frente;
}

function criarCarta(carta) {
  const botao = document.createElement('button');
  botao.type = 'button';
  botao.className = 'carta';
  botao.dataset.id = carta.id;
  botao.setAttribute('aria-label', 'Carta virada para baixo');

  const interna = document.createElement('div');
  interna.className = 'carta-interna';

  const verso = document.createElement('div');
  verso.className = 'carta-face carta-verso';

  interna.append(verso, criarFrente(carta));
  botao.append(interna);
  botao.addEventListener('click', () => virarCarta(botao, carta));
  return botao;
}

/* ---------------------------------------------------------
   Cronômetro (começa no primeiro clique)
   --------------------------------------------------------- */
// O tempo é calculado pelo relógio (Date.now) e não somando +1 a cada
// tick: setInterval atrasa ou pausa quando a aba fica em segundo plano.
function atualizarCronometro() {
  if (!estado.inicio) return;
  estado.segundos = Math.floor((Date.now() - estado.inicio) / 1000);
  cronometro.textContent = formatarTempo(estado.segundos);
}

function iniciarCronometro() {
  if (estado.inicio) return; // já está rodando
  estado.inicio = Date.now();
  estado.intervalo = setInterval(atualizarCronometro, 250);
}

function pararCronometro() {
  atualizarCronometro(); // registra o tempo exato do momento da parada
  clearInterval(estado.intervalo);
  estado.intervalo = null;
  estado.inicio = 0;
}

/* ---------------------------------------------------------
   Regras do jogo
   --------------------------------------------------------- */
// Encerra a partida atual: para o tempo e invalida timeouts pendentes
// (desvirar cartas, abrir modal, mensagem de salvamento)
function encerrarPartida() {
  pararCronometro();
  estado.partida++;
  estado.bloqueado = true;
}

function novaPartida() {
  encerrarPartida();
  Object.assign(estado, {
    primeira: null,
    segunda: null,
    bloqueado: false,
    jogadas: 0,
    pares: 0,
    segundos: 0,
  });
  contadorJogadas.textContent = '0';
  cronometro.textContent = '00:00';
  modal.hidden = true;

  // Duplica as 8 cartas (16 no total) e embaralha
  tabuleiro.innerHTML = '';
  embaralhar([...CARTAS, ...CARTAS]).forEach((c) => tabuleiro.append(criarCarta(c)));
  mostrarTela(telaJogo);
}

function virarCarta(elemento, carta) {
  // Ignora cliques: tabuleiro bloqueado, carta já virada ou já encontrada
  if (estado.bloqueado) return;
  if (elemento === estado.primeira) return; // clique duplo na mesma carta
  if (elemento.classList.contains('virada') || elemento.classList.contains('encontrada')) return;
  if (!elemento.isConnected) return;        // carta de um tabuleiro antigo

  iniciarCronometro();
  elemento.classList.add('virada');
  elemento.setAttribute('aria-label', carta.texto);

  if (!estado.primeira) {
    estado.primeira = elemento;
    return;
  }

  // Segunda carta: conta a jogada e bloqueia novos cliques
  estado.segunda = elemento;
  estado.bloqueado = true;
  estado.jogadas++;
  contadorJogadas.textContent = String(estado.jogadas);

  verificarPar();
}

function verificarPar() {
  const { primeira, segunda } = estado;

  if (primeira.dataset.id === segunda.dataset.id) {
    // Formou par: mantém as cartas viradas
    primeira.classList.replace('virada', 'encontrada');
    segunda.classList.replace('virada', 'encontrada');
    estado.pares++;
    limparJogada();

    if (estado.pares === CARTAS.length) vencer();
  } else {
    // Não formou par: desvira depois de 1 segundo
    const partida = estado.partida;
    setTimeout(() => {
      if (partida !== estado.partida) return; // partida já foi trocada
      for (const c of [primeira, segunda]) {
        c.classList.remove('virada');
        c.setAttribute('aria-label', 'Carta virada para baixo');
      }
      limparJogada();
    }, TEMPO_DESVIRAR_MS);
  }
}

function limparJogada() {
  estado.primeira = null;
  estado.segunda = null;
  estado.bloqueado = false;
}

/* ---------------------------------------------------------
   Vitória
   --------------------------------------------------------- */
async function vencer() {
  pararCronometro();
  estado.bloqueado = true; // nenhuma carta responde até a próxima partida
  const partida = estado.partida;

  $('modal-nome').textContent = estado.nome;
  $('modal-tempo').textContent = formatarTempo(estado.segundos);
  $('modal-jogadas').textContent = String(estado.jogadas);
  const status = $('modal-status');
  status.textContent = 'Salvando no ranking…';

  // Pequena pausa para a última carta terminar de virar
  setTimeout(() => {
    if (partida !== estado.partida) return; // jogador já saiu/reiniciou
    modal.hidden = false;
    $('botao-jogar-novamente').focus();
  }, 600);

  estado.salvando = salvarPontuacao({
    nome: estado.nome,
    jogadas: estado.jogadas,
    tempo: estado.segundos,
  });
  const resultado = await estado.salvando;
  if (partida === estado.partida) status.textContent = resultado.mensagem;
}

/* ---------------------------------------------------------
   Eventos da interface
   --------------------------------------------------------- */
formJogador.addEventListener('submit', (evento) => {
  evento.preventDefault();
  const nome = inputNome.value.trim().slice(0, 20);
  if (!nome) {
    inputNome.focus();
    return;
  }
  estado.nome = nome;
  try { localStorage.setItem('blackpink-memoria-nome', nome); } catch { /* ignora */ }
  novaPartida();
});

$('botao-jogar-novamente').addEventListener('click', novaPartida);

// Volta para a tela inicial (do modal ou no meio da partida)
function voltarAoInicio() {
  encerrarPartida();
  modal.hidden = true;
  mostrarTela(telaInicial);
  atualizarRanking();
}

$('botao-inicio').addEventListener('click', voltarAoInicio);

$('botao-voltar').addEventListener('click', () => {
  // Confirma antes de abandonar uma partida em andamento
  const emAndamento = estado.jogadas > 0 && estado.pares < CARTAS.length;
  if (emAndamento && !confirm('Sair da partida? O progresso será perdido.')) return;
  voltarAoInicio();
});

/* ---------------------------------------------------------
   Inicialização
   --------------------------------------------------------- */
try { inputNome.value = localStorage.getItem('blackpink-memoria-nome') || ''; } catch { /* ignora */ }
atualizarRanking();
