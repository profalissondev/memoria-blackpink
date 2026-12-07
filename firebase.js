/* =========================================================
   firebase.js — Ranking no Cloud Firestore
   ---------------------------------------------------------
   - Usa o Firebase Web SDK modular direto do CDN do gstatic.
   - O SDK é carregado com import() dinâmico: se o CDN ou a rede
     falharem, o jogo continua funcionando normalmente.
   - Toda pontuação também é guardada no localStorage, que serve
     de ranking reserva quando o Firebase não está disponível.
   ========================================================= */

// Versão do Firebase Web SDK (troque aqui para atualizar tudo de uma vez)
const FIREBASE_VERSION = '12.6.0';
const CDN = `https://www.gstatic.com/firebasejs/${FIREBASE_VERSION}`;

// ⚠️ COLE AQUI O SEU BLOCO firebaseConfig (Console do Firebase →
// Configurações do projeto → Seus apps → SDK setup and configuration)
const firebaseConfig = {
  apiKey: "AIzaSyBqQeUj7egfq8eH6ykzJ670nXh23I-cnpk",
  authDomain: "memoria-blackpink.firebaseapp.com",
  projectId: "memoria-blackpink",
  storageBucket: "memoria-blackpink.firebasestorage.app",
  messagingSenderId: "201887005735",
  appId: "1:201887005735:web:7003b0dc1a9fc92dc82202"
};

const COLECAO = 'ranking';
const CHAVE_LOCAL = 'blackpink-memoria-ranking';
const TEMPO_LIMITE_MS = 8000; // evita que o jogo fique "esperando" a rede para sempre

/* ---------------------------------------------------------
   Utilitários internos
   --------------------------------------------------------- */

// Verifica se o firebaseConfig já foi preenchido
function configPreenchida() {
  return Object.values(firebaseConfig).every((v) => v && !String(v).includes('COLE_AQUI'));
}

// Rejeita a promessa se ela demorar mais que o limite
function comTempoLimite(promessa, ms = TEMPO_LIMITE_MS) {
  return Promise.race([
    promessa,
    new Promise((_, rejeitar) =>
      setTimeout(() => rejeitar(Object.assign(new Error('timeout'), { code: 'timeout' })), ms)
    ),
  ]);
}

// Converte erros técnicos em mensagens amigáveis
function mensagemAmigavel(erro) {
  const codigo = erro?.code || '';
  if (codigo === 'nao-configurado') return 'Ranking online desativado (Firebase não configurado). Mostrando ranking deste aparelho.';
  if (!navigator.onLine) return 'Você está sem internet. Mostrando ranking deste aparelho.';
  if (codigo === 'timeout' || codigo === 'unavailable') return 'O servidor do ranking não respondeu. Mostrando ranking deste aparelho.';
  if (codigo === 'permission-denied') return 'Sem permissão para acessar o ranking online. Mostrando ranking deste aparelho.';
  return 'Não foi possível acessar o ranking online. Mostrando ranking deste aparelho.';
}

// Normaliza o nome: sem espaços sobrando e no máximo 20 caracteres
function limparNome(nome) {
  return String(nome || '').trim().slice(0, 20) || 'Anônimo';
}

// Ordena por menos jogadas e, no empate, menor tempo
function ordenar(lista) {
  return [...lista].sort((a, b) => a.jogadas - b.jogadas || a.tempo - b.tempo);
}

/* ---------------------------------------------------------
   Ranking local (reserva)
   --------------------------------------------------------- */

function lerLocal() {
  try {
    return JSON.parse(localStorage.getItem(CHAVE_LOCAL)) || [];
  } catch {
    return [];
  }
}

function salvarLocal(pontuacao) {
  try {
    const lista = ordenar([...lerLocal(), pontuacao]).slice(0, 10);
    localStorage.setItem(CHAVE_LOCAL, JSON.stringify(lista));
  } catch {
    // localStorage indisponível (ex.: modo privado): apenas ignora
  }
}

/* ---------------------------------------------------------
   Conexão com o Firestore (carregada sob demanda, uma vez só)
   --------------------------------------------------------- */

let conexao = null;

