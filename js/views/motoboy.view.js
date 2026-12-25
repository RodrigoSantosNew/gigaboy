// VIEW: Tela do Motoboy (feita pra usar com uma mão no celular na rua — sem sprite poluindo a tela!)
// Se tiver 1.000 OS, ela não trava porque abre aos pouquinhos por bairro. Aprendi isso na prática!
window.GigaBoyMotoboy = (function () {
  var selectedConclusion = null;
  var listFilter = "todos"; // "todos" | "abertas" | "encerradas"
  var closedPeriod = "hoje"; // "hoje" | "7dias" | "todas"
  var expandedBairros = {};
  var bairroLimits = {};
  var PAGE_STEP = 15;

  function buildBairroRouteUrl(openOrders) {
    var slice = openOrders.slice(0, 4);
    if (slice.length === 0) return "#";
    function fullAddr(os) {
      if (os.enderecoRetirada) {
        return os.enderecoRetirada + ", " + (os.cidade || "Coxim-MS");
      }
      return os.rua + ", " + os.bairro + ", " + os.cidade;
    }
    var dest = encodeURIComponent(fullAddr(slice[slice.length - 1]));
    var url =
      "https://www.google.com/maps/dir/?api=1&destination=" +
      dest +
      "&travelmode=two-wheeler";
    if (slice.length > 1) {
      var waypoints = slice
        .slice(0, slice.length - 1)
        .map(function (os) {
          return encodeURIComponent(fullAddr(os));
        })
        .join("%7C");
      url += "&waypoints=" + waypoints;
    }
    return url;
  }

  function formatTimeShortBr(isoStr) {
    if (!isoStr) return "";
    var d = new Date(isoStr);
    if (isNaN(d.getTime())) return "";
    return d.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" });
  }

  function formatDateTimeBr(isoStr) {
    if (!isoStr) return "";
    var d = new Date(isoStr);
    if (isNaN(d.getTime())) return isoStr;
    return d.toLocaleString("pt-BR", {
      day: "2-digit",
      month: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
    });
  }

  // Tenta salvar o GPS em segundo plano sem travar o motoboy se o GPS estiver desligado!
  function tryAutoCaptureGps(orderId) {
    if (!navigator.geolocation || !window.GigaBoyState) return;
    navigator.geolocation.getCurrentPosition(
      function (pos) {
        if (pos && pos.coords) {
          window.GigaBoyState.saveOrderGps(orderId, pos.coords.latitude, pos.coords.longitude);
        }
      },
      function () {},
      { enableHighAccuracy: true, timeout: 8000, maximumAge: 60000 }
    );
  }

  function compressImageFile(file, maxDim, callback) {
    var reader = new FileReader();
    reader.onload = function (ev) {
      var img = new Image();
      img.onload = function () {
        var w = img.width;
        var h = img.height;
        if (w > maxDim || h > maxDim) {
          if (w >= h) {
            h = Math.round((h * maxDim) / w);
            w = maxDim;
          } else {
            w = Math.round((w * maxDim) / h);
            h = maxDim;
          }
        }
        var canvas = document.createElement("canvas");
        canvas.width = w;
        canvas.height = h;
        var ctx = canvas.getContext("2d");
        ctx.drawImage(img, 0, 0, w, h);
        callback(canvas.toDataURL("image/jpeg", 0.68));
      };
      img.src = ev.target.result;
    };
    reader.readAsDataURL(file);
  }

  function buildHistoryHtml(os, ui) {
    var items = [];

    if (os.aberturaEm) {
      items.push(
        '<div class="history-item"><strong>OS aberta:</strong> ' +
          ui.escapeHtml(os.aberturaEm) +
          " (Operador: " +
          ui.escapeHtml(os.operador || "-") +
          ")</div>"
      );
    }

    if (os.tentativas && os.tentativas.length > 0) {
      for (var i = 0; i < os.tentativas.length; i++) {
        var t = os.tentativas[i];
        var roleTag = t.perfil ? " [" + t.perfil + "]" : "";
        var who = t.motoboy ? " — " + t.motoboy + roleTag : "";
        items.push(
          '<div class="history-item"><strong>Registro (' +
            ui.escapeHtml(t.dataHora) +
            ui.escapeHtml(who) +
            "):</strong> " +
            ui.escapeHtml(t.relato) +
            "</div>"
        );
      }
    }

    if (os.saidaEm) {
      items.push(
        '<div class="history-item"><strong>Saída para o endereço:</strong> ' +
          ui.escapeHtml(formatDateTimeBr(os.saidaEm)) +
          "</div>"
      );
    }

    if (os.chegadaEm) {
      items.push(
        '<div class="history-item"><strong>Chegada ao local:</strong> ' +
          ui.escapeHtml(formatDateTimeBr(os.chegadaEm)) +
          "</div>"
      );
    }

    if (os.status === "concluida") {
      var det = os.detalhesConclusao || {};
      var extra = "";
      if (det.equipVisivel) extra += " • Equip. visível: " + det.equipVisivel;
      if (det.quemAcompanhou) extra += " • Acompanhou: " + det.quemAcompanhou;
      if (det.acessorios && det.acessorios.length) {
        extra += " • Acessórios: " + det.acessorios.join(", ");
      }
      if (det.texto) extra += " • Motivo: " + det.texto;

      var whoConcl = os.atendidoPor
        ? os.atendidoPor + (os.atendidoPerfil ? " [" + os.atendidoPerfil + "]" : "")
        : "";
      items.push(
        '<div class="history-item"><strong>O que aconteceu (' +
          ui.escapeHtml(formatDateTimeBr(os.concluidaEm)) +
          "):</strong> " +
          ui.escapeHtml(os.conclusaoLabel || "Concluída") +
          (whoConcl ? " • <em>Por: " + ui.escapeHtml(whoConcl) + "</em>" : "") +
          ui.escapeHtml(extra) +
          "</div>"
      );
    }

    if (os.observacao) {
      items.push(
        '<div class="history-item"><strong>Observação:</strong> ' +
          ui.escapeHtml(os.observacao) +
          "</div>"
      );
    }

    if (items.length === 0) {
      items.push(
        '<div class="history-item" style="color:#5b6b84;">Nenhuma visita registrada ainda nesta OS.</div>'
      );
    }

    return (
      '<div class="history-box">' +
      '<strong style="display:block;margin-bottom:6px;">Histórico — o que aconteceu</strong>' +
      items.join("") +
      "</div>"
    );
  }

  function openOrderDetail(orderId) {
    var st = window.GigaBoyState;
    var ui = window.GigaBoyUI;
    var os = st.getState().orders.find(function (item) {
      return item.id === orderId;
    });
    if (!os) return;

    selectedConclusion = os.conclusao || null;

    var cadAddress = os.rua + ", " + os.bairro + ", " + os.cidade;
    var hasPickupAddr = Boolean(os.enderecoRetirada && os.enderecoRetirada.trim());
    var targetNavAddress = hasPickupAddr
      ? os.enderecoRetirada.trim() + ", " + (os.cidade || "Coxim-MS")
      : cadAddress;
    var encodedAddr = encodeURIComponent(targetNavAddress);
    var mapsUrl =
      "https://www.google.com/maps/dir/?api=1&destination=" +
      encodedAddr +
      "&travelmode=two-wheeler";
    var wazeUrl = "https://waze.com/ul?q=" + encodedAddr + "&navigate=yes";

    var encodedCadAddr = encodeURIComponent(cadAddress);
    var cadMapsUrl =
      "https://www.google.com/maps/dir/?api=1&destination=" +
      encodedCadAddr +
      "&travelmode=two-wheeler";
    var cadWazeUrl = "https://waze.com/ul?q=" + encodedCadAddr + "&navigate=yes";

    var telUrl = "tel:" + os.telefone;
    var waUrl = "https://wa.me/55" + os.telefone.replace(/\D/g, "");

    var cx = os.conexao || {};
    var fin = os.financeiro || {};
    var eqList = os.equipamentosEsperados || [os.equipamentoEsperado];
    var gps = os.gpsCasa || null;
    var houseMem = st.getHouseMemoryForOrder(os);

    var houseMemHtml = "";
    if (houseMem) {
      var memHistHtml = (houseMem.historico || [])
        .slice(0, 4)
        .map(function (h) {
          return (
            '<div style="font-size:0.82rem;margin-top:4px;">• <strong>OS ' +
            ui.escapeHtml(h.numeroOs) +
            " (" +
            ui.escapeHtml(h.data) +
            "):</strong> " +
            ui.escapeHtml(h.resumo) +
            "</div>"
          );
        })
        .join("");
      var memGpsHtml = houseMem.gpsCasa
        ? '<div style="font-size:0.84rem;margin-top:6px;"><strong>GPS anterior:</strong> <a href="https://maps.google.com/?q=' +
          houseMem.gpsCasa.lat +
          "," +
          houseMem.gpsCasa.lng +
          '" target="_blank" rel="noopener">Abrir ponto salvo no mapa</a></div>'
        : "";
      var memPhotoHtml = houseMem.fotoCasa
        ? '<div style="margin-top:8px;"><div style="font-size:0.8rem;font-weight:700;">Foto anterior da frente da casa:</div><img class="photo-preview" src="' +
          houseMem.fotoCasa +
          '" alt="Foto anterior da casa" /></div>'
        : "";
      houseMemHtml =
        '<div class="form-box" style="background:#fff7ed;border-color:#fdba74;margin-bottom:12px;">' +
          '<strong style="color:#9a3412;">Casa / cliente já visitado anteriormente!</strong>' +
          memGpsHtml +
          memPhotoHtml +
          memHistHtml +
        "</div>";
    }

    var faturasHtml = (fin.faturas || [])
      .map(function (f) {
        return (
          '<span class="badge badge-pendente" style="margin:2px 4px 2px 0;">' +
          ui.escapeHtml(f) +
          "</span>"
        );
      })
      .join("");

    var gpsInfoHtml = gps
      ? '<div style="font-size:0.86rem;margin-top:6px;">Salvo: <strong>' +
        gps.lat.toFixed(6) +
        ", " +
        gps.lng.toFixed(6) +
        '</strong> (<a href="https://maps.google.com/?q=' +
        gps.lat +
        "," +
        gps.lng +
        '" target="_blank" rel="noopener">Abrir ponto no mapa</a>)</div>'
      : '<div style="font-size:0.85rem;color:#5b6b84;margin-top:6px;">Nenhum GPS salvo ainda para esta casa.</div>';

    var eqPhotos = Array.isArray(os.fotosEquipamento)
      ? os.fotosEquipamento
      : os.fotoEquipamento
      ? [os.fotoEquipamento]
      : [];
    var existingSeriais = Array.isArray(os.seriaisEquipamento)
      ? os.seriaisEquipamento
      : os.detalhesConclusao && Array.isArray(os.detalhesConclusao.seriais)
      ? os.detalhesConclusao.seriais
      : [];
    var serial1Val = existingSeriais[0] || "";
    var serial2Val = existingSeriais[1] || "";

    var eqRecovered = os.conclusao === "retirado" || eqPhotos.length > 0 || existingSeriais.length > 0;

    var eqPhotosHtml = eqPhotos
      .map(function (src, idx) {
        return (
          '<div style="position:relative;display:inline-block;margin:6px 8px 0 0;">' +
            '<img class="photo-preview" style="max-height:110px;margin-top:0;" src="' + src + '" alt="Foto equipamento ' + (idx + 1) + '" />' +
            '<button type="button" class="btn btn-outline" data-rem-eq-photo="' + idx + '" style="margin-top:4px;padding:3px 8px;font-size:0.75rem;width:100%;">Remover #' + (idx + 1) + "</button>" +
          "</div>"
        );
      })
      .join("");

    var hasSaida = Boolean(os.saidaEm);
    var hasChegada = Boolean(os.chegadaEm || os.status === "no_local");
    var saidaBtnClass = hasSaida ? "btn btn-done-blue" : "btn btn-secondary";
    var saidaBtnText = hasSaida
      ? "✓ Saída " + formatTimeShortBr(os.saidaEm)
      : "Saí";
    var chegueiBtnClass = hasChegada ? "btn btn-done-green" : "btn btn-outline";
    var chegueiBtnText = hasChegada
      ? "✓ Local " + (formatTimeShortBr(os.chegadaEm) || "OK")
      : "Cheguei";
    var absentVisits = st.getAbsentVisits ? st.getAbsentVisits(os) : [];
    var absentCount = absentVisits.length;
    var nextAbsentNum = Math.min(3, absentCount + 1);
    var visitedTodayFlag = st.isVisitedToday ? st.isVisitedToday(os) : false;
    var readySerasa = st.isReadyForSerasa && st.isReadyForSerasa(os);

    var descTextToShow = (os.descricaoCompleta || "").trim();
    var visitsCountLabel =
      "Visitas: " +
      absentCount +
      "/3" +
      (readySerasa ? " • SERASA" : visitedTodayFlag ? " • Já visitada hoje" : "");

    ui.openModal(
      '<div class="modal-header" style="margin-bottom:8px;">' +
        '<div style="min-width:0;">' +
          '<div style="display:flex;gap:5px;flex-wrap:wrap;align-items:center;">' +
            '<span class="badge badge-pendente">OS ' + ui.escapeHtml(os.numeroOs) + "</span>" +
            '<span class="badge ' + (readySerasa ? "badge-serasa" : "badge-visita") + '">' + ui.escapeHtml(visitsCountLabel) + "</span>" +
            ui.statusBadgeHtml(os) +
          "</div>" +
          '<h3 style="margin:5px 0 0;font-size:1.08rem;">' + ui.escapeHtml(os.cliente) + "</h3>" +
        "</div>" +
        '<button class="modal-close" type="button" onclick="window.GigaBoyUI.closeModal()">×</button>' +
      "</div>" +
      houseMemHtml +
      (descTextToShow || hasPickupAddr
        ? '<div class="form-box" style="background:#fffbeb;border:1.5px solid #f59e0b;margin:0 0 8px;padding:8px 10px;">' +
            (hasPickupAddr
              ? '<div style="color:#c2410c;font-weight:800;font-size:0.86rem;margin-bottom:2px;">2º End.: ' + ui.escapeHtml(os.enderecoRetirada) + "</div>"
              : "") +
            (descTextToShow
              ? '<div style="font-size:0.84rem;font-weight:600;line-height:1.35;white-space:pre-line;color:#0f2342;">' + ui.escapeHtml(descTextToShow) + "</div>"
              : "") +
          "</div>"
        : "") +
      '<div style="font-size:0.86rem;line-height:1.35;margin-bottom:8px;color:#334155;">' +
        "<strong>" + (hasPickupAddr ? "1º End.:" : "End.:") + "</strong> " + ui.escapeHtml(cadAddress) +
        (os.referencia ? " (" + ui.escapeHtml(os.referencia) + ")" : "") +
        (hasPickupAddr
          ? ' <a href="' + cadMapsUrl + '" target="_blank" rel="noopener" style="font-size:0.78rem;">Maps 1º</a>'
          : "") +
      "</div>" +
      '<div class="motoboy-quick-grid-3">' +
        '<button type="button" id="btn-sai-endereco" class="' + saidaBtnClass + '">' + ui.escapeHtml(saidaBtnText) + "</button>" +
        '<button type="button" id="btn-cheguei" class="' + chegueiBtnClass + '">' + ui.escapeHtml(chegueiBtnText) + "</button>" +
        '<a id="btn-nav-maps" class="btn btn-primary" href="' + mapsUrl + '" target="_blank" rel="noopener">' +
          (hasPickupAddr ? "Maps 2º" : "Maps") +
        "</a>" +
        '<a id="btn-nav-waze" class="btn btn-outline" href="' + wazeUrl + '" target="_blank" rel="noopener">' +
          (hasPickupAddr ? "Waze 2º" : "Waze") +
        "</a>" +
        '<a class="btn btn-outline" href="' + telUrl + '">Ligar</a>' +
        '<a class="btn btn-outline" href="' + waUrl + '" target="_blank" rel="noopener">Whats</a>' +
      "</div>" +
      '<div class="motoboy-quick-grid-2">' +
        '<button type="button" id="btn-capturar-gps" class="btn ' + (gps ? "btn-done-blue" : "btn-outline") + '">' +
          (gps ? "✓ GPS salvo" : "Salvar GPS") +
        "</button>" +
        '<label for="foto-casa-input" class="btn ' + (os.fotoCasa ? "btn-done-green" : "btn-outline") + '" style="margin:0;cursor:pointer;">' +
          (os.fotoCasa ? "✓ Foto casa" : "Foto casa") +
        "</label>" +
        '<input id="foto-casa-input" type="file" accept="image/*" capture="environment" class="hidden" />' +
      "</div>" +
      (os.fotoCasa
        ? '<div style="display:flex;align-items:center;gap:8px;margin-bottom:8px;">' +
            '<img id="foto-casa-preview" class="photo-preview" style="max-height:64px;margin:0;border-radius:8px;" src="' + os.fotoCasa + '" alt="Foto da casa" />' +
            '<button type="button" id="btn-remover-foto-casa" class="btn btn-outline" style="padding:5px 9px;font-size:0.76rem;">Remover</button>' +
          "</div>"
        : "") +
      '<div class="form-field" style="margin-bottom:8px;">' +
        '<textarea id="os-observacao" rows="2" placeholder="Relato da visita..." style="padding:8px 10px;font-size:0.9rem;">' +
          ui.escapeHtml(os.observacao || "") +
        "</textarea>" +
      "</div>" +
      '<div class="form-box" style="margin:0 0 8px;padding:8px 10px;">' +
        '<label style="display:flex;align-items:center;gap:8px;font-weight:700;font-size:0.88rem;cursor:pointer;">' +
          '<input id="os-equip-recuperado" type="checkbox" ' + (eqRecovered ? "checked" : "") + ' /> Equipamento recuperado' +
        "</label>" +
        '<div id="foto-equip-wrap" class="' + (eqRecovered ? "" : "hidden") + '" style="margin-top:8px;">' +
          '<div style="font-size:0.78rem;margin-bottom:6px;color:#334155;">MAC: <code>' + ui.escapeHtml(cx.mac || "-") + "</code></div>" +
          '<div class="form-field" style="margin-bottom:6px;">' +
            '<input id="os-serial-1" type="text" value="' + ui.escapeHtml(serial1Val) + '" placeholder="Serial 1 (opcional)" autocomplete="off" style="padding:8px 10px;font-size:0.88rem;" />' +
          "</div>" +
          '<div id="serial-2-wrap" class="form-field ' + (serial2Val ? "" : "hidden") + '" style="margin-bottom:6px;">' +
            '<input id="os-serial-2" type="text" value="' + ui.escapeHtml(serial2Val) + '" placeholder="Serial 2 (opcional)" autocomplete="off" style="padding:8px 10px;font-size:0.88rem;" />' +
          "</div>" +
          '<div style="display:flex;gap:6px;flex-wrap:wrap;">' +
            '<button id="btn-add-serial-2" type="button" class="btn btn-outline ' + (serial2Val ? "hidden" : "") + '" style="padding:7px 10px;font-size:0.8rem;">+ Outro serial</button>' +
            '<input id="foto-equip-input" type="file" accept="image/*" capture="environment" class="hidden" />' +
            '<button id="btn-add-foto-equip" type="button" class="btn btn-secondary" style="padding:7px 10px;font-size:0.8rem;">+ Foto equip. (' + eqPhotos.length + ")</button>" +
          "</div>" +
          (eqPhotosHtml ? '<div style="margin-top:6px;">' + eqPhotosHtml + "</div>" : "") +
        "</div>" +
      "</div>" +
      '<div style="display:flex;flex-direction:column;gap:7px;margin-bottom:10px;">' +
        '<button id="btn-salvar-conclusao" class="btn btn-primary btn-lg" style="width:100%;padding:12px;" type="button">Concluir / Encerrar</button>' +
        '<div class="motoboy-quick-grid-2" style="margin-bottom:0;">' +
          '<button id="btn-cliente-mudou" class="btn btn-outline" style="border-color:#f97316;color:#9a3412;" type="button">Cliente mudou-se</button>' +
          (absentCount < 3 && os.status !== "concluida"
            ? '<button id="btn-visita-ausente" class="btn" style="background:#d97706;color:#ffffff;box-shadow:0 3px 0 #92400e;" type="button">Ausente (' + nextAbsentNum + "/3)</button>"
            : '<button id="btn-registrar-visita" class="btn btn-outline" type="button">Salvar obs.</button>') +
        "</div>" +
        (absentCount < 3 && os.status !== "concluida"
          ? '<button id="btn-registrar-visita" class="btn btn-outline" style="width:100%;padding:7px;font-size:0.8rem;" type="button">Salvar obs.</button>'
          : "") +
      "</div>" +
      '<details class="motoboy-compact-details">' +
        '<summary>Histórico (' + (Array.isArray(os.tentativas) ? os.tentativas.length : 0) + ")</summary>" +
        '<div style="margin-top:6px;">' + buildHistoryHtml(os, ui) + "</div>" +
      "</details>" +
      '<details class="motoboy-compact-details">' +
        "<summary>Dados técnicos, financeiro e GPS manual</summary>" +
        '<div style="margin-top:6px;line-height:1.45;font-size:0.82rem;">' +
          "<div><strong>Plano:</strong> " + ui.escapeHtml(os.plano) + "</div>" +
          "<div><strong>Conexão:</strong> " + ui.escapeHtml((cx.olt || "-") + " | CTO: " + (cx.cto || "-") + " | Porta: " + (cx.porta || "-")) + "</div>" +
          "<div><strong>Login:</strong> " + ui.escapeHtml(cx.login || "-") + " | <strong>MAC:</strong> <code>" + ui.escapeHtml(cx.mac || "-") + "</code></div>" +
          "<div><strong>Equip.:</strong> " + eqList.map(function (e) { return ui.escapeHtml((e.tipo ? e.tipo + ": " : "") + e.marca + " " + e.modelo); }).join(" + ") + "</div>" +
          '<div style="margin-top:4px;"><strong>Atraso:</strong> ' + st.formatCurrency(os.valorAtraso) + (faturasHtml ? "<div>" + faturasHtml + "</div>" : "") + "</div>" +
          gpsInfoHtml +
          '<div style="display:flex;gap:6px;margin-top:6px;">' +
            '<input id="gps-manual-input" type="text" placeholder="lat, lng" style="flex:1;padding:6px 8px;border-radius:8px;border:1px solid #cbd5e1;font-size:0.82rem;" value="' +
            (gps ? gps.lat.toFixed(6) + ", " + gps.lng.toFixed(6) : "") +
            '" />' +
            '<button type="button" id="btn-salvar-gps-manual" class="btn btn-outline" style="padding:6px 10px;font-size:0.8rem;">OK</button>' +
          "</div>" +
          (st.canCurrentUserRemove && st.canCurrentUserRemove()
            ? '<button id="btn-remover-os-modal" class="btn btn-outline" style="width:100%;margin-top:8px;padding:7px;font-size:0.8rem;color:#dc2626;border-color:#fca5a5;" type="button">Remover OS</button>'
            : "") +
        "</div>" +
      "</details>"
    );

    var equipCheckbox = document.getElementById("os-equip-recuperado");
    var fotoEquipWrap = document.getElementById("foto-equip-wrap");
    if (equipCheckbox && fotoEquipWrap) {
      equipCheckbox.addEventListener("change", function () {
        fotoEquipWrap.classList.toggle("hidden", !this.checked);
      });
    }

    var btnAddSerial2 = document.getElementById("btn-add-serial-2");
    var serial2Wrap = document.getElementById("serial-2-wrap");
    var serial1Input = document.getElementById("os-serial-1");
    var serial2Input = document.getElementById("os-serial-2");
    if (btnAddSerial2 && serial2Wrap) {
      btnAddSerial2.addEventListener("click", function () {
        ui.pulseButton(this);
        serial2Wrap.classList.remove("hidden");
        btnAddSerial2.classList.add("hidden");
        if (serial2Input) serial2Input.focus();
      });
    }
    function readTypedSerials() {
      var list = [];
      if (serial1Input && serial1Input.value.trim()) list.push(serial1Input.value.trim());
      if (serial2Input && serial2Input.value.trim()) list.push(serial2Input.value.trim());
      return list;
    }
    if (serial1Input) {
      serial1Input.addEventListener("change", function () {
        st.saveOrderSerials(os.id, readTypedSerials());
      });
    }
    if (serial2Input) {
      serial2Input.addEventListener("change", function () {
        st.saveOrderSerials(os.id, readTypedSerials());
      });
    }

    var zoomImgsMoto = document.querySelectorAll(".photo-preview");
    for (var zm = 0; zm < zoomImgsMoto.length; zm++) {
      zoomImgsMoto[zm].classList.add("photo-zoomable");
      zoomImgsMoto[zm].addEventListener("click", function () {
        ui.openPhotoLightbox(this.src, this.alt || "Foto");
      });
    }

    var eqPhotoInput = document.getElementById("foto-equip-input");
    var btnAddEqPhoto = document.getElementById("btn-add-foto-equip");
    if (btnAddEqPhoto && eqPhotoInput) {
      btnAddEqPhoto.addEventListener("click", function () {
        eqPhotoInput.click();
      });
    }
    if (eqPhotoInput) {
      eqPhotoInput.addEventListener("change", function (e) {
        var file = e.target.files && e.target.files[0];
        if (!file) return;
        compressImageFile(file, 600, function (dataUrl) {
          st.addEquipmentPhoto(os.id, dataUrl);
          ui.showToast("Foto do equipamento adicionada!");
          openOrderDetail(os.id);
        });
      });
    }

    var remEqBtns = document.querySelectorAll("[data-rem-eq-photo]");
    for (var rp = 0; rp < remEqBtns.length; rp++) {
      remEqBtns[rp].addEventListener("click", function () {
        var idx = parseInt(this.getAttribute("data-rem-eq-photo"), 10);
        st.removeEquipmentPhoto(os.id, idx);
        openOrderDetail(os.id);
      });
    }

    document.getElementById("btn-sai-endereco").addEventListener("click", function () {
      ui.pulseButton(this);
      st.markOnTheWay(os.id);
      ui.showToast("✓ Saída para o endereço registrada!");
      openOrderDetail(os.id);
    });

    document.getElementById("btn-cheguei").addEventListener("click", function () {
      ui.pulseButton(this);
      st.markArrived(os.id);
      if (!os.gpsCasa) tryAutoCaptureGps(os.id);
      ui.showToast("✓ Chegada no local registrada!");
      openOrderDetail(os.id);
    });

    function onNavigateClick() {
      ui.pulseButton(this);
      if (os.status === "pendente") {
        st.markOnTheWay(os.id);
        ui.showToast("✓ Em rota! Abrindo navegação...");
      }
    }
    document.getElementById("btn-nav-maps").addEventListener("click", onNavigateClick);
    document.getElementById("btn-nav-waze").addEventListener("click", onNavigateClick);

    document.getElementById("btn-capturar-gps").addEventListener("click", function () {
      var gpsBtn = this;
      ui.pulseButton(gpsBtn);
      if (!navigator.geolocation) {
        ui.showToast("GPS não disponível neste navegador. Cole as coordenadas manualmente.");
        return;
      }
      gpsBtn.disabled = true;
      gpsBtn.textContent = "Obtendo GPS...";
      ui.showToast("Obtendo localização GPS...");
      navigator.geolocation.getCurrentPosition(
        function (pos) {
          st.saveOrderGps(os.id, pos.coords.latitude, pos.coords.longitude);
          ui.showToast("✓ GPS da casa salvo com sucesso!");
          openOrderDetail(os.id);
        },
        function () {
          gpsBtn.disabled = false;
          gpsBtn.textContent = "Salvar GPS";
          ui.showToast("Não foi possível obter o GPS automático.");
        },
        { enableHighAccuracy: true, timeout: 10000 }
      );
    });

    document.getElementById("btn-salvar-gps-manual").addEventListener("click", function () {
      ui.pulseButton(this);
      var raw = (document.getElementById("gps-manual-input").value || "").trim();
      var parts = raw.split(/[,\s]+/);
      if (parts.length < 2 || isNaN(Number(parts[0])) || isNaN(Number(parts[1]))) {
        ui.showToast("Digite coordenadas válidas, ex.: -18.5067, -54.7602");
        return;
      }
      st.saveOrderGps(os.id, Number(parts[0]), Number(parts[1]));
      ui.showToast("✓ GPS da casa salvo!");
      openOrderDetail(os.id);
    });

    document.getElementById("foto-casa-input").addEventListener("change", function (e) {
      var file = e.target.files && e.target.files[0];
      if (!file) return;
      compressImageFile(file, 600, function (dataUrl) {
        st.saveOrderPhoto(os.id, "fotoCasa", dataUrl);
        ui.showToast("✓ Foto da casa salva!");
        openOrderDetail(os.id);
      });
    });

    var btnRemCasa = document.getElementById("btn-remover-foto-casa");
    if (btnRemCasa) {
      btnRemCasa.addEventListener("click", function () {
        ui.pulseButton(this);
        st.saveOrderPhoto(os.id, "fotoCasa", null);
        openOrderDetail(os.id);
      });
    }

    var btnAusente = document.getElementById("btn-visita-ausente");
    if (btnAusente) {
      btnAusente.addEventListener("click", function () {
        var btn = this;
        ui.pulseButton(btn);
        var obs = (document.getElementById("os-observacao").value || "").trim();
        btn.disabled = true;
        btn.textContent = "✓ Registrando visita...";
        var res = st.registerAbsentVisit(os.id, obs);
        ui.closeModal();
        if (res && res.reachedThree) {
          ui.showToast("✓ 3ª visita registrada (3 de 3)! OS encerrada e marcada p/ Cancelamento / Serasa.");
        } else if (res) {
          ui.showToast(
            "✓ Visita " +
              res.visitCount +
              " de 3 registrada! OS continua aberta para próxima tentativa em outro dia/horário."
          );
        }
      });
    }

    var btnMudou = document.getElementById("btn-cliente-mudou");
    if (btnMudou) {
      btnMudou.addEventListener("click", function () {
        var btn = this;
        ui.pulseButton(btn);
        var obs = (document.getElementById("os-observacao").value || "").trim();
        btn.disabled = true;
        btn.textContent = "✓ Concluindo como Mudou-se...";
        st.concludeOrder(
          os.id,
          "mudou_se",
          { mudouSe: true },
          obs || "Cliente mudou-se e não há mais informações no local",
          "Motoboy"
        );
        ui.closeModal();
        ui.showToast("✓ OS concluída como Mudou-se!");
      });
    }

    document.getElementById("btn-registrar-visita").addEventListener("click", function () {
      var btn = this;
      ui.pulseButton(btn);
      var obs = (document.getElementById("os-observacao").value || "").trim();
      if (!obs) {
        ui.showToast("Escreva o que aconteceu antes de registrar a tentativa.");
        return;
      }
      btn.disabled = true;
      btn.textContent = "✓ Salvando tentativa...";
      st.addAttempt(os.id, obs, "Motoboy");
      ui.showToast("✓ Tentativa registrada com data e hora!");
      openOrderDetail(os.id);
    });

    document.getElementById("btn-salvar-conclusao").addEventListener("click", function () {
      var btn = this;
      ui.pulseButton(btn);
      var obs = (document.getElementById("os-observacao").value || "").trim();
      var recovered = document.getElementById("os-equip-recuperado").checked;
      if (!obs && !recovered) {
        ui.showToast("Escreva o que aconteceu ou marque que recuperou o equipamento.");
        return;
      }
      btn.disabled = true;
      btn.textContent = "✓ Salvando conclusão...";
      var conclusionId = recovered ? "retirado" : "relato_livre";
      var typedSerials = recovered ? readTypedSerials() : [];
      var detailsObj = recovered ? { seriais: typedSerials } : null;
      st.concludeOrder(os.id, conclusionId, detailsObj, obs || "Equipamento recuperado", "Motoboy");
      ui.closeModal();
      ui.showToast("✓ OS concluída e salva!");
    });

    var btnRemModal = document.getElementById("btn-remover-os-modal");
    if (btnRemModal) {
      btnRemModal.addEventListener("click", function () {
        var ok = window.confirm(
          "Cancelar e remover a OS Nº " + (os.numeroOs || "-") + " (" + os.cliente + ") da rota?"
        );
        if (!ok) return;
        st.removeOrder(os.id).then(function (res) {
          ui.closeModal();
          if (res && res.ok) {
            ui.showToast("OS cancelada e removida da rota!");
          } else {
            ui.showToast((res && res.error) || "Erro ao remover OS.");
          }
        });
      });
    }
  }

  function renderOrderCard(os, ui) {
    var st = window.GigaBoyState;
    var hasPickup = Boolean(os.enderecoRetirada && os.enderecoRetirada.trim());
    var descShort = String(os.descricaoCompleta || "")
      .replace(/\s+/g, " ")
      .trim();
    if (descShort.length > 95) descShort = descShort.slice(0, 92) + "...";

    var absentVisits = st.getAbsentVisits ? st.getAbsentVisits(os) : [];
    var absentCount = absentVisits.length;
    var visitLineHtml = "";
    if (absentCount > 0) {
      var prevTimes = absentVisits
        .map(function (v) {
          var parts = String(v.dataHora || "").split(/[,\s]+/);
          return (parts[0] ? parts[0].slice(0, 5) : "") + (parts[1] ? " " + parts[1] : "");
        })
        .join(", ");
      visitLineHtml =
        '<div style="font-size:0.77rem;font-weight:700;color:#b45309;margin-top:2px;">' +
        "Visitas realizadas: " +
        absentCount +
        " de 3" +
        (prevTimes ? " (" + ui.escapeHtml(prevTimes) + ")" : "") +
        "</div>";
    }

    var borderStyle = os.outraUnidade
      ? ' style="border-left:5px solid #ea580c;background:#fffaf5;"'
      : hasPickup
      ? ' style="border-left:4px solid #ff6b00;"'
      : "";

    if (hasPickup) {
      return (
        '<div class="os-row-min" data-os-id="' + os.id + '"' + borderStyle + ">" +
          '<div style="min-width:0;">' +
            '<div class="os-row-min-addr" style="color:#c2410c;">Retirar em: ' + ui.escapeHtml(os.enderecoRetirada) + "</div>" +
            '<div class="os-row-min-client">' + ui.escapeHtml(os.cliente) + " • " + ui.escapeHtml(os.bairro) + " • Cad.: " + ui.escapeHtml(os.rua) + "</div>" +
            (descShort ? '<div style="font-size:0.78rem;color:#92400e;margin-top:2px;">Desc.: ' + ui.escapeHtml(descShort) + "</div>" : "") +
            visitLineHtml +
          "</div>" +
          '<div style="display:flex;flex-direction:column;align-items:flex-end;gap:4px;flex-shrink:0;">' + ui.statusBadgeHtml(os) + "</div>" +
        "</div>"
      );
    }
    return (
      '<div class="os-row-min" data-os-id="' + os.id + '"' + borderStyle + ">" +
        '<div style="min-width:0;">' +
          '<div class="os-row-min-addr">' + ui.escapeHtml(os.rua) + "</div>" +
          '<div class="os-row-min-client">' + ui.escapeHtml(os.cliente) + " • " + ui.escapeHtml(os.bairro) + (os.referencia ? " • " + ui.escapeHtml(os.referencia) : "") + "</div>" +
          (descShort ? '<div style="font-size:0.78rem;color:#475569;margin-top:2px;">Desc.: ' + ui.escapeHtml(descShort) + "</div>" : "") +
          visitLineHtml +
        "</div>" +
        '<div style="display:flex;flex-direction:column;align-items:flex-end;gap:4px;flex-shrink:0;">' + ui.statusBadgeHtml(os) + "</div>" +
      "</div>"
    );
  }

  function renderBairroGroups(ordersList, ui, hasSearch, keyPrefix, showRouteBtn, emptyMsg) {
    if (ordersList.length === 0) {
      return (
        '<div class="card empty-state" style="margin-bottom:14px;">' +
          '<p style="margin:0;color:#5b6b84;">' + ui.escapeHtml(emptyMsg) + "</p>" +
        "</div>"
      );
    }

    var groupsMap = {};
    for (var i = 0; i < ordersList.length; i++) {
      var os = ordersList[i];
      if (!groupsMap[os.bairro]) {
        groupsMap[os.bairro] = { bairro: os.bairro, orders: [], totalAtraso: 0 };
      }
      groupsMap[os.bairro].orders.push(os);
      groupsMap[os.bairro].totalAtraso += os.valorAtraso || 0;
    }

    var groups = Object.keys(groupsMap)
      .map(function (k) {
        return groupsMap[k];
      })
      .sort(function (a, b) {
        if (b.orders.length !== a.orders.length) return b.orders.length - a.orders.length;
        return b.totalAtraso - a.totalAtraso;
      });

    return groups
      .map(function (g) {
        var toggleKey = keyPrefix + "::" + g.bairro;
        var isOpen = hasSearch || Boolean(expandedBairros[toggleKey]);
        var arrow = isOpen ? "▼" : "▶";
        var routeBtn = showRouteBtn
          ? '<a class="btn btn-secondary" style="padding:7px 11px;font-size:0.82rem;" href="' +
            buildBairroRouteUrl(g.orders) +
            '" target="_blank" rel="noopener" onclick="event.stopPropagation()">Rota (' +
            Math.min(4, g.orders.length) +
            ")</a>"
          : "";

        var limit = bairroLimits[toggleKey] || PAGE_STEP;
        var visibleOrders = g.orders.slice(0, limit);
        var remaining = g.orders.length - visibleOrders.length;
        var moreBtn =
          remaining > 0
            ? '<button type="button" class="btn btn-outline" style="width:100%;margin-top:4px;padding:9px;" data-more-bairro="' +
              ui.escapeHtml(toggleKey) +
              '">Mostrar mais (+' +
              Math.min(PAGE_STEP, remaining) +
              " de " +
              remaining +
              " restantes)</button>"
            : "";

        var listHtml = isOpen
          ? '<div class="bairro-list-wrap">' +
            visibleOrders
              .map(function (os) {
                return renderOrderCard(os, ui);
              })
              .join("") +
            moreBtn +
            "</div>"
          : "";

        return (
          '<div class="bairro-group" style="margin-bottom:10px;">' +
            '<div class="bairro-toggle-bar" data-toggle-bairro="' + ui.escapeHtml(toggleKey) + '">' +
              '<div class="bairro-toggle-left"><span>' + arrow + "</span><span>" + ui.escapeHtml(g.bairro) + " (" + g.orders.length + ")</span></div>" +
              routeBtn +
            "</div>" +
            listHtml +
          "</div>"
        );
      })
      .join("");
  }

  function render(container, state) {
    var ui = window.GigaBoyUI;
    var st = window.GigaBoyState;
    var m = st.getMetrics();
    var q = (state.motoboySearch || "").trim().toLowerCase();

    var filtered = state.orders.filter(function (os) {
      if (!q) return true;
      return (
        os.cliente.toLowerCase().indexOf(q) !== -1 ||
        os.rua.toLowerCase().indexOf(q) !== -1 ||
        String(os.enderecoRetirada || "").toLowerCase().indexOf(q) !== -1 ||
        String(os.referencia || "").toLowerCase().indexOf(q) !== -1 ||
        os.protocolo.toLowerCase().indexOf(q) !== -1 ||
        String(os.numeroOs || "").toLowerCase().indexOf(q) !== -1 ||
        os.bairro.toLowerCase().indexOf(q) !== -1
      );
    });

    var openOrders = filtered.filter(function (os) {
      return os.status !== "concluida";
    });
    var visitedOrders = filtered.filter(function (os) {
      return os.status === "concluida";
    });

    // Separa OS urgentes enviadas por Outras Unidades (fazer hoje!) + separa as que ainda faltam ir hoje das já visitadas hoje!
    var priorityOpenToday = openOrders.filter(function (os) {
      return Boolean(os.outraUnidade) && !(st.isVisitedToday && st.isVisitedToday(os));
    });
    var openToVisitToday = openOrders.filter(function (os) {
      return !(st.isVisitedToday && st.isVisitedToday(os));
    });
    var openAlreadyVisitedToday = openOrders.filter(function (os) {
      return Boolean(st.isVisitedToday && st.isVisitedToday(os));
    });

    var hasSearch = q.length > 0;
    var nowMs = Date.now();
    var todayStr = window.GigaBoyData.todayIso();

    var closedByPeriod = visitedOrders.filter(function (os) {
      if (hasSearch || closedPeriod === "todas") return true;
      if (!os.concluidaEm) return true;
      var d = new Date(os.concluidaEm);
      if (isNaN(d.getTime())) return true;
      if (closedPeriod === "hoje") {
        var iso =
          d.getFullYear() +
          "-" +
          String(d.getMonth() + 1).padStart(2, "0") +
          "-" +
          String(d.getDate()).padStart(2, "0");
        return iso === todayStr;
      }
      return nowMs - d.getTime() <= 7 * 24 * 60 * 60 * 1000;
    });

    var periodBarHtml =
      '<div class="motoboy-tabs" style="margin-bottom:10px;">' +
        '<button type="button" class="motoboy-tab ' + (closedPeriod === "hoje" ? "active" : "") + '" data-period="hoje" style="padding:7px 10px;font-size:0.82rem;">Hoje</button>' +
        '<button type="button" class="motoboy-tab ' + (closedPeriod === "7dias" ? "active" : "") + '" data-period="7dias" style="padding:7px 10px;font-size:0.82rem;">Últimos 7 dias</button>' +
        '<button type="button" class="motoboy-tab ' + (closedPeriod === "todas" ? "active" : "") + '" data-period="todas" style="padding:7px 10px;font-size:0.82rem;">Histórico (' + visitedOrders.length + ")</button>" +
      "</div>";

    var priorityBannerHtml =
      priorityOpenToday.length > 0
        ? '<div class="priority-unit-banner">' +
            '<div class="priority-unit-title">' +
              '<span>Outras Unidades — Fazer Hoje (' + priorityOpenToday.length + ")</span>" +
              '<span class="badge badge-hoje">Prioridade</span>' +
            "</div>" +
            '<div style="display:flex;flex-direction:column;gap:6px;">' +
              priorityOpenToday
                .map(function (os) {
                  return renderOrderCard(os, ui);
                })
                .join("") +
            "</div>" +
          "</div>"
        : "";

    var visitedTodayHtml =
      openAlreadyVisitedToday.length > 0
        ? '<div class="visited-today-section">' +
            '<div class="section-divider-title" style="color:#92400e;">Já visitadas hoje — faltam próximas tentativas (' +
              openAlreadyVisitedToday.length +
            ")</div>" +
            renderBairroGroups(
              openAlreadyVisitedToday,
              ui,
              hasSearch,
              "visitadas_hoje",
              false,
              ""
            ) +
          "</div>"
        : "";

    var abertasHtml =
      priorityBannerHtml +
      '<div class="section-divider-title">Para visitar hoje — por bairro (' + openToVisitToday.length + ")</div>" +
      renderBairroGroups(
        openToVisitToday,
        ui,
        hasSearch,
        "abertas",
        true,
        openAlreadyVisitedToday.length > 0
          ? "Todas as OS abertas de hoje já receberam a visita do dia!"
          : "Nenhuma OS aberta no momento."
      ) +
      visitedTodayHtml;
    var encerradasHtml =
      '<div class="section-divider-title">OS Encerradas — por bairro (' + closedByPeriod.length + ")</div>" +
      (hasSearch ? "" : periodBarHtml) +
      renderBairroGroups(
        closedByPeriod,
        ui,
        hasSearch,
        "encerradas",
        false,
        "Nenhuma OS encerrada neste período."
      );

    var listHtml = "";
    if (listFilter === "abertas") {
      listHtml = abertasHtml;
    } else if (listFilter === "encerradas") {
      listHtml = encerradasHtml;
    } else {
      listHtml = abertasHtml + encerradasHtml;
    }

    container.innerHTML =
      '<div class="motoboy-shell">' +
        '<div class="motoboy-stats">' +
          '<button type="button" class="motoboy-stat" data-tab="abertas" style="text-align:left;cursor:pointer;">' +
            '<div class="lbl">OS Abertas</div><div class="num">' + m.pendentes + "</div>" +
          "</button>" +
          '<button type="button" class="motoboy-stat" data-tab="encerradas" style="text-align:left;cursor:pointer;">' +
            '<div class="lbl">OS Encerradas</div><div class="num">' + m.concluidas + "</div>" +
          "</button>" +
        "</div>" +
        '<div class="card progress-card">' +
          '<div class="progress-header"><span>Progresso do dia</span><span>' + m.concluidas + "/" + m.total + " (" + m.progressoPct + "%)</span></div>" +
          '<div class="progress-track-wrap">' +
            '<div class="progress-track"><div class="progress-fill" style="width:' + m.progressoPct + '%;"></div></div>' +
          "</div>" +
        "</div>" +
        '<div style="display:flex;gap:8px;margin-bottom:14px;align-items:center;">' +
          '<input id="motoboy-search" class="search-box" style="margin-bottom:0;flex:1;" type="search" placeholder="Buscar por nome, rua, bairro ou OS..." value="' + ui.escapeHtml(state.motoboySearch || "") + '" />' +
          '<button id="btn-nova-os-motoboy" class="btn btn-primary" type="button" style="white-space:nowrap;padding:13px 14px;">+ Nova OS</button>' +
        "</div>" +
        '<div class="motoboy-tabs">' +
          '<button type="button" class="motoboy-tab ' + (listFilter === "todos" ? "active" : "") + '" data-tab="todos">Todas (' + filtered.length + ")</button>" +
          '<button type="button" class="motoboy-tab ' + (listFilter === "abertas" ? "active" : "") + '" data-tab="abertas">OS Abertas (' + openOrders.length + ")</button>" +
          '<button type="button" class="motoboy-tab ' + (listFilter === "encerradas" ? "active" : "") + '" data-tab="encerradas">OS Encerradas (' + visitedOrders.length + ")</button>" +
        "</div>" +
        listHtml +
      "</div>";

    var searchEl = document.getElementById("motoboy-search");
    searchEl.addEventListener("input", function (e) {
      var pos = e.target.selectionStart;
      st.setMotoboySearch(e.target.value);
      var nextEl = document.getElementById("motoboy-search");
      if (nextEl) {
        nextEl.focus();
        nextEl.setSelectionRange(pos, pos);
      }
    });

    document.getElementById("btn-nova-os-motoboy").addEventListener("click", function () {
      ui.openNewOrderModal();
    });

    var tabBtns = container.querySelectorAll("[data-tab]");
    for (var t = 0; t < tabBtns.length; t++) {
      tabBtns[t].addEventListener("click", function () {
        listFilter = this.getAttribute("data-tab");
        render(container, st.getState());
      });
    }

    var toggleBairros = container.querySelectorAll(".bairro-toggle-bar[data-toggle-bairro]");
    for (var b = 0; b < toggleBairros.length; b++) {
      toggleBairros[b].addEventListener("click", function () {
        var bName = this.getAttribute("data-toggle-bairro");
        expandedBairros[bName] = !expandedBairros[bName];
        render(container, st.getState());
      });
    }

    var periodBtns = container.querySelectorAll("[data-period]");
    for (var p = 0; p < periodBtns.length; p++) {
      periodBtns[p].addEventListener("click", function () {
        closedPeriod = this.getAttribute("data-period");
        render(container, st.getState());
      });
    }

    var moreBtns = container.querySelectorAll("[data-more-bairro]");
    for (var k = 0; k < moreBtns.length; k++) {
      moreBtns[k].addEventListener("click", function (e) {
        e.stopPropagation();
        var key = this.getAttribute("data-more-bairro");
        bairroLimits[key] = (bairroLimits[key] || PAGE_STEP) + PAGE_STEP;
        render(container, st.getState());
      });
    }

    var cards = container.querySelectorAll(".os-row-min[data-os-id]");
    for (var j = 0; j < cards.length; j++) {
      cards[j].addEventListener("click", function () {
        openOrderDetail(this.getAttribute("data-os-id"));
      });
    }
  }

  return { render: render };
})();
