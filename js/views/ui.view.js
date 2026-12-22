// VIEW: Helpers visuais compartilhados (modal, toast, sprites do Admin, badges e modal de Nova OS)
// Separei isso do Controller porque o professor disse que View só cuida de tela!
window.GigaBoyUI = (function () {
  var animTimer = null;
  var toastTimer = null;

  // Escapa texto pra ninguém quebrar o HTML com aspas ou <script> (segurança básica, aprendi na marra!)
  function escapeHtml(str) {
    return String(str == null ? "" : str)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  // Desenha o bonequinho pixel art (no Admin ainda aparece quando o motoboy tá acelerando!)
  function renderSprite(kind, scaleClass) {
    var allowed = {
      parado: "sprite-parado",
      andando: "sprite-andando",
      acelerando: "sprite-acelerando",
      empinando: "sprite-empinando",
      acenando: "sprite-acenando",
    };
    var cls = allowed[kind] || "sprite-parado";
    var wrapCls = scaleClass ? "sprite-wrap " + scaleClass : "sprite-wrap";
    return '<span class="' + wrapCls + '" aria-hidden="true"><span class="sprite-frame ' + cls + '"></span></span>';
  }

  function statusBadgeHtml(os) {
    if (os.status === "a_caminho") {
      var mins = window.GigaBoyState.minutesSince(os.saidaEm);
      return '<span class="badge badge-caminho">A caminho (' + mins + " min)</span>";
    }
    if (os.status === "no_local") {
      return '<span class="badge badge-local">No local</span>';
    }
    if (os.status === "concluida") {
      if (os.conclusao === "ausente" || os.conclusao === "recusou") {
        return '<span class="badge badge-ausente">' + escapeHtml(os.conclusaoLabel) + "</span>";
      }
      if (os.conclusao === "pagar_ate") {
        return '<span class="badge badge-promessa">' + escapeHtml(os.conclusaoLabel) + "</span>";
      }
      return '<span class="badge badge-concluida">' + escapeHtml(os.conclusaoLabel) + "</span>";
    }
    return '<span class="badge badge-pendente">Pendente</span>';
  }

  function showShortAnimation(kind, text, durationMs) {
    var overlay = document.getElementById("anim-overlay");
    var spriteBox = document.getElementById("anim-overlay-sprite");
    var textBox = document.getElementById("anim-overlay-text");
    if (!overlay || !spriteBox || !textBox) return;

    if (animTimer) clearTimeout(animTimer);
    spriteBox.innerHTML = renderSprite(kind, "");
    textBox.textContent = text;
    overlay.classList.remove("hidden");

    animTimer = setTimeout(function () {
      hideShortAnimation();
    }, durationMs || 1800);
  }

  function hideShortAnimation() {
    if (animTimer) {
      clearTimeout(animTimer);
      animTimer = null;
    }
    var overlay = document.getElementById("anim-overlay");
    if (overlay) overlay.classList.add("hidden");
  }

  function openModal(html) {
    var backdrop = document.getElementById("app-modal-backdrop");
    var content = document.getElementById("app-modal-content");
    if (!backdrop || !content) return;
    content.innerHTML = html;
    backdrop.classList.remove("hidden");
  }

  function closeModal() {
    var backdrop = document.getElementById("app-modal-backdrop");
    if (backdrop) backdrop.classList.add("hidden");
  }

  function showToast(message) {
    var toast = document.getElementById("app-toast");
    if (!toast) return;
    if (toastTimer) clearTimeout(toastTimer);
    toast.textContent = message;
    toast.classList.remove("hidden");
    toastTimer = setTimeout(function () {
      toast.classList.add("hidden");
    }, 3000);
  }

  // Modal de cadastro rápido: só nome, endereço e bairro (bem direto!)
  function openNewOrderModal() {
    openModal(
      '<div class="modal-header">' +
        '<div><h3 style="margin:0;">Cadastrar OS rápida</h3>' +
        '<p style="margin:4px 0 0;color:#5b6b84;font-size:0.86rem;">Só precisa de nome, endereço e bairro.</p></div>' +
        '<button class="modal-close" type="button" onclick="window.GigaBoyUI.closeModal()">×</button>' +
      "</div>" +
      '<form id="manual-os-form">' +
        '<div class="form-field"><label>Nome do cliente *</label><input id="man-cliente" type="text" placeholder="Ex.: João da Silva" required /></div>' +
        '<div class="form-field"><label>Endereço (Rua, Nº) *</label><input id="man-rua" type="text" placeholder="Ex.: Rua Filinto Müller, 320" required /></div>' +
        '<div class="form-field"><label>Bairro *</label><input id="man-bairro" type="text" placeholder="Ex.: Centro" required /></div>' +
        '<div class="form-field"><label>2º Endereço / Local de retirada (opcional)</label><input id="man-retirada" type="text" placeholder="Se mudou-se / retirar em outro endereço" /></div>' +
        '<div class="form-field"><label>Telefone (opcional)</label><input id="man-fone" type="tel" placeholder="Ex.: 67999001122" /></div>' +
        '<div class="form-field"><label>Observação / Motivo (opcional)</label><input id="man-obs" type="text" placeholder="Ex.: Retirar roteador" /></div>' +
        '<button type="submit" class="btn btn-primary btn-lg" style="width:100%;">Salvar OS</button>' +
      "</form>"
    );

    document.getElementById("manual-os-form").addEventListener("submit", function (e) {
      e.preventDefault();
      var os = window.GigaBoyState.addManualOrder({
        cliente: document.getElementById("man-cliente").value,
        rua: document.getElementById("man-rua").value,
        bairro: document.getElementById("man-bairro").value,
        enderecoRetirada: document.getElementById("man-retirada").value,
        telefone: document.getElementById("man-fone").value,
        observacao: document.getElementById("man-obs").value,
      });
      if (!os) {
        showToast("Preencha nome, endereço e bairro.");
        return;
      }
      closeModal();
      showToast("OS cadastrada: " + os.cliente);
    });
  }

  return {
    escapeHtml: escapeHtml,
    openNewOrderModal: openNewOrderModal,
    renderSprite: renderSprite,
    statusBadgeHtml: statusBadgeHtml,
    showShortAnimation: showShortAnimation,
    hideShortAnimation: hideShortAnimation,
    openModal: openModal,
    closeModal: closeModal,
    showToast: showToast,
  };
})();
