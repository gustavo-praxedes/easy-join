"use strict";

const CHAVE = "reunioes-zoom-botoes-v1";
const $ = (id) => document.getElementById(id);

let editandoId = null;
let imagemAtual = "";
let corAtual = 0;
let abrindo = false;
let apagarPendente = null;
const TOTAL_CORES = 6;
const ICONE_VIDEO = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="2" y="6" width="13" height="12" rx="3"/><path d="m15 10 7-4v12l-7-4"/></svg>';

function carregar() {
  try {
    const lista = JSON.parse(localStorage.getItem(CHAVE) || "[]");
    return Array.isArray(lista) ? lista.filter((r) => r && r.link) : [];
  } catch {
    return [];
  }
}

function salvar(lista) {
  localStorage.setItem(CHAVE, JSON.stringify(lista));
}

let timerFormMsg = null;
function mostrarFormMsg(texto, sucesso) {
  const msg = $("form-msg");
  clearTimeout(timerFormMsg);
  msg.textContent = texto || "";
  msg.classList.toggle("sucesso", !!sucesso && !!texto);
  if (texto && sucesso) timerFormMsg = setTimeout(() => mostrarFormMsg(""), 4500);
}

function nomeBotao(r) {
  return (r.nome || "").trim() || r.nomeAutomatico || "Reunião";
}

function nomeAutomaticoLivre(lista) {
  const usados = new Set(lista.map((r) => nomeBotao(r)));
  let n = 1;
  while (usados.has("Reunião " + n)) n++;
  return "Reunião " + n;
}

function corBotao(r, i) {
  return Number.isInteger(r.cor) ? r.cor % TOTAL_CORES : i % TOTAL_CORES;
}

// Cadastro antigo: fixa cor e nome distinto para não mudar ao reordenar.
function migrar() {
  const lista = carregar();
  let mudou = false;
  lista.forEach((r, i) => {
    if (!r.id) { r.id = Date.now().toString(36) + i + Math.random().toString(36).slice(2, 7); mudou = true; }
    if (!Number.isInteger(r.cor)) { r.cor = i % TOTAL_CORES; mudou = true; }
    if (!(r.nome || "").trim() && !r.nomeAutomatico) {
      r.nomeAutomatico = nomeAutomaticoLivre(lista);
      mudou = true;
    }
  });
  if (mudou) salvar(lista);
  return lista;
}

function linkValido(link) {
  try {
    const u = new URL(link);
    return u.protocol === "https:" || u.protocol === "http:";
  } catch {
    return false;
  }
}

function mostrarTela(config) {
  $("tela-principal").hidden = config;
  $("tela-config").hidden = !config;
  if (!config) pararQr();
}

function renderizar() {
  const lista = carregar();
  const caixa = $("botoes");
  caixa.innerHTML = "";
  lista.forEach((r, i) => {
    const b = document.createElement("button");
    b.className = "botao-reuniao cor-" + corBotao(r, i) + (r.imagem ? " com-imagem" : "");
    b.setAttribute("aria-label", "Entrar: " + nomeBotao(r));
    if (r.imagem) {
      const img = document.createElement("img");
      img.src = r.imagem;
      img.alt = "";
      b.appendChild(img);
    }
    const span = document.createElement("span");
    span.textContent = nomeBotao(r);
    b.appendChild(span);
    const rotuloEntrar = document.createElement("span");
    rotuloEntrar.className = "entrar";
    rotuloEntrar.innerHTML = ICONE_VIDEO + "Entrar";
    b.appendChild(rotuloEntrar);
    b.style.setProperty("--i", i);
    b.addEventListener("click", () => entrar(r, b));
    caixa.appendChild(b);
  });
  renderizarListaConfig(lista);
}

function mostrarAviso(texto) {
  const aviso = $("aviso");
  aviso.textContent = texto || "";
  aviso.classList.toggle("mostrar", !!texto);
}

function liberarBotoes() {
  abrindo = false;
  document.querySelectorAll(".botao-reuniao").forEach((b) => (b.disabled = false));
}

