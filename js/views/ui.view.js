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

  // Converte texto pra CAIXA ALTA padrão brasileiro (só na tela do Admin, sem mexer no original do banco!)
  function toAdminUpper(str) {
    return String(str == null ? "" : str).toLocaleUpperCase("pt-BR");
  }

  // Dá aquela sensação gostosa de botão clicado (vibração leve no celular + pulso visual!)
  function pulseButton(el) {
    if (!el) return;
    try {
      if (navigator.vibrate) navigator.vibrate(22);
    } catch (e) {}
    el.classList.remove("btn-flash-ok");
    void el.offsetWidth;
    el.classList.add("btn-flash-ok");
  }

  function statusBadgeHtml(os, forAdminUpper) {
    var st = window.GigaBoyState;
    function fmt(txt) {
      var clean = String(txt == null ? "" : txt);
      return escapeHtml(forAdminUpper ? toAdminUpper(clean) : clean);
    }

    var badges = [];
    if (os.outraUnidade) {
      var uLbl = os.unidadeOrigem && os.unidadeOrigem !== "Outra Unidade"
        ? "Unid. " + os.unidadeOrigem + " (Hoje)"
        : "Outra Unidade (Fazer Hoje)";
      badges.push('<span class="badge badge-unidade">' + fmt(uLbl) + "</span>");
    }

    if (st.isReadyForSerasa && st.isReadyForSerasa(os)) {
      badges.push('<span class="badge badge-serasa">' + fmt("Pronta p/ Cancelamento / Serasa") + "</span>");
      return badges.join(" ");
    }

    if (os.status === "a_caminho") {
      var mins = st.minutesSince(os.saidaEm);
      badges.push('<span class="badge badge-caminho">' + fmt("A caminho (" + mins + " min)") + "</span>");
      return badges.join(" ");
    }
    if (os.status === "no_local") {
      badges.push('<span class="badge badge-local">' + fmt("No local") + "</span>");
      return badges.join(" ");
    }
    if (os.status === "concluida") {
      var rawLbl = os.conclusaoLabel || "Concluída";
      var isMultilineOrLong = rawLbl.indexOf("\n") !== -1 || rawLbl.length > 42;
      var shortLbl = isMultilineOrLong
        ? os.conclusao === "retirado"
          ? "Equipamento retirado"
          : "Concluída"
        : rawLbl;
      if (os.conclusao === "ausente" || os.conclusao === "recusou") {
        badges.push('<span class="badge badge-ausente">' + fmt(shortLbl) + "</span>");
      } else if (os.conclusao === "mudou_se") {
        badges.push('<span class="badge badge-local">' + fmt("Mudou-se (Concluída)") + "</span>");
      } else if (os.conclusao === "pagar_ate") {
        badges.push('<span class="badge badge-promessa">' + fmt(shortLbl) + "</span>");
      } else {
        badges.push('<span class="badge badge-concluida">' + fmt(shortLbl) + "</span>");
      }
      return badges.join(" ");
    }

    var vCount = st.getAbsentVisitCount ? st.getAbsentVisitCount(os) : 0;
    if (vCount > 0) {
      var visitedToday = st.isVisitedToday && st.isVisitedToday(os);
      var visitTxt = visitedToday
        ? "Visitado hoje (" + vCount + "/3)"
        : "Aguarda " + (vCount + 1) + "ª visita (" + vCount + "/3)";
      badges.push('<span class="badge badge-visita">' + fmt(visitTxt) + "</span>");
      return badges.join(" ");
    }

    badges.push('<span class="badge badge-pendente">' + fmt("Pendente") + "</span>");
    return badges.join(" ");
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
    content.style.maxWidth = "";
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

  // Abre qualquer foto em tela cheia pra conferir etiqueta, MAC ou fachada da casa!
  function openPhotoLightbox(src, caption) {
    if (!src) return;
    var existing = document.getElementById("gb-photo-lightbox");
    if (existing) existing.remove();

    var wrap = document.createElement("div");
    wrap.id = "gb-photo-lightbox";
    wrap.className = "photo-lightbox";
    wrap.innerHTML =
      '<div class="photo-lightbox-bar">' +
        "<span>" + escapeHtml(caption || "Foto ampliada") + "</span>" +
        '<button type="button" class="btn btn-primary" style="padding:8px 14px;" id="gb-lightbox-close">Fechar ×</button>' +
      "</div>" +
      '<img src="' + src + '" alt="' + escapeHtml(caption || "Foto") + '" />';

    document.body.appendChild(wrap);
    wrap.addEventListener("click", function (e) {
      if (e.target === wrap || e.target.id === "gb-lightbox-close") {
        wrap.remove();
      }
    });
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
        '<div class="form-box" style="background:#fff7ed;border-color:#fb923c;margin-top:4px;margin-bottom:12px;padding:10px 12px;">' +
          '<label style="display:flex;align-items:center;gap:8px;font-weight:800;color:#9a3412;cursor:pointer;">' +
            '<input id="man-outra-unidade" type="checkbox" /> OS de Outra Unidade (fazer hoje / prioridade)' +
          "</label>" +
          '<div id="man-unidade-wrap" class="hidden" style="margin-top:8px;">' +
            '<input id="man-unidade-nome" type="text" placeholder="Qual unidade solicitou? (Ex.: Campo Grande, São Gabriel...)" style="width:100%;padding:8px 10px;border-radius:8px;border:1px solid #fdba74;" />' +
          "</div>" +
        "</div>" +
        '<button type="submit" class="btn btn-primary btn-lg" style="width:100%;">Salvar OS</button>' +
      "</form>"
    );

    var chkUnid = document.getElementById("man-outra-unidade");
    var wrapUnid = document.getElementById("man-unidade-wrap");
    if (chkUnid && wrapUnid) {
      chkUnid.addEventListener("change", function () {
        wrapUnid.classList.toggle("hidden", !this.checked);
      });
    }

    document.getElementById("manual-os-form").addEventListener("submit", function (e) {
      e.preventDefault();
      var isUnid = Boolean(document.getElementById("man-outra-unidade").checked);
      var os = window.GigaBoyState.addManualOrder({
        cliente: document.getElementById("man-cliente").value,
        rua: document.getElementById("man-rua").value,
        bairro: document.getElementById("man-bairro").value,
        enderecoRetirada: document.getElementById("man-retirada").value,
        telefone: document.getElementById("man-fone").value,
        observacao: document.getElementById("man-obs").value,
        outraUnidade: isUnid,
        unidadeOrigem: isUnid ? document.getElementById("man-unidade-nome").value : "",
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
    toAdminUpper: toAdminUpper,
    pulseButton: pulseButton,
    openNewOrderModal: openNewOrderModal,
    renderSprite: renderSprite,
    statusBadgeHtml: statusBadgeHtml,
    showShortAnimation: showShortAnimation,
    hideShortAnimation: hideShortAnimation,
    openModal: openModal,
    closeModal: closeModal,
    showToast: showToast,
    openPhotoLightbox: openPhotoLightbox,
  };
})();
