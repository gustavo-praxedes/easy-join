"use strict";

// Proteção contra mistura de versões: HTML, CSS e JS têm de ser do mesmo pacote.
// Se vier arquivo novo com velho (cache/reinstalação), limpa tudo e recarrega uma vez.
const VERSAO_APP = "0.2.4";
(function conferirVersao() {
  try {
    const meta = document.querySelector('meta[name="app-version"]');
    const css = getComputedStyle(document.documentElement)
      .getPropertyValue("--versao-app").trim().replace(/["']/g, "");
    if ((!meta || meta.content === VERSAO_APP) && (!css || css === VERSAO_APP)) return;
    if (sessionStorage.getItem("easy-join-limpou-cache")) return;
    sessionStorage.setItem("easy-join-limpou-cache", "1");
    const limpar = [];
    if ("caches" in window) limpar.push(caches.keys().then((ks) => Promise.all(ks.map((k) => caches.delete(k)))));
    if ("serviceWorker" in navigator) {
      limpar.push(navigator.serviceWorker.getRegistrations()
        .then((rs) => Promise.all(rs.map((r) => r.unregister()))));
    }
    Promise.allSettled(limpar).then(() => {
      location.replace(location.pathname + "?atualizar=" + Date.now() + location.hash);
    });
    throw new Error("versões misturadas: limpando cache");
  } catch (e) {
    if (e && /versões misturadas/.test(e.message)) throw e;
  }
})();


const CHAVE = "reunioes-zoom-botoes-v1";
const $ = (id) => document.getElementById(id);
$("versao-app").textContent = "Easy Join · versão " + VERSAO_APP;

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
  localStorage.setItem(CHAVE, JSON.stringify(deduplicar(lista)));
}

let timerFormMsg = null;
function mostrarFormMsg(texto, sucesso) {
  const msg = $("form-msg");
  clearTimeout(timerFormMsg);
  msg.textContent = texto || "";
  msg.classList.toggle("sucesso", !!sucesso && !!texto);
  msg.classList.toggle("erro", !!texto && !sucesso);
  msg.setAttribute("role", texto && !sucesso ? "alert" : "status");
  if (texto && sucesso) timerFormMsg = setTimeout(() => mostrarFormMsg(""), 6000);
}

function destinoDoLink(link) {
  const resultado = normalizarLink(link);
  if (!resultado.ok) return "Reunião";
  const u = new URL(resultado.link);
  const host = u.hostname.replace(/^www\./, "");
  const caminho = decodeURIComponent(u.pathname);
  if (host === "zoom.us" || host.endsWith(".zoom.us")) {
    const id = (caminho.match(/\/j\/(\d+)/) || [])[1];
    return id ? "Reunião no Zoom · final " + id.slice(-4) : "Reunião no Zoom";
  }
  if (host === "meet.google.com") {
    const codigo = caminho.split("/").filter(Boolean)[0];
    return codigo ? "Reunião no Google Meet · " + codigo : "Reunião no Google Meet";
  }
  if (host.endsWith("teams.microsoft.com") || host.endsWith("teams.live.com")) return "Reunião no Teams";
  if (host.endsWith("webex.com")) return "Reunião no Webex";
  if (host === "meet.jit.si") {
    const sala = caminho.split("/").filter(Boolean)[0];
    return sala ? "Reunião no Jitsi · " + sala : "Reunião no Jitsi";
  }
  if (host.endsWith("whereby.com")) return "Reunião no Whereby";
  return "Reunião em " + host;
}

function nomeBotao(r) {
  return (r.nome || "").trim() || r.nomeAutomatico || destinoDoLink(r.link);
}

function nomeAutomaticoLivre(lista, link, ignorarId) {
  const base = destinoDoLink(link);
  const usados = new Set(lista.filter((r) => r.id !== ignorarId).map((r) => nomeBotao(r)));
  if (!usados.has(base)) return base;
  let n = 2;
  while (usados.has(base + " (" + n + ")")) n++;
  return base + " (" + n + ")";
}

// Aceita link sem https:// e completa. Quando recusa, explica o motivo em pt-BR.
function normalizarLink(bruto) {
  let texto = String(bruto || "").trim();
  if (!texto) return { ok: false, erro: "Falta o link da reunião. Cole o link completo ou leia o QR code." };
  // Texto colado junto (ex.: "Entrar: zoom.us/j/..."): aproveita só o endereço.
  const achado = texto.match(/(?:https?:\/\/|\/\/)?(?:[a-z0-9-]+\.)+[a-z]{2,}(?::\d+)?(?:\/[^\s]*)?/i);
  if (achado && achado[0] !== texto) texto = achado[0].replace(/[.,;]+$/, "");
  if (/\s/.test(texto)) return { ok: false, erro: "O link tem espaços no meio. Apague os espaços ou cole o link de novo, sem texto junto." };
  if (/^[\d\s-]+$/.test(texto)) return { ok: false, erro: "Isso parece só o número da reunião, não o link. Cole o link completo, por exemplo zoom.us/j/123456789." };
  const esquema = texto.match(/^([a-z][a-z0-9+.-]*):/i);
  if (esquema && !/^https?$/i.test(esquema[1])) return { ok: false, erro: "Esse link começa com \"" + esquema[1] + ":\" e não serve aqui. Cole um link de reunião, por exemplo zoom.us/j/123456789." };
  let completou = false;
  if (texto.startsWith("//")) { texto = "https:" + texto; completou = true; }
  else if (!/^https?:\/\//i.test(texto)) { texto = "https://" + texto; completou = true; }
  let u;
  try { u = new URL(texto); } catch {
    return { ok: false, erro: "Não consegui entender esse link. Confira se copiou o endereço inteiro, por exemplo zoom.us/j/123456789." };
  }
  if (!u.hostname.includes(".") || u.hostname.startsWith(".") || u.hostname.endsWith(".")) {
    return { ok: false, erro: "Falta o endereço do site no link. Ele deve parecer com zoom.us/j/123456789 ou meet.google.com/abc-defg-hij." };
  }
  return { ok: true, link: u.href, completou };
}


// Chave canônica do link: o mesmo encontro com subdomínio, www, http/https
// ou parâmetros extras conta como um só. É o que impede botão duplicado.
function chaveLink(link) {
  const resultado = normalizarLink(link);
  if (!resultado.ok) return "invalido:" + String(link || "").trim().toLowerCase();
  const u = new URL(resultado.link);
  const host = u.hostname.replace(/^www\./, "").toLowerCase();
  if (host === "zoom.us" || host.endsWith(".zoom.us")) {
    const id = (u.pathname.match(/\/j\/(\d+)/) || [])[1];
    if (id) return "zoom:" + id + ":" + (u.searchParams.get("pwd") || "");
  }
  if (host === "meet.google.com") {
    const codigo = u.pathname.split("/").filter(Boolean)[0];
    if (codigo) return "meet:" + codigo.toLowerCase();
  }
  const params = [...u.searchParams.entries()]
    .filter(([k]) => !/^utm_/i.test(k))
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([k, v]) => k + "=" + v).join("&");
  const caminho = u.pathname.replace(/\/+$/, "") || "/";
  return host + (u.port ? ":" + u.port : "") + caminho + (params ? "?" + params : "");
}

// Nunca dois botões com o mesmo link: mantém o primeiro e aproveita
// nome/imagem do duplicado se o primeiro não tiver.
function deduplicar(lista) {
  const vistos = new Map();
  const limpa = [];
  (lista || []).forEach((r) => {
    if (!r || !r.link) return;
    const chave = chaveLink(r.link);
    const guardado = vistos.get(chave);
    if (!guardado) {
      vistos.set(chave, r);
      limpa.push(r);
      return;
    }
    if (!(guardado.nome || "").trim() && (r.nome || "").trim()) guardado.nome = r.nome;
    if (!guardado.imagem && r.imagem) guardado.imagem = r.imagem;
  });
  return limpa;
}

function corBotao(r, i) {
  return Number.isInteger(r.cor) ? r.cor % TOTAL_CORES : i % TOTAL_CORES;
}

// Cadastro antigo: fixa cor e nome distinto para não mudar ao reordenar.
function migrar() {
  const bruta = carregar();
  const lista = deduplicar(bruta);
  let mudou = lista.length !== bruta.length;
  lista.forEach((r, i) => {
    if (!r.id) { r.id = Date.now().toString(36) + i + Math.random().toString(36).slice(2, 7); mudou = true; }
    if (!Number.isInteger(r.cor)) { r.cor = i % TOTAL_CORES; mudou = true; }
    const norm = normalizarLink(r.link);
    if (norm.ok && norm.link !== r.link) { r.link = norm.link; mudou = true; }
    if (!(r.nome || "").trim() && (!r.nomeAutomatico || /^Reunião \d+$/.test(r.nomeAutomatico))) {
      r.nomeAutomatico = nomeAutomaticoLivre(lista, r.link, r.id);
      mudou = true;
    }
  });
  if (mudou) salvar(lista);
  return lista;
}

function linkValido(link) {
  return normalizarLink(link).ok;
}

function mostrarTela(config) {
  $("tela-principal").hidden = config;
  $("tela-config").hidden = !config;
  if (!config) pararQr();
  // Formulário "Novo botão" vem antes da lista: abrir já no topo, sem rolagem longa.
  if (config) window.scrollTo(0, 0);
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
  const destino = normalizarLink(r.link);
  if (!destino.ok) {
    mostrarAviso("Este botão está com link incompleto. Peça ajuda a quem configurou.");
    return;
  }
  abrindo = true;
  if (navigator.vibrate) navigator.vibrate(35);
  document.querySelectorAll(".botao-reuniao").forEach((b) => (b.disabled = true));
  mostrarAviso("");
  void $("aviso").offsetWidth;
  mostrarAviso("Abrindo a reunião...");
  // Mesma aba: o retorno do Zoom ou de uma falha cai nesta tela.
  setTimeout(() => { window.location.href = destino.link; }, 350);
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
  tentouSalvar = false;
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
  tentouSalvar = false;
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

let tentouSalvar = false;
function atualizarSalvar() {
  // Botão sempre tocável: se o link estiver errado, o toque explica o motivo.
  $("btn-salvar").disabled = false;
  const resultado = normalizarLink($("campo-link").value);
  if (resultado.ok) {
    $("campo-link").removeAttribute("aria-invalid");
    if (tentouSalvar) mostrarFormMsg("");
  } else if (tentouSalvar && $("campo-link").value.trim()) {
    $("campo-link").setAttribute("aria-invalid", "true");
    mostrarFormMsg(resultado.erro);
  }
  return resultado;
}
$("campo-link").addEventListener("input", atualizarSalvar);
$("campo-link").addEventListener("blur", () => {
  const campo = $("campo-link");
  const resultado = normalizarLink(campo.value);
  if (campo.value.trim() && !resultado.ok) {
    tentouSalvar = true;
    campo.setAttribute("aria-invalid", "true");
    mostrarFormMsg(resultado.erro);
  }
});

$("form-reuniao").addEventListener("submit", (e) => {
  e.preventDefault();
  const nome = $("campo-nome").value.trim();
  tentouSalvar = true;
  const resultado = normalizarLink($("campo-link").value);
  if (!resultado.ok) {
    $("campo-link").setAttribute("aria-invalid", "true");
    mostrarFormMsg(resultado.erro);
    $("campo-link").focus();
    return;
  }
  const link = resultado.link;
  $("campo-link").value = link;
  const lista = carregar();
  let nomeFinal = nome;
  if (editandoId) {
    const r = lista.find((x) => x.id === editandoId);
    if (r) {
      r.nome = nome; r.link = link; r.imagem = imagemAtual; r.cor = corAtual;
      if (!nome) r.nomeAutomatico = nomeAutomaticoLivre(lista, link, r.id);
      nomeFinal = nomeBotao(r);
    }
  } else {
    const existente = lista.find((x) => chaveLink(x.link) === chaveLink(link));
    if (existente) {
      existente.nome = nome; existente.link = link;
      if (imagemAtual) existente.imagem = imagemAtual;
      existente.cor = corAtual;
      if (!nome) existente.nomeAutomatico = nomeAutomaticoLivre(lista, link, existente.id);
      else delete existente.nomeAutomatico;
      nomeFinal = nomeBotao(existente);
    } else {
      const novo = { id: Date.now().toString(36) + Math.random().toString(36).slice(2, 7), nome, link, imagem: imagemAtual, cor: corAtual };
      if (!nome) novo.nomeAutomatico = nomeAutomaticoLivre(lista, link);
      lista.push(novo);
      nomeFinal = nomeBotao(novo);
    }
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
  mostrarFormMsg('Botão "' + nomeFinal + '" salvo.' + (resultado.completou ? " Completei o link com https://." : ""), true);
});

$("btn-cancelar-edicao").addEventListener("click", cancelarEdicao);
$("btn-config").addEventListener("click", () => mostrarTela(true));

document.addEventListener("contextmenu", (e) => {
  if (!$("tela-principal").hidden && !e.target.closest(".botao-reuniao")) e.preventDefault();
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
  $("seletor-imagem-texto").textContent = imagemAtual
    ? "Imagem escolhida · trocar imagem"
    : "Escolher imagem";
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
  const resultado = normalizarLink(texto);
  if (resultado.ok) {
    $("campo-link").value = resultado.link;
    atualizarSalvar();
    mostrarFormMsg("Link lido: " + destinoDoLink(resultado.link) + ". Nome e imagem são opcionais. Toque em Salvar.");
    $("btn-salvar").focus();
  } else {
    mostrarFormMsg("Esse QR code não traz um link de reunião válido. " + resultado.erro);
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


// ---------- Link pronto: reuniões codificadas no endereço ----------
// O QR/link carrega nome, cor e link de cada botão (imagem fica neste aparelho).
// Ao abrir, salva no aparelho, limpa o endereço e mostra os botões.
function encurtarLink(link) {
  try {
    const u = new URL(link);
    const host = u.hostname.replace(/^www\./, "");
    if ((host === "zoom.us" || host.endsWith(".zoom.us"))) {
      const id = (u.pathname.match(/\/j\/(\d+)/) || [])[1];
      const pwd = u.searchParams.get("pwd");
      const resto = [...u.searchParams.keys()].filter((k) => k !== "pwd");
      if (id && !resto.length) return "z:" + id + (pwd ? ":" + pwd : "");
    }
    if (host === "meet.google.com") {
      const codigo = u.pathname.split("/").filter(Boolean)[0];
      if (codigo && !u.search) return "m:" + codigo;
    }
    if (u.protocol === "https:") return "h:" + link.slice(8);
    if (u.protocol === "http:") return "t:" + link.slice(7);
  } catch { /* usa o link inteiro */ }
  return link;
}

function expandirLink(texto) {
  const s = String(texto || "");
  if (s.startsWith("z:")) {
    const [, id, pwd] = s.split(":");
    return "https://zoom.us/j/" + id + (pwd ? "?pwd=" + pwd : "");
  }
  if (s.startsWith("m:")) return "https://meet.google.com/" + s.slice(2);
  if (s.startsWith("h:")) return "https://" + s.slice(2);
  if (s.startsWith("t:")) return "http://" + s.slice(2);
  return s;
}

function codificarPronto(lista) {
  const dados = deduplicar(lista).map((r, i) => [nomeBotao(r), encurtarLink(r.link), corBotao(r, i)]);
  const bytes = new TextEncoder().encode(JSON.stringify(dados));
  let bin = "";
  bytes.forEach((b) => { bin += String.fromCharCode(b); });
  return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function decodificarPronto(codigo) {
  const b64 = codigo.replace(/-/g, "+").replace(/_/g, "/");
  const bin = atob(b64 + "=".repeat((4 - (b64.length % 4)) % 4));
  const bytes = Uint8Array.from(bin, (c) => c.charCodeAt(0));
  const dados = JSON.parse(new TextDecoder().decode(bytes));
  if (!Array.isArray(dados)) throw new Error("formato");
  return deduplicar(dados.slice(0, 12).map((item) => {
    if (!Array.isArray(item)) throw new Error("formato");
    const resultado = normalizarLink(expandirLink(item[1]));
    if (!resultado.ok) throw new Error("link");
    return {
      nome: String(item[0] || "").slice(0, 80),
      link: resultado.link,
      cor: Number.isInteger(item[2]) ? item[2] % TOTAL_CORES : 0,
    };
  }));
}

function importarPronto() {
  const hash = new URLSearchParams(location.hash.replace(/^#/, ""));
  const busca = new URLSearchParams(location.search);
  const codigo = hash.get("pronto") || busca.get("pronto");
  if (!codigo) return null;
  // Limpa o endereço já: os links das reuniões não ficam na barra nem no histórico visível.
  try { history.replaceState(null, "", location.pathname); } catch { /* segue */ }
  try {
    const recebidas = decodificarPronto(codigo);
    if (!recebidas.length) return { ok: false };
    const lista = deduplicar(carregar());
    recebidas.forEach((nova) => {
      const existente = lista.find((r) => chaveLink(r.link) === chaveLink(nova.link));
      if (existente) {
        existente.nome = nova.nome;
        existente.cor = nova.cor;
        delete existente.nomeAutomatico;
      } else {
        lista.push({
          id: Date.now().toString(36) + Math.random().toString(36).slice(2, 7),
          nome: nova.nome, link: nova.link, imagem: "", cor: nova.cor,
        });
      }
    });
    salvar(lista);
    return { ok: true, total: recebidas.length };
  } catch {
    return { ok: false };
  }
}

// ---------- Sugestão de instalar na tela inicial ----------
let promptInstalar = null;
function jaInstalado() {
  return window.matchMedia("(display-mode: standalone)").matches || navigator.standalone === true;
}
function mostrarSugestaoInstalar() {
  if (jaInstalado()) return;
  const caixa = $("instalar");
  const texto = $("instalar-texto");
  const btn = $("btn-instalar");
  if (promptInstalar) {
    btn.hidden = false;
    texto.textContent = "Toque em Instalar agora. Depois, é só abrir o ícone Easy Join e tocar no botão da reunião.";
  } else if (/iphone|ipad|ipod/i.test(navigator.userAgent)) {
    btn.hidden = true;
    texto.textContent = "Toque em Compartilhar e depois em “Adicionar à Tela de Início”. Depois, é só abrir o ícone Easy Join.";
  } else {
    btn.hidden = true;
    texto.textContent = "No menu do navegador, toque em “Instalar app” ou “Adicionar à tela inicial”. Depois, é só abrir o ícone Easy Join.";
  }
  caixa.hidden = false;
}
window.addEventListener("beforeinstallprompt", (e) => {
  e.preventDefault();
  promptInstalar = e;
  if (!$("instalar").hidden) mostrarSugestaoInstalar();
});
window.addEventListener("appinstalled", () => { $("instalar").hidden = true; promptInstalar = null; });
$("btn-instalar").addEventListener("click", async () => {
  if (!promptInstalar) return;
  promptInstalar.prompt();
  const escolha = await promptInstalar.userChoice.catch(() => null);
  promptInstalar = null;
  if (escolha && escolha.outcome === "accepted") $("instalar").hidden = true;
  else mostrarSugestaoInstalar();
});
$("btn-instalar-fechar").addEventListener("click", () => { $("instalar").hidden = true; });

// ---------- Gerar QR e link pronto (tudo neste aparelho) ----------
function mostrarProntoMsg(texto, rolar) {
  const msg = $("pronto-msg");
  msg.textContent = texto || "";
  // Sem rolar ao copiar: o aviso fica no fluxo, abaixo dos botões, sem sobrepor nada.
  if (texto && rolar) requestAnimationFrame(() => msg.scrollIntoView({ block: "nearest", behavior: "smooth" }));
}
$("btn-gerar-pronto").addEventListener("click", () => {
  const lista = deduplicar(carregar());
  if (!lista.length) {
    $("pronto-resultado").hidden = true;
    mostrarProntoMsg("Cadastre pelo menos uma reunião antes de gerar o QR.", true);
    return;
  }
  const base = location.origin && location.origin !== "null"
    ? location.origin + location.pathname
    : location.href.split("#")[0].split("?")[0];
  const link = base + "#pronto=" + codificarPronto(lista);
  $("campo-pronto").value = link;
  try {
    desenharQr($("pronto-qr"), link);
    $("pronto-resultado").hidden = false;
    $("btn-compartilhar-pronto").hidden = !navigator.share;
    mostrarProntoMsg(lista.length === 1
      ? "QR pronto com 1 reunião. Mostre para a câmera do outro celular ou envie o link."
      : "QR pronto com " + lista.length + " reuniões. Mostre para a câmera do outro celular ou envie o link.", true);
  } catch {
    $("pronto-resultado").hidden = false;
    mostrarProntoMsg("O link ficou grande demais para QR. Envie o link pronto abaixo.", true);
  }
});
$("btn-copiar-pronto").addEventListener("click", async () => {
  const campo = $("campo-pronto");
  try {
    await navigator.clipboard.writeText(campo.value);
    mostrarProntoMsg("Link copiado. Cole no WhatsApp de quem vai receber.");
  } catch {
    campo.focus();
    campo.select();
    mostrarProntoMsg("Selecione e copie o link acima.");
  }
});
$("btn-compartilhar-pronto").addEventListener("click", async () => {
  try {
    await navigator.share({ title: "Easy Join", text: "Abra para deixar as reuniões prontas:", url: $("campo-pronto").value });
  } catch { /* pessoa cancelou */ }
});

// ---------- QR desenhado no aparelho, sem serviço externo ----------
// Codificador QR (modo byte, correção M) escrito para este app.
const QR_ECC_POR_BLOCO = [10,16,26,18,24,16,18,22,22,26,30,22,22,24,24,28,28,26,26,26,26,28,28,28,28,28,28,28,28,28,28,28,28,28,28,28,28,28,28,28];
const QR_NUM_BLOCOS = [1,1,1,2,2,4,4,4,5,5,5,8,9,9,10,10,11,13,14,16,17,17,18,20,21,23,25,26,28,29,31,33,34,35,38,40,43,45,47,49];

function qrModulosBrutos(versao) {
  let resultado = (16 * versao + 128) * versao + 64;
  if (versao >= 2) {
    const numAlinhamento = Math.floor(versao / 7) + 2;
    resultado -= (25 * numAlinhamento - 10) * numAlinhamento - 55;
    if (versao >= 7) resultado -= 36;
  }
  return resultado;
}
function qrCodewordsDados(versao) {
  return Math.floor(qrModulosBrutos(versao) / 8)
    - QR_ECC_POR_BLOCO[versao - 1] * QR_NUM_BLOCOS[versao - 1];
}
function qrMultiplicar(x, y) {
  let z = 0;
  for (let i = 7; i >= 0; i--) {
    z = (z << 1) ^ ((z >>> 7) * 0x11D);
    if (((y >>> i) & 1) !== 0) z ^= x;
  }
  return z;
}
function qrDivisor(grau) {
  const resultado = new Array(grau).fill(0);
  resultado[grau - 1] = 1;
  let raiz = 1;
  for (let i = 0; i < grau; i++) {
    for (let j = 0; j < resultado.length; j++) {
      resultado[j] = qrMultiplicar(resultado[j], raiz);
      if (j + 1 < resultado.length) resultado[j] ^= resultado[j + 1];
    }
    raiz = qrMultiplicar(raiz, 0x02);
  }
  return resultado;
}
function qrResto(dados, divisor) {
  const resultado = new Array(divisor.length).fill(0);
  for (const b of dados) {
    const fator = b ^ resultado.shift();
    resultado.push(0);
    divisor.forEach((coef, i) => { resultado[i] ^= qrMultiplicar(coef, fator); });
  }
  return resultado;
}
function qrPosicoesAlinhamento(versao, tamanho) {
  if (versao === 1) return [];
  const num = Math.floor(versao / 7) + 2;
  const passo = versao === 32 ? 26 : Math.ceil((versao * 4 + 4) / (num * 2 - 2)) * 2;
  const resultado = [6];
  for (let pos = tamanho - 7; resultado.length < num; pos -= passo) resultado.splice(1, 0, pos);
  return resultado;
}

function gerarMatrizQr(texto) {
  const bytes = [...new TextEncoder().encode(texto)];
  let versao = 0;
  for (let v = 1; v <= 40; v++) {
    const bits = 4 + (v <= 9 ? 8 : 16) + bytes.length * 8;
    if (bits <= qrCodewordsDados(v) * 8) { versao = v; break; }
  }
  if (!versao) throw new Error("grande demais");

  // Fluxo de bits: modo byte, tamanho, dados, fim e preenchimento.
  const bits = [];
  const por = (valor, n) => { for (let i = n - 1; i >= 0; i--) bits.push((valor >>> i) & 1); };
  por(0x4, 4);
  por(bytes.length, versao <= 9 ? 8 : 16);
  bytes.forEach((b) => por(b, 8));
  const capacidade = qrCodewordsDados(versao) * 8;
  por(0, Math.min(4, capacidade - bits.length));
  por(0, (8 - (bits.length % 8)) % 8);
  for (let pad = 0xEC; bits.length < capacidade; pad ^= 0xEC ^ 0x11) por(pad, 8);
  const dados = [];
  for (let i = 0; i < bits.length; i += 8) {
    dados.push(bits.slice(i, i + 8).reduce((a, b) => (a << 1) | b, 0));
  }

  // Blocos com correção de erro, intercalados.
  const eccPorBloco = QR_ECC_POR_BLOCO[versao - 1];
  const numBlocos = QR_NUM_BLOCOS[versao - 1];
  const totalCodewords = Math.floor(qrModulosBrutos(versao) / 8);
  const numCurtos = numBlocos - (totalCodewords % numBlocos);
  const tamanhoCurto = Math.floor(totalCodewords / numBlocos);
  const divisor = qrDivisor(eccPorBloco);
  const blocos = [];
  let k = 0;
  for (let i = 0; i < numBlocos; i++) {
    const tamanhoDados = tamanhoCurto - eccPorBloco + (i >= numCurtos ? 1 : 0);
    const bloco = dados.slice(k, k + tamanhoDados);
    k += tamanhoDados;
    const ecc = qrResto(bloco, divisor);
    if (i < numCurtos) bloco.push(0);
    blocos.push(bloco.concat(ecc));
  }
  const codewords = [];
  for (let i = 0; i < blocos[0].length; i++) {
    blocos.forEach((bloco, j) => {
      if (i !== tamanhoCurto - eccPorBloco || j >= numCurtos) codewords.push(bloco[i]);
    });
  }

  // Desenho das partes fixas.
  const tamanho = versao * 4 + 17;
  const modulos = Array.from({ length: tamanho }, () => new Array(tamanho).fill(false));
  const funcao = Array.from({ length: tamanho }, () => new Array(tamanho).fill(false));
  const porModulo = (x, y, escuro) => {
    if (x >= 0 && x < tamanho && y >= 0 && y < tamanho) {
      modulos[y][x] = escuro;
      funcao[y][x] = true;
    }
  };
  for (let i = 0; i < tamanho; i++) {
    porModulo(6, i, i % 2 === 0);
    porModulo(i, 6, i % 2 === 0);
  }
  const finder = (x, y) => {
    for (let dy = -4; dy <= 4; dy++) {
      for (let dx = -4; dx <= 4; dx++) {
        const dist = Math.max(Math.abs(dx), Math.abs(dy));
        porModulo(x + dx, y + dy, dist !== 2 && dist !== 4);
      }
    }
  };
  finder(3, 3); finder(tamanho - 4, 3); finder(3, tamanho - 4);
  const alinhamentos = qrPosicoesAlinhamento(versao, tamanho);
  alinhamentos.forEach((y, i) => alinhamentos.forEach((x, j) => {
    if ((i === 0 && j === 0) || (i === 0 && j === alinhamentos.length - 1)
      || (i === alinhamentos.length - 1 && j === 0)) return;
    for (let dy = -2; dy <= 2; dy++) {
      for (let dx = -2; dx <= 2; dx++) {
        porModulo(x + dx, y + dy, Math.max(Math.abs(dx), Math.abs(dy)) !== 1);
      }
    }
  }));
  const desenharFormato = (mascara) => {
    const dado = mascara; // nível M = 0 nos bits de formato
    let resto = dado;
    for (let i = 0; i < 10; i++) resto = (resto << 1) ^ ((resto >>> 9) * 0x537);
    const bitsFormato = ((dado << 10) | resto) ^ 0x5412;
    const bit = (i) => ((bitsFormato >>> i) & 1) !== 0;
    for (let i = 0; i <= 5; i++) porModulo(8, i, bit(i));
    porModulo(8, 7, bit(6)); porModulo(8, 8, bit(7)); porModulo(7, 8, bit(8));
    for (let i = 9; i < 15; i++) porModulo(14 - i, 8, bit(i));
    for (let i = 0; i < 8; i++) porModulo(tamanho - 1 - i, 8, bit(i));
    for (let i = 8; i < 15; i++) porModulo(8, tamanho - 15 + i, bit(i));
    porModulo(8, tamanho - 8, true);
  };
  desenharFormato(0);
  if (versao >= 7) {
    let resto = versao;
    for (let i = 0; i < 12; i++) resto = (resto << 1) ^ ((resto >>> 11) * 0x1F25);
    const bitsVersao = (versao << 12) | resto;
    for (let i = 0; i < 18; i++) {
      const escuro = ((bitsVersao >>> i) & 1) !== 0;
      porModulo(tamanho - 11 + (i % 3), Math.floor(i / 3), escuro);
      porModulo(Math.floor(i / 3), tamanho - 11 + (i % 3), escuro);
    }
  }

  // Dados em zigue-zague, com a máscara de menor penalidade simples.
  const mascaras = [
    (x, y) => (x + y) % 2 === 0,
    (x, y) => y % 2 === 0,
    (x) => x % 3 === 0,
    (x, y) => (x + y) % 3 === 0,
    (x, y) => (Math.floor(x / 3) + Math.floor(y / 2)) % 2 === 0,
    (x, y) => ((x * y) % 2) + ((x * y) % 3) === 0,
    (x, y) => (((x * y) % 2) + ((x * y) % 3)) % 2 === 0,
    (x, y) => (((x + y) % 2) + ((x * y) % 3)) % 2 === 0,
  ];
  const aplicarDados = (mascara) => {
    let i = 0;
    for (let direita = tamanho - 1; direita >= 1; direita -= 2) {
      if (direita === 6) direita = 5;
      for (let vertical = 0; vertical < tamanho; vertical++) {
        for (let j = 0; j < 2; j++) {
          const x = direita - j;
          const paraCima = ((direita + 1) & 2) === 0;
          const y = paraCima ? tamanho - 1 - vertical : vertical;
          if (!funcao[y][x]) {
            let escuro = false;
            if (i < codewords.length * 8) {
              escuro = ((codewords[Math.floor(i / 8)] >>> (7 - (i % 8))) & 1) !== 0;
              i++;
            }
            if (mascaras[mascara](x, y)) escuro = !escuro;
            modulos[y][x] = escuro;
          }
        }
      }
    }
  };
  const penalidade = () => {
    let pontos = 0;
    let escuros = 0;
    for (let y = 0; y < tamanho; y++) {
      let corrida = 1;
      for (let x = 0; x < tamanho; x++) {
        if (modulos[y][x]) escuros++;
        if (x > 0 && modulos[y][x] === modulos[y][x - 1]) {
          corrida++;
          if (corrida === 5) pontos += 3; else if (corrida > 5) pontos += 1;
        } else corrida = 1;
        if (x > 0 && y > 0 && modulos[y][x] === modulos[y][x - 1]
          && modulos[y][x] === modulos[y - 1][x] && modulos[y][x] === modulos[y - 1][x - 1]) pontos += 3;
      }
    }
    const percentual = (escuros * 100) / (tamanho * tamanho);
    pontos += Math.floor(Math.abs(percentual - 50) / 5) * 10;
    return pontos;
  };
  let melhorMascara = 0;
  let menorPenalidade = Infinity;
  for (let mascara = 0; mascara < 8; mascara++) {
    aplicarDados(mascara);
    desenharFormato(mascara);
    const pontos = penalidade();
    if (pontos < menorPenalidade) { menorPenalidade = pontos; melhorMascara = mascara; }
  }
  aplicarDados(melhorMascara);
  desenharFormato(melhorMascara);
  return modulos;
}

function desenharQr(canvas, texto) {
  const modulos = gerarMatrizQr(texto);
  const margem = 4;
  const total = modulos.length + margem * 2;
  const escala = Math.max(4, Math.floor(640 / total));
  canvas.width = total * escala;
  canvas.height = total * escala;
  const ctx = canvas.getContext("2d");
  ctx.fillStyle = "#FFFFFF";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.fillStyle = "#000000";
  modulos.forEach((linha, y) => linha.forEach((escuro, x) => {
    if (escuro) ctx.fillRect((x + margem) * escala, (y + margem) * escala, escala, escala);
  }));
}


// ---------- Início ----------
montarCores();
atualizarSalvar();
const prontoImportado = importarPronto();
const inicial = migrar();
corAtual = corLivre();
marcarCor();
renderizar();
if (prontoImportado && prontoImportado.ok) {
  mostrarTela(false);
  mostrarAviso(prontoImportado.total === 1
    ? "Pronto! A reunião já está salva neste aparelho."
    : "Pronto! As reuniões já estão salvas neste aparelho.");
  mostrarSugestaoInstalar();
} else if (prontoImportado && !prontoImportado.ok) {
  mostrarAviso("Esse link não trouxe reuniões válidas. Peça um novo QR ou link.");
  if (!inicial.length) {
    $("aviso-primeira-vez").hidden = false;
    mostrarTela(true);
  }
} else if (!inicial.length) {
  $("aviso-primeira-vez").hidden = false;
  mostrarTela(true);
}

if ("serviceWorker" in navigator) {
  // Pacote atômico: o service worker novo só assume com HTML+CSS+JS da mesma
  // versão já guardados; ao assumir, recarrega uma vez para usar o pacote novo.
  const tinhaControlador = !!navigator.serviceWorker.controller;
  let recarregou = false;
  navigator.serviceWorker.addEventListener("controllerchange", () => {
    if (!tinhaControlador || recarregou) return;
    recarregou = true;
    location.reload();
  });
  navigator.serviceWorker.register("sw.js?v=" + VERSAO_APP, { updateViaCache: "none" })
    .then((registro) => registro.update())
    .catch(() => {});
}
