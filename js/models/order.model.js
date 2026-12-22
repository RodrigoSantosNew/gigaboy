// MODEL: Estado das OS, sincronização real na nuvem e Memória da Casa (o cérebro do GigaBoy!)
window.GigaBoyState = (function () {
  var HOUSE_MEMORY_KEY = "gigaboy-house-memory-v1";
  var listeners = [];
  var state = loadState();
  var houseMemory = loadHouseMemory();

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
        return window.GigaBoySupabase.upsertOrdersBatch(state.orders);
      } else if (changedOrder) {
        return window.GigaBoySupabase.upsertOrder(changedOrder);
      }
    }
    return Promise.resolve({ ok: true, localOnly: true });
  }

  function syncFromCloud() {
    if (!window.GigaBoySupabase || !window.GigaBoySupabase.isConnected()) {
      return Promise.resolve({ ok: false, error: "Não conectado na nuvem" });
    }
    return Promise.all([
      window.GigaBoySupabase.fetchOrders(),
      window.GigaBoySupabase.fetchHouseMemory(),
    ]).then(function (results) {
      var ordersRes = results[0];
      var memRows = results[1];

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
  function importOrders(newOrders, replaceExisting) {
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
      var k = String(item.numeroOs || item.protocolo || item.id);
      if (indexByKey[k] != null) {
        duplicates++;
        // Atualiza todos os dados vindos do PDF/CSV (descrição, 2º endereço, CTO, MAC, débitos) preservando visitas/fotos do motoboy!
        var existing = base[indexByKey[k]];
        if (existing) {
          existing.rua = item.rua || existing.rua;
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
      return window.GigaBoySupabase.deleteOrder(id);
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

  function addAttempt(id, relato) {
    var os = findOrder(id);
    if (!os) return null;
    var text = String(relato || "").trim();
    if (!text) return null;
    if (!Array.isArray(os.tentativas)) os.tentativas = [];
    var nowStr = new Date().toLocaleString("pt-BR", { day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" });
    os.atendidoPor = currentActorName();
    os.tentativas.push({ dataHora: nowStr, motoboy: os.atendidoPor, relato: text });
    updateHouseMemory(os, "Tentativa: " + text);
    notify(os, false);
    return os;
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

  function concludeOrder(id, conclusionId, details, observacao) {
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

    var textoRelato = (observacao || "").trim();
    var label = opt ? opt.label : (textoRelato || "Visitado");
    if (conclusionId === "pagar_ate" && details && details.dataPromessa) {
      label = "Cliente deseja pagar até dia " + formatDateBr(details.dataPromessa);
    } else if (conclusionId === "retirado" && textoRelato) {
      label = "Equipamento recuperado — " + textoRelato;
    }

    os.status = "concluida";
    os.atendidoPor = currentActorName();
    os.conclusao = conclusionId || "relato_livre";
    os.conclusaoLabel = label;
    os.concluidaEm = new Date().toISOString();
    os.detalhesConclusao = details || null;
    os.observacao = textoRelato;
    updateHouseMemory(os, label);
    notify(os, false);
    return { os: os, option: opt };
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
    var promessas = [];
    var activeOnTheWay = null;
    var activeAtLocation = null;

    for (var i = 0; i < orders.length; i++) {
      var os = orders[i];
      valorAtrasoTotal += os.valorAtraso || 0;
      if (os.status === "concluida") {
        concluidas++;
        if (os.conclusao === "retirado") retirados++;
        if (os.conclusao === "ausente") ausentes++;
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
      aCaminho: aCaminho,
      noLocal: noLocal,
      concluidas: concluidas,
      retirados: retirados,
      ausentes: ausentes,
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
    updatePickupAddress: updatePickupAddress,
    markOnTheWay: markOnTheWay,
    markArrived: markArrived,
    addAttempt: addAttempt,
    saveOrderGps: saveOrderGps,
    saveOrderPhoto: saveOrderPhoto,
    addEquipmentPhoto: addEquipmentPhoto,
    removeEquipmentPhoto: removeEquipmentPhoto,
    getHouseMemoryForOrder: getHouseMemoryForOrder,
    concludeOrder: concludeOrder,
    formatDateBr: formatDateBr,
    formatCurrency: formatCurrency,
    minutesSince: minutesSince,
    getMetrics: getMetrics,
  };
})();
