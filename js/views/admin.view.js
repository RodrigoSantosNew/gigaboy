// VIEW: Tela do Administrativo (onde a mágica acontece no PC: importar PDF, imprimir folha igual da Giga e gerenciar equipe)
// Tudo organizado bonitinho no padrão MVC — mãe, tô virando programador!
window.GigaBoyAdmin = (function () {
  var adminSearch = "";
  var adminPage = 1;
  var ADMIN_PAGE_SIZE = 25;

  function getMotoboyTargetInfo() {
    var active = [];
    if (window.GigaBoyAuth && window.GigaBoyAuth.listUsers) {
      var users = window.GigaBoyAuth.listUsers();
      for (var i = 0; i < users.length; i++) {
        if ((users[i].perfil === "motoboy" || users[i].perfil === "master") && users[i].ativo) {
          active.push(users[i].nome);
        }
      }
    }
    if (active.length === 1) {
      return {
        badge: "Motoboy ativo: " + active[0],
        sendBtn: "Enviar para " + active[0],
        sendingMsg: "Enviando rota do dia para " + active[0] + "...",
      };
    }
    if (active.length > 1) {
      return {
        badge: "Motoboys ativos: " + active.join(", "),
        sendBtn: "Enviar para o motoboy",
        sendingMsg: "Enviando rota do dia para os motoboys...",
      };
    }
    return {
      badge: "Nenhum motoboy ativo",
      sendBtn: "Enviar para o motoboy",
      sendingMsg: "Enviando rota do dia...",
    };
  }

  // Formata data/hora curtinha em pt-BR pro Administrativo saber exatamente quando foi registrado
  function formatDateTimeAdmin(isoStr) {
    if (!isoStr) return "";
    var d = new Date(isoStr);
    if (isNaN(d.getTime())) return String(isoStr);
    return d.toLocaleString("pt-BR", {
      day: "2-digit",
      month: "2-digit",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });
  }

  // Formata o relato do motoboy SEMPRE EM CAIXA ALTA pro Administrativo (preservando cada quebra de linha!)
  // O texto original do motoboy continua intacto lá no banco, aqui é só máscara de exibição na View!
  function buildAdminUppercaseReportHtml(os, ui) {
    var blocks = [];

    if (Array.isArray(os.tentativas) && os.tentativas.length > 0) {
      for (var i = 0; i < os.tentativas.length; i++) {
        var t = os.tentativas[i];
        if (!t || !t.relato) continue;
        var whoRole = t.perfil ? " (" + t.perfil + ")" : "";
        var head = "[" + (t.dataHora || "-") + (t.motoboy ? " - " + t.motoboy + whoRole : "") + "]: ";
        blocks.push(ui.toAdminUpper(head + t.relato));
      }
    }

    var obsRaw = String(os.observacao || "").trim();
    if (obsRaw) {
      blocks.push(ui.toAdminUpper(obsRaw));
    }

    if (!blocks.length) return "";
    return '<div class="admin-report-box">' + ui.escapeHtml(blocks.join("\n\n")) + "</div>";
  }

  // Modal completo do Administrativo: abre qualquer OS pra concluir (ex: Pago no escritório), alterar ou ver histórico!
  function openAdminOrderModal(orderId) {
    var st = window.GigaBoyState;
    var ui = window.GigaBoyUI;
    var os = st.getState().orders.find(function (item) {
      return item.id === orderId;
    });
    if (!os) return;

    var cx = os.conexao || {};
    var fin = os.financeiro || {};
    var cadAddress = os.rua + ", " + os.bairro + ", " + (os.cidade || "Coxim-MS");
    var hasPickupAddr = Boolean(os.enderecoRetirada && os.enderecoRetirada.trim());
    var descText = String(os.descricaoCompleta || "").trim();
    var faturasHtml = (fin.faturas || [])
      .map(function (f) {
        return '<span class="badge badge-pendente" style="margin:2px 4px 2px 0;">' + ui.escapeHtml(f) + "</span>";
      })
      .join("");

    var historyRows = [];
    if (os.aberturaEm) {
      historyRows.push(
        '<div class="history-item"><strong>OS aberta:</strong> ' +
          ui.escapeHtml(os.aberturaEm) +
          " (Operador: " +
          ui.escapeHtml(os.operador || "-") +
          ")</div>"
      );
    }
    if (os.saidaEm) {
      historyRows.push(
        '<div class="history-item"><strong>Saída para o endereço:</strong> ' +
          ui.escapeHtml(formatDateTimeAdmin(os.saidaEm)) +
          "</div>"
      );
    }
    if (os.chegadaEm) {
      historyRows.push(
        '<div class="history-item"><strong>Chegada no local:</strong> ' +
          ui.escapeHtml(formatDateTimeAdmin(os.chegadaEm)) +
          "</div>"
      );
    }
    if (Array.isArray(os.tentativas) && os.tentativas.length > 0) {
      for (var i = 0; i < os.tentativas.length; i++) {
        var t = os.tentativas[i];
        var whoBadge = (t.motoboy || "Equipe") + (t.perfil ? " — " + t.perfil : "");
        var tEqPhotos = Array.isArray(t.fotosEquipamento) ? t.fotosEquipamento : [];
        var tMediaParts = [];
        if (t.gpsCasa && t.gpsCasa.lat != null && t.gpsCasa.lng != null) {
          tMediaParts.push(
            '<div style="font-size:0.78rem;margin-top:4px;"><strong>GPS da visita:</strong> ' +
              t.gpsCasa.lat.toFixed(6) +
              ", " +
              t.gpsCasa.lng.toFixed(6) +
              ' (<a href="https://maps.google.com/?q=' +
              t.gpsCasa.lat +
              "," +
              t.gpsCasa.lng +
              '" target="_blank" rel="noopener">Abrir no mapa</a>)</div>'
          );
        }
        if (t.fotoCasa || tEqPhotos.length) {
          var tThumbs = [];
          if (t.fotoCasa) {
            tThumbs.push(
              '<div class="photo-thumb-card" style="width:110px;">' +
                '<img class="photo-zoomable" data-zoom-src="' + t.fotoCasa + '" data-zoom-cap="Foto da casa — ' + ui.escapeHtml(t.dataHora || "Visita") + '" src="' + t.fotoCasa + '" alt="Foto da casa" />' +
                '<div class="photo-thumb-cap">Casa</div>' +
              "</div>"
            );
          }
          for (var te = 0; te < tEqPhotos.length; te++) {
            tThumbs.push(
              '<div class="photo-thumb-card" style="width:110px;">' +
                '<img class="photo-zoomable" data-zoom-src="' + tEqPhotos[te] + '" data-zoom-cap="Equipamento #' + (te + 1) + " — " + ui.escapeHtml(t.dataHora || "Visita") + '" src="' + tEqPhotos[te] + '" alt="Foto equipamento" />' +
                '<div class="photo-thumb-cap">Equip. #' + (te + 1) + "</div>" +
              "</div>"
            );
          }
          tMediaParts.push('<div class="photo-grid-admin">' + tThumbs.join("") + "</div>");
        }
        historyRows.push(
          '<div class="history-item">' +
            "<strong>" + ui.escapeHtml((t.dataHora || "-") + " • " + ui.toAdminUpper(whoBadge)) + ":</strong>" +
            '<div style="white-space:pre-line;font-weight:700;color:#0f2342;margin-top:2px;">' +
              ui.escapeHtml(ui.toAdminUpper(t.relato || "")) +
            "</div>" +
            tMediaParts.join("") +
          "</div>"
        );
      }
    }
    if (os.status === "concluida") {
      var conclWho = (os.atendidoPor || "Equipe") + (os.atendidoPerfil ? " — " + os.atendidoPerfil : "");
      historyRows.push(
        '<div class="history-item" style="background:#f0fdf4;padding:8px;border-radius:8px;margin-top:4px;">' +
          "<strong>CONCLUSÃO (" + ui.escapeHtml(formatDateTimeAdmin(os.concluidaEm)) + " • " + ui.escapeHtml(ui.toAdminUpper(conclWho)) + "):</strong> " +
          '<span style="font-weight:800;color:#15803d;">' + ui.escapeHtml(ui.toAdminUpper(os.conclusaoLabel || "CONCLUÍDA")) + "</span>" +
          (os.observacao
            ? '<div style="white-space:pre-line;font-weight:700;color:#0f2342;margin-top:4px;">' +
                ui.escapeHtml(ui.toAdminUpper(os.observacao)) +
              "</div>"
            : "") +
        "</div>"
      );
    }

    var absentVisits = st.getAbsentVisits ? st.getAbsentVisits(os) : [];
    var absentCount = absentVisits.length;
    var readySerasa = st.isReadyForSerasa && st.isReadyForSerasa(os);
    var visitsBannerHtml =
      '<div class="form-box" style="margin-top:10px;background:' +
      (readySerasa ? "#fef2f2;border-color:#ef4444;" : "#f8fafc;border-color:#cbd5e1;") +
      '">' +
        '<div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px;">' +
          '<strong>Visitas sem encontrar o cliente: ' + absentCount + " de 3</strong>" +
          (readySerasa
            ? '<span class="badge badge-serasa">PRONTA PARA CANCELAMENTO / SERASA</span>'
            : "") +
        "</div>" +
        (absentVisits.length
          ? '<div style="margin-top:6px;font-size:0.84rem;color:#334155;">' +
              absentVisits
                .map(function (v, idxV) {
                  return (
                    "<div>• <strong>" +
                    (idxV + 1) +
                    "ª visita:</strong> " +
                    ui.escapeHtml(v.dataHora || "-") +
                    " — " +
                    ui.escapeHtml(ui.toAdminUpper(v.relato || "")) +
                    "</div>"
                  );
                })
                .join("") +
            "</div>"
          : '<div style="margin-top:4px;font-size:0.82rem;color:#64748b;">Nenhuma visita sem atendimento registrada até o momento.</div>') +
      "</div>";

    var osEqPhotos = Array.isArray(os.fotosEquipamento)
      ? os.fotosEquipamento
      : os.fotoEquipamento
      ? [os.fotoEquipamento]
      : [];
    var mediaThumbs = [];
    if (os.fotoCasa) {
      mediaThumbs.push(
        '<div class="photo-thumb-card">' +
          '<img class="photo-zoomable" data-zoom-src="' + os.fotoCasa + '" data-zoom-cap="Foto da casa — ' + ui.escapeHtml(os.cliente) + '" src="' + os.fotoCasa + '" alt="Foto da casa" />' +
          '<div class="photo-thumb-cap">Foto da casa</div>' +
        "</div>"
      );
    }
    for (var opIdx = 0; opIdx < osEqPhotos.length; opIdx++) {
      mediaThumbs.push(
        '<div class="photo-thumb-card">' +
          '<img class="photo-zoomable" data-zoom-src="' + osEqPhotos[opIdx] + '" data-zoom-cap="Equipamento #' + (opIdx + 1) + " — " + ui.escapeHtml(os.cliente) + '" src="' + osEqPhotos[opIdx] + '" alt="Foto equipamento" />' +
          '<div class="photo-thumb-cap">Equipamento #' + (opIdx + 1) + "</div>" +
        "</div>"
      );
    }
    var mediaGpsBoxHtml =
      os.gpsCasa || mediaThumbs.length
        ? '<div class="form-box" style="margin-top:10px;background:#f8fbff;border-color:#93c5fd;">' +
            '<strong style="display:block;margin-bottom:4px;">Fotos e GPS da visita</strong>' +
            (os.gpsCasa && os.gpsCasa.lat != null && os.gpsCasa.lng != null
              ? '<div style="font-size:0.86rem;margin-bottom:6px;">' +
                  "<strong>GPS salvo:</strong> <code>" +
                  os.gpsCasa.lat.toFixed(6) +
                  ", " +
                  os.gpsCasa.lng.toFixed(6) +
                  '</code> — <a href="https://maps.google.com/?q=' +
                  os.gpsCasa.lat +
                  "," +
                  os.gpsCasa.lng +
                  '" target="_blank" rel="noopener" style="font-weight:700;">Abrir ponto no Google Maps</a>' +
                "</div>"
              : '<div style="font-size:0.82rem;color:#64748b;margin-bottom:6px;">GPS não registrado nesta OS.</div>') +
            (mediaThumbs.length
              ? '<div class="photo-grid-admin">' + mediaThumbs.join("") + "</div>" +
                '<div style="font-size:0.74rem;color:#64748b;margin-top:4px;">Clique em qualquer foto para ampliar em tela cheia.</div>'
              : '<div style="font-size:0.82rem;color:#64748b;">Nenhuma foto anexada ainda.</div>') +
          "</div>"
        : '<div class="form-box" style="margin-top:10px;background:#f8fafc;border-color:#cbd5e1;font-size:0.84rem;color:#64748b;">Nenhuma foto ou GPS registrado nesta OS ainda.</div>';

    var historyBoxHtml =
      '<div class="history-box" style="margin-top:12px;">' +
        '<strong style="display:block;margin-bottom:6px;">Histórico e Relatos</strong>' +
        (historyRows.length
          ? historyRows.join("")
          : '<div class="history-item" style="color:#5b6b84;">Nenhum registro de visita ou baixa ainda.</div>') +
      "</div>";

    var existingSeriais = Array.isArray(os.seriaisEquipamento)
      ? os.seriaisEquipamento
      : os.detalhesConclusao && Array.isArray(os.detalhesConclusao.seriais)
      ? os.detalhesConclusao.seriais
      : [];
    var serialsDisplay = existingSeriais.length
      ? existingSeriais
          .map(function (s, idxS) {
            return "Serial " + (idxS + 1) + ": " + ui.escapeHtml(ui.toAdminUpper(s));
          })
          .join("\n")
      : "Não informado";

    var macSerialCompareHtml =
      '<div class="mac-serial-grid">' +
        '<div class="mac-serial-card">' +
          '<div class="mac-serial-label">MAC da OS (MK)</div>' +
          '<div class="mac-serial-val">' + ui.escapeHtml(cx.mac || "-") + "</div>" +
        "</div>" +
        '<div class="mac-serial-card ' + (existingSeriais.length ? "serial-ok" : "") + '">' +
          '<div class="mac-serial-label">Serial(is) do equipamento retirado</div>' +
          '<div class="mac-serial-val" style="white-space:pre-line;">' + serialsDisplay + "</div>" +
        "</div>" +
      "</div>";

    var defaultPromiseDate =
      (os.detalhesConclusao && os.detalhesConclusao.dataPromessa) || window.GigaBoyData.todayIso();

    ui.openModal(
      '<div class="modal-header">' +
        "<div>" +
          '<span class="badge badge-pendente">OS Nº ' + ui.escapeHtml(os.numeroOs || "-") + " • Prot. " + ui.escapeHtml(os.protocolo || "-") + "</span> " +
          ui.statusBadgeHtml(os, true) +
          '<h3 style="margin:6px 0 0;">' + ui.escapeHtml(os.cliente) + "</h3>" +
          '<div style="font-size:0.82rem;color:#5b6b84;">CPF: ' + ui.escapeHtml(os.cpf || "-") + " • Fone: " + ui.escapeHtml(os.telefone || "-") + "</div>" +
        "</div>" +
        '<button class="modal-close" type="button" onclick="window.GigaBoyUI.closeModal()">×</button>' +
      "</div>" +
      '<div style="font-size:0.9rem;line-height:1.5;background:#f8fafc;border:1px solid #dce4f0;border-radius:12px;padding:10px 12px;">' +
        "<div><strong>Endereço:</strong> " + ui.escapeHtml(cadAddress) + (os.referencia ? " (" + ui.escapeHtml(os.referencia) + ")" : "") + "</div>" +
        (hasPickupAddr
          ? '<div style="color:#c2410c;font-weight:800;">2º Endereço / Retirada: ' + ui.escapeHtml(os.enderecoRetirada) + "</div>"
          : "") +
        "<div><strong>Conexão:</strong> CTO " + ui.escapeHtml(cx.cto || "-") + " • Porta " + ui.escapeHtml(cx.porta || "-") + " • Login: " + ui.escapeHtml(cx.login || "-") + " • <strong>MAC:</strong> <code>" + ui.escapeHtml(cx.mac || "-") + "</code></div>" +
        "<div><strong>Atraso:</strong> " + st.formatCurrency(os.valorAtraso) + (faturasHtml ? '<div style="margin-top:4px;">' + faturasHtml + "</div>" : "") + "</div>" +
        '<div style="margin-top:8px;padding-top:8px;border-top:1px dashed #cbd5e1;display:flex;align-items:center;gap:8px;flex-wrap:wrap;">' +
          '<label style="display:flex;align-items:center;gap:6px;font-weight:700;color:#9a3412;cursor:pointer;">' +
            '<input type="checkbox" id="admin-chk-outra-unidade" ' + (os.outraUnidade ? "checked" : "") + ' /> OS de Outra Unidade (fazer no dia)' +
          "</label>" +
          '<input type="text" id="admin-txt-unidade" placeholder="Nome da unidade (opcional)" value="' + ui.escapeHtml(os.unidadeOrigem || "") + '" class="' + (os.outraUnidade ? "" : "hidden") + '" style="padding:5px 8px;border-radius:8px;border:1px solid #fdba74;font-size:0.82rem;flex:1;min-width:140px;" />' +
        "</div>" +
      "</div>" +
      macSerialCompareHtml +
      (descText
        ? '<div class="form-box" style="background:#fffbeb;border-color:#f59e0b;margin-top:10px;">' +
            '<strong style="color:#92400e;font-size:0.86rem;">Descrição da OS (MK):</strong>' +
            '<div style="white-space:pre-line;font-size:0.88rem;margin-top:4px;">' + ui.escapeHtml(descText) + "</div>" +
          "</div>"
        : "") +
      visitsBannerHtml +
      mediaGpsBoxHtml +
      historyBoxHtml +
      '<div class="form-box" style="border:2px solid #bfdbfe;background:#f8fbff;">' +
        '<strong style="display:block;margin-bottom:6px;font-size:0.96rem;">Registrar baixa ou alteração pelo Administrativo</strong>' +
        '<div class="form-field">' +
          '<label for="admin-os-relato">Relato / Observação</label>' +
          '<textarea id="admin-os-relato" rows="2" placeholder="Ex.: cliente pagou no escritório, combinou nova data, observação para o motoboy...">' +
            ui.escapeHtml(os.atendidoPerfil === "Administrativo" ? os.observacao || "" : "") +
          "</textarea>" +
        "</div>" +
        '<button type="button" id="btn-admin-pago" class="btn btn-done-green btn-lg" style="width:100%;margin-bottom:8px;">' +
          "✓ Marcar como PAGO / REGULARIZADO" +
        "</button>" +
        '<div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;margin-bottom:8px;background:#ffffff;padding:8px 10px;border-radius:10px;border:1px solid #dce4f0;">' +
          '<label for="admin-data-promessa" style="font-size:0.84rem;font-weight:700;">Cliente vai pagar até:</label>' +
          '<input id="admin-data-promessa" type="date" value="' + ui.escapeHtml(defaultPromiseDate) + '" style="padding:7px 10px;border-radius:8px;border:1.5px solid #cbd5e1;flex:1;min-width:140px;" />' +
          '<button type="button" id="btn-admin-promessa" class="btn btn-secondary" style="padding:9px 14px;font-size:0.86rem;">Salvar data de pagto</button>' +
        "</div>" +
        '<div class="admin-modal-actions-grid">' +
          '<button type="button" id="btn-admin-entregue-loja" class="btn btn-outline">Equipamento entregue no escritório</button>' +
          '<button type="button" id="btn-admin-concluir-relato" class="btn btn-primary">Concluir OS com relato acima</button>' +
          '<button type="button" id="btn-admin-salvar-obs" class="btn btn-outline">Salvar observação (manter aberta)</button>' +
          (os.status === "concluida"
            ? '<button type="button" id="btn-admin-reabrir" class="btn btn-outline" style="color:#b45309;border-color:#fcd34d;">↺ Reabrir OS p/ rota do motoboy</button>'
            : '<button type="button" id="btn-admin-preview-mk" class="btn btn-outline">Ver / Imprimir Folha MK</button>') +
        "</div>" +
        (os.status === "concluida"
          ? '<div style="margin-top:8px;"><button type="button" id="btn-admin-preview-mk" class="btn btn-outline" style="width:100%;">Ver / Imprimir Folha MK</button></div>'
          : "") +
      "</div>"
    );

    var zoomImgs = document.querySelectorAll(".photo-zoomable[data-zoom-src]");
    for (var zi = 0; zi < zoomImgs.length; zi++) {
      zoomImgs[zi].addEventListener("click", function () {
        ui.openPhotoLightbox(this.getAttribute("data-zoom-src"), this.getAttribute("data-zoom-cap"));
      });
    }

    var chkUnidModal = document.getElementById("admin-chk-outra-unidade");
    var txtUnidModal = document.getElementById("admin-txt-unidade");
    if (chkUnidModal && txtUnidModal) {
      chkUnidModal.addEventListener("change", function () {
        var flag = this.checked;
        txtUnidModal.classList.toggle("hidden", !flag);
        st.togglePriorityUnit(os.id, flag, txtUnidModal.value);
        ui.showToast(flag ? "✓ Marcada como prioridade de Outra Unidade!" : "Prioridade de Outra Unidade removida.");
      });
      txtUnidModal.addEventListener("change", function () {
        if (chkUnidModal.checked) {
          st.togglePriorityUnit(os.id, true, this.value);
          ui.showToast("✓ Unidade atualizada!");
        }
      });
    }

    document.getElementById("btn-admin-pago").addEventListener("click", function () {
      ui.pulseButton(this);
      var obs = (document.getElementById("admin-os-relato").value || "").trim();
      var finalObs = obs || "PAGO — REGISTRADO PELO ADMINISTRATIVO";
      st.concludeOrder(os.id, "pagou", null, finalObs, "Administrativo");
      ui.closeModal();
      ui.showToast("✓ OS marcada como PAGA! Já saiu da lista de OS Abertas do motoboy.");
    });

    document.getElementById("btn-admin-promessa").addEventListener("click", function () {
      ui.pulseButton(this);
      var dt = document.getElementById("admin-data-promessa").value;
      if (!dt) {
        ui.showToast("Escolha a data prometida para pagamento.");
        return;
      }
      var obs = (document.getElementById("admin-os-relato").value || "").trim();
      st.concludeOrder(os.id, "pagar_ate", { dataPromessa: dt }, obs, "Administrativo");
      ui.closeModal();
      ui.showToast("✓ Data de pagamento registrada pelo Administrativo!");
    });

    document.getElementById("btn-admin-entregue-loja").addEventListener("click", function () {
      ui.pulseButton(this);
      var obs = (document.getElementById("admin-os-relato").value || "").trim();
      st.concludeOrder(
        os.id,
        "retirado",
        null,
        obs || "EQUIPAMENTO ENTREGUE NO ESCRITÓRIO",
        "Administrativo"
      );
      ui.closeModal();
      ui.showToast("✓ Equipamento registrado pelo Administrativo e OS encerrada!");
    });

    document.getElementById("btn-admin-concluir-relato").addEventListener("click", function () {
      ui.pulseButton(this);
      var obs = (document.getElementById("admin-os-relato").value || "").trim();
      if (!obs) {
        ui.showToast("Digite o relato acima para concluir com texto personalizado.");
        return;
      }
      st.concludeOrder(os.id, "relato_livre", null, obs, "Administrativo");
      ui.closeModal();
      ui.showToast("✓ OS concluída pelo Administrativo!");
    });

    document.getElementById("btn-admin-salvar-obs").addEventListener("click", function () {
      ui.pulseButton(this);
      var obs = (document.getElementById("admin-os-relato").value || "").trim();
      if (!obs) {
        ui.showToast("Digite uma observação antes de salvar.");
        return;
      }
      st.addAttempt(os.id, obs, "Administrativo");
      ui.showToast("✓ Observação registrada pelo Administrativo (OS continua aberta)!");
      openAdminOrderModal(os.id);
    });

    var btnReabrir = document.getElementById("btn-admin-reabrir");
    if (btnReabrir) {
      btnReabrir.addEventListener("click", function () {
        ui.pulseButton(this);
        var obs = (document.getElementById("admin-os-relato").value || "").trim();
        st.reopenOrder(os.id, obs);
        ui.closeModal();
        ui.showToast("↺ OS reaberta e devolvida para a rota do motoboy!");
      });
    }

    var btnPreviewMk = document.getElementById("btn-admin-preview-mk");
    if (btnPreviewMk) {
      btnPreviewMk.addEventListener("click", function () {
        ui.pulseButton(this);
        openMkPrintPreviewModal(os);
      });
    }
  }

  function triggerSendToMotoboy() {
    var ui = window.GigaBoyUI;
    ui.showShortAnimation(
      "acelerando",
      getMotoboyTargetInfo().sendingMsg,
      1500
    );
    window.GigaBoyState.simulateSendToRodrigo().then(function (res) {
      if (res && res.ok && !res.localOnly) {
        ui.showToast("Rota sincronizada na nuvem com sucesso!");
      } else if (res && !res.ok) {
        ui.showToast("Erro ao enviar para nuvem: " + (res.error || "verifique login"));
      }
    });
  }

  function openColumnMapperModal(headers, rows, autoMap) {
    var ui = window.GigaBoyUI;
    var needed = [
      { key: "cliente", label: "Cliente / Assinante *" },
      { key: "rua", label: "Endereço / Rua *" },
      { key: "bairro", label: "Bairro" },
      { key: "numeroOs", label: "Nº da OS" },
      { key: "telefone", label: "Telefone / Celular" },
      { key: "equipamento", label: "Equipamento / Modelo" },
    ];

    var optionsHtml = headers
      .map(function (h, idx) {
        return '<option value="' + idx + '">' + ui.escapeHtml(h) + "</option>";
      })
      .join("");

    var fieldsHtml = needed
      .map(function (f) {
        var sel = autoMap[f.key] != null ? autoMap[f.key] : -1;
        return (
          '<div class="form-field">' +
            "<label>" + ui.escapeHtml(f.label) + "</label>" +
            '<select class="mk-map-select" data-field="' + f.key + '">' +
              '<option value="-1">(Não usar)</option>' +
              optionsHtml.replace('value="' + sel + '"', 'value="' + sel + '" selected') +
            "</select>" +
          "</div>"
        );
      })
      .join("");

    ui.openModal(
      '<div class="modal-header">' +
        '<div><h3 style="margin:0;">Apontar colunas do CSV</h3>' +
        '<p style="margin:4px 0 0;color:#5b6b84;font-size:0.88rem;">Só na 1ª vez — depois o GigaBoy lembra sozinho.</p></div>' +
        '<button class="modal-close" type="button" onclick="window.GigaBoyUI.closeModal()">×</button>' +
      "</div>" +
      fieldsHtml +
      '<div style="margin-top:14px;display:flex;justify-content:flex-end;gap:10px;">' +
        '<button class="btn btn-outline" type="button" onclick="window.GigaBoyUI.closeModal()">Cancelar</button>' +
        '<button class="btn btn-primary" type="button" id="btn-confirm-mk-map">Continuar</button>' +
      "</div>"
    );

    document.getElementById("btn-confirm-mk-map").addEventListener("click", function () {
      var nextMap = Object.assign({}, autoMap);
      var toSave = {};
      var selects = document.querySelectorAll(".mk-map-select");
      for (var i = 0; i < selects.length; i++) {
        var f = selects[i].getAttribute("data-field");
        var v = parseInt(selects[i].value, 10);
        if (v >= 0) {
          nextMap[f] = v;
          toSave[f] = headers[v];
        } else {
          delete nextMap[f];
        }
      }
      if (nextMap.cliente == null || nextMap.rua == null) {
        ui.showToast("Selecione pelo menos Cliente e Endereço.");
        return;
      }
      window.GigaBoyCSV.saveMapping(toSave);
      var built = window.GigaBoyCSV.buildOrdersFromCsv(headers, rows, nextMap);
      openRealImportPreview(built);
    });
  }

  function openRealImportPreview(parsedOrders) {
    var ui = window.GigaBoyUI;
    var seen = {};
    var unique = [];
    var dupes = 0;
    var bairros = {};

    for (var i = 0; i < parsedOrders.length; i++) {
      var os = parsedOrders[i];
      var k = String(os.numeroOs || os.protocolo || os.id);
      if (seen[k]) {
        dupes++;
      } else {
        seen[k] = true;
        unique.push(os);
        bairros[os.bairro] = true;
      }
    }

    var rowsHtml = unique
      .slice(0, 8)
      .map(function (os) {
        var pickupBadge = os.enderecoRetirada
          ? '<br><span style="color:#c2410c;font-weight:700;font-size:0.8rem;">Retirar em: ' +
            ui.escapeHtml(os.enderecoRetirada) +
            "</span>"
          : "";
        return (
          "<tr>" +
          "<td><strong>" + ui.escapeHtml(os.numeroOs) + "</strong></td>" +
          "<td>" + ui.escapeHtml(os.cliente) + "</td>" +
          "<td>" + ui.escapeHtml(os.rua) + pickupBadge + "</td>" +
          "<td>" + ui.escapeHtml(os.bairro) + "</td>" +
          "</tr>"
        );
      })
      .join("");

    ui.openModal(
      '<div class="modal-header">' +
        '<div><h3 style="margin:0;">Arquivo(s) pronto(s) para importar</h3>' +
        '<p style="margin:4px 0 0;color:#5b6b84;font-size:0.88rem;">Confira o resumo e clique para enviar direto para a nuvem.</p></div>' +
        '<button class="modal-close" type="button" onclick="window.GigaBoyUI.closeModal()">×</button>' +
      "</div>" +
      '<div class="stats-grid" style="margin-bottom:14px;">' +
        '<div class="stat-card" style="cursor:default;"><div class="stat-label">OS válidas</div><div class="stat-value">' + unique.length + "</div></div>" +
        '<div class="stat-card" style="cursor:default;"><div class="stat-label">Bairros</div><div class="stat-value">' + Object.keys(bairros).length + "</div></div>" +
        '<div class="stat-card" style="cursor:default;"><div class="stat-label">Duplicadas no arquivo</div><div class="stat-value">' + dupes + "</div></div>" +
      "</div>" +
      '<div class="table-wrap"><table class="os-table"><thead><tr><th>OS</th><th>Cliente</th><th>Endereço / Retirada</th><th>Bairro</th></tr></thead><tbody>' +
      rowsHtml +
      "</tbody></table></div>" +
      '<div class="form-box" style="background:#fff7ed;border-color:#fb923c;margin-top:12px;padding:10px 12px;">' +
        '<label style="display:flex;align-items:center;gap:8px;font-size:0.88rem;font-weight:800;color:#9a3412;cursor:pointer;">' +
          '<input type="checkbox" id="chk-import-outra-unidade" /> OS enviada por Outra Unidade (destacar no topo para fazer hoje)' +
        "</label>" +
        '<input type="text" id="txt-import-unidade" class="hidden" placeholder="Qual unidade enviou? (Ex.: Campo Grande, São Gabriel...)" style="margin-top:8px;width:100%;padding:8px 10px;border-radius:8px;border:1px solid #fdba74;" />' +
      "</div>" +
      '<label style="display:flex;align-items:center;gap:8px;margin-top:10px;font-size:0.86rem;color:#475569;cursor:pointer;">' +
        '<input type="checkbox" id="chk-replace-all-os" /> Substituir lista atual inteira (desmarcado = somar às OS já existentes)' +
      "</label>" +
      '<div style="margin-top:16px;display:flex;justify-content:flex-end;gap:10px;flex-wrap:wrap;">' +
        '<button class="btn btn-outline" type="button" onclick="window.GigaBoyUI.closeModal()">Cancelar</button>' +
        '<button class="btn btn-primary" type="button" id="btn-confirm-import-send">Importar e ' + ui.escapeHtml(getMotoboyTargetInfo().sendBtn) + "</button>" +
      "</div>"
    );

    var chkImpUnit = document.getElementById("chk-import-outra-unidade");
    var txtImpUnit = document.getElementById("txt-import-unidade");
    if (chkImpUnit && txtImpUnit) {
      chkImpUnit.addEventListener("change", function () {
        txtImpUnit.classList.toggle("hidden", !this.checked);
      });
    }

    document.getElementById("btn-confirm-import-send").addEventListener("click", function () {
      var replaceAll = Boolean(document.getElementById("chk-replace-all-os").checked);
      var isUnit = Boolean(chkImpUnit && chkImpUnit.checked);
      var unitOrigin = isUnit && txtImpUnit ? txtImpUnit.value : "";
      var impRes = window.GigaBoyState.importOrders(parsedOrders, replaceAll, {
        outraUnidade: isUnit,
        unidadeOrigem: unitOrigin,
      });
      ui.closeModal();
      ui.showShortAnimation("acelerando", getMotoboyTargetInfo().sendingMsg, 1500);
      if (impRes && impRes.syncPromise) {
        impRes.syncPromise.then(function (cloudRes) {
          if (cloudRes && cloudRes.ok) {
            ui.showToast("Sincronizado na nuvem! (" + unique.length + " OS prontas no celular)");
          } else {
            ui.showToast("Atenção — erro ao salvar na nuvem: " + ((cloudRes && cloudRes.error) || "verifique login"));
          }
        });
      }
    });
  }

  // Aceita 1 ou VÁRIOS PDFs / CSVs arrastados de uma só vez!
  function handleImportedFiles(fileList) {
    var ui = window.GigaBoyUI;
    var csv = window.GigaBoyCSV;
    if (!fileList || !fileList.length) return;

    var files = Array.prototype.slice.call(fileList);
    var pdfFiles = [];
    var csvFiles = [];

    for (var i = 0; i < files.length; i++) {
      var f = files[i];
      var nameLower = (f.name || "").toLowerCase();
      if (nameLower.endsWith(".pdf") || f.type === "application/pdf") {
        pdfFiles.push(f);
      } else {
        csvFiles.push(f);
      }
    }

    if (pdfFiles.length > 0) {
      ui.showToast("Lendo " + pdfFiles.length + " arquivo(s) PDF...");
      var promises = pdfFiles.map(function (pf) {
        return new Promise(function (resolve) {
          window.GigaBoyPDF.parsePdfFile(pf, function (res) {
            resolve(res);
          });
        });
      });

      Promise.all(promises).then(function (results) {
        var combined = [];
        var lastErr = "";
        for (var r = 0; r < results.length; r++) {
          if (results[r] && results[r].ok && results[r].orders) {
            combined = combined.concat(results[r].orders);
          } else if (results[r] && results[r].error) {
            lastErr = results[r].error;
          }
        }
        if (!combined.length) {
          ui.showToast(lastErr || "Nenhuma OS encontrada nos PDFs.");
          return;
        }
        openRealImportPreview(combined);
      });
      return;
    }

    var firstCsv = csvFiles[0];
    if (!firstCsv) return;
    csv.readFileAsTextSmart(firstCsv, function (text) {
      var parsed = csv.parseCsvText(text);
      if (!parsed.rows.length) {
        ui.showToast("O arquivo CSV está vazio ou inválido.");
        return;
      }
      var autoMap = csv.autoMapHeaders(parsed.headers);
      if (autoMap.cliente == null || autoMap.rua == null) {
        openColumnMapperModal(parsed.headers, parsed.rows, autoMap);
        return;
      }
      var orders = csv.buildOrdersFromCsv(parsed.headers, parsed.rows, autoMap);
      openRealImportPreview(orders);
    });
  }

  function matchesConclusionFilter(os, filter) {
    var st = window.GigaBoyState;
    if (filter === "todas") return true;
    if (filter === "pendentes") return os.status !== "concluida";
    if (filter === "concluidas") return os.status === "concluida";
    if (filter === "retirado") return os.conclusao === "retirado";
    if (filter === "ausente") {
      return (st.getAbsentVisitCount && st.getAbsentVisitCount(os) > 0) || os.conclusao === "ausente";
    }
    if (filter === "serasa") {
      return Boolean(st.isReadyForSerasa && st.isReadyForSerasa(os));
    }
    if (filter === "outra_unidade") {
      return Boolean(os.outraUnidade);
    }
    if (filter === "promessa") return os.conclusao === "pagar_ate";
    return true;
  }

  function render(container, state) {
    var ui = window.GigaBoyUI;
    var st = window.GigaBoyState;
    var m = st.getMetrics();

    var bairrosMap = {};
    for (var i = 0; i < state.orders.length; i++) {
      bairrosMap[state.orders[i].bairro] = true;
    }
    var bairros = Object.keys(bairrosMap).sort();

    var q = adminSearch.trim().toLowerCase();
    var filteredOrders = state.orders.filter(function (os) {
      var okBairro =
        state.adminFilterBairro === "todos" || os.bairro === state.adminFilterBairro;
      var okConc = matchesConclusionFilter(os, state.adminFilterConclusao);
      var okSearch =
        !q ||
        os.cliente.toLowerCase().indexOf(q) !== -1 ||
        os.rua.toLowerCase().indexOf(q) !== -1 ||
        String(os.enderecoRetirada || "").toLowerCase().indexOf(q) !== -1 ||
        os.bairro.toLowerCase().indexOf(q) !== -1 ||
        String(os.numeroOs || "").toLowerCase().indexOf(q) !== -1 ||
        String(os.protocolo || "").toLowerCase().indexOf(q) !== -1;
      return okBairro && okConc && okSearch;
    });

    var totalPages = Math.max(1, Math.ceil(filteredOrders.length / ADMIN_PAGE_SIZE));
    if (adminPage > totalPages) adminPage = totalPages;
    var startIdx = (adminPage - 1) * ADMIN_PAGE_SIZE;
    var pagedOrders = filteredOrders.slice(startIdx, startIdx + ADMIN_PAGE_SIZE);

    var liveMotoboyHtml = "";
    if (m.activeOnTheWay) {
      liveMotoboyHtml =
        '<div class="motoboy-live-strip">' +
        ui.renderSprite("andando", "scale-sm") +
        '<div><strong>' + ui.escapeHtml(m.activeOnTheWay.atendidoPor || "Motoboy") + ' está a caminho!</strong><div style="font-size:0.88rem;color:#334155;">' +
        ui.escapeHtml(m.activeOnTheWay.cliente) +
        " — " +
        ui.escapeHtml(m.activeOnTheWay.rua) +
        " (" +
        ui.escapeHtml(m.activeOnTheWay.bairro) +
        ") • a caminho há " +
        st.minutesSince(m.activeOnTheWay.saidaEm) +
        " min</div></div></div>";
    } else if (m.activeAtLocation) {
      liveMotoboyHtml =
        '<div class="motoboy-live-strip" style="background:#fef3c7;border-color:#fde68a;">' +
        ui.renderSprite("acenando", "scale-sm") +
        '<div><strong>' + ui.escapeHtml(m.activeAtLocation.atendidoPor || "Motoboy") + ' chegou ao local!</strong><div style="font-size:0.88rem;color:#334155;">' +
        ui.escapeHtml(m.activeAtLocation.cliente) +
        " — " +
        ui.escapeHtml(m.activeAtLocation.rua) +
        "</div></div></div>";
    }

    var promisesHtml = "";
    if (m.promessas.length > 0) {
      promisesHtml =
        '<div class="card promises-box">' +
        "<strong>Promessas de pagamento registradas</strong>" +
        '<div class="promises-list">' +
        m.promessas
          .map(function (p) {
            return (
              '<div class="promise-pill ' +
              (p.venceHoje ? "due-today" : "") +
              '" data-open-os="' +
              ui.escapeHtml(p.id) +
              '" style="cursor:pointer;" title="Clique para abrir a OS e dar baixa">' +
              "<span><strong>" +
              ui.escapeHtml(p.cliente) +
              "</strong> (" +
              st.formatCurrency(p.valor) +
              ") — até " +
              st.formatDateBr(p.data) +
              "</span>" +
              (p.venceHoje ? '<span class="badge badge-hoje">Vence hoje!</span>' : "") +
              "</div>"
            );
          })
          .join("") +
        "</div></div>";
    }

    var tableRows = pagedOrders
      .map(function (os) {
        var cx = os.conexao || {};
        var det = os.detalhesConclusao || {};
        var notes = [];
        var absentCountRow = st.getAbsentVisitCount ? st.getAbsentVisitCount(os) : 0;
        if (absentCountRow > 0 || os.conclusao === "serasa_3_visitas") {
          notes.push("Visitas realizadas: " + absentCountRow + " de 3");
        }
        if (os.atendidoPor) {
          var whoStr = os.atendidoPor + (os.atendidoPerfil ? " (" + os.atendidoPerfil + ")" : "");
          notes.push("Por: " + whoStr);
        }
        if (os.concluidaEm) {
          notes.push("Em: " + formatDateTimeAdmin(os.concluidaEm));
        }
        if (det.equipVisivel) notes.push("Equip. visível: " + det.equipVisivel);
        if (det.quemAcompanhou) notes.push(det.quemAcompanhou);
        if (os.gpsCasa) notes.push("GPS salvo");
        if (os.fotoCasa) notes.push("Foto casa");
        var eqPhotosCount = Array.isArray(os.fotosEquipamento)
          ? os.fotosEquipamento.length
          : os.fotoEquipamento
          ? 1
          : 0;
        if (eqPhotosCount > 0) notes.push(eqPhotosCount + " foto(s) equip.");
        var reportBoxHtml = buildAdminUppercaseReportHtml(os, ui);
        var extraInfo = notes.length
          ? "<div style='margin-top:4px;font-size:0.75rem;color:#5b6b84;'>" + ui.escapeHtml(notes.join(" • ")) + "</div>"
          : "";
        var refLine = os.referencia
          ? "<br><span style='font-size:0.76rem;color:#64748b;'>Ref: " + ui.escapeHtml(os.referencia) + "</span>"
          : "";
        var pickupLine = os.enderecoRetirada
          ? "<br><span style='font-size:0.8rem;color:#c2410c;font-weight:700;'>Retirar em: " + ui.escapeHtml(os.enderecoRetirada) + "</span>"
          : "";
        var rowSeriais = Array.isArray(os.seriaisEquipamento)
          ? os.seriaisEquipamento
          : det.seriais || [];
        var serialLineHtml = rowSeriais.length
          ? "<br><span style='font-size:0.75rem;color:#15803d;font-weight:700;'>" +
            rowSeriais
              .map(function (s, idxS) {
                return "S" + (idxS + 1) + ": " + ui.escapeHtml(ui.toAdminUpper(s));
              })
              .join(" • ") +
            "</span>"
          : "";
        return (
          '<tr class="os-admin-row" data-open-os="' + ui.escapeHtml(os.id) + '" title="Clique para abrir, dar baixa como Pago ou ver detalhes">' +
          "<td><strong>OS " + ui.escapeHtml(os.numeroOs || "-") + "</strong><br><span style='font-size:0.78rem;color:#5b6b84;'>Prot. " + ui.escapeHtml(os.protocolo) + "</span></td>" +
          "<td><strong>" + ui.escapeHtml(os.cliente) + "</strong><br><span style='font-size:0.8rem;color:#5b6b84;'>" + ui.escapeHtml(os.rua) + "</span>" + refLine + pickupLine + "</td>" +
          "<td>" + ui.escapeHtml(os.bairro) + "</td>" +
          "<td>" + ui.escapeHtml(os.equipamentoEsperado.marca + " " + os.equipamentoEsperado.modelo) + "<br><span style='font-size:0.76rem;color:#5b6b84;'>MAC: <strong>" + ui.escapeHtml(cx.mac || "-") + "</strong></span>" + serialLineHtml + "</td>" +
          "<td><strong>" + st.formatCurrency(os.valorAtraso) + "</strong><br><span style='font-size:0.78rem;color:#5b6b84;'>" + os.diasAtraso + " dias</span></td>" +
          "<td style='min-width:230px;max-width:340px;'>" + ui.statusBadgeHtml(os, true) + reportBoxHtml + extraInfo + "</td>" +
          '<td><div style="display:flex;gap:6px;flex-wrap:wrap;">' +
            '<button type="button" class="btn btn-secondary" style="padding:6px 10px;font-size:0.8rem;" data-open-btn="' + ui.escapeHtml(os.id) + '">Abrir / Baixa</button>' +
            '<button type="button" class="btn btn-outline" style="padding:6px 10px;font-size:0.8rem;" data-print-os="' + ui.escapeHtml(os.id) + '">Imprimir</button>' +
            '<button type="button" class="btn btn-outline" style="padding:6px 10px;font-size:0.8rem;color:#dc2626;border-color:#fca5a5;" data-remove-os="' + ui.escapeHtml(os.id) + '" title="Cancelar / remover OS da rota">Remover</button>' +
          "</div></td>" +
          "</tr>"
        );
      })
      .join("");

    if (!tableRows) {
      tableRows =
        '<tr><td colspan="7" style="text-align:center;padding:24px;color:#5b6b84;">Nenhuma OS encontrada para o filtro selecionado.</td></tr>';
    }

    var motoboyTarget = getMotoboyTargetInfo();

    container.innerHTML =
      '<div class="admin-top-grid">' +
        '<div id="admin-dropzone" class="dropzone">' +
          "<h2>Importar OS (PDF ou CSV)</h2>" +
          "<p>Arraste um ou vários arquivos <code>.pdf</code> / <code>.csv</code> para cá ou clique abaixo.</p>" +
          '<input id="csv-file-input" type="file" multiple accept=".pdf,.csv,application/pdf,text/csv" class="hidden" />' +
          '<div class="dropzone-actions">' +
            '<button id="btn-escolher-csv" class="btn btn-primary btn-lg" type="button">Importar PDF / CSV</button>' +
            '<button id="btn-nova-os-admin" class="btn btn-secondary btn-lg" type="button">+ Nova OS rápida</button>' +
          "</div>" +
        "</div>" +
        '<div class="card send-card">' +
          "<div>" +
            '<span class="badge badge-pendente">' + ui.escapeHtml(motoboyTarget.badge) + "</span>" +
            '<h3 style="margin:8px 0 4px;">Despachar rota do dia</h3>' +
            '<p style="margin:0;color:#5b6b84;font-size:0.9rem;">Envia as ' + m.total + " OS direto para a visão do motoboy.</p>" +
          "</div>" +
          '<button id="btn-enviar-motoboy" class="btn btn-primary btn-lg" type="button">' + ui.escapeHtml(motoboyTarget.sendBtn) + "</button>" +
        "</div>" +
      "</div>" +
      liveMotoboyHtml +
      '<div class="stats-grid">' +
        '<button type="button" class="stat-card ' + (state.adminFilterConclusao === "todas" ? "active-filter" : "") + '" data-filter-conc="todas">' +
          '<div class="stat-label">Enviadas hoje</div>' +
          '<div class="stat-value">' + m.enviadasHoje + "</div>" +
          '<div class="stat-sub">Clique para ver todas</div>' +
        "</button>" +
        '<button type="button" class="stat-card ' + (state.adminFilterConclusao === "pendentes" ? "active-filter" : "") + '" data-filter-conc="pendentes">' +
          '<div class="stat-label">Ainda não foi</div>' +
          '<div class="stat-value">' + m.pendentes + "</div>" +
          '<div class="stat-sub">' + m.aCaminho + " a caminho • " + m.noLocal + " no local</div>" +
        "</button>" +
        '<button type="button" class="stat-card ' + (state.adminFilterConclusao === "concluidas" ? "active-filter" : "") + '" data-filter-conc="concluidas">' +
          '<div class="stat-label">Já foi (Visitadas)</div>' +
          '<div class="stat-value">' + m.concluidas + "</div>" +
          '<div class="stat-sub">' + m.progressoPct + "% do dia</div>" +
        "</button>" +
        '<button type="button" class="stat-card ' + (state.adminFilterConclusao === "retirado" ? "active-filter" : "") + '" data-filter-conc="retirado">' +
          '<div class="stat-label">Equipamento retirado</div>' +
          '<div class="stat-value">' + m.retirados + "</div>" +
          '<div class="stat-sub">Conseguiu retirar</div>' +
        "</button>" +
        '<button type="button" class="stat-card ' + (state.adminFilterConclusao === "ausente" ? "active-filter" : "") + '" data-filter-conc="ausente">' +
          '<div class="stat-label">Não encontrou (Ausentes)</div>' +
          '<div class="stat-value">' + m.ausentes + "</div>" +
          '<div class="stat-sub">Filtrar ausentes</div>' +
        "</button>" +
        '<button type="button" class="stat-card ' + (state.adminFilterConclusao === "outra_unidade" ? "active-filter" : "") + '" data-filter-conc="outra_unidade" style="' + (m.outrasUnidadesAbertas > 0 ? "border-color:#f97316;background:#fff7ed;" : "") + '">' +
          '<div class="stat-label">Outras Unidades (Hoje)</div>' +
          '<div class="stat-value" style="color:#c2410c;">' + m.outrasUnidadesAbertas + "</div>" +
          '<div class="stat-sub">' + m.outrasUnidadesTotal + " no total • Prioridade</div>" +
        "</button>" +
        '<button type="button" class="stat-card ' + (state.adminFilterConclusao === "serasa" ? "active-filter" : "") + '" data-filter-conc="serasa" style="' + (m.serasaProntas > 0 ? "border-color:#dc2626;background:#fef2f2;" : "") + '">' +
          '<div class="stat-label">Prontas Cancel. / Serasa</div>' +
          '<div class="stat-value" style="color:#991b1b;">' + m.serasaProntas + "</div>" +
          '<div class="stat-sub">3 de 3 visitas sem contato</div>' +
        "</button>" +
        '<button type="button" class="stat-card ' + (state.adminFilterConclusao === "promessa" ? "active-filter" : "") + '" data-filter-conc="promessa">' +
          '<div class="stat-label">Informou data de pagto</div>' +
          '<div class="stat-value">' + m.promessas.length + "</div>" +
          '<div class="stat-sub">Ver datas abaixo</div>' +
        "</button>" +
      "</div>" +
      promisesHtml +
      '<div class="card">' +
        '<div class="table-toolbar">' +
          '<div class="filters-group">' +
            '<input id="admin-search" type="search" placeholder="Buscar cliente, rua, OS..." value="' + ui.escapeHtml(adminSearch) + '" style="padding:9px 12px;border-radius:10px;border:1.5px solid #dce4f0;min-width:210px;" />' +
            '<select id="filter-bairro" aria-label="Filtrar por bairro">' +
              '<option value="todos">Todos os bairros</option>' +
              bairros
                .map(function (b) {
                  return '<option value="' + ui.escapeHtml(b) + '" ' + (state.adminFilterBairro === b ? "selected" : "") + ">" + ui.escapeHtml(b) + "</option>";
                })
                .join("") +
            "</select>" +
            '<select id="filter-conclusao" aria-label="Filtrar por conclusão">' +
              '<option value="todas" ' + (state.adminFilterConclusao === "todas" ? "selected" : "") + ">Todas as situações</option>" +
              '<option value="pendentes" ' + (state.adminFilterConclusao === "pendentes" ? "selected" : "") + ">Pendentes / em rota</option>" +
              '<option value="concluidas" ' + (state.adminFilterConclusao === "concluidas" ? "selected" : "") + ">Concluídas</option>" +
              '<option value="retirado" ' + (state.adminFilterConclusao === "retirado" ? "selected" : "") + ">Equipamento retirado</option>" +
              '<option value="ausente" ' + (state.adminFilterConclusao === "ausente" ? "selected" : "") + ">Com visita ausente (1 a 3)</option>" +
              '<option value="serasa" ' + (state.adminFilterConclusao === "serasa" ? "selected" : "") + ">Pronta p/ Cancelamento / Serasa (3/3)</option>" +
              '<option value="outra_unidade" ' + (state.adminFilterConclusao === "outra_unidade" ? "selected" : "") + ">Outras Unidades (Prioridade Hoje)</option>" +
              '<option value="promessa" ' + (state.adminFilterConclusao === "promessa" ? "selected" : "") + ">Promessa de pagamento</option>" +
            "</select>" +
          "</div>" +
          '<div style="display:flex;gap:8px;flex-wrap:wrap;">' +
            '<button id="btn-print-filtered" class="btn btn-outline" type="button">Imprimir filtradas</button>' +
            '<button id="btn-export-csv" class="btn btn-outline" type="button">Exportar resultado (CSV)</button>' +
          "</div>" +
        "</div>" +
        '<div class="table-wrap">' +
          '<table class="os-table">' +
            "<thead><tr><th>Protocolo</th><th>Cliente / Endereço</th><th>Bairro</th><th>Equipamento</th><th>Atraso</th><th>Status / Conclusão</th><th>Ações</th></tr></thead>" +
            "<tbody>" + tableRows + "</tbody>" +
          "</table>" +
        "</div>" +
        '<div style="display:flex;justify-content:space-between;align-items:center;margin-top:12px;flex-wrap:wrap;gap:10px;">' +
          '<span style="font-size:0.86rem;color:#5b6b84;">Mostrando ' + pagedOrders.length + " de " + filteredOrders.length + " OS (Página " + adminPage + " de " + totalPages + ")</span>" +
          '<div style="display:flex;gap:8px;">' +
            '<button id="btn-admin-prev" class="btn btn-outline" type="button" style="padding:7px 12px;font-size:0.85rem;" ' + (adminPage <= 1 ? "disabled" : "") + ">Anterior</button>" +
            '<button id="btn-admin-next" class="btn btn-outline" type="button" style="padding:7px 12px;font-size:0.85rem;" ' + (adminPage >= totalPages ? "disabled" : "") + ">Próxima</button>" +
          "</div>" +
        "</div>" +
      "</div>";

    var dropzone = document.getElementById("admin-dropzone");
    dropzone.addEventListener("dragover", function (e) {
      e.preventDefault();
      dropzone.classList.add("dragover");
    });
    dropzone.addEventListener("dragleave", function () {
      dropzone.classList.remove("dragover");
    });
    dropzone.addEventListener("drop", function (e) {
      e.preventDefault();
      dropzone.classList.remove("dragover");
      var files = e.dataTransfer && e.dataTransfer.files;
      if (files && files.length) {
        handleImportedFiles(files);
      }
    });

    var fileInput = document.getElementById("csv-file-input");
    document.getElementById("btn-escolher-csv").addEventListener("click", function () {
      fileInput.value = "";
      fileInput.click();
    });
    fileInput.addEventListener("change", function (e) {
      var files = e.target.files;
      if (files && files.length) handleImportedFiles(files);
    });

    document.getElementById("btn-nova-os-admin").addEventListener("click", function () {
      ui.openNewOrderModal();
    });

    document.getElementById("btn-enviar-motoboy").addEventListener("click", triggerSendToMotoboy);

    document.getElementById("btn-print-filtered").addEventListener("click", function () {
      printOrdersList(filteredOrders);
    });

    var openRowEls = container.querySelectorAll("[data-open-os]");
    for (var op = 0; op < openRowEls.length; op++) {
      openRowEls[op].addEventListener("click", function () {
        openAdminOrderModal(this.getAttribute("data-open-os"));
      });
    }

    var openBtnEls = container.querySelectorAll("[data-open-btn]");
    for (var ob = 0; ob < openBtnEls.length; ob++) {
      openBtnEls[ob].addEventListener("click", function (e) {
        e.stopPropagation();
        openAdminOrderModal(this.getAttribute("data-open-btn"));
      });
    }

    var printRowBtns = container.querySelectorAll("[data-print-os]");
    for (var pr = 0; pr < printRowBtns.length; pr++) {
      printRowBtns[pr].addEventListener("click", function (e) {
        e.stopPropagation();
        var targetId = this.getAttribute("data-print-os");
        var found = state.orders.filter(function (item) {
          return item.id === targetId;
        });
        printOrdersList(found);
      });
    }

    var removeRowBtns = container.querySelectorAll("[data-remove-os]");
    for (var rm = 0; rm < removeRowBtns.length; rm++) {
      removeRowBtns[rm].addEventListener("click", function (e) {
        e.stopPropagation();
        var targetId = this.getAttribute("data-remove-os");
        var targetOs = state.orders.find(function (item) {
          return item.id === targetId;
        });
        if (!targetOs) return;
        var ok = window.confirm(
          "Cancelar e remover a OS Nº " +
            (targetOs.numeroOs || "-") +
            " (" +
            targetOs.cliente +
            ") da rota?"
        );
        if (!ok) return;
        st.removeOrder(targetId).then(function (res) {
          if (res && res.ok) {
            ui.showToast("OS cancelada e removida da rota!");
          } else {
            ui.showToast((res && res.error) || "Erro ao remover OS.");
          }
        });
      });
    }

    document.getElementById("btn-export-csv").addEventListener("click", function () {
      window.GigaBoyCSV.exportOrdersCsv(state.orders);
      ui.showToast("Resultado exportado em CSV!");
    });

    var adminSearchEl = document.getElementById("admin-search");
    adminSearchEl.addEventListener("input", function (e) {
      var pos = e.target.selectionStart;
      adminSearch = e.target.value;
      adminPage = 1;
      render(container, st.getState());
      var nextEl = document.getElementById("admin-search");
      if (nextEl) {
        nextEl.focus();
        nextEl.setSelectionRange(pos, pos);
      }
    });

    document.getElementById("btn-admin-prev").addEventListener("click", function () {
      if (adminPage > 1) {
        adminPage--;
        render(container, st.getState());
      }
    });

    document.getElementById("btn-admin-next").addEventListener("click", function () {
      if (adminPage < totalPages) {
        adminPage++;
        render(container, st.getState());
      }
    });

    document.getElementById("filter-bairro").addEventListener("change", function (e) {
      adminPage = 1;
      st.setAdminFilters(e.target.value, null);
    });

    document.getElementById("filter-conclusao").addEventListener("change", function (e) {
      adminPage = 1;
      st.setAdminFilters(null, e.target.value);
    });

    var statCards = container.querySelectorAll(".stat-card[data-filter-conc]");
    for (var j = 0; j < statCards.length; j++) {
      statCards[j].addEventListener("click", function () {
        st.setAdminFilters(null, this.getAttribute("data-filter-conc"));
      });
    }
  }

  // Quebra texto longo em pedaços de ~76 caracteres para escorrer nas linhas 01..10 igual escrita à caneta!
  function splitPenLines(text, maxLen) {
    var rawLines = String(text || "")
      .split(/\r?\n/)
      .map(function (l) {
        return l.trim();
      })
      .filter(Boolean);
    var out = [];
    for (var i = 0; i < rawLines.length; i++) {
      var words = rawLines[i].split(/\s+/);
      var cur = "";
      for (var w = 0; w < words.length; w++) {
        var next = cur ? cur + " " + words[w] : words[w];
        if (next.length > maxLen && cur) {
          out.push(cur);
          cur = words[w];
        } else {
          cur = next;
        }
      }
      if (cur) out.push(cur);
    }
    return out.length ? out : [""];
  }

  // Constrói 1 página idêntica à folha oficial do MK Solutions da Giga Net Telecom, preenchida como caneta!
  function buildMkSheetHtml(os, idx, totalSheets, printNow) {
    var ui = window.GigaBoyUI;
    var cx = os.conexao || {};
    var fin = os.financeiro || {};
    var det = os.detalhesConclusao || {};

    var fullTitle = String(os.tipo || "ORDEM DE SERVIÇO").replace(/^CANCEL\s+/i, "CANCELAMENTO ");
    var rawAddrLine =
      os.rawEnderecoMk ||
      os.rua +
        ", " +
        os.bairro +
        ", " +
        (os.cidade || "Coxim, MS").replace("-", ", ") +
        (os.referencia ? ", " + os.referencia + " /" : " /");

    var faturasArr = fin.faturas || [];
    var faturasTxt = faturasArr.length ? faturasArr.join("; ") + ";" : "";

    // Junta visitas + conclusão final em linhas de caneta nas posições 01 a 10
    var rawEntries = [];
    if (Array.isArray(os.tentativas) && os.tentativas.length) {
      for (var t = 0; t < os.tentativas.length; t++) {
        rawEntries.push({
          dt: os.tentativas[t].dataHora || "",
          text: ui.toAdminUpper(os.tentativas[t].relato || ""),
        });
      }
    }
    if (os.status === "concluida") {
      var conclText = ui.toAdminUpper(os.observacao || os.conclusaoLabel || "");
      var lastAttemptText = rawEntries.length ? rawEntries[rawEntries.length - 1].text : "";
      if (conclText && conclText !== lastAttemptText) {
        var conclDt = os.concluidaEm
          ? new Date(os.concluidaEm).toLocaleString("pt-BR", {
              day: "2-digit",
              month: "2-digit",
              year: "numeric",
              hour: "2-digit",
              minute: "2-digit",
            })
          : "";
        rawEntries.push({ dt: conclDt, text: conclText });
      }
    }

    var penRows = [];
    for (var e = 0; e < rawEntries.length; e++) {
      var parts = String(rawEntries[e].dt || "").split(/[,\s]+/);
      var dStr = parts[0] || "";
      var hStr = parts[1] || "";
      var wrapped = splitPenLines(rawEntries[e].text, 74);
      for (var w = 0; w < wrapped.length; w++) {
        penRows.push({
          date: w === 0 ? dStr : "",
          time: w === 0 ? hStr : "",
          relato: wrapped[w],
        });
      }
    }

    var visitsHtml = "";
    for (var n = 1; n <= 10; n++) {
      var numPad = n < 10 ? "0" + n : String(n);
      var row = penRows[n - 1];
      var dParts = row && row.date ? row.date.split("/") : ["", "", ""];
      var tParts = row && row.time ? row.time.split(":") : ["", ""];
      visitsHtml +=
        '<div class="mk-visit-row">' +
          "<span>" + numPad + ":&nbsp;</span>" +
          '<span class="mk-blank" style="width:24px;"><span class="mk-pen">' + ui.escapeHtml(dParts[0] || "") + "</span></span>/" +
          '<span class="mk-blank" style="width:24px;"><span class="mk-pen">' + ui.escapeHtml(dParts[1] || "") + "</span></span>/" +
          '<span class="mk-blank" style="width:36px;"><span class="mk-pen">' + ui.escapeHtml(dParts[2] || "") + "</span></span>" +
          "<span>, HORA:&nbsp;</span>" +
          '<span class="mk-blank" style="width:24px;"><span class="mk-pen">' + ui.escapeHtml(tParts[0] || "") + "</span></span>:" +
          '<span class="mk-blank" style="width:24px;"><span class="mk-pen">' + ui.escapeHtml(tParts[1] || "") + "</span></span>" +
          "<span>&nbsp;RELATO&nbsp;</span>" +
          '<span class="mk-blank-relato"><span class="mk-pen">' + ui.escapeHtml((row && row.relato) || "") + "</span></span>" +
        "</div>";
    }

    var isMudou = Boolean(os.conclusao === "mudou_se" || det.mudouSe);
    var mudouX = isMudou ? '<span class="mk-pen">X</span>' : "&nbsp;&nbsp;";
    var visSimX = det.equipVisivel === "Sim" ? '<span class="mk-pen">X</span>' : "&nbsp;&nbsp;";
    var visNaoX = det.equipVisivel === "Não" ? '<span class="mk-pen">X</span>' : "&nbsp;&nbsp;";

    var eqSimX = os.conclusao === "retirado" ? '<span class="mk-pen">X</span>' : "&nbsp;&nbsp;";
    var eqNaoX = os.status === "concluida" && os.conclusao !== "retirado" ? '<span class="mk-pen">X</span>' : "&nbsp;&nbsp;";
    var tecnicoPen = os.atendidoPor ? ui.toAdminUpper(os.atendidoPor) : "";

    var seriais = Array.isArray(os.seriaisEquipamento)
      ? os.seriaisEquipamento
      : det.seriais || (det.serial1 ? [det.serial1, det.serial2].filter(Boolean) : []);
    var serial1 = seriais[0] || "";
    var serial2 = seriais[1] || "";
    var eq1Desc = os.conclusao === "retirado" ? ui.toAdminUpper((os.equipamentoEsperado && os.equipamentoEsperado.marca) || "EQUIPAMENTO") : "";
    var eq2Desc = os.conclusao === "retirado" && serial2 ? "ONU / ROTEADOR 2" : "";

    var extraObs = penRows.length > 10
      ? penRows.slice(10).map(function (r) { return r.relato; }).join(" / ")
      : "";

    return (
      '<div class="mk-sheet">' +
        "<div>" +
          '<div class="mk-top-bar">' +
            "<span>" + ui.escapeHtml(printNow) + "</span>" +
            '<span class="mk-top-bar-center">MK Solutions</span>' +
          "</div>" +
          '<div class="mk-company-block">' +
            '<div class="mk-company-name">GIGA NET TELECOM</div>' +
            '<div class="mk-company-addr">Rua Navirai, 666 Margarida, Campo Grande-MS,CEP: 79023-162</div>' +
            '<div class="mk-company-contact">Fone: (67) 30295301</div>' +
            '<div class="mk-company-contact">WWW.GIGAMS.COM.BR</div>' +
          "</div>" +
          '<hr class="mk-divider" />' +
          '<div class="mk-main-title">' + ui.escapeHtml(fullTitle) + "</div>" +
          '<div class="mk-meta-center">' +
            "<div><strong>TIPO:</strong> " + ui.escapeHtml(os.tipo || "-") + ", <strong>Nº:</strong> " + ui.escapeHtml(os.numeroOs || "-") + ", <strong>PROTOCOLO:</strong> " + ui.escapeHtml(os.protocolo || "-") + " <strong>DATA/HORA</strong></div>" +
            "<div><strong>ABERTURA:</strong> " + ui.escapeHtml(os.aberturaEm || "-") + ", <strong>OPERADOR:</strong> " + ui.escapeHtml(os.operador || "-") + "</div>" +
          "</div>" +
          '<div class="mk-sec-heading">IDENTIFICAÇÃO DO ASSINANTE:</div>' +
          '<div class="mk-field-line"><strong>CLIENTE:</strong> <span class="mk-client-name">' + ui.escapeHtml(os.cliente || "") + "</span>, <strong>CPF:</strong> " + ui.escapeHtml(os.cpf || "") + "</div>" +
          '<div class="mk-field-line"><strong>FONE:</strong> ' + ui.escapeHtml(os.telefone || "") + "</div>" +
          '<div class="mk-field-line"><strong>ENDEREÇO:</strong> ' + ui.escapeHtml(rawAddrLine) + "</div>" +
          '<div class="mk-sec-heading">DADOS DA CONEXÃO:</div>' +
          '<div class="mk-field-line"><strong>PLANO DE ACESSO:</strong> ' + ui.escapeHtml(os.plano || "") + "</div>" +
          '<div class="mk-field-line"><strong>PONTO DE ACESSO:</strong> ' + ui.escapeHtml(cx.olt || "-") + ", <strong>TIPO:</strong> " + ui.escapeHtml(cx.tipo || "F") + ", <strong>CTO:</strong> " + ui.escapeHtml(cx.cto || "-") + ", <strong>PORTA:</strong> " + ui.escapeHtml(cx.porta || "-") + "</div>" +
          '<div class="mk-field-line"><strong>LOGIN:</strong> ' + ui.escapeHtml(cx.login || "-") + ", , <strong>MAC:</strong> " + ui.escapeHtml(cx.mac || "-") + "</div>" +
          '<div class="mk-sec-heading">DESCRIÇÕES:</div>' +
          '<div class="mk-desc-block">' + ui.escapeHtml(os.descricaoCompleta || "") + "</div>" +
          (faturasTxt
            ? '<div class="mk-debitos-line"><strong>DEBITOS:</strong> <span class="mk-debitos-val">' + ui.escapeHtml(faturasTxt) + "</span></div>"
            : '<div class="mk-debitos-line"><strong>DEBITOS:</strong> _____________________________________________________________________</div>') +
          '<div class="mk-mudou-line">( ' + mudouX + " )MUDOU-SE &nbsp;-&nbsp; EQUIP. VISIVEL ( " + visSimX + " )SIM ( " + visNaoX + " )NÃO</div>" +
          '<div class="mk-visits-table">' + visitsHtml + "</div>" +
          '<div class="mk-equip-header">' +
            "<span>EQUIPAMENTO RETIRADO: ( " + eqSimX + " )SIM &nbsp;&nbsp;( " + eqNaoX + " )NÃO</span>" +
            '<span>TECNICO: <span class="mk-blank" style="width:170px;text-align:left;padding-left:6px;"><span class="mk-pen">' + ui.escapeHtml(tecnicoPen) + "</span></span></span>" +
          "</div>" +
          '<div class="mk-equip-line">' +
            '<span>EQUIPAMENTO:&nbsp;</span><span class="mk-blank" style="min-width:130px;text-align:left;padding:0 5px;"><span class="mk-pen">' + ui.escapeHtml(eq1Desc) + "</span></span>" +
            '<span>, ID:&nbsp;</span><span class="mk-blank" style="min-width:130px;text-align:left;padding:0 5px;"><span class="mk-pen" style="font-size:8.4pt;">' + ui.escapeHtml(ui.toAdminUpper(serial1)) + "</span></span>" +
            '<span>, MARCA&nbsp;</span><span class="mk-blank" style="width:72px;"><span class="mk-pen"></span></span>' +
            '<span>, MODEL.&nbsp;</span><span class="mk-blank" style="flex:1;"><span class="mk-pen"></span></span>' +
          "</div>" +
          '<div class="mk-equip-line">' +
            '<span>EQUIPAMENTO:&nbsp;</span><span class="mk-blank" style="min-width:130px;text-align:left;padding:0 5px;"><span class="mk-pen">' + ui.escapeHtml(eq2Desc) + "</span></span>" +
            '<span>, ID:&nbsp;</span><span class="mk-blank" style="min-width:130px;text-align:left;padding:0 5px;"><span class="mk-pen" style="font-size:8.4pt;">' + ui.escapeHtml(ui.toAdminUpper(serial2)) + "</span></span>" +
            '<span>, MARCA&nbsp;</span><span class="mk-blank" style="width:72px;"><span class="mk-pen"></span></span>' +
            '<span>, MODEL.&nbsp;</span><span class="mk-blank" style="flex:1;"><span class="mk-pen"></span></span>' +
          "</div>" +
          '<div class="mk-acc-line">CANO: ( &nbsp; ), SUPORTE: <span class="mk-blank" style="width:95px;"></span>, CONECT APC: ( &nbsp; ), CONECT UPC: ( &nbsp; ), patch cord: ( &nbsp; ), CX TERM: ( &nbsp; )</div>' +
          '<div class="mk-acc-line">( &nbsp; ) TITULAR ACOMPANHOU &nbsp;&nbsp;&nbsp;&nbsp;( &nbsp; )TERCEIRO ACOMPANHOU: <span class="mk-blank" style="width:190px;"></span></div>' +
          '<div class="mk-obs-line"><strong>OBS:</strong><span class="mk-blank-relato"><span class="mk-pen">' + ui.escapeHtml(extraObs) + "</span></span></div>" +
        "</div>" +
        '<div class="mk-bottom-url">' +
          "<span>https://mk.gigams.com.br/mk/open.do?sys=MK0</span>" +
          "<span>" + (idx + 1) + "/" + totalSheets + "</span>" +
        "</div>" +
      "</div>"
    );
  }

  function openMkPrintPreviewModal(os) {
    var ui = window.GigaBoyUI;
    var printNow = new Date().toLocaleString("pt-BR", {
      day: "2-digit",
      month: "2-digit",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });
    var sheetHtml = buildMkSheetHtml(os, 0, 1, printNow);
    ui.openModal(
      '<div class="modal-header">' +
        '<div><h3 style="margin:0;">Folha Oficial MK — Pronta para Impressão</h3>' +
        '<p style="margin:3px 0 0;font-size:0.84rem;color:#5b6b84;">Confira o preenchimento em estilo caneta e clique em Imprimir.</p></div>' +
        '<div style="display:flex;gap:8px;align-items:center;">' +
          '<button type="button" id="btn-print-mk-now" class="btn btn-primary">Imprimir folha</button>' +
          '<button class="modal-close" type="button" onclick="window.GigaBoyUI.closeModal()">×</button>' +
        "</div>" +
      "</div>" +
      '<div class="mk-preview-paper">' + sheetHtml + "</div>"
    );
    var cardEl = document.getElementById("app-modal-content");
    if (cardEl) cardEl.style.maxWidth = "820px";
    document.getElementById("btn-print-mk-now").addEventListener("click", function () {
      ui.pulseButton(this);
      printOrdersList([os]);
    });
  }

  function printOrdersList(ordersToPrint) {
    var ui = window.GigaBoyUI;
    var area = document.getElementById("print-area");
    if (!area || !ordersToPrint.length) {
      ui.showToast("Nenhuma OS para imprimir.");
      return;
    }

    var printNow = new Date().toLocaleString("pt-BR", {
      day: "2-digit",
      month: "2-digit",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });

    area.innerHTML = ordersToPrint
      .map(function (os, idx) {
        return buildMkSheetHtml(os, idx, ordersToPrint.length, printNow);
      })
      .join("");

    window.print();
  }

  function openUsersModal() {
    var ui = window.GigaBoyUI;
    var auth = window.GigaBoyAuth;
    var users = auth.listUsers();

    var session = auth.getSession();
    var rowsHtml = users
      .map(function (u) {
        var roleTxt = u.perfil === "master" ? "Master + Motoboy" : u.perfil === "admin" ? "Administrativo" : "Motoboy";
        var isMasterTarget = u.perfil === "master" || u.protegido;
        var canChangePass = !isMasterTarget || (session && session.usuario === u.usuario);
        var actionsHtml = "";
        if (!isMasterTarget) {
          actionsHtml += '<button type="button" class="btn btn-outline" style="padding:5px 9px;font-size:0.78rem;" data-toggle-user="' + ui.escapeHtml(u.usuario) + '">' + (u.ativo ? "Desativar" : "Reativar") + "</button>";
        } else {
          actionsHtml += '<span class="badge badge-promessa">Protegido</span>';
        }
        if (canChangePass) {
          actionsHtml += '<button type="button" class="btn btn-outline" style="padding:5px 9px;font-size:0.78rem;" data-pass-user="' + ui.escapeHtml(u.usuario) + '">Trocar senha</button>';
        }
        return (
          "<tr>" +
            "<td><strong>" + ui.escapeHtml(u.nome) + "</strong><br><span style='font-size:0.78rem;color:#5b6b84;'>@" + ui.escapeHtml(u.usuario) + "</span></td>" +
            "<td>" + roleTxt + "</td>" +
            "<td>" + (u.ativo ? '<span class="badge badge-concluida">Ativo</span>' : '<span class="badge badge-ausente">Desativado</span>') + "</td>" +
            '<td style="display:flex;gap:6px;flex-wrap:wrap;align-items:center;">' + actionsHtml + "</td>" +
          "</tr>"
        );
      })
      .join("");

    ui.openModal(
      '<div class="modal-header">' +
        '<div><h3 style="margin:0;">Funcionários e Acessos</h3>' +
        '<p style="margin:4px 0 0;color:#5b6b84;font-size:0.86rem;">Cadastre, troque a senha ou desative quem saiu.</p></div>' +
        '<button class="modal-close" type="button" onclick="window.GigaBoyUI.closeModal()">×</button>' +
      "</div>" +
      '<div class="table-wrap" style="margin-bottom:14px;">' +
        '<table class="os-table"><thead><tr><th>Funcionário</th><th>Perfil</th><th>Status</th><th>Ações</th></tr></thead><tbody>' +
        rowsHtml +
        "</tbody></table>" +
      "</div>" +
      '<div class="form-box">' +
        '<strong style="display:block;margin-bottom:8px;">Adicionar novo funcionário</strong>' +
        '<div class="form-field"><label>Nome</label><input id="new-user-nome" type="text" placeholder="Ex.: Carlos Motoboy" /></div>' +
        '<div class="form-field"><label>Usuário (login)</label><input id="new-user-login" type="text" placeholder="Ex.: carlos" /></div>' +
        '<div class="form-field"><label>Senha</label><input id="new-user-pass" type="text" placeholder="Ex.: 1234" /></div>' +
        '<div class="form-field"><label>Perfil</label><select id="new-user-role"><option value="motoboy">Motoboy</option><option value="admin">Administrativo</option></select></div>' +
        '<button id="btn-add-user" class="btn btn-primary" type="button" style="width:100%;">Cadastrar funcionário</button>' +
      "</div>"
    );

    var toggleBtns = document.querySelectorAll("[data-toggle-user]");
    for (var i = 0; i < toggleBtns.length; i++) {
      toggleBtns[i].addEventListener("click", function () {
        var r = auth.toggleUserActive(this.getAttribute("data-toggle-user"));
        if (!r.ok) {
          ui.showToast(r.error);
          return;
        }
        openUsersModal();
      });
    }

    var passBtns = document.querySelectorAll("[data-pass-user]");
    for (var j = 0; j < passBtns.length; j++) {
      passBtns[j].addEventListener("click", function () {
        var targetUser = this.getAttribute("data-pass-user");
        var nova = window.prompt("Digite a nova senha para " + targetUser + ":");
        if (nova === null) return;
        var r = auth.changePassword(targetUser, nova);
        ui.showToast(r.ok ? "Senha alterada!" : r.error);
      });
    }

    document.getElementById("btn-add-user").addEventListener("click", function () {
      var r = auth.addUser({
        nome: document.getElementById("new-user-nome").value,
        usuario: document.getElementById("new-user-login").value,
        senha: document.getElementById("new-user-pass").value,
        perfil: document.getElementById("new-user-role").value,
      });
      if (!r.ok) {
        ui.showToast(r.error);
        return;
      }
      ui.showToast("Funcionário cadastrado!");
      openUsersModal();
    });
  }

  return { render: render, openUsersModal: openUsersModal };
})();
