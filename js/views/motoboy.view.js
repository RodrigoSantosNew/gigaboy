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
        var who = t.motoboy ? " — " + t.motoboy : "";
        items.push(
          '<div class="history-item"><strong>Visita (' +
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

      items.push(
        '<div class="history-item"><strong>O que aconteceu (' +
          ui.escapeHtml(formatDateTimeBr(os.concluidaEm)) +
          "):</strong> " +
          ui.escapeHtml(os.conclusaoLabel || "Concluída") +
          (os.atendidoPor ? " • <em>Por: " + ui.escapeHtml(os.atendidoPor) + "</em>" : "") +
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
    var eqRecovered = os.conclusao === "retirado" || eqPhotos.length > 0;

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

    var descTextToShow = (os.descricaoCompleta || "").trim();

    ui.openModal(
      '<div class="modal-header">' +
        '<div><span class="badge badge-pendente">OS Nº ' +
        ui.escapeHtml(os.numeroOs) +
        " • Prot. " +
        ui.escapeHtml(os.protocolo) +
        "</span> " +
        ui.statusBadgeHtml(os) +
        '<h3 style="margin:6px 0 0;">' +
        ui.escapeHtml(os.cliente) +
        "</h3>" +
        '<div style="font-size:0.8rem;color:#5b6b84;">CPF: ' +
        ui.escapeHtml(os.cpf || "-") +
        " • Fone: " +
        ui.escapeHtml(os.telefone || "-") +
        "</div></div>" +
        '<button class="modal-close" type="button" onclick="window.GigaBoyUI.closeModal()">×</button>' +
      "</div>" +
      houseMemHtml +
      '<div class="form-box" style="background:#fffbeb;border:2px solid #f59e0b;margin-top:0;margin-bottom:12px;">' +
        '<div style="font-weight:800;font-size:0.92rem;color:#92400e;margin-bottom:4px;">Descrição da Ordem de Serviço:</div>' +
        '<div style="font-size:0.93rem;font-weight:600;line-height:1.45;white-space:pre-line;color:#0f2342;">' +
        (descTextToShow
          ? ui.escapeHtml(descTextToShow)
          : '<span style="color:#64748b;font-weight:400;">Sem descrição adicional nesta OS.</span>') +
        "</div>" +
        (hasPickupAddr
          ? '<div style="margin-top:8px;padding-top:8px;border-top:1px dashed #fbbf24;color:#c2410c;font-weight:800;font-size:0.9rem;">' +
              "2º Endereço detectado na descrição: " +
              ui.escapeHtml(os.enderecoRetirada) +
            "</div>"
          : "") +
      "</div>" +
      '<div style="font-size:0.92rem;line-height:1.55;margin-bottom:10px;">' +
        "<div><strong>" + (hasPickupAddr ? "Endereço do cadastro (1º end.):" : "Endereço:") + "</strong> " + ui.escapeHtml(cadAddress) +
        (hasPickupAddr
          ? ' <span style="font-size:0.8rem;">(<a href="' + cadMapsUrl + '" target="_blank" rel="noopener">Maps 1º end.</a> • <a href="' + cadWazeUrl + '" target="_blank" rel="noopener">Waze 1º end.</a>)</span>'
          : "") +
        "</div>" +
        (os.referencia ? "<div><strong>Referência:</strong> " + ui.escapeHtml(os.referencia) + "</div>" : "") +
      "</div>" +
      '<div class="action-grid" style="margin-top:0;margin-bottom:14px;">' +
        '<button type="button" id="btn-sai-endereco" class="btn btn-secondary">Saí para o endereço</button>' +
        '<button type="button" id="btn-cheguei" class="btn btn-outline">Cheguei</button>' +
        '<a id="btn-nav-maps" class="btn btn-primary" href="' + mapsUrl + '" target="_blank" rel="noopener">' +
          (hasPickupAddr ? "Maps (2º Endereço)" : "Navegar no Google Maps") +
        "</a>" +
        '<a id="btn-nav-waze" class="btn btn-outline" href="' + wazeUrl + '" target="_blank" rel="noopener">' +
          (hasPickupAddr ? "Waze (2º Endereço)" : "Abrir no Waze") +
        "</a>" +
        '<a class="btn btn-outline" href="' + telUrl + '">Ligar</a>' +
        '<a class="btn btn-outline" href="' + waUrl + '" target="_blank" rel="noopener">WhatsApp</a>' +
      "</div>" +
      buildHistoryHtml(os, ui) +
      '<div style="font-size:0.88rem;line-height:1.55;margin-bottom:12px;">' +
        "<div><strong>Plano:</strong> " + ui.escapeHtml(os.plano) + "</div>" +
        "<div><strong>Conexão:</strong> " +
        ui.escapeHtml((cx.olt || "-") + " | CTO: " + (cx.cto || "-") + " | Porta: " + (cx.porta || "-")) +
        "</div>" +
        "<div><strong>Login:</strong> " + ui.escapeHtml(cx.login || "-") + " | <strong>MAC:</strong> <code>" + ui.escapeHtml(cx.mac || "-") + "</code></div>" +
        "<div><strong>Equipamento(s) esperado(s):</strong> " +
        eqList
          .map(function (e) {
            return ui.escapeHtml((e.tipo ? e.tipo + ": " : "") + e.marca + " " + e.modelo);
          })
          .join(" + ") +
        "</div>" +
      "</div>" +
      '<div class="form-box" style="margin-bottom:12px;margin-top:0;">' +
        '<div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:6px;">' +
          "<strong>Resumo financeiro (" + os.diasAtraso + " dias de atraso)</strong>" +
          (fin.serasa ? '<span class="badge badge-hoje">Sujeito ao Serasa</span>' : "") +
        "</div>" +
        '<div style="font-size:0.85rem;margin-top:6px;">' +
          "Atraso: <strong>" + st.formatCurrency(os.valorAtraso) + "</strong> • Proporcional: " +
          st.formatCurrency(fin.proporcional || 0) + " • Multa: " +
          st.formatCurrency(fin.multa || 0) + " • Valor equip.: " +
          st.formatCurrency(fin.valorEquipamento || 0) +
        "</div>" +
        (faturasHtml ? '<div style="margin-top:6px;">' + faturasHtml + "</div>" : "") +
      "</div>" +
      '<div class="gps-box">' +
        '<div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;">' +
          "<strong>GPS da casa do cliente</strong>" +
          '<button type="button" id="btn-capturar-gps" class="btn btn-secondary" style="padding:8px 12px;font-size:0.85rem;">Salvar GPS atual</button>' +
        "</div>" +
        gpsInfoHtml +
        '<div style="display:flex;gap:8px;margin-top:8px;">' +
          '<input id="gps-manual-input" type="text" placeholder="Ou cole lat, lng (ex: -18.5067, -54.7602)" style="flex:1;padding:8px 10px;border-radius:8px;border:1px solid #cbd5e1;font-size:0.84rem;" value="' +
          (gps ? gps.lat.toFixed(6) + ", " + gps.lng.toFixed(6) : "") +
          '" />' +
          '<button type="button" id="btn-salvar-gps-manual" class="btn btn-outline" style="padding:8px 10px;font-size:0.82rem;">Salvar</button>' +
        "</div>" +
      "</div>" +
      '<div class="form-box" style="margin-bottom:14px;">' +
        '<div class="form-field" style="margin-bottom:0;">' +
          '<label for="foto-casa-input">Foto da casa do cliente</label>' +
          '<input id="foto-casa-input" type="file" accept="image/*" capture="environment" />' +
          (os.fotoCasa
            ? '<img id="foto-casa-preview" class="photo-preview" src="' + os.fotoCasa + '" alt="Foto da casa do cliente" />' +
              '<button type="button" id="btn-remover-foto-casa" class="btn btn-outline" style="margin-top:6px;padding:6px 10px;font-size:0.8rem;">Remover foto da casa</button>'
            : "") +
        "</div>" +
      "</div>" +
      '<hr style="border:0;border-top:1px solid #dce4f0;margin:16px 0;" />' +
      '<h4 style="margin:0 0 8px;">Concluir visita</h4>' +
      '<div class="form-field">' +
        '<label for="os-observacao">O que aconteceu? (escreva aqui)</label>' +
        '<textarea id="os-observacao" rows="3" placeholder="Ex.: cliente não estava, combinou pagar sexta, equipamento retirado...">' +
        ui.escapeHtml(os.observacao || "") +
        "</textarea>" +
      "</div>" +
      '<div class="form-box" style="margin-bottom:14px;">' +
        '<label style="display:flex;align-items:center;gap:8px;font-weight:700;cursor:pointer;">' +
          '<input id="os-equip-recuperado" type="checkbox" ' + (eqRecovered ? "checked" : "") + ' /> Consegui recuperar o equipamento' +
        "</label>" +
        '<div id="foto-equip-wrap" class="' + (eqRecovered ? "" : "hidden") + '" style="margin-top:10px;">' +
          '<div style="font-size:0.85rem;font-weight:700;margin-bottom:6px;">Fotos do(s) equipamento(s) recuperado(s) (' + eqPhotos.length + ")</div>" +
          '<input id="foto-equip-input" type="file" accept="image/*" capture="environment" class="hidden" />' +
          '<button id="btn-add-foto-equip" type="button" class="btn btn-secondary" style="padding:9px 14px;font-size:0.88rem;">+ Tirar / Adicionar foto do equipamento</button>' +
          (eqPhotosHtml ? '<div style="margin-top:6px;">' + eqPhotosHtml + "</div>" : "") +
        "</div>" +
      "</div>" +
      '<div style="display:flex;flex-direction:column;gap:8px;">' +
        '<button id="btn-registrar-visita" class="btn btn-secondary btn-lg" style="width:100%;" type="button">Registrar tentativa (continua aberta)</button>' +
        '<button id="btn-salvar-conclusao" class="btn btn-primary btn-lg" style="width:100%;" type="button">Concluir / Encerrar OS</button>' +
        (st.canCurrentUserRemove && st.canCurrentUserRemove()
          ? '<button id="btn-remover-os-modal" class="btn btn-outline" style="width:100%;margin-top:6px;color:#dc2626;border-color:#fca5a5;" type="button">Cancelar / Remover esta OS da rota</button>'
          : "") +
      "</div>"
    );

    var equipCheckbox = document.getElementById("os-equip-recuperado");
    var fotoEquipWrap = document.getElementById("foto-equip-wrap");
    if (equipCheckbox && fotoEquipWrap) {
      equipCheckbox.addEventListener("change", function () {
        fotoEquipWrap.classList.toggle("hidden", !this.checked);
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

    var btnSavePickup = document.getElementById("btn-save-pickup-addr");
    if (btnSavePickup) {
      btnSavePickup.addEventListener("click", function () {
        var val = document.getElementById("pickup-addr-input").value;
        st.updatePickupAddress(os.id, val);
        ui.showToast(val.trim() ? "2º endereço de retirada salvo!" : "2º endereço removido.");
        openOrderDetail(os.id);
      });
    }

    document.getElementById("btn-sai-endereco").addEventListener("click", function () {
      st.markOnTheWay(os.id);
      openOrderDetail(os.id);
    });

    document.getElementById("btn-cheguei").addEventListener("click", function () {
      st.markArrived(os.id);
      openOrderDetail(os.id);
    });

    function onNavigateClick() {
      if (os.status === "pendente") {
        st.markOnTheWay(os.id);
      }
    }
    document.getElementById("btn-nav-maps").addEventListener("click", onNavigateClick);
    document.getElementById("btn-nav-waze").addEventListener("click", onNavigateClick);

    document.getElementById("btn-capturar-gps").addEventListener("click", function () {
      if (!navigator.geolocation) {
        ui.showToast("GPS não disponível neste navegador. Cole as coordenadas manualmente.");
        return;
      }
      ui.showToast("Obtendo localização GPS...");
      navigator.geolocation.getCurrentPosition(
        function (pos) {
          st.saveOrderGps(os.id, pos.coords.latitude, pos.coords.longitude);
          ui.showToast("GPS da casa salvo com sucesso!");
          openOrderDetail(os.id);
        },
        function () {
          ui.showToast("Não foi possível obter o GPS automático. Cole lat, lng manualmente.");
        },
        { enableHighAccuracy: true, timeout: 10000 }
      );
    });

    document.getElementById("btn-salvar-gps-manual").addEventListener("click", function () {
      var raw = (document.getElementById("gps-manual-input").value || "").trim();
      var parts = raw.split(/[,\s]+/);
      if (parts.length < 2 || isNaN(Number(parts[0])) || isNaN(Number(parts[1]))) {
        ui.showToast("Digite coordenadas válidas, ex.: -18.5067, -54.7602");
        return;
      }
      st.saveOrderGps(os.id, Number(parts[0]), Number(parts[1]));
      ui.showToast("GPS da casa salvo!");
      openOrderDetail(os.id);
    });

    document.getElementById("foto-casa-input").addEventListener("change", function (e) {
      var file = e.target.files && e.target.files[0];
      if (!file) return;
      compressImageFile(file, 600, function (dataUrl) {
        st.saveOrderPhoto(os.id, "fotoCasa", dataUrl);
        ui.showToast("Foto da casa salva!");
        openOrderDetail(os.id);
      });
    });

    var btnRemCasa = document.getElementById("btn-remover-foto-casa");
    if (btnRemCasa) {
      btnRemCasa.addEventListener("click", function () {
        st.saveOrderPhoto(os.id, "fotoCasa", null);
        openOrderDetail(os.id);
      });
    }

    document.getElementById("btn-registrar-visita").addEventListener("click", function () {
      var obs = (document.getElementById("os-observacao").value || "").trim();
      if (!obs) {
        ui.showToast("Escreva o que aconteceu antes de registrar a tentativa.");
        return;
      }
      st.addAttempt(os.id, obs);
      ui.showToast("Tentativa registrada com data e hora!");
      openOrderDetail(os.id);
    });

    document.getElementById("btn-salvar-conclusao").addEventListener("click", function () {
      var obs = (document.getElementById("os-observacao").value || "").trim();
      var recovered = document.getElementById("os-equip-recuperado").checked;
      if (!obs && !recovered) {
        ui.showToast("Escreva o que aconteceu ou marque que recuperou o equipamento.");
        return;
      }
      var conclusionId = recovered ? "retirado" : "relato_livre";
      var result = st.concludeOrder(os.id, conclusionId, null, obs || "Equipamento recuperado");
      ui.closeModal();
      ui.showToast("OS salva: " + (result ? result.os.conclusaoLabel : ""));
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
    var hasPickup = Boolean(os.enderecoRetirada && os.enderecoRetirada.trim());
    var descShort = String(os.descricaoCompleta || "")
      .replace(/\s+/g, " ")
      .trim();
    if (descShort.length > 95) descShort = descShort.slice(0, 92) + "...";

    if (hasPickup) {
      return (
        '<div class="os-row-min" data-os-id="' + os.id + '" style="border-left:4px solid #ff6b00;">' +
          '<div style="min-width:0;">' +
            '<div class="os-row-min-addr" style="color:#c2410c;">Retirar em: ' + ui.escapeHtml(os.enderecoRetirada) + "</div>" +
            '<div class="os-row-min-client">' + ui.escapeHtml(os.cliente) + " • Cad.: " + ui.escapeHtml(os.rua) + "</div>" +
            (descShort ? '<div style="font-size:0.78rem;color:#92400e;margin-top:2px;">Desc.: ' + ui.escapeHtml(descShort) + "</div>" : "") +
          "</div>" +
          ui.statusBadgeHtml(os) +
        "</div>"
      );
    }
    return (
      '<div class="os-row-min" data-os-id="' + os.id + '">' +
        '<div style="min-width:0;">' +
          '<div class="os-row-min-addr">' + ui.escapeHtml(os.rua) + "</div>" +
          '<div class="os-row-min-client">' + ui.escapeHtml(os.cliente) + (os.referencia ? " • " + ui.escapeHtml(os.referencia) : "") + "</div>" +
          (descShort ? '<div style="font-size:0.78rem;color:#475569;margin-top:2px;">Desc.: ' + ui.escapeHtml(descShort) + "</div>" : "") +
        "</div>" +
        ui.statusBadgeHtml(os) +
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

    var abertasHtml =
      '<div class="section-divider-title">OS Abertas — por bairro (' + openOrders.length + ")</div>" +
      renderBairroGroups(
        openOrders,
        ui,
        hasSearch,
        "abertas",
        true,
        "Nenhuma OS aberta no momento."
      );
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
