// MODEL: Estado das OS, sincronização real na nuvem e Memória da Casa (o cérebro do GigaBoy!)
window.GigaBoyState = (function () {
  var HOUSE_MEMORY_KEY = "gigaboy-house-memory-v1";
  var PENDING_SYNC_KEY = "gigaboy-pending-sync-v1";
  var listeners = [];
  var state = loadState();
  var houseMemory = loadHouseMemory();
  var pendingSync = loadPendingSync();
  var lastCloudSignature = null;

  // Fila offline anti-perda de visita: se o 4G oscilar na rua, guarda aqui e sobe assim que o sinal voltar!
  function loadPendingSync() {
    try {
      var raw = localStorage.getItem(PENDING_SYNC_KEY);
      var parsed = raw ? JSON.parse(raw) : null;
      if (parsed && typeof parsed === "object") {
        return {
          upserts: parsed.upserts || {},
          deletes: parsed.deletes || {},
        };
      }
    } catch (e) {}
    return { upserts: {}, deletes: {} };
  }

  function savePendingSync() {
    try {
      localStorage.setItem(PENDING_SYNC_KEY, JSON.stringify(pendingSync));
    } catch (e) {}
  }

  function hasPendingChanges() {
    return (
      Object.keys(pendingSync.upserts || {}).length > 0 ||
      Object.keys(pendingSync.deletes || {}).length > 0
    );
  }

  function loadHouseMemory() {
    try {
      var raw = localStorage.getItem(HOUSE_MEMORY_KEY);
      return raw ? JSON.parse(raw) : { byCpf: {}, byAddr: {} };
    } catch (e) {
      return { byCpf: {}, byAddr: {} };
    }
  }

  function saveHouseMemory() {
    try {
      localStorage.setItem(HOUSE_MEMORY_KEY, JSON.stringify(houseMemory));
    } catch (e) {}
  }

  function normalizeCpf(cpf) {
    return String(cpf || "").replace(/\D/g, "");
  }

  function normalizeAddrKey(rua, bairro) {
    var base = String(rua || "") + " " + String(bairro || "");
    return base
      .toLowerCase()
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/[^a-z0-9]+/g, " ")
      .trim();
  }

  function updateHouseMemory(os, visitSummary) {
    if (!os) return;
    var cpfKey = normalizeCpf(os.cpf);
    var addrKey = normalizeAddrKey(os.rua, os.bairro);

    function applyToBucket(bucket, key) {
      if (!key) return null;
      if (!bucket[key]) {
        bucket[key] = { fotoCasa: null, gpsCasa: null, historico: [] };
      }
      var rec = bucket[key];
      if (os.fotoCasa) rec.fotoCasa = os.fotoCasa;
      if (os.gpsCasa) rec.gpsCasa = os.gpsCasa;
      if (visitSummary) {
        rec.historico.unshift({
          osId: os.id,
          numeroOs: os.numeroOs || "-",
          data: new Date().toLocaleDateString("pt-BR"),
          motoboy: os.atendidoPor || currentActorName(),
          resumo: visitSummary,
        });
        if (rec.historico.length > 10) rec.historico.length = 10;
      }
      return rec;
    }

    var recCpf = applyToBucket(houseMemory.byCpf, cpfKey);
    var recAddr = applyToBucket(houseMemory.byAddr, addrKey);
    saveHouseMemory();

    if (window.GigaBoySupabase && window.GigaBoySupabase.isConnected()) {
      if (cpfKey && recCpf) {
        window.GigaBoySupabase.upsertHouseMemory("cpf:" + cpfKey, cpfKey, addrKey, recCpf);
      }
      if (addrKey && recAddr) {
        window.GigaBoySupabase.upsertHouseMemory("addr:" + addrKey, cpfKey, addrKey, recAddr);
      }
    }
  }

  function getHouseMemoryForOrder(os) {
    if (!os) return null;
    var cpfKey = normalizeCpf(os.cpf);
    var addrKey = normalizeAddrKey(os.rua, os.bairro);
    var rec = (cpfKey && houseMemory.byCpf[cpfKey]) || (addrKey && houseMemory.byAddr[addrKey]) || null;
    if (!rec) return null;
    var pastVisits = (rec.historico || []).filter(function (h) {
      return h.osId !== os.id;
    });
    if (!rec.fotoCasa && !rec.gpsCasa && !pastVisits.length) return null;
    return { fotoCasa: rec.fotoCasa || null, gpsCasa: rec.gpsCasa || null, historico: pastVisits };
  }

  function defaultState() {
    return {
      activeView: "admin",
      enviadasHoje: 0,
      adminFilterBairro: "todos",
      adminFilterConclusao: "todas",
      motoboySearch: "",
      orders: window.GigaBoyData.createInitialOrders(),
    };
  }

  function loadState() {
    try {
      var raw = localStorage.getItem(window.GigaBoyData.STORAGE_KEY);
      if (!raw) return defaultState();
      var parsed = JSON.parse(raw);
      if (!parsed || !Array.isArray(parsed.orders)) return defaultState();
      return parsed;
    } catch (e) {
      return defaultState();
    }
  }

  function saveState() {
    try {
      localStorage.setItem(window.GigaBoyData.STORAGE_KEY, JSON.stringify(state));
    } catch (e) {}
  }

  function renderListeners() {
    for (var i = 0; i < listeners.length; i++) {
      listeners[i](state);
    }
  }

  function notify(changedOrder, isBatchImport) {
    saveState();
    renderListeners();
    if (window.GigaBoySupabase && window.GigaBoySupabase.isConnected()) {
      if (isBatchImport) {
        for (var i = 0; i < state.orders.length; i++) {
          pendingSync.upserts[state.orders[i].id] = true;
        }
        savePendingSync();
        return window.GigaBoySupabase.upsertOrdersBatch(state.orders).then(function (res) {
          if (res && res.ok) {
            pendingSync.upserts = {};
            savePendingSync();
            lastCloudSignature = null;
          } else if (window.GigaBoySupabase.setSyncState) {
            window.GigaBoySupabase.setSyncState("pending", "Alterações salvas no aparelho — aguardando 4G");
          }
          return res;
        });
      } else if (changedOrder) {
        pendingSync.upserts[changedOrder.id] = true;
        savePendingSync();
        return window.GigaBoySupabase.upsertOrder(changedOrder).then(function (res) {
          if (res && res.ok) {
            delete pendingSync.upserts[changedOrder.id];
            savePendingSync();
            lastCloudSignature = null;
          } else if (window.GigaBoySupabase.setSyncState) {
            window.GigaBoySupabase.setSyncState("pending", "Visita salva no celular — aguardando sinal 4G");
          }
          return res;
        });
      }
    }
    return Promise.resolve({ ok: true, localOnly: true });
  }

  // Envia primeiro o que ficou pendente offline no celular pra nunca perder visita feita sem sinal!
  function flushPendingSync() {
    if (!window.GigaBoySupabase || !window.GigaBoySupabase.isConnected()) {
      return Promise.resolve(true);
    }
    var delIds = Object.keys(pendingSync.deletes || {});
    var upIds = Object.keys(pendingSync.upserts || {});
    if (!delIds.length && !upIds.length) return Promise.resolve(true);

    var delChain = delIds.reduce(function (p, id) {
      return p.then(function () {
        return window.GigaBoySupabase.deleteOrder(id).then(function (r) {
          if (r && r.ok) {
            delete pendingSync.deletes[id];
            savePendingSync();
            lastCloudSignature = null;
          }
        });
      });
    }, Promise.resolve());

    return delChain.then(function () {
      var toSend = [];
      for (var i = 0; i < upIds.length; i++) {
        var found = findOrder(upIds[i]);
        if (found) toSend.push(found);
        else delete pendingSync.upserts[upIds[i]];
      }
      savePendingSync();
      if (!toSend.length) return true;
      return window.GigaBoySupabase.upsertOrdersBatch(toSend).then(function (r) {
        if (r && r.ok) {
          for (var j = 0; j < toSend.length; j++) {
            delete pendingSync.upserts[toSend[j].id];
          }
          savePendingSync();
          lastCloudSignature = null;
          return true;
        }
        return false;
      });
    });
  }

  function syncFromCloud(opts) {
    if (!window.GigaBoySupabase || !window.GigaBoySupabase.isConnected()) {
      return Promise.resolve({ ok: false, error: "Não conectado na nuvem" });
    }
    var useLightCheck = Boolean(opts && opts.checkMetaFirst && lastCloudSignature !== null);

    return flushPendingSync().then(function (flushedOk) {
      // Se ainda tem visita offline que não conseguiu subir porque tá sem internet, NÃO sobrescreve a lista local!
      if (!flushedOk && hasPendingChanges()) {
        if (window.GigaBoySupabase.setSyncState) {
          window.GigaBoySupabase.setSyncState("pending", "Aguardando sinal para enviar visita pendente");
        }
        return { ok: false, pendingOffline: true, error: "Aguardando internet para enviar visita salva no aparelho" };
      }

      var checkPromise =
        useLightCheck && window.GigaBoySupabase.fetchOrdersMeta
          ? window.GigaBoySupabase.fetchOrdersMeta()
          : Promise.resolve(null);

      return checkPromise.then(function (metaRes) {
        if (metaRes && metaRes.ok && metaRes.signature === lastCloudSignature) {
          return { ok: true, count: state.orders.length, unchanged: true };
        }

        return Promise.all([
          window.GigaBoySupabase.fetchOrders(),
          window.GigaBoySupabase.fetchHouseMemory(),
          window.GigaBoySupabase.fetchOrdersMeta ? window.GigaBoySupabase.fetchOrdersMeta() : Promise.resolve(null),
        ]).then(function (results) {
          var ordersRes = results[0];
          var memRows = results[1];
          var freshMeta = results[2];

          if (freshMeta && freshMeta.ok) {
            lastCloudSignature = freshMeta.signature;
          }

          if (Array.isArray(memRows) && memRows.length > 0) {
            for (var m = 0; m < memRows.length; m++) {
              var row = memRows[m];
              var recObj = {
                fotoCasa: row.foto_casa_path || null,
                gpsCasa: row.gps_casa || null,
                historico: Array.isArray(row.historico) ? row.historico : [],
              };
              if (row.cpf) houseMemory.byCpf[row.cpf] = recObj;
              if (row.addr_key) houseMemory.byAddr[row.addr_key] = recObj;
            }
            saveHouseMemory();
          }

          if (ordersRes && ordersRes.ok && Array.isArray(ordersRes.orders)) {
            state.orders = ordersRes.orders;
            state.enviadasHoje = ordersRes.orders.length;
            saveState();
            renderListeners();
            return { ok: true, count: ordersRes.orders.length };
          }
          return ordersRes || { ok: false, error: "Erro ao sincronizar" };
        });
      });
    });
  }

  function subscribe(fn) {
    listeners.push(fn);
  }

  function getState() {
    return state;
  }

  function setView(view) {
    state.activeView = view === "motoboy" ? "motoboy" : "admin";
    saveState();
    renderListeners();
  }

  function resetDemo() {
    state = defaultState();
    saveState();
    renderListeners();
  }

  function setAdminFilters(bairro, conclusao) {
    if (typeof bairro === "string") state.adminFilterBairro = bairro;
    if (typeof conclusao === "string") state.adminFilterConclusao = conclusao;
    saveState();
    renderListeners();
  }

  function setMotoboySearch(query) {
    state.motoboySearch = query || "";
    saveState();
    renderListeners();
  }

  // Botão "Enviar para Rodrigo / motoboy": força envio de todas as OS atuais para a nuvem!
  function simulateSendToRodrigo() {
    state.enviadasHoje = state.orders.length;
    return notify(null, true);
  }

  // Importa 1 ou vários PDFs/CSVs somando às OS existentes (sem apagar as anteriores!)
  function importOrders(newOrders, replaceExisting, importOptions) {
    var isOtherUnit = Boolean(importOptions && importOptions.outraUnidade);
    var unitName = (importOptions && importOptions.unidadeOrigem ? String(importOptions.unidadeOrigem).trim() : "") || (isOtherUnit ? "Outra Unidade" : "");
    var base = replaceExisting ? [] : state.orders.slice();
    var indexByKey = {};
    for (var i = 0; i < base.length; i++) {
      var key = String(base[i].numeroOs || base[i].protocolo || base[i].id);
      indexByKey[key] = i;
    }

    var added = 0;
    var duplicates = 0;
    var toUpload = [];

    for (var j = 0; j < newOrders.length; j++) {
      var item = newOrders[j];
      if (isOtherUnit) {
        item.outraUnidade = true;
        item.unidadeOrigem = unitName;
      }
      var k = String(item.numeroOs || item.protocolo || item.id);
      if (indexByKey[k] != null) {
        duplicates++;
        // Atualiza todos os dados vindos do PDF/CSV (descrição, 2º endereço, CTO, MAC, débitos) preservando visitas/fotos do motoboy!
        var existing = base[indexByKey[k]];
        if (existing) {
          existing.rua = item.rua || existing.rua;
          existing.rawEnderecoMk = item.rawEnderecoMk || existing.rawEnderecoMk || "";
          existing.bairro = item.bairro || existing.bairro;
          existing.cidade = item.cidade || existing.cidade;
          existing.referencia = item.referencia || existing.referencia || "";
          existing.enderecoRetirada = item.enderecoRetirada || existing.enderecoRetirada || "";
          existing.descricaoCompleta = item.descricaoCompleta || existing.descricaoCompleta || "";
          existing.conexao = item.conexao || existing.conexao;
          existing.financeiro = item.financeiro || existing.financeiro;
          existing.valorAtraso = item.valorAtraso || existing.valorAtraso;
          existing.equipamentosEsperados = item.equipamentosEsperados || existing.equipamentosEsperados;
          existing.equipamentoEsperado = item.equipamentoEsperado || existing.equipamentoEsperado;
          if (isOtherUnit) {
            existing.outraUnidade = true;
            existing.unidadeOrigem = unitName;
          }
          toUpload.push(existing);
        }
      } else {
        indexByKey[k] = base.length;
        base.push(item);
        toUpload.push(item);
        added++;
      }
    }

    state.orders = base;
    state.enviadasHoje = state.orders.length;
    state.adminFilterBairro = "todos";
    state.adminFilterConclusao = "todas";
    saveState();
    renderListeners();

    var syncPromise =
      window.GigaBoySupabase && window.GigaBoySupabase.isConnected()
        ? window.GigaBoySupabase.upsertOrdersBatch(replaceExisting ? state.orders : toUpload.length ? toUpload : state.orders)
        : Promise.resolve({ ok: false, error: "Não conectado na nuvem" });

    return {
      addedCount: added,
      duplicatesCount: duplicates,
      syncPromise: syncPromise,
    };
  }

  function addManualOrder(input) {
    var cliente = String(input.cliente || "").trim();
    var rua = String(input.rua || "").trim();
    var bairro = String(input.bairro || "").trim();
    if (!cliente || !rua || !bairro) return null;

    var seq = state.orders.length + 1;
    var os = {
      id: "OS-MAN-" + Date.now(),
      numeroOs: "M-" + String(100 + seq),
      protocolo: "MANUAL",
      aberturaEm: new Date().toLocaleString("pt-BR", { day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" }),
      operador: currentActorName(),
      cliente: cliente,
      cpf: "",
      telefone: String(input.telefone || "").replace(/\D/g, ""),
      rua: rua,
      referencia: "",
      enderecoRetirada: String(input.enderecoRetirada || "").trim(),
      descricaoCompleta: String(input.observacao || "").trim(),
      bairro: bairro,
      cidade: "Coxim-MS",
      plano: "-",
      valorAtraso: 0,
      diasAtraso: 0,
      tipo: String(input.tipo || "Cadastro manual").trim(),
      conexao: { olt: "-", tipo: "-", cto: "-", porta: "-", login: "-", mac: "-" },
      financeiro: { faturas: [], proporcional: 0, multa: 0, valorEquipamento: 0, serasa: false },
      equipamentosEsperados: [{ tipo: "Equip.", marca: "A conferir", modelo: "" }],
      equipamentoEsperado: { marca: "A conferir", modelo: "" },
      outraUnidade: Boolean(input.outraUnidade),
      unidadeOrigem: Boolean(input.outraUnidade) ? String(input.unidadeOrigem || "Outra Unidade").trim() : "",
      tentativas: [],
      status: "pendente",
      saidaEm: null,
      chegadaEm: null,
      conclusao: null,
      conclusaoLabel: null,
      concluidaEm: null,
      detalhesConclusao: null,
      observacao: String(input.observacao || "").trim(),
    };

    state.orders.unshift(os);
    state.enviadasHoje = state.orders.length;
    notify(os, false);
    return os;
  }

  function findOrder(id) {
    for (var i = 0; i < state.orders.length; i++) {
      if (state.orders[i].id === id) return state.orders[i];
    }
    return null;
  }

  function currentActorName() {
    if (window.GigaBoyAuth && window.GigaBoyAuth.getSession) {
      var s = window.GigaBoyAuth.getSession();
      if (s && s.nome) return s.nome;
    }
    return "Motoboy";
  }

  // Descobre se quem registrou a ação estava atuando como Administrativo ou Motoboy!
  function currentActorRoleLabel(explicitRole) {
    if (explicitRole === "Administrativo" || explicitRole === "Motoboy") {
      return explicitRole;
    }
    if (window.GigaBoyAuth && window.GigaBoyAuth.getSession) {
      var s = window.GigaBoyAuth.getSession();
      if (s) {
        if (s.perfil === "admin") return "Administrativo";
        if (s.perfil === "master") {
          return state.activeView === "admin" ? "Administrativo" : "Motoboy";
        }
      }
    }
    return "Motoboy";
  }

  function canCurrentUserRemove() {
    if (window.GigaBoyAuth && window.GigaBoyAuth.getSession) {
      var s = window.GigaBoyAuth.getSession();
      return Boolean(s && (s.perfil === "admin" || s.perfil === "master"));
    }
    return false;
  }

  // Cancela / remove uma OS da rota (exclusivo para Admin e Master!)
  function removeOrder(id) {
    if (!canCurrentUserRemove()) {
      return Promise.resolve({ ok: false, error: "Apenas Administrativo ou Master podem remover OS." });
    }
    var idx = -1;
    for (var i = 0; i < state.orders.length; i++) {
      if (state.orders[i].id === id) {
        idx = i;
        break;
      }
    }
    if (idx === -1) {
      return Promise.resolve({ ok: false, error: "OS não encontrada." });
    }
    state.orders.splice(idx, 1);
    state.enviadasHoje = state.orders.length;
    saveState();
    renderListeners();

    if (window.GigaBoySupabase && window.GigaBoySupabase.isConnected()) {
      pendingSync.deletes[id] = true;
      delete pendingSync.upserts[id];
      savePendingSync();
      return window.GigaBoySupabase.deleteOrder(id).then(function (r) {
        if (r && r.ok) {
          delete pendingSync.deletes[id];
          savePendingSync();
          lastCloudSignature = null;
        }
        return r;
      });
    }
    return Promise.resolve({ ok: true, localOnly: true });
  }

  function updatePickupAddress(id, enderecoRetirada) {
    var os = findOrder(id);
    if (!os) return null;
    os.enderecoRetirada = String(enderecoRetirada || "").trim();
    notify(os, false);
    return os;
  }

  function markOnTheWay(id) {
    var os = findOrder(id);
    if (!os || os.status === "concluida") return null;
    os.atendidoPor = currentActorName();
    if (os.status === "pendente" || !os.saidaEm) {
      os.status = "a_caminho";
      os.saidaEm = new Date().toISOString();
      notify(os, false);
    }
    return os;
  }

  function markArrived(id) {
    var os = findOrder(id);
    if (!os || os.status === "concluida") return null;
    os.atendidoPor = currentActorName();
    if (!os.saidaEm) os.saidaEm = new Date().toISOString();
    os.status = "no_local";
    os.chegadaEm = new Date().toISOString();
    notify(os, false);
    return os;
  }

  // Marca ou desmarca OS urgente enviada por Outra Unidade (tem que ser feita no dia!)
  function togglePriorityUnit(id, flag, unidadeOrigem) {
    var os = findOrder(id);
    if (!os) return null;
    os.outraUnidade = typeof flag === "boolean" ? flag : !os.outraUnidade;
    os.unidadeOrigem = os.outraUnidade
      ? String(unidadeOrigem || os.unidadeOrigem || "Outra Unidade").trim()
      : "";
    notify(os, false);
    return os;
  }

  // Conta as visitas em que o cliente não estava em casa (regra das 3 visitas em horários diferentes!)
  function isAbsentAttemptEntry(t) {
    if (!t) return false;
    if (t.tipoVisita === "ausente") return true;
    if (t.perfil === "Administrativo") return false;
    return /ausente|n[ãa]o\s+(?:estava|se\s+encontra|atendeu)|casa\s+fechada|ningu[ée]m\s+atendeu/i.test(
      String(t.relato || "")
    );
  }

  function getAbsentVisits(os) {
    if (!os) return [];
    var list = [];
    if (Array.isArray(os.tentativas)) {
      for (var i = 0; i < os.tentativas.length; i++) {
        if (isAbsentAttemptEntry(os.tentativas[i])) {
          list.push(os.tentativas[i]);
        }
      }
    }
    if (list.length === 0 && os.conclusao === "ausente") {
      list.push({
        dataHora: os.concluidaEm
          ? new Date(os.concluidaEm).toLocaleString("pt-BR", {
              day: "2-digit",
              month: "2-digit",
              year: "numeric",
              hour: "2-digit",
              minute: "2-digit",
            })
          : "-",
        motoboy: os.atendidoPor || "Motoboy",
        tipoVisita: "ausente",
        relato: os.observacao || os.conclusaoLabel || "Cliente não estava em casa",
      });
    }
    return list;
  }

  function getAbsentVisitCount(os) {
    return getAbsentVisits(os).length;
  }

  function isReadyForSerasa(os) {
    if (!os) return false;
    return Boolean(
      os.prontaSerasa ||
        os.conclusao === "serasa_3_visitas" ||
        (getAbsentVisitCount(os) >= 3 && os.conclusao !== "pagou" && os.conclusao !== "retirado")
    );
  }

  // Checa se o motoboy já foi nessa casa hoje (1 visita por dia: as próximas tentativas ficam pros próximos dias/horários!)
  function isVisitedToday(os) {
    if (!os || os.status === "concluida") return false;
    var todayIsoStr = window.GigaBoyData.todayIso();
    var todayBrStr = formatDateBr(todayIsoStr);
    if (os.ultimaVisitaIso === todayIsoStr) return true;
    if (Array.isArray(os.tentativas)) {
      for (var i = os.tentativas.length - 1; i >= 0; i--) {
        var t = os.tentativas[i];
        if (!t || t.perfil === "Administrativo") continue;
        if (t.dataIso === todayIsoStr) return true;
        if (t.dataHora && String(t.dataHora).indexOf(todayBrStr) === 0) return true;
      }
    }
    return false;
  }

  function addAttempt(id, relato, originRole) {
    var os = findOrder(id);
    if (!os) return null;
    var text = String(relato || "").trim();
    if (!text) return null;
    if (!Array.isArray(os.tentativas)) os.tentativas = [];
    var now = new Date();
    var nowStr = now.toLocaleString("pt-BR", { day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" });
    var todayIsoStr = window.GigaBoyData.todayIso();
    var actorName = currentActorName();
    var roleLbl = currentActorRoleLabel(originRole);
    os.atendidoPor = actorName;
    os.atendidoPerfil = roleLbl;
    if (roleLbl === "Motoboy") {
      os.ultimaVisitaIso = todayIsoStr;
      os.status = os.status === "concluida" ? "concluida" : "pendente";
      os.saidaEm = null;
      os.chegadaEm = null;
    }
    var eqArr = Array.isArray(os.fotosEquipamento)
      ? os.fotosEquipamento.slice()
      : os.fotoEquipamento
      ? [os.fotoEquipamento]
      : [];
    os.tentativas.push({
      dataHora: nowStr,
      dataIso: todayIsoStr,
      horaCurta: now.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" }),
      motoboy: actorName,
      perfil: roleLbl,
      relato: text,
      fotoCasa: roleLbl === "Motoboy" ? os.fotoCasa || null : null,
      fotosEquipamento: roleLbl === "Motoboy" ? eqArr : [],
      gpsCasa: roleLbl === "Motoboy" && os.gpsCasa ? Object.assign({}, os.gpsCasa) : null,
    });
    updateHouseMemory(os, "Registro (" + roleLbl + "): " + text);
    notify(os, false);
    return os;
  }

  // Registra visita "Cliente não estava em casa": 1ª e 2ª mantêm a OS não concluída (sai só das pendentes de hoje); na 3ª fecha p/ Cancelamento/Serasa!
  function registerAbsentVisit(id, relatoLivre) {
    var os = findOrder(id);
    if (!os) return null;
    if (!Array.isArray(os.tentativas)) os.tentativas = [];

    var now = new Date();
    var nowStr = now.toLocaleString("pt-BR", { day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" });
    var horaStr = now.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" });
    var todayIsoStr = window.GigaBoyData.todayIso();
    var actorName = currentActorName();
    var nextNum = getAbsentVisitCount(os) + 1;
    var cleanText = String(relatoLivre || "").trim();
    var finalRelato = cleanText || "Cliente não estava em casa (" + nextNum + "ª tentativa)";

    var eqArrAbs = Array.isArray(os.fotosEquipamento)
      ? os.fotosEquipamento.slice()
      : os.fotoEquipamento
      ? [os.fotoEquipamento]
      : [];
    os.tentativas.push({
      dataHora: nowStr,
      dataIso: todayIsoStr,
      horaCurta: horaStr,
      motoboy: actorName,
      perfil: "Motoboy",
      tipoVisita: "ausente",
      numeroVisita: nextNum,
      relato: finalRelato,
      fotoCasa: os.fotoCasa || null,
      fotosEquipamento: eqArrAbs,
      gpsCasa: os.gpsCasa ? Object.assign({}, os.gpsCasa) : null,
    });

    os.atendidoPor = actorName;
    os.atendidoPerfil = "Motoboy";
    os.ultimaVisitaIso = todayIsoStr;

    var totalAbsent = getAbsentVisitCount(os);
    if (totalAbsent >= 3) {
      os.prontaSerasa = true;
      os.status = "concluida";
      os.conclusao = "serasa_3_visitas";
      os.conclusaoLabel = "Pronta p/ Cancelamento / Serasa (3/3 visitas)";
      os.concluidaEm = now.toISOString();
      if (cleanText) os.observacao = cleanText;
      updateHouseMemory(os, "3/3 visitas sem encontrar cliente — Pronta p/ Serasa");
    } else {
      // Ainda faltam tentativas em outros dias/horários: NÃO conclui a OS!
      os.prontaSerasa = false;
      os.status = "pendente";
      os.saidaEm = null;
      os.chegadaEm = null;
      updateHouseMemory(os, totalAbsent + "ª visita: cliente ausente (" + horaStr + ")");
    }

    notify(os, false);
    return {
      os: os,
      visitCount: totalAbsent,
      reachedThree: totalAbsent >= 3,
    };
  }

  function saveOrderGps(id, lat, lng) {
    var os = findOrder(id);
    if (!os) return null;
    os.gpsCasa = { lat: Number(lat), lng: Number(lng), salvoEm: new Date().toISOString() };
    updateHouseMemory(os, null);
    notify(os, false);
    return os;
  }

  function saveOrderPhoto(id, field, dataUrl) {
    var os = findOrder(id);
    if (!os) return null;
    os[field] = dataUrl || null;
    if (field === "fotoCasa" && dataUrl) {
      updateHouseMemory(os, null);
    }
    notify(os, false);
    return os;
  }

  function addEquipmentPhoto(id, dataUrl) {
    var os = findOrder(id);
    if (!os || !dataUrl) return null;
    if (!Array.isArray(os.fotosEquipamento)) {
      os.fotosEquipamento = os.fotoEquipamento ? [os.fotoEquipamento] : [];
    }
    os.fotosEquipamento.push(dataUrl);
    os.fotoEquipamento = os.fotosEquipamento[0] || null;
    notify(os, false);
    return os;
  }

  function saveOrderSerials(id, serialsArray) {
    var os = findOrder(id);
    if (!os) return null;
    var clean = [];
    if (Array.isArray(serialsArray)) {
      for (var i = 0; i < serialsArray.length; i++) {
        var s = String(serialsArray[i] || "").trim();
        if (s) clean.push(s);
      }
    }
    os.seriaisEquipamento = clean;
    if (!os.detalhesConclusao) os.detalhesConclusao = {};
    os.detalhesConclusao.seriais = clean;
    os.detalhesConclusao.serial1 = clean[0] || "";
    os.detalhesConclusao.serial2 = clean[1] || "";
    notify(os, false);
    return os;
  }

  function removeEquipmentPhoto(id, index) {
    var os = findOrder(id);
    if (!os) return null;
    if (!Array.isArray(os.fotosEquipamento)) {
      os.fotosEquipamento = os.fotoEquipamento ? [os.fotoEquipamento] : [];
    }
    os.fotosEquipamento.splice(index, 1);
    os.fotoEquipamento = os.fotosEquipamento[0] || null;
    notify(os, false);
    return os;
  }

  function concludeOrder(id, conclusionId, details, observacao, originRole) {
    var os = findOrder(id);
    if (!os) return null;
    var opt = null;
    var opts = window.GigaBoyData.CONCLUSION_OPTIONS;
    for (var i = 0; i < opts.length; i++) {
      if (opts[i].id === conclusionId) {
        opt = opts[i];
        break;
      }
    }

    var roleLbl = currentActorRoleLabel(originRole);
    var actorName = currentActorName();
    var textoRelato = (observacao || "").trim();
    var label = opt ? opt.label : (textoRelato || "Concluída");
    if (conclusionId === "pagar_ate" && details && details.dataPromessa) {
      label = "Cliente deseja pagar até dia " + formatDateBr(details.dataPromessa);
    } else if (conclusionId === "pagou" && roleLbl === "Administrativo") {
      label = "Pago — registrado pelo Administrativo";
    } else if (conclusionId === "mudou_se") {
      label = "Cliente mudou-se (sem mais informações)";
      details = Object.assign({}, details || {}, { mudouSe: true });
    } else if (conclusionId === "retirado" && roleLbl === "Administrativo") {
      label = "Equipamento entregue no escritório";
    } else if (conclusionId === "retirado" && textoRelato) {
      label = "Equipamento recuperado — " + textoRelato;
    }

    if (conclusionId === "pagou" || conclusionId === "retirado") {
      os.prontaSerasa = false;
    }
    if (details && Array.isArray(details.seriais)) {
      var cleanSeriais = [];
      for (var sIdx = 0; sIdx < details.seriais.length; sIdx++) {
        var sVal = String(details.seriais[sIdx] || "").trim();
        if (sVal) cleanSeriais.push(sVal);
      }
      os.seriaisEquipamento = cleanSeriais;
      details.seriais = cleanSeriais;
      details.serial1 = cleanSeriais[0] || "";
      details.serial2 = cleanSeriais[1] || "";
    }
    os.status = "concluida";
    os.atendidoPor = actorName;
    os.atendidoPerfil = roleLbl;
    os.conclusao = conclusionId || "relato_livre";
    os.conclusaoLabel = label;
    os.concluidaEm = new Date().toISOString();
    os.detalhesConclusao = details || null;
    os.observacao = textoRelato;
    updateHouseMemory(os, label + " (" + roleLbl + ")");
    notify(os, false);
    return { os: os, option: opt };
  }

  // Permite ao Administrativo reabrir uma OS concluída caso precise devolver pra rota do motoboy!
  function reopenOrder(id, motivo) {
    var os = findOrder(id);
    if (!os) return null;
    var actorName = currentActorName();
    var roleLbl = currentActorRoleLabel("Administrativo");
    var nowStr = new Date().toLocaleString("pt-BR", { day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" });
    if (!Array.isArray(os.tentativas)) os.tentativas = [];
    os.tentativas.push({
      dataHora: nowStr,
      motoboy: actorName,
      perfil: roleLbl,
      relato: "OS reaberta" + (motivo ? ": " + String(motivo).trim() : ""),
    });
    os.status = "pendente";
    os.prontaSerasa = false;
    os.ultimaVisitaIso = null;
    os.conclusao = null;
    os.conclusaoLabel = null;
    os.concluidaEm = null;
    os.detalhesConclusao = null;
    os.atendidoPor = actorName;
    os.atendidoPerfil = roleLbl;
    notify(os, false);
    return os;
  }

  function formatDateBr(isoDate) {
    if (!isoDate) return "";
    var parts = isoDate.split("-");
    if (parts.length !== 3) return isoDate;
    return parts[2] + "/" + parts[1] + "/" + parts[0];
  }

  function formatCurrency(val) {
    return (val || 0).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
  }

  function minutesSince(isoTimestamp) {
    if (!isoTimestamp) return 0;
    var diff = Date.now() - new Date(isoTimestamp).getTime();
    return Math.max(1, Math.floor(diff / 60000));
  }

  function getMetrics() {
    var orders = state.orders;
    var today = window.GigaBoyData.todayIso();
    var pendentes = 0, aCaminho = 0, noLocal = 0, concluidas = 0, retirados = 0, ausentes = 0, valorAtrasoTotal = 0;
    var serasaProntas = 0, outrasUnidadesAbertas = 0, outrasUnidadesTotal = 0, visitadasHojeAbertas = 0;
    var promessas = [];
    var activeOnTheWay = null;
    var activeAtLocation = null;

    for (var i = 0; i < orders.length; i++) {
      var os = orders[i];
      valorAtrasoTotal += os.valorAtraso || 0;
      var absentCount = getAbsentVisitCount(os);
      var readySerasa = isReadyForSerasa(os);
      if (readySerasa) serasaProntas++;
      if (os.outraUnidade) {
        outrasUnidadesTotal++;
        if (os.status !== "concluida") outrasUnidadesAbertas++;
      }
      if (absentCount > 0 && os.conclusao !== "retirado" && os.conclusao !== "pagou") {
        ausentes++;
      }
      if (os.status === "concluida") {
        concluidas++;
        if (os.conclusao === "retirado") retirados++;
        if (os.conclusao === "pagar_ate" && os.detalhesConclusao && os.detalhesConclusao.dataPromessa) {
          promessas.push({
            id: os.id,
            cliente: os.cliente,
            data: os.detalhesConclusao.dataPromessa,
            venceHoje: os.detalhesConclusao.dataPromessa === today,
            valor: os.valorAtraso,
          });
        }
      } else {
        pendentes++;
        if (isVisitedToday(os)) {
          visitadasHojeAbertas++;
        }
        if (os.status === "a_caminho") {
          aCaminho++;
          if (!activeOnTheWay) activeOnTheWay = os;
        }
        if (os.status === "no_local") {
          noLocal++;
          if (!activeAtLocation) activeAtLocation = os;
        }
      }
    }

    var pct = orders.length ? Math.round((concluidas / orders.length) * 100) : 0;
    return {
      total: orders.length,
      enviadasHoje: state.enviadasHoje,
      pendentes: pendentes,
      paraVisitarHoje: Math.max(0, pendentes - visitadasHojeAbertas),
      visitadasHojeAbertas: visitadasHojeAbertas,
      aCaminho: aCaminho,
      noLocal: noLocal,
      concluidas: concluidas,
      retirados: retirados,
      ausentes: ausentes,
      serasaProntas: serasaProntas,
      outrasUnidadesAbertas: outrasUnidadesAbertas,
      outrasUnidadesTotal: outrasUnidadesTotal,
      promessas: promessas,
      valorAtrasoTotal: valorAtrasoTotal,
      progressoPct: pct,
      activeOnTheWay: activeOnTheWay,
      activeAtLocation: activeAtLocation,
    };
  }

  return {
    subscribe: subscribe,
    syncFromCloud: syncFromCloud,
    getState: getState,
    setView: setView,
    resetDemo: resetDemo,
    setAdminFilters: setAdminFilters,
    setMotoboySearch: setMotoboySearch,
    simulateSendToRodrigo: simulateSendToRodrigo,
    importOrders: importOrders,
    addManualOrder: addManualOrder,
    removeOrder: removeOrder,
    canCurrentUserRemove: canCurrentUserRemove,
    togglePriorityUnit: togglePriorityUnit,
    updatePickupAddress: updatePickupAddress,
    markOnTheWay: markOnTheWay,
    markArrived: markArrived,
    addAttempt: addAttempt,
    registerAbsentVisit: registerAbsentVisit,
    getAbsentVisits: getAbsentVisits,
    getAbsentVisitCount: getAbsentVisitCount,
    isReadyForSerasa: isReadyForSerasa,
    isVisitedToday: isVisitedToday,
    saveOrderGps: saveOrderGps,
    saveOrderPhoto: saveOrderPhoto,
    addEquipmentPhoto: addEquipmentPhoto,
    removeEquipmentPhoto: removeEquipmentPhoto,
    saveOrderSerials: saveOrderSerials,
    getHouseMemoryForOrder: getHouseMemoryForOrder,
    concludeOrder: concludeOrder,
    reopenOrder: reopenOrder,
    formatDateBr: formatDateBr,
    formatCurrency: formatCurrency,
    minutesSince: minutesSince,
    getMetrics: getMetrics,
  };
})();
