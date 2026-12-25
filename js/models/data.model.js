// MODEL: Dados iniciais e configurações fixas (meu primeiro MVC, segura na mão de Deus!)
window.GigaBoyData = (function () {
  // Pega a data de hoje no formato YYYY-MM-DD (aprendi que JavaScript conta mês do 0, quase caí nessa!)
  function todayIso() {
    var d = new Date();
    var y = d.getFullYear();
    var m = String(d.getMonth() + 1).padStart(2, "0");
    var day = String(d.getDate()).padStart(2, "0");
    return y + "-" + m + "-" + day;
  }

  // Lista das conclusões possíveis (guardei aqui pra não ficar repetindo código igual louco)
  var CONCLUSION_OPTIONS = [
    { id: "retirado", label: "Realizada — equipamento retirado", colorClass: "c-green", requiresEquipment: true, isSuccess: true },
    { id: "ausente", label: "Cliente não se encontra no imóvel", colorClass: "c-amber", isAbsentOrRefused: true },
    { id: "serasa_3_visitas", label: "3 visitas ausente — Pronta p/ Cancelamento / Serasa", colorClass: "c-red", isAbsentOrRefused: true },
    { id: "mudou_se", label: "Cliente mudou-se (sem mais informações)", colorClass: "c-orange" },
    { id: "pagar_ate", label: "Cliente deseja pagar até dia ___", colorClass: "c-blue", requiresDate: true, isPromise: true },
    { id: "vai_entregar", label: "Cliente em casa — vai entregar", colorClass: "c-teal", requiresDateTime: true },
    { id: "recusou", label: "Recusou entregar", colorClass: "c-red", isAbsentOrRefused: true },
    { id: "endereco_nao_localizado", label: "Endereço não localizado", colorClass: "c-orange" },
    { id: "equipamento_nao_encontrado", label: "Equipamento não encontrado", colorClass: "c-orange" },
    { id: "pagou", label: "Pago / regularizado", colorClass: "c-green", isSuccess: true },
    { id: "reagendar", label: "Reagendar", colorClass: "c-purple", requiresDate: true },
    { id: "outro", label: "Outro", colorClass: "c-slate", requiresText: true },
  ];

  var ACCESSORIES_LIST = ["Suporte", "Conect APC", "Conect UPC", "Patch cord", "Cx Term"];

  // Agora começa limpo (0 OS fictícias), pronto para importar o PDF/CSV real ou cadastrar manual!
  function createInitialOrders() {
    return [];
  }

  var isLocalPreview =
    typeof window !== "undefined" &&
    window.location &&
    (window.location.hostname === "127.0.0.1" || window.location.hostname === "localhost") &&
    window.location.search.indexOf("preview=1") !== -1;

  return {
    STORAGE_KEY: isLocalPreview ? "gigaboy-preview-v1" : "gigaboy-prod-v1",
    CONCLUSION_OPTIONS: CONCLUSION_OPTIONS,
    ACCESSORIES_LIST: ACCESSORIES_LIST,
    createInitialOrders: createInitialOrders,
    todayIso: todayIso,
  };
})();