function entrar(r, botao) {
  if (abrindo) return;
  if (!linkValido(r.link)) {
    mostrarAviso("Não consegui abrir. Peça ajuda a quem configurou.");
    return;
  }
  abrindo = true;
  if (navigator.vibrate) navigator.vibrate(35);
  document.querySelectorAll(".botao-reuniao").forEach((b) => (b.disabled = true));
  mostrarAviso("");
  void $("aviso").offsetWidth;
  mostrarAviso("Abrindo a reunião...");
  // Mesma aba: o retorno do Zoom ou de uma falha cai nesta tela.
  setTimeout(() => { window.location.href = r.link; }, 350);
  // Se a página continua visível, a abertura não aconteceu: libera e avisa.
  setTimeout(() => {
    if (document.visibilityState === "visible") {
      liberarBotoes();
      mostrarAviso("Se a reunião não abriu, toque no botão de novo. Se continuar assim, peça ajuda.");
    }
  }, 3000);
}

// Voltou para esta tela (do Zoom ou de uma falha): retorno visível e botão livre.
window.addEventListener("pageshow", () => {
  if (!abrindo) return;
  liberarBotoes();
  mostrarAviso("Você voltou. Para entrar na reunião, toque no botão.");
});

function renderizarListaConfig(lista) {
  const ul = $("lista-config");
  ul.innerHTML = "";
  if (!lista.length) {
    const li = document.createElement("li");
    li.className = "vazio";
    li.textContent = "Nenhum botão cadastrado ainda.";
    ul.appendChild(li);
    return;
  }
  lista.forEach((r, i) => {
    const li = document.createElement("li");
    if (r.imagem) {
      const img = document.createElement("img");
      img.className = "miniatura";
      img.src = r.imagem;
      img.alt = "";
      li.appendChild(img);
    }
    const nome = document.createElement("div");
    nome.className = "nome";
    const ponto = document.createElement("span");
    ponto.className = "ponto cor-" + corBotao(r, i);
    ponto.setAttribute("aria-hidden", "true");
    nome.appendChild(ponto);
    nome.appendChild(document.createTextNode(nomeBotao(r)));
    li.appendChild(nome);

    const acoes = document.createElement("div");
    acoes.className = "acoes";
    const mk = (texto, fn, classe) => {
      const b = document.createElement("button");
      b.type = "button";
      b.textContent = texto;
      if (classe) b.className = classe;
      b.addEventListener("click", fn);
      acoes.appendChild(b);
    };
    mk("Editar", () => iniciarEdicao(r));
    if (i > 0) mk("↑ Subir", () => mover(i, -1));
    if (i < lista.length - 1) mk("↓ Descer", () => mover(i, 1));
    mk("Apagar", () => apagar(r), "apagar");
    li.appendChild(acoes);
    ul.appendChild(li);
  });
}

function mover(i, delta) {
  const lista = carregar();
  const j = i + delta;
  [lista[i], lista[j]] = [lista[j], lista[i]];
  salvar(lista);
  renderizar();
}

function fecharConfirmacao() {
  const dlg = $("confirmar-apagar");
  try { if (dlg.open && typeof dlg.close === "function") dlg.close(); } catch { /* segue */ }
  dlg.removeAttribute("open");
}

function apagar(r) {
  apagarPendente = { id: r.id, nome: nomeBotao(r) };
  $("confirmar-texto").textContent = 'O botão "' + nomeBotao(r) + '" sai da tela principal. O link cadastrado é apagado deste aparelho.';
  const dlg = $("confirmar-apagar");
  fecharConfirmacao();
  try {
    if (typeof dlg.showModal === "function") dlg.showModal();
    else dlg.setAttribute("open", "");
  } catch {
    dlg.setAttribute("open", "");
  }
  $("btn-confirmar-cancelar").focus();
}

$("btn-confirmar-cancelar").addEventListener("click", () => {
  apagarPendente = null;
  fecharConfirmacao();
});

