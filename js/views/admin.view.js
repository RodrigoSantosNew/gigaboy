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

  function openCsvPreviewModal(orders) {
    var ui = window.GigaBoyUI;
    var bairros = {};
    for (var i = 0; i < orders.length; i++) {
      bairros[orders[i].bairro] = true;
    }
    var numBairros = Object.keys(bairros).length;

    var rowsHtml = orders
      .slice(0, 5)
      .map(function (os) {
        return (
          "<tr>" +
          "<td><strong>" + ui.escapeHtml(os.protocolo) + "</strong></td>" +
          "<td>" + ui.escapeHtml(os.cliente) + "</td>" +
          "<td>" + ui.escapeHtml(os.bairro) + "</td>" +
          "<td>" + window.GigaBoyState.formatCurrency(os.valorAtraso) + "</td>" +
          "</tr>"
        );
      })
      .join("");

    ui.openModal(
      '<div class="modal-header">' +
        '<div><h3 style="margin:0;">Prévia da importação (Simulação Fase 1)</h3>' +
        '<p style="margin:4px 0 0;color:#5b6b84;font-size:0.9rem;">Leitura real do CSV será ativada na Fase 2.</p></div>' +
        '<button class="modal-close" type="button" onclick="window.GigaBoyUI.closeModal()">×</button>' +
      "</div>" +
      '<div class="stats-grid" style="margin-bottom:14px;">' +
        '<div class="stat-card" style="cursor:default;"><div class="stat-label">OS encontradas</div><div class="stat-value">' + orders.length + "</div></div>" +
        '<div class="stat-card" style="cursor:default;"><div class="stat-label">Bairros</div><div class="stat-value">' + numBairros + "</div></div>" +
        '<div class="stat-card" style="cursor:default;"><div class="stat-label">Duplicadas ignoradas</div><div class="stat-value">1</div></div>' +
      "</div>" +
      '<div class="table-wrap"><table class="os-table"><thead><tr><th>Protocolo</th><th>Cliente</th><th>Bairro</th><th>Atraso</th></tr></thead><tbody>' +
      rowsHtml +
      "</tbody></table></div>" +
      '<div style="margin-top:16px;display:flex;justify-content:flex-end;gap:10px;">' +
        '<button class="btn btn-outline" type="button" onclick="window.GigaBoyUI.closeModal()">Fechar</button>' +
        '<button class="btn btn-primary" type="button" id="btn-modal-send-motoboy">' + ui.escapeHtml(getMotoboyTargetInfo().sendBtn) + "</button>" +
      "</div>"
    );

    var sendBtn = document.getElementById("btn-modal-send-motoboy");
    if (sendBtn) {
      sendBtn.addEventListener("click", function () {
        ui.closeModal();
        triggerSendToMotoboy();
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
      '<label style="display:flex;align-items:center;gap:8px;margin-top:12px;font-size:0.86rem;color:#475569;cursor:pointer;">' +
        '<input type="checkbox" id="chk-replace-all-os" /> Substituir lista atual inteira (desmarcado = somar às OS já existentes)' +
      "</label>" +
      '<div style="margin-top:16px;display:flex;justify-content:flex-end;gap:10px;flex-wrap:wrap;">' +
        '<button class="btn btn-outline" type="button" onclick="window.GigaBoyUI.closeModal()">Cancelar</button>' +
        '<button class="btn btn-primary" type="button" id="btn-confirm-import-send">Importar e ' + ui.escapeHtml(getMotoboyTargetInfo().sendBtn) + "</button>" +
      "</div>"
    );

    document.getElementById("btn-confirm-import-send").addEventListener("click", function () {
      var replaceAll = Boolean(document.getElementById("chk-replace-all-os").checked);
      var impRes = window.GigaBoyState.importOrders(parsedOrders, replaceAll);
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
    if (filter === "todas") return true;
    if (filter === "pendentes") return os.status !== "concluida";
    if (filter === "concluidas") return os.status === "concluida";
    if (filter === "retirado") return os.conclusao === "retirado";
    if (filter === "ausente") return os.conclusao === "ausente";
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
              '">' +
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
        if (os.atendidoPor) notes.push("Por: " + os.atendidoPor);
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
        var extraInfo = notes.length
          ? "<br><span style='font-size:0.75rem;color:#5b6b84;'>" + ui.escapeHtml(notes.join(" • ")) + "</span>"
          : "";
        var refLine = os.referencia
          ? "<br><span style='font-size:0.76rem;color:#64748b;'>Ref: " + ui.escapeHtml(os.referencia) + "</span>"
          : "";
        var pickupLine = os.enderecoRetirada
          ? "<br><span style='font-size:0.8rem;color:#c2410c;font-weight:700;'>Retirar em: " + ui.escapeHtml(os.enderecoRetirada) + "</span>"
          : "";
        return (
          "<tr>" +
          "<td><strong>OS " + ui.escapeHtml(os.numeroOs || "-") + "</strong><br><span style='font-size:0.78rem;color:#5b6b84;'>Prot. " + ui.escapeHtml(os.protocolo) + "</span></td>" +
          "<td><strong>" + ui.escapeHtml(os.cliente) + "</strong><br><span style='font-size:0.8rem;color:#5b6b84;'>" + ui.escapeHtml(os.rua) + "</span>" + refLine + pickupLine + "</td>" +
          "<td>" + ui.escapeHtml(os.bairro) + "</td>" +
          "<td>" + ui.escapeHtml(os.equipamentoEsperado.marca + " " + os.equipamentoEsperado.modelo) + "<br><span style='font-size:0.76rem;color:#5b6b84;'>CTO " + ui.escapeHtml(cx.cto || "-") + " • " + ui.escapeHtml(cx.mac || "-") + "</span></td>" +
          "<td><strong>" + st.formatCurrency(os.valorAtraso) + "</strong><br><span style='font-size:0.78rem;color:#5b6b84;'>" + os.diasAtraso + " dias</span></td>" +
          "<td>" + ui.statusBadgeHtml(os) + extraInfo + "</td>" +
          '<td><div style="display:flex;gap:6px;flex-wrap:wrap;">' +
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
              '<option value="ausente" ' + (state.adminFilterConclusao === "ausente" ? "selected" : "") + ">Cliente ausente</option>" +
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

    var printRowBtns = container.querySelectorAll("[data-print-os]");
    for (var pr = 0; pr < printRowBtns.length; pr++) {
      printRowBtns[pr].addEventListener("click", function () {
        var targetId = this.getAttribute("data-print-os");
        var found = state.orders.filter(function (item) {
          return item.id === targetId;
        });
        printOrdersList(found);
      });
    }

    var removeRowBtns = container.querySelectorAll("[data-remove-os]");
    for (var rm = 0; rm < removeRowBtns.length; rm++) {
      removeRowBtns[rm].addEventListener("click", function () {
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

  function printOrdersList(ordersToPrint) {
    var ui = window.GigaBoyUI;
    var st = window.GigaBoyState;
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
        var cx = os.conexao || {};
        var fin = os.financeiro || {};
        var det = os.detalhesConclusao || {};
        var gpsText = os.gpsCasa
          ? " | GPS: " + os.gpsCasa.lat.toFixed(6) + ", " + os.gpsCasa.lng.toFixed(6)
          : "";

        // Monta as 10 linhas (01 a 10) preenchendo com tentativas + conclusão do motoboy
        var logs = [];
        if (os.tentativas && os.tentativas.length) {
          for (var t = 0; t < os.tentativas.length; t++) {
            logs.push({
              dt: os.tentativas[t].dataHora || "",
              who: os.tentativas[t].motoboy || "",
              text: os.tentativas[t].relato || "",
            });
          }
        }
        if (os.status === "concluida") {
          var conclDt = os.concluidaEm
            ? new Date(os.concluidaEm).toLocaleString("pt-BR", {
                day: "2-digit",
                month: "2-digit",
                year: "numeric",
                hour: "2-digit",
                minute: "2-digit",
              })
            : "";
          logs.push({
            dt: conclDt,
            who: os.atendidoPor || "",
            text: os.observacao || os.conclusaoLabel || "Encerrada",
          });
        }

        var linesHtml = "";
        for (var n = 1; n <= 10; n++) {
          var numPad = n < 10 ? "0" + n : String(n);
          var entry = logs[n - 1];
          if (entry) {
            var parts = entry.dt.split(/[,\s]+/);
            var datePart = parts[0] || "___/___/___";
            var timePart = parts[1] || "___:___";
            var whoTxt = entry.who ? "[" + entry.who + "] " : "";
            linesHtml +=
              '<div class="print-relato-line print-relato-filled">' +
              numPad +
              ": " +
              ui.escapeHtml(datePart) +
              ", HORA: " +
              ui.escapeHtml(timePart) +
              " RELATO " +
              ui.escapeHtml(whoTxt + entry.text) +
              "</div>";
          } else {
            linesHtml +=
              '<div class="print-relato-line">' +
              numPad +
              ": ____/____/____, HORA: ____:____ RELATO ____________________________________________________________</div>";
          }
        }

        var eqRetiradoSim = os.conclusao === "retirado" ? "X" : " ";
        var eqRetiradoNao = os.status === "concluida" && os.conclusao !== "retirado" ? "X" : " ";
        var tecnicoNome = os.atendidoPor || "____________________";
        var faturasTxt = (fin.faturas || []).join("; ");

        var eqPhotos = Array.isArray(os.fotosEquipamento)
          ? os.fotosEquipamento
          : os.fotoEquipamento
          ? [os.fotoEquipamento]
          : [];
        var fotosHtml = "";
        if (os.fotoCasa || eqPhotos.length) {
          fotosHtml =
            '<div class="print-photos">' +
            (os.fotoCasa ? '<div><div style="font-size:7.5pt;">Foto da casa:</div><img src="' + os.fotoCasa + '" /></div>' : "") +
            eqPhotos
              .map(function (src, pIdx) {
                return '<div><div style="font-size:7.5pt;">Equipamento #' + (pIdx + 1) + ':</div><img src="' + src + '" /></div>';
              })
              .join("") +
            "</div>";
        }

        return (
          '<div class="print-sheet">' +
            '<div class="print-top-row">' +
              "<div>" + ui.escapeHtml(printNow) + "</div>" +
              "<div>MK Solutions</div>" +
              '<div class="print-company">' +
                "<strong>GIGA NET TELECOM</strong><br>" +
                "Rua Naviraí, 666 Margarida, Campo Grande-MS, CEP: 79023-162<br>" +
                "Fone: (67) 30295301<br>" +
                "WWW.GIGAMS.COM.BR" +
              "</div>" +
            "</div>" +
            '<div class="print-title">' + ui.escapeHtml(os.tipo || "ORDEM DE SERVIÇO") + "</div>" +
            "<div><strong>TIPO:</strong> " + ui.escapeHtml(os.tipo) + ", <strong>Nº:</strong> " + ui.escapeHtml(os.numeroOs || "-") + ", <strong>PROTOCOLO:</strong> " + ui.escapeHtml(os.protocolo) + " <strong>DATA/HORA ABERTURA:</strong> " + ui.escapeHtml(os.aberturaEm || "-") + ", <strong>OPERADOR:</strong> " + ui.escapeHtml(os.operador || "-") + "</div>" +
            '<div class="print-sec-title">IDENTIFICAÇÃO DO ASSINANTE:</div>' +
            "<div><strong>CLIENTE:</strong> " + ui.escapeHtml(os.cliente) + ", <strong>CPF:</strong> " + ui.escapeHtml(os.cpf || "-") + "</div>" +
            "<div><strong>FONE:</strong> " + ui.escapeHtml(os.telefone || "-") + "</div>" +
            "<div><strong>ENDEREÇO:</strong> " + ui.escapeHtml(os.rua + ", " + os.bairro + ", " + os.cidade + (os.referencia ? " / " + os.referencia : "")) + ui.escapeHtml(gpsText) + "</div>" +
            (os.enderecoRetirada ? "<div><strong>ENDEREÇO DE RETIRADA (2º END.):</strong> " + ui.escapeHtml(os.enderecoRetirada) + "</div>" : "") +
            '<div class="print-sec-title">DADOS DA CONEXÃO:</div>' +
            "<div><strong>PLANO DE ACESSO:</strong> " + ui.escapeHtml(os.plano || "-") + "</div>" +
            "<div><strong>PONTO DE ACESSO:</strong> " + ui.escapeHtml((cx.olt || "-") + ", TIPO: " + (cx.tipo || "F") + ", CTO: " + (cx.cto || "-") + ", PORTA: " + (cx.porta || "-")) + "</div>" +
            "<div><strong>LOGIN:</strong> " + ui.escapeHtml(cx.login || "-") + " , <strong>MAC:</strong> " + ui.escapeHtml(cx.mac || "-") + "</div>" +
            '<div class="print-sec-title">DESCRIÇÕES:</div>' +
            (os.descricaoCompleta
              ? '<div style="white-space:pre-line;">' + ui.escapeHtml(os.descricaoCompleta) + "</div>"
              : "<div>PROPORCIONAL: " + st.formatCurrency(fin.proporcional || 0) + " • MULTA: " + st.formatCurrency(fin.multa || 0) + " • EQUIPAMENTO: " + st.formatCurrency(fin.valorEquipamento || 0) + (fin.serasa ? " • *SUJEITO A NEGATIVAÇÃO NO SERASA." : "") + "</div>") +
            (faturasTxt ? "<div><strong>DEBITOS:</strong> " + ui.escapeHtml(faturasTxt) + "</div>" : "") +
            '<div style="margin:8px 0 6px;"><strong>( ) MUDOU-SE - EQUIP. VISIVEL ( ) SIM ( ) NÃO</strong></div>' +
            linesHtml +
            '<div style="margin-top:10px;display:flex;justify-content:space-between;">' +
              "<strong>EQUIPAMENTO RETIRADO: (" + eqRetiradoSim + ") SIM  (" + eqRetiradoNao + ") NÃO</strong>" +
              "<strong>TECNICO: " + ui.escapeHtml(tecnicoNome) + "</strong>" +
            "</div>" +
            '<div style="margin-top:4px;">EQUIPAMENTO: _________________________, ID: ______________, MARCA _____________, MODEL. _____________</div>' +
            "<div>EQUIPAMENTO: _________________________, ID: ______________, MARCA _____________, MODEL. _____________</div>" +
            "<div>CANO: ( ), SUPORTE: ____________, CONECT APC: ( ), CONECT UPC: ( ), patch cord: ( ), CX TERM: ( )</div>" +
            "<div>( ) TITULAR ACOMPANHOU &nbsp;&nbsp; ( ) TERCEIRO ACOMPANHOU: ____________________________________</div>" +
            '<div style="margin-top:6px;"><strong>OBS:</strong> ' + ui.escapeHtml(os.observacao || "______________________________________________________________________________________") + "</div>" +
            fotosHtml +
            '<div class="print-footer-bar">' +
              "<span>GigaBoy — Controle de OS e Visitas</span>" +
              "<span>" + (idx + 1) + "/" + ordersToPrint.length + "</span>" +
            "</div>" +
          "</div>"
        );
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
