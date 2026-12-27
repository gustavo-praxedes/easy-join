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
    const entrar = document.createElement("span");
    entrar.className = "entrar";
    entrar.innerHTML = ICONE_VIDEO + "Entrar";
    b.appendChild(entrar);
    b.style.setProperty("--i", i);
    b.addEventListener("click", () => entrar(r, b));
    caixa.appendChild(b);
  });
  renderizarListaConfig(lista);
}

function entrar(r, botao) {
  if (abrindo) return;
  if (!linkValido(r.link)) {
    const aviso = $("aviso");
    aviso.textContent = "Não consegui abrir. Peça ajuda.";
    aviso.classList.add("mostrar");
    setTimeout(() => { aviso.textContent = ""; aviso.classList.remove("mostrar"); }, 4000);
    return;
  }
  abrindo = true;
  if (navigator.vibrate) navigator.vibrate(35);
  document.querySelectorAll(".botao-reuniao").forEach((b) => (b.disabled = true));
  const aviso = $("aviso");
  aviso.classList.remove("mostrar");
  void aviso.offsetWidth;
  aviso.textContent = "Abrindo a reunião...";
  aviso.classList.add("mostrar");
  setTimeout(() => { window.location.href = r.link; }, 350);
  setTimeout(() => {
    abrindo = false;
    document.querySelectorAll(".botao-reuniao").forEach((b) => (b.disabled = false));
    $("aviso").textContent = "";
    $("aviso").classList.remove("mostrar");
  }, 5000);
}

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

function apagar(r) {
  apagarPendente = r;
  $("confirmar-texto").textContent = 'O botão "' + nomeBotao(r) + '" sai da tela principal. O link cadastrado é apagado deste celular.';
  const dlg = $("confirmar-apagar");
  if (typeof dlg.showModal === "function") dlg.showModal();
  else dlg.setAttribute("open", "");
}

$("btn-confirmar-cancelar").addEventListener("click", () => {
  apagarPendente = null;
  $("confirmar-apagar").close();
});

$("btn-confirmar-apagar").addEventListener("click", () => {
  const r = apagarPendente;
  apagarPendente = null;
  $("confirmar-apagar").close();
  if (!r) return;
  salvar(carregar().filter((x) => x.id !== r.id));
  if (editandoId === r.id) cancelarEdicao();
  renderizar();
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
  $("form-msg").textContent = "";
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
}

$("form-reuniao").addEventListener("submit", (e) => {
  e.preventDefault();
  const nome = $("campo-nome").value.trim();
  const link = $("campo-link").value.trim();
  if (!linkValido(link)) {
    $("form-msg").textContent = "Esse link não parece válido. Cole o link completo da reunião.";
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
    $("form-msg").textContent = "Não coube salvar neste celular. Tente uma imagem menor ou remova a imagem.";
    return;
  }
  if (navigator.vibrate) navigator.vibrate(35);
  cancelarEdicao();
  renderizar();
  $("form-msg").textContent = 'Botão "' + nomeFinal + '" salvo.';
});

$("btn-cancelar-edicao").addEventListener("click", cancelarEdicao);
$("btn-config").addEventListener("click", () => mostrarTela(true));

// Configuração fora da tela principal: toque longo em espaço vazio.
let timerLongo = null;
const telaPrincipal = $("tela-principal");
telaPrincipal.addEventListener("pointerdown", (e) => {
  if (e.target.closest(".botao-reuniao")) return;
  timerLongo = setTimeout(() => {
    if (navigator.vibrate) navigator.vibrate(35);
    mostrarTela(true);
  }, 900);
});
["pointerup", "pointercancel", "pointerleave"].forEach((ev) =>
  telaPrincipal.addEventListener(ev, () => clearTimeout(timerLongo)));
telaPrincipal.addEventListener("contextmenu", (e) => {
  if (!e.target.closest(".botao-reuniao")) e.preventDefault();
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
    label.appendChild(input);
    label.appendChild(amostra);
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
    $("form-msg").textContent = "Imagem pronta. Toque em Salvar.";
  };
  img.onerror = () => {
    URL.revokeObjectURL(url);
    $("form-msg").textContent = "Não consegui ler essa imagem. Tente outra.";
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
    $("form-msg").textContent = "Link lido. Nome e imagem são opcionais. Toque em Salvar.";
    $("btn-salvar").focus();
  } else {
    $("form-msg").textContent = "Esse QR code não é um link de reunião. Tente outro ou cole o link.";
  }
}

$("btn-qr-cancelar").addEventListener("click", pararQr);

$("btn-qr").addEventListener("click", async () => {
  $("form-msg").textContent = "";
  if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
    $("form-msg").textContent = "Este aparelho não abriu a câmera aqui. Cole o link no campo acima.";
    return;
  }
  try {
    qrStream = await navigator.mediaDevices.getUserMedia({
      video: { facingMode: "environment" },
      audio: false,
    });
  } catch {
    $("form-msg").textContent = "Não consegui usar a câmera. Cole o link no campo acima.";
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
    $("form-msg").textContent = "Leitura de QR não disponível aqui. Cole o link no campo acima.";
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
