// SERVICE: Leitor e exportador de CSV (se o MK não quiser dar CSV, pelo menos o código já tá pronto!)
// Dica que aprendi: Excel no Brasil adora ponto-e-vírgula (;) e acento ISO-8859-1, então tratei os dois!
window.GigaBoyCSV = (function () {
  var MAPPING_KEY = "gigaboy-mk-csv-mapping-v1";

  var FIELD_ALIASES = {
    numeroOs: ["os", "n os", "numero os", "num os", "nº", "numero", "cod os", "codigo"],
    protocolo: ["protocolo", "prot"],
    cliente: ["cliente", "assinante", "nome", "razao social", "nome cliente"],
    cpf: ["cpf", "cnpj", "cpf/cnpj", "documento"],
    telefone: ["telefone", "fone", "celular", "whatsapp", "contato"],
    rua: ["endereco", "endereço", "logradouro", "rua", "av", "avenida"],
    numeroCasa: ["num", "numero casa", "nro"],
    bairro: ["bairro", "setor"],
    cidade: ["cidade", "municipio", "município"],
    plano: ["plano", "plano de acesso", "servico", "serviço"],
    tipo: ["tipo", "tipo os", "assunto", "motivo"],
    descricao: ["descricao", "descrição", "descricoes", "descrições", "relato", "detalhes"],
    referencia: ["referencia", "referência", "complemento", "ponto de referencia"],
    abertura: ["abertura", "data abertura", "data hora abertura", "data/hora abertura"],
    operador: ["operador", "atendente"],
    debitos: ["debitos", "débitos", "faturas"],
    valorAtraso: ["valor", "valor atraso", "atraso", "debito", "débito", "total"],
    diasAtraso: ["dias", "dias atraso", "atraso dias"],
    olt: ["olt"],
    cto: ["cto", "caixa"],
    porta: ["porta"],
    login: ["login", "pppoe", "usuario", "usuário"],
    mac: ["mac", "endereco mac"],
    equipamento: ["equipamento", "onu", "ont", "roteador", "modelo"],
  };

  function normalizeHeader(h) {
    return String(h || "")
      .toLowerCase()
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/[^a-z0-9]+/g, " ")
      .trim();
  }

  function detectDelimiter(text) {
    var firstLine = (text.split(/\r?\n/)[0] || "");
    var semis = (firstLine.match(/;/g) || []).length;
    var commas = (firstLine.match(/,/g) || []).length;
    return semis >= commas ? ";" : ",";
  }

  function parseCsvText(text) {
    var cleanText = String(text || "").replace(/^\uFEFF/, "");
    var delimiter = detectDelimiter(cleanText);
    var rows = [];
    var row = [];
    var cur = "";
    var inQuotes = false;

    for (var i = 0; i < cleanText.length; i++) {
      var ch = cleanText[i];
      var next = cleanText[i + 1];

      if (inQuotes) {
        if (ch === '"' && next === '"') {
          cur += '"';
          i++;
        } else if (ch === '"') {
          inQuotes = false;
        } else {
          cur += ch;
        }
      } else {
        if (ch === '"') {
          inQuotes = true;
        } else if (ch === delimiter) {
          row.push(cur.trim());
          cur = "";
        } else if (ch === "\r" && next === "\n") {
          row.push(cur.trim());
          rows.push(row);
          row = [];
          cur = "";
          i++;
        } else if (ch === "\n" || ch === "\r") {
          row.push(cur.trim());
          rows.push(row);
          row = [];
          cur = "";
        } else {
          cur += ch;
        }
      }
    }
    if (cur.length > 0 || row.length > 0) {
      row.push(cur.trim());
      rows.push(row);
    }

    rows = rows.filter(function (r) {
      return r.some(function (cell) {
        return cell !== "";
      });
    });

    if (rows.length < 2) {
      return { headers: rows[0] || [], rows: [] };
    }

    var headers = rows[0];
    var dataRows = rows.slice(1);
    return { headers: headers, rows: dataRows };
  }

  function loadSavedMapping() {
    try {
      var raw = localStorage.getItem(MAPPING_KEY);
      return raw ? JSON.parse(raw) : {};
    } catch (e) {
      return {};
    }
  }

  function saveMapping(mapping) {
    try {
      localStorage.setItem(MAPPING_KEY, JSON.stringify(mapping || {}));
    } catch (e) {}
  }

  function autoMapHeaders(headers) {
    var saved = loadSavedMapping();
    var mapping = {};
    var normalized = headers.map(normalizeHeader);

    Object.keys(FIELD_ALIASES).forEach(function (field) {
      if (saved[field] && headers.indexOf(saved[field]) !== -1) {
        mapping[field] = headers.indexOf(saved[field]);
        return;
      }
      var aliases = FIELD_ALIASES[field];
      for (var i = 0; i < normalized.length; i++) {
        if (aliases.indexOf(normalized[i]) !== -1) {
          mapping[field] = i;
          return;
        }
      }
      for (var j = 0; j < normalized.length; j++) {
        for (var a = 0; a < aliases.length; a++) {
          if (normalized[j].indexOf(aliases[a]) !== -1 && Object.values(mapping).indexOf(j) === -1) {
            mapping[field] = j;
            return;
          }
        }
      }
    });

    return mapping;
  }

  function parseCurrency(raw) {
    if (!raw) return 0;
    var cleaned = String(raw)
      .replace(/[R$\s]/g, "")
      .replace(/\./g, "")
      .replace(",", ".");
    var num = parseFloat(cleaned);
    return isNaN(num) ? 0 : num;
  }

  function buildOrdersFromCsv(headers, rows, mapping) {
    var orders = [];
    for (var i = 0; i < rows.length; i++) {
      var r = rows[i];
      function get(field) {
        var idx = mapping[field];
        return idx != null && idx >= 0 && idx < r.length ? (r[idx] || "").trim() : "";
      }

      var cliente = get("cliente") || "Cliente sem nome";
      var rua = get("rua") || "Endereço não informado";
      var numCasa = get("numeroCasa");
      if (numCasa && rua.indexOf(numCasa) === -1) {
        rua = rua + ", " + numCasa;
      }
      var bairro = get("bairro") || "Sem bairro";
      var cidade = get("cidade") || "Coxim-MS";
      var numeroOs = get("numeroOs") || String(281200 + i);
      var protocolo = get("protocolo") || "MK-" + numeroOs;
      var equipRaw = get("equipamento") || "ONU / Roteador";
      var descVal = get("descricao") || "";
      var refVal = get("referencia") || "";
      var pickupAddr =
        descVal && window.GigaBoyPDF && window.GigaBoyPDF.extractPickupAddressFromDesc
          ? window.GigaBoyPDF.extractPickupAddressFromDesc(descVal, rua)
          : "";
      var debitosRaw = get("debitos") || "";
      var faturasList = debitosRaw
        ? debitosRaw
            .split(";")
            .map(function (s) {
              return s.trim();
            })
            .filter(Boolean)
        : [];
      var valAtraso = parseCurrency(get("valorAtraso"));
      if (!valAtraso && faturasList.length) {
        for (var f = 0; f < faturasList.length; f++) {
          var mVal = faturasList[f].match(/R\$\s*([\d.,]+)/i);
          if (mVal && mVal[1]) valAtraso += parseCurrency(mVal[1]);
        }
      }

      orders.push({
        id: "OS-MK-" + numeroOs,
        numeroOs: numeroOs,
        protocolo: protocolo,
        aberturaEm: get("abertura") || new Date().toLocaleDateString("pt-BR"),
        operador: get("operador") || "MK CSV",
        cliente: cliente,
        cpf: get("cpf"),
        telefone: get("telefone").replace(/\D/g, ""),
        rua: rua,
        referencia: refVal,
        enderecoRetirada: pickupAddr,
        descricaoCompleta: descVal,
        bairro: bairro,
        cidade: cidade,
        plano: get("plano") || "Fibra",
        valorAtraso: valAtraso,
        diasAtraso: parseInt(get("diasAtraso"), 10) || 0,
        tipo: get("tipo") || "OS Importada MK",
        conexao: {
          olt: get("olt") || "-",
          tipo: "F",
          cto: get("cto") || "-",
          porta: get("porta") || "-",
          login: get("login") || "-",
          mac: get("mac") || "-",
        },
        financeiro: {
          faturas: faturasList,
          proporcional: 0,
          multa: 0,
          valorEquipamento: 0,
          serasa: /SERASA/i.test(descVal + " " + get("tipo")),
        },
        equipamentosEsperados: [{ tipo: "Equip.", marca: equipRaw, modelo: "" }],
        equipamentoEsperado: { marca: equipRaw, modelo: "" },
        tentativas: [],
        status: "pendente",
        saidaEm: null,
        chegadaEm: null,
        conclusao: null,
        conclusaoLabel: null,
        concluidaEm: null,
        detalhesConclusao: null,
        observacao: "",
      });
    }
    return orders;
  }

  function readFileAsTextSmart(file, callback) {
    var reader = new FileReader();
    reader.onload = function (e) {
      var text = e.target.result || "";
      if (text.indexOf("\uFFFD") !== -1) {
        var r2 = new FileReader();
        r2.onload = function (e2) {
          callback(e2.target.result || "");
        };
        r2.readAsText(file, "ISO-8859-1");
      } else {
        callback(text);
      }
    };
    reader.readAsText(file, "UTF-8");
  }

  function downloadSampleMkCsv() {
    var lines = [
      "OS;Protocolo;Cliente;CPF;Telefone;Endereco;Bairro;Cidade;Plano;Tipo;CTO;Login;MAC;Equipamento;Valor",
      "281501;2612.501;Ana Paula Ferreira;011.222.333-44;67999110001;Rua Floriano Peixoto, 310;Mendes Mourão;Coxim-MS;500MB FIBRA;CANCEL INAD - RETIRADA;COX34 02;ana.ferreira;CC:C2:E0:11:22:01;Huawei EG8145V5;219,80",
      "281502;2612.502;Roberto Carlos Dias;022.333.444-55;67999110002;Av. Virgínia Ferreira, 980;Flávio Garcia;Coxim-MS;300MB FIBRA;COBRANCA;COX19 08;roberto.dias;DC:E9:94:11:22:02;Raisecom HT803G;199,80",
      "281503;2612.503;Juliana Martins Costa;033.444.555-66;67999110003;Av. Márcio Lima Nantes, 1150;Senhor Divino;Coxim-MS;400MB FIBRA;RETIRADA EQUIPAMENTO;COX42 05;juliana.costa;C8:3A:35:11:22:03;Tenda AC10U;259,90",
      "281501;2612.501;Ana Paula Ferreira;011.222.333-44;67999110001;Rua Floriano Peixoto, 310;Mendes Mourão;Coxim-MS;500MB FIBRA;CANCEL INAD - RETIRADA;COX34 02;ana.ferreira;CC:C2:E0:11:22:01;Huawei EG8145V5;219,80",
    ];
    triggerDownload("exemplo-mk-gigaboy.csv", "\uFEFF" + lines.join("\r\n"));
  }

  function exportOrdersCsv(orders) {
    function csvCell(v) {
      var s = String(v == null ? "" : v).replace(/"/g, '""');
      return '"' + s + '"';
    }
    var header = [
      "OS",
      "Protocolo",
      "Cliente",
      "Telefone",
      "Endereco",
      "Bairro",
      "Status",
      "O que aconteceu / Observacao",
      "Equipamento recuperado",
      "GPS Casa",
      "Concluida em",
    ];
    var rows = orders.map(function (os) {
      var gps = os.gpsCasa ? os.gpsCasa.lat.toFixed(6) + ", " + os.gpsCasa.lng.toFixed(6) : "";
      var eqRec = os.conclusao === "retirado" ? "Sim" : "Não";
      var reportParts = [];
      if (Array.isArray(os.tentativas) && os.tentativas.length > 0) {
        for (var t = 0; t < os.tentativas.length; t++) {
          if (os.tentativas[t] && os.tentativas[t].relato) {
            reportParts.push("[" + (os.tentativas[t].dataHora || "-") + "] " + os.tentativas[t].relato);
          }
        }
      }
      if (os.observacao) {
        reportParts.push(os.observacao);
      } else if (os.conclusaoLabel) {
        reportParts.push(os.conclusaoLabel);
      }
      var reportUpper = reportParts.join("\n").toLocaleUpperCase("pt-BR");
      return [
        os.numeroOs,
        os.protocolo,
        os.cliente,
        os.telefone,
        os.rua,
        os.bairro,
        os.status,
        reportUpper,
        eqRec,
        gps,
        os.concluidaEm || "",
      ]
        .map(csvCell)
        .join(";");
    });
    triggerDownload(
      "resultado-gigaboy-" + window.GigaBoyData.todayIso() + ".csv",
      "\uFEFF" + [header.map(csvCell).join(";")].concat(rows).join("\r\n")
    );
  }

  function triggerDownload(filename, content) {
    var blob = new Blob([content], { type: "text/csv;charset=utf-8;" });
    var url = URL.createObjectURL(blob);
    var a = document.createElement("a");
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  }

  return {
    parseCsvText: parseCsvText,
    autoMapHeaders: autoMapHeaders,
    saveMapping: saveMapping,
    buildOrdersFromCsv: buildOrdersFromCsv,
    readFileAsTextSmart: readFileAsTextSmart,
    downloadSampleMkCsv: downloadSampleMkCsv,
    exportOrdersCsv: exportOrdersCsv,
  };
})();