$("btn-confirmar-apagar").addEventListener("click", () => {
  const pendente = apagarPendente;
  apagarPendente = null;
  fecharConfirmacao();
  if (!pendente) return;
  const antes = carregar();
  const depois = antes.filter((x) => x.id !== pendente.id);
  salvar(depois);
  if (editandoId === pendente.id) cancelarEdicao();
  renderizar();
  if (depois.length < antes.length) mostrarFormMsg('Botão "' + pendente.nome + '" apagado.', true);
});

function iniciarEdicao(r) {
  editandoId = r.id;
  $("campo-nome").value = r.nome || "";
  $("campo-link").value = r.link;
  imagemAtual = r.imagem || "";
  corAtual = corBotao(r, carregar().findIndex((x) => x.id === r.id));
  marcarCor();
  mostrarPreviewImagem();
  $("titulo-novo").textContent = "Editar botão";
  $("btn-salvar").textContent = "Salvar alterações";
  $("btn-cancelar-edicao").hidden = false;
  atualizarSalvar();
  mostrarFormMsg("");
  window.scrollTo(0, 0);
}

function cancelarEdicao() {
  editandoId = null;
  imagemAtual = "";
  $("form-reuniao").reset();
  corAtual = corLivre();
  marcarCor();
  mostrarPreviewImagem();
  $("titulo-novo").textContent = "Novo botão";
  $("btn-salvar").textContent = "Salvar botão";
  $("btn-cancelar-edicao").hidden = true;
  atualizarSalvar();
}

function atualizarSalvar() {
  const valido = linkValido($("campo-link").value.trim());
  $("btn-salvar").disabled = !valido;
  $("campo-link").removeAttribute("aria-invalid");
  return valido;
}
$("campo-link").addEventListener("input", atualizarSalvar);

$("form-reuniao").addEventListener("submit", (e) => {
  e.preventDefault();
  const nome = $("campo-nome").value.trim();
  const link = $("campo-link").value.trim();
  if (!linkValido(link)) {
    $("campo-link").setAttribute("aria-invalid", "true");
    mostrarFormMsg(link ? "Esse link não parece válido. Cole o link completo da reunião, começando com https://" : "Falta o link da reunião. Cole o link completo ou leia o QR code.");
    $("campo-link").focus();
    return;
  }
  const lista = carregar();
  let nomeFinal = nome;
  if (editandoId) {
    const r = lista.find((x) => x.id === editandoId);
    if (r) {
      r.nome = nome; r.link = link; r.imagem = imagemAtual; r.cor = corAtual;
      if (!nome && !r.nomeAutomatico) r.nomeAutomatico = nomeAutomaticoLivre(lista);
      nomeFinal = nomeBotao(r);
    }
  } else {
    const novo = { id: Date.now().toString(36) + Math.random().toString(36).slice(2, 7), nome, link, imagem: imagemAtual, cor: corAtual };
    if (!nome) novo.nomeAutomatico = nomeAutomaticoLivre(lista);
    lista.push(novo);
    nomeFinal = nomeBotao(novo);
  }
  try {
    salvar(lista);
  } catch {
    mostrarFormMsg("Não coube salvar neste aparelho. Tente uma imagem menor ou remova a imagem.");
    return;
  }
  if (navigator.vibrate) navigator.vibrate(35);
  cancelarEdicao();
  renderizar();
  mostrarFormMsg('Botão "' + nomeFinal + '" salvo.', true);
});

$("btn-cancelar-edicao").addEventListener("click", cancelarEdicao);
$("btn-config").addEventListener("click", () => mostrarTela(true));