function obterFirestore() {
  if (!configPreenchida()) {
    return Promise.reject(Object.assign(new Error('Firebase não configurado'), { code: 'nao-configurado' }));
  }
  if (!conexao) {
    conexao = comTempoLimite(
      Promise.all([import(`${CDN}/firebase-app.js`), import(`${CDN}/firebase-firestore.js`)])
    )
      .then(([appSdk, fs]) => {
        const app = appSdk.initializeApp(firebaseConfig);
        return { db: fs.getFirestore(app), fs };
      })
      .catch((erro) => {
        conexao = null; // permite tentar de novo na próxima chamada
        throw erro;
      });
  }
  return conexao;
}

/* ---------------------------------------------------------
   API pública
   --------------------------------------------------------- */

/**
 * Salva uma pontuação no ranking.
 * @param {{nome: string, jogadas: number, tempo: number}} dados
 * @returns {Promise<{online: boolean, mensagem: string}>}
 */
export async function salvarPontuacao({ nome, jogadas, tempo }) {
  const pontuacao = {
    nome: limparNome(nome),
    jogadas: Number(jogadas),
    tempo: Math.max(1, Number(tempo)), // em segundos (mínimo 1, como exigem as regras)
  };

  // Sempre guarda localmente (garante que o jogador veja sua pontuação)
  salvarLocal({ ...pontuacao, data: Date.now() });

  // Mesmos limites das regras do Firestore: fora deles o servidor recusaria
  const valida =
    Number.isInteger(pontuacao.jogadas) && pontuacao.jogadas >= 8 && pontuacao.jogadas <= 500 &&
    Number.isInteger(pontuacao.tempo) && pontuacao.tempo >= 1 && pontuacao.tempo <= 3600;
  if (!valida) {
    return { online: false, mensagem: 'Partida fora dos limites do ranking online (máx. 500 jogadas e 1 hora). Salva só neste aparelho.' };
  }

  try {
    const { db, fs } = await obterFirestore();
    await comTempoLimite(
      fs.addDoc(fs.collection(db, COLECAO), { ...pontuacao, data: fs.serverTimestamp() })
    );
    return { online: true, mensagem: 'Pontuação salva no ranking! 💖' };
  } catch (erro) {
    console.warn('[ranking] Falha ao salvar no Firebase:', erro);
    return { online: false, mensagem: mensagemAmigavel(erro).replace('Mostrando ranking', 'Pontuação salva no ranking') };
  }
}

/**
 * Carrega as 10 melhores pontuações (menos jogadas; empate → menor tempo).
 * @returns {Promise<{lista: Array<{nome: string, jogadas: number, tempo: number}>, online: boolean, mensagem: string}>}
 */
export async function carregarTop10() {
  try {
    const { db, fs } = await obterFirestore();
    const ref = fs.collection(db, COLECAO);
    let docs;

    try {
      // Consulta ideal: exige o índice composto (jogadas ↑, tempo ↑)
      const consulta = fs.query(ref, fs.orderBy('jogadas'), fs.orderBy('tempo'), fs.limit(10));
      docs = (await comTempoLimite(fs.getDocs(consulta))).docs;
    } catch (erro) {
      if (erro?.code !== 'failed-precondition') throw erro;
      // Índice composto ainda não criado: o link para criá-lo aparece na mensagem do erro.
      console.warn('[ranking] Crie o índice composto (jogadas ↑, tempo ↑):', erro.message);
      // Plano B: ordena só por jogadas no servidor e desempata no navegador
      const consulta = fs.query(ref, fs.orderBy('jogadas'), fs.limit(50));
      docs = (await comTempoLimite(fs.getDocs(consulta))).docs;
    }

    const lista = ordenar(
      docs.map((d) => {
        const { nome, jogadas, tempo } = d.data();
        return { nome: limparNome(nome), jogadas: Number(jogadas), tempo: Number(tempo) };
      })
    ).slice(0, 10);

    return { lista, online: true, mensagem: '' };
  } catch (erro) {
    console.warn('[ranking] Falha ao carregar do Firebase:', erro);
    return { lista: ordenar(lerLocal()).slice(0, 10), online: false, mensagem: mensagemAmigavel(erro) };
  }
}
