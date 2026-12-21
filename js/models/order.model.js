// MODEL: Estado das OS, regras de negócio e Memória da Casa (o cérebro do GigaBoy!)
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

  // Tira ponto e traço do CPF pra comparar bonitinho
  function normalizeCpf(cpf) {
    return String(cpf || "").replace(/\D/g, "");
  }

  // Tira acento e vírgula do endereço pra achar a casa mesmo se digitarem diferente
  function normalizeAddrKey(rua, bairro) {
    var base = String(rua || "") + " " + String(bairro || "");
    return base
      .toLowerCase()
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/[^a-z0-9]+/g, " ")
      .trim();
  }

  // Guarda foto da casa, GPS e histórico pra próxima vez que o motoboy voltar lá
  function updateHouseMemory(os, visitSummary) {
    if (!os) return;
    var cpfKey = normalizeCpf(os.cpf);
    var addrKey = normalizeAddrKey(os.rua, os.bairro);

    function applyToBucket(bucket, key) {
      if (!key) return;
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
    }

    applyToBucket(houseMemory.byCpf, cpfKey);
    applyToBucket(houseMemory.byAddr, addrKey);
    saveHouseMemory();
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
    } catch (e) {
      // Se lotar o localStorage de foto, não trava a tela
    }
  }

  function notify(changedOrder, isBatchImport) {
    saveState();
    if (window.GigaBoySupabase && window.GigaBoySupabase.isConnected()) {
      if (isBatchImport) {
        window.GigaBoySupabase.upsertOrdersBatch(state.orders);
      } else if (changedOrder) {
        window.GigaBoySupabase.upsertOrder(changedOrder);
      }
    }
    for (var i = 0; i < listeners.length; i++) {
      listeners[i](state);
    }
  }

  function syncFromCloud() {
    if (!window.GigaBoySupabase || !window.GigaBoySupabase.isConnected()) {
      return Promise.resolve(false);
    }
    return window.GigaBoySupabase.fetchOrders().then(function (cloudOrders) {
      if (Array.isArray(cloudOrders) && cloudOrders.length > 0) {
        state.orders = cloudOrders;
        state.enviadasHoje = cloudOrders.length;
        saveState();
        for (var i = 0; i < listeners.length; i++) {
          listeners[i](state);
        }
        return true;
      }
      return false;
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
    notify();
  }

  function resetDemo() {
    state = defaultState();
    notify();
  }

  function setAdminFilters(bairro, conclusao) {
    if (typeof bairro === "string") state.adminFilterBairro = bairro;
    if (typeof conclusao === "string") state.adminFilterConclusao = conclusao;
    notify();
  }

  function setMotoboySearch(query) {
    state.motoboySearch = query || "";
    notify();
  }

  function simulateSendToRodrigo() {
    state.enviadasHoje = state.orders.length;
    notify();
  }

  // Importa OS vindas de PDF ou CSV e já joga fora as repetidas
  function importOrders(newOrders, replaceExisting) {
    var base = replaceExisting ? [] : state.orders.slice();
    var seen = {};
    for (var i = 0; i < base.length; i++) {
      var key = String(base[i].numeroOs || base[i].protocolo || base[i].id);
      seen[key] = true;
    }

    var unique = [];
    var duplicates = 0;
    for (var j = 0; j < newOrders.length; j++) {
      var item = newOrders[j];
      var k = String(item.numeroOs || item.protocolo || item.id);
      if (seen[k]) {
        duplicates++;
      } else {
        seen[k] = true;
        unique.push(item);
      }
    }

    state.orders = base.concat(unique);
    state.enviadasHoje = state.orders.length;
    state.adminFilterBairro = "todos";
    state.adminFilterConclusao = "todas";
    notify(null, true);
    return { addedCount: unique.length, duplicatesCount: duplicates };
  }

  // Cadastro rápido: só nome, endereço e bairro — sem frescura!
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

  function markOnTheWay(id) {
    var os = findOrder(id);
    if (!os || os.status === "concluida") return null;
    os.atendidoPor = currentActorName();
    if (os.status === "pendente" || !os.saidaEm) {
      os.status = "a_caminho";
      os.saidaEm = new Date().toISOString();
      notify();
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
    notify();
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
    notify();
    return os;
  }

  function saveOrderGps(id, lat, lng) {
    var os = findOrder(id);
    if (!os) return null;
    os.gpsCasa = { lat: Number(lat), lng: Number(lng), salvoEm: new Date().toISOString() };
    updateHouseMemory(os, null);
    notify();
    return os;
  }

  function saveOrderPhoto(id, field, dataUrl) {
    var os = findOrder(id);
    if (!os) return null;
    os[field] = dataUrl || null;
    if (field === "fotoCasa" && dataUrl) {
      updateHouseMemory(os, null);
    }
    notify();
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
    notify();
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
    notify();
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

  // Soma os números pro dashboard (confesso que usei um for clássico porque funciona sempre!)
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