// Configuração fora da tela principal: pressionar e segurar espaço vazio.
// Vale para toque e mouse, em toda a área vazia da tela principal.
let timerLongo = null;
let inicioLongo = null;
const telaPrincipal = $("tela-principal");
function cancelarLongo() {
  clearTimeout(timerLongo);
  timerLongo = null;
  inicioLongo = null;
}
function comecarLongo(e) {
  if (telaPrincipal.hidden) return;
  if (e.target.closest(".botao-reuniao, dialog, #btn-config")) return;
  if (e.button !== undefined && e.button !== 0) return;
  cancelarLongo();
  inicioLongo = { x: e.clientX || 0, y: e.clientY || 0 };
  timerLongo = setTimeout(() => {
    cancelarLongo();
    if (navigator.vibrate) navigator.vibrate(35);
    mostrarTela(true);
  }, 800);
}
function moverLongo(e) {
  if (!inicioLongo) return;
  const dx = (e.clientX || 0) - inicioLongo.x;
  const dy = (e.clientY || 0) - inicioLongo.y;
  if (dx * dx + dy * dy > 144) cancelarLongo();
}
if (window.PointerEvent) {
  document.addEventListener("pointerdown", comecarLongo);
  document.addEventListener("pointermove", moverLongo);
  ["pointerup", "pointercancel"].forEach((ev) => document.addEventListener(ev, cancelarLongo));
} else {
  document.addEventListener("touchstart", (e) => { const t = e.touches[0]; if (t) comecarLongo({ target: e.target, clientX: t.clientX, clientY: t.clientY }); }, { passive: true });
  document.addEventListener("mousedown", comecarLongo);
  ["touchend", "touchcancel", "mouseup"].forEach((ev) => document.addEventListener(ev, cancelarLongo));
}
document.addEventListener("contextmenu", (e) => {
  if (!telaPrincipal.hidden && !e.target.closest(".botao-reuniao")) e.preventDefault();
});

// Cor fixa por botão, escolhida no cadastro.
function corLivre() {
  const usadas = new Set(carregar().map((r) => r.cor));
  for (let i = 0; i < TOTAL_CORES; i++) if (!usadas.has(i)) return i;
  return carregar().length % TOTAL_CORES;
}

function marcarCor() {
  document.querySelectorAll('#cores input[name="cor"]').forEach((input) => {
    input.checked = Number(input.value) === corAtual;
  });
}

function montarCores() {
  const caixa = $("cores");
  const nomes = ["Azul", "Verde", "Laranja", "Roxo", "Vermelho", "Verde-azulado"];
  for (let i = 0; i < TOTAL_CORES; i++) {
    const label = document.createElement("label");
    label.title = nomes[i];
    const input = document.createElement("input");
    input.type = "radio";
    input.name = "cor";
    input.value = i;
    input.setAttribute("aria-label", "Cor " + nomes[i].toLowerCase());
    input.addEventListener("change", () => { corAtual = i; });
    const amostra = document.createElement("span");
    amostra.className = "amostra cor-" + i;
    amostra.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 6 9 17l-5-5"/></svg>';
    const nomeCor = document.createElement("span");
    nomeCor.className = "nome-cor";
    nomeCor.textContent = nomes[i];
    label.appendChild(input);
    label.appendChild(amostra);
    label.appendChild(nomeCor);
    caixa.appendChild(label);
  }
}
$("btn-voltar").addEventListener("click", () => { pararQr(); mostrarTela(false); });


// ---------- Imagem opcional do botão ----------
function mostrarPreviewImagem() {
  $("imagem-preview").hidden = !imagemAtual;
  if (imagemAtual) $("imagem-preview-img").src = imagemAtual;
}

$("btn-remover-imagem").addEventListener("click", () => {
  imagemAtual = "";
  $("campo-imagem").value = "";
  mostrarPreviewImagem();
});

$("campo-imagem").addEventListener("change", () => {
  const arquivo = $("campo-imagem").files[0];
  if (!arquivo) return;
  const url = URL.createObjectURL(arquivo);
  const img = new Image();
  img.onload = () => {
    URL.revokeObjectURL(url);
    const max = 800;
    const escala = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight));
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(img.naturalWidth * escala));
    canvas.height = Math.max(1, Math.round(img.naturalHeight * escala));
    canvas.getContext("2d").drawImage(img, 0, 0, canvas.width, canvas.height);
    imagemAtual = canvas.toDataURL("image/jpeg", 0.82);
    mostrarPreviewImagem();
    mostrarFormMsg("Imagem pronta. Toque em Salvar.");
  };
  img.onerror = () => {
    URL.revokeObjectURL(url);
    mostrarFormMsg("Não consegui ler essa imagem. Tente outra.");
  };
  img.src = url;
});

// ---------- Leitura de QR code ----------
let qrStream = null;
let qrTimer = null;
let qrLib = null;

async function carregarLibQr() {
  if (qrLib) return qrLib;
  await new Promise((resolve, reject) => {
    const s = document.createElement("script");
    s.src = "https://cdn.jsdelivr.net/npm/jsqr@1.4.0/dist/jsQR.js";
    s.onload = resolve;
    s.onerror = reject;
    document.head.appendChild(s);
  });
  qrLib = window.jsQR;
  return qrLib;
}

function pararQr() {
  if (qrTimer) { clearInterval(qrTimer); qrTimer = null; }
  if (qrStream) { qrStream.getTracks().forEach((t) => t.stop()); qrStream = null; }
  $("qr-area").hidden = true;
}

function qrLido(texto) {
  pararQr();
  if (linkValido(texto)) {
    $("campo-link").value = texto;
    atualizarSalvar();
    mostrarFormMsg("Link lido. Nome e imagem são opcionais. Toque em Salvar.");
    $("btn-salvar").focus();
  } else {
    mostrarFormMsg("Esse QR code não é um link de reunião. Tente outro ou cole o link.");
  }
}

$("btn-qr-cancelar").addEventListener("click", pararQr);

$("btn-qr").addEventListener("click", async () => {
  mostrarFormMsg("");
  if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
    mostrarFormMsg("Este aparelho não abriu a câmera aqui. Cole o link no campo acima.");
    return;
  }
  try {
    qrStream = await navigator.mediaDevices.getUserMedia({
      video: { facingMode: "environment" },
      audio: false,
    });
  } catch {
    mostrarFormMsg("Não consegui usar a câmera. Cole o link no campo acima.");
    return;
  }
  const video = $("qr-video");
  video.srcObject = qrStream;
  $("qr-area").hidden = false;
  await video.play().catch(() => {});

  let detector = null;
  if ("BarcodeDetector" in window) {
    try {
      const formatos = await window.BarcodeDetector.getSupportedFormats();
      if (formatos.includes("qr_code")) detector = new window.BarcodeDetector({ formats: ["qr_code"] });
    } catch { detector = null; }
  }
  let jsqr = null;
  if (!detector) {
    try { jsqr = await carregarLibQr(); } catch { jsqr = null; }
  }
  if (!detector && !jsqr) {
    pararQr();
    mostrarFormMsg("Leitura de QR não disponível aqui. Cole o link no campo acima.");
    return;
  }

  const canvas = document.createElement("canvas");
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  qrTimer = setInterval(async () => {
    if (!qrStream || video.readyState < 2) return;
    try {
      if (detector) {
        const codigos = await detector.detect(video);
        if (codigos.length && codigos[0].rawValue) qrLido(codigos[0].rawValue.trim());
      } else {
        canvas.width = video.videoWidth;
        canvas.height = video.videoHeight;
        ctx.drawImage(video, 0, 0);
        const img = ctx.getImageData(0, 0, canvas.width, canvas.height);
        const codigo = jsqr(img.data, img.width, img.height);
        if (codigo && codigo.data) qrLido(codigo.data.trim());
      }
    } catch { /* tenta de novo no próximo ciclo */ }
  }, 250);
});

// ---------- Início ----------
montarCores();
atualizarSalvar();
const inicial = migrar();
corAtual = corLivre();
marcarCor();
renderizar();
if (!inicial.length) {
  $("aviso-primeira-vez").hidden = false;
  mostrarTela(true);
}

if ("serviceWorker" in navigator) {
  navigator.serviceWorker.register("sw.js").catch(() => {});
}
