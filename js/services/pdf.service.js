// SERVICE: Leitor de PDF do MK Solutions (quem diria que eu ia ler PDF direto no navegador sem pagar API?!)
// Agora turbinado pra pegar endereço de 2 linhas, referência da casa e o 2º endereço de retirada na descrição!
window.GigaBoyPDF = (function () {
  function parseBrMoney(raw) {
    if (!raw) return 0;
    var cleaned = String(raw)
      .replace(/[R$\s]/g, "")
      .replace(/\./g, "")
      .replace(",", ".");
    var n = parseFloat(cleaned);
    return isNaN(n) ? 0 : n;
  }

  function extractTextLinesFromPage(textContent) {
    var items = (textContent && textContent.items) || [];
    var rows = [];
    for (var i = 0; i < items.length; i++) {
      var it = items[i];
      var str = (it.str || "").trim();
      if (!str) continue;
      var y = it.transform ? it.transform[5] : 0;
      var x = it.transform ? it.transform[4] : 0;
      var placed = false;
      for (var r = 0; r < rows.length; r++) {
        if (Math.abs(rows[r].y - y) <= 3.5) {
          rows[r].items.push({ x: x, str: str });
          placed = true;
          break;
        }
      }
      if (!placed) {
        rows.push({ y: y, items: [{ x: x, str: str }] });
      }
    }
    rows.sort(function (a, b) {
      return b.y - a.y;
    });
    return rows.map(function (row) {
      row.items.sort(function (a, b) {
        return a.x - b.x;
      });
      return row.items
        .map(function (it) {
          return it.str;
        })
        .join(" ")
        .replace(/\s+/g, " ")
        .trim();
    });
  }

  // Separa rua, número, bairro, cidade-UF e referência (mesmo quando quebra em 2 linhas no PDF!)
  function parseAddressLine(rawAddr) {
    var clean = String(rawAddr || "")
      .replace(/\r?\n/g, " ")
      .replace(/\s+/g, " ")
      .trim();

    var afterSlash = "";
    var slashIdx = clean.indexOf("/");
    if (slashIdx !== -1) {
      afterSlash = clean.slice(slashIdx + 1).trim();
      clean = clean.slice(0, slashIdx).trim();
    }

    var parts = clean
      .split(",")
      .map(function (p) {
        return p.trim();
      })
      .filter(Boolean);

    var rua = parts[0] || "Endereço não informado";
    var num = parts[1] || "";
    if (num) {
      num = num.replace(/^N[º°.]?\s*/i, "").trim();
      if (num) rua = rua + ", " + num;
    }
    var bairro = parts[2] || "Sem bairro";
    var cidade = parts[3] || "Coxim";
    var uf = parts[4] || "MS";

    // No MK, o complemento/ponto de referência vem depois da UF (parts[5..]) e/ou depois da barra "/"
    var extraParts = parts.slice(5);
    if (afterSlash) extraParts.push(afterSlash);
    var referencia = extraParts.join(" — ").replace(/^[-\s,/]+|[-\s,/]+$/g, "").trim();

    return {
      rua: rua,
      bairro: bairro,
      cidade: cidade + "-" + uf,
      referencia: referencia,
    };
  }

  // Garimpa nas DESCRIÇÕES se tem um 2º endereço onde o equipamento deve ser retirado!
  function extractPickupAddressFromDesc(descText, ruaCadastro) {
    if (!descText) return "";
    var lines = String(descText)
      .split(/\r?\n/)
      .map(function (l) {
        return l.trim();
      })
      .filter(Boolean);

    // 1) Procura frases explícitas tipo "RETIRAR EM: ...", "NOVO ENDEREÇO: ...", "MUDOU PARA ..."
    var explicitMatch = descText.match(
      /(?:RETIRAR\s+(?:NO\s+ENDERE[ÇC]O|NA|NO|EM)|NOVO\s+ENDERE[ÇC]O|ENDERE[ÇC]O\s+(?:DE\s+RETIRADA|ATUAL|NOVO)|MUDOU(?:-SE)?\s+PARA)\s*:?\s*([^\n*]+)/i
    );
    if (explicitMatch && explicitMatch[1]) {
      var candExp = explicitMatch[1].replace(/[,.;\s]+$/g, "").trim();
      if (candExp.length >= 5) return candExp;
    }

    // 2) Analisa linhas da descrição removendo os textos padrões de cobrança/equipamento do MK
    var candidates = [];
    for (var i = 0; i < lines.length; i++) {
      var line = lines[i];
      // Linhas financeiras padrão do MK começam com * (*ACORDO, *CANCELAMENTO, *SUJEITO...)
      if (/^\*/.test(line)) continue;

      var stripped = line
        .replace(/RETIRADA\s*:\s*R\$\s*[\d.,]+/gi, " ")
        .replace(/RETIRADA\s*:\s*(?:ONU|ONT|ROTEADOR|EQUIPAMENTOS?|FONTE|CABO)[A-ZÀ-Ú0-9\s\/+,-]*?(?=\.|MOTIVO:|RETIRADA:|$)/gi, " ")
        .replace(/\b(?:ONU|ONT|ROTEADOR)\s+E\s+(?:ONU|ONT|ROTEADOR)\b\.?/gi, " ")
        .replace(/MOTIVO\s*:\s*[^\s,;]+/gi, " ")
        .replace(/\*?(?:ACORDO|PROPORCIONAL|CANCELAMENTO|SUJEITO\s+A\s+NEGATIVA[ÇC][ÃA]O)[^.\n]*\.?/gi, " ")
        .replace(/^[,.;:\-\s]+|[,.;:\-\s]+$/g, "")
        .replace(/\s+/g, " ")
        .trim();

      if (!stripped || stripped.length < 5) continue;

      // Verifica se sobrou cara de endereço (tem número ou palavra típica de rua/imóvel)
      var looksLikeAddress =
        /\b(?:R\.|RUA|AV\.?|AVENIDA|TRAV\.?|TRAVESSA|ALAMEDA|BR[\s-]?\d+|KITNET|KIT|CASA|APTO|APT|BLOCO|QD|QUADRA|LT|LOTE|N[º°.]?\s*\d+|BAIRRO|CENTRO|ESQUINA|FUNDOS)\b/i.test(
          stripped
        ) || (/[A-Za-zÀ-ú]{3,}/.test(stripped) && /\d+/.test(stripped));

      if (looksLikeAddress) {
        candidates.push(stripped);
      }
    }

    if (!candidates.length) return "";
    var picked = candidates.join(" - ").replace(/[,.;\s]+$/g, "").trim();

    // Evita repetir caso seja idêntico à rua de cadastro
    if (
      ruaCadastro &&
      picked.toLowerCase().replace(/[^a-z0-9]/g, "") ===
        ruaCadastro.toLowerCase().replace(/[^a-z0-9]/g, "")
    ) {
      return "";
    }
    return picked;
  }

  function parseOsBlock(blockText, index) {
    function matchOne(regex) {
      var m = blockText.match(regex);
      return m && m[1] ? m[1].trim() : "";
    }

    var cliente = matchOne(/CLIENTE:\s*([^,\n]+?)(?:,\s*CPF:|\n|$)/i);
    if (!cliente) return null;

    var numeroOs = matchOne(/N[º°]:\s*(\d+)/i) || String(285000 + index);
    var protocolo = matchOne(/PROTOCOLO:\s*([0-9.\-\/]+)/i) || "MK-" + numeroOs;
    var tipo = matchOne(/TIPO:\s*([^,\n]+?)(?:,\s*N[º°]:|\n|$)/i) || "OS MK";
    var abertura = matchOne(/DATA\/HORA\s+ABERTURA:\s*([^\n,]+?)(?:,\s*OPERADOR:|\n|$)/i);
    var operador = matchOne(/OPERADOR:\s*([^\n,]+)/i) || "MK";
    var cpf = matchOne(/CPF:\s*([0-9.\-\/]+)/i);
    var fone = matchOne(/FONE:\s*([0-9()\-\s]+)/i).replace(/\D/g, "");

    // Captura ENDEREÇO mesmo quando quebra em 2 ou 3 linhas até chegar em DADOS DA CONEXÃO
    var rawEndereco = matchOne(
      /ENDERE[ÇC]O:\s*([\s\S]+?)(?=\n\s*DADOS\s+DA\s+CONEX[ÃA]O:|\n\s*PLANO\s+DE\s+ACESSO:|$)/i
    );
    var addr = parseAddressLine(rawEndereco);

    var plano = matchOne(/PLANO DE ACESSO:\s*([^\n]+)/i) || "Fibra";
    var olt = matchOne(/PONTO DE ACESSO:\s*([^,\n]+)/i) || "-";
    var cto = matchOne(/CTO:\s*([^,\n]+)/i) || "-";
    var porta = matchOne(/PORTA:\s*([^,\n]+)/i) || "-";
    var login = matchOne(/LOGIN:\s*([^,\n]+?)(?:,|\s+MAC:|\n|$)/i) || "-";
    var mac = matchOne(/MAC:\s*([0-9A-Fa-f:]{11,17})/i) || "-";

    // Captura o bloco completo de DESCRIÇÕES até DEBITOS ou ( )MUDOU-SE ou linha 01:
    var descricaoCompleta = matchOne(
      /DESCRI[ÇC][ÕOÃA]?E?S?:\s*([\s\S]+?)(?=\s*D[ÉE]BITOS:|\s*\(\s*\)\s*MUDOU-SE|\s*EQUIP\.\s*VIS[ÍI]VEL|\n\s*01:|$)/i
    )
      .replace(/\r?\n/g, "\n")
      .trim();

    // Extrai qual equipamento o MK pediu pra retirar (ex: "ONU E ROTEADOR")
    var equipFromDesc = matchOne(
      /RETIRADA:\s*(?!R\$)([^.\n]+?)(?=\s+MOTIVO:|\.|RETIRADA:|\n|$)/i
    );
    var equipLabel = equipFromDesc || "ONU / Roteador";

    // Detecta se tem um 2º endereço (endereço de retirada) dentro das DESCRIÇÕES
    var enderecoRetirada = extractPickupAddressFromDesc(descricaoCompleta, addr.rua);

    var proporcional = parseBrMoney(matchOne(/PROPORCIONAL[^R$]*R\$\s*([\d.,]+)/i));
    var multa = parseBrMoney(matchOne(/MULTA[^R$]*R\$\s*([\d.,]+)/i));
    var valorEquip = parseBrMoney(
      matchOne(/(?:EQUIPAMENTOS?\s*\+|VALOR\s+EQUIP\.?)\s*R\$\s*([\d.,]+)/i)
    );
    var serasa = /SERASA/i.test(blockText);

    var debitosRaw = matchOne(/DEBITOS:\s*([^\n]+)/i);
    var faturas = debitosRaw
      ? debitosRaw
          .split(";")
          .map(function (s) {
            return s.trim();
          })
          .filter(Boolean)
      : [];

    var valorAtraso = 0;
    for (var i = 0; i < faturas.length; i++) {
      var vm = faturas[i].match(/R\$\s*([\d.,]+)/i);
      if (vm && vm[1]) valorAtraso += parseBrMoney(vm[1]);
    }
    if (!valorAtraso) {
      var retMoney = matchOne(/RETIRADA\s*:\s*R\$\s*([\d.,]+)/i);
      if (retMoney) valorAtraso = parseBrMoney(retMoney);
      else if (proporcional) valorAtraso = proporcional;
    }

    return {
      id: "OS-MK-" + numeroOs,
      numeroOs: numeroOs,
      protocolo: protocolo,
      aberturaEm: abertura || new Date().toLocaleDateString("pt-BR"),
      operador: operador,
      cliente: cliente,
      cpf: cpf,
      telefone: fone,
      rua: addr.rua,
      rawEnderecoMk: rawEndereco ? rawEndereco.replace(/\r?\n/g, " ").replace(/\s+/g, " ").trim() : "",
      referencia: addr.referencia || "",
      enderecoRetirada: enderecoRetirada || "",
      descricaoCompleta: descricaoCompleta || "",
      bairro: addr.bairro,
      cidade: addr.cidade,
      plano: plano,
      valorAtraso: valorAtraso,
      diasAtraso: 0,
      tipo: tipo,
      conexao: {
        olt: olt,
        tipo: "F",
        cto: cto,
        porta: porta,
        login: login,
        mac: mac,
      },
      financeiro: {
        faturas: faturas,
        proporcional: proporcional,
        multa: multa,
        valorEquipamento: valorEquip,
        serasa: serasa,
      },
      equipamentosEsperados: [{ tipo: "Retirada", marca: equipLabel, modelo: "" }],
      equipamentoEsperado: { marca: equipLabel, modelo: "" },
      tentativas: [],
      status: "pendente",
      saidaEm: null,
      chegadaEm: null,
      conclusao: null,
      conclusaoLabel: null,
      concluidaEm: null,
      detalhesConclusao: null,
      observacao: "",
    };
  }

  function parsePdfFile(file, callback) {
    if (!window.pdfjsLib) {
      callback({ ok: false, error: "Biblioteca de leitura de PDF não carregada." });
      return;
    }

    var isFileProto = window.location && window.location.protocol === "file:";
    if (!isFileProto && window.pdfjsLib.GlobalWorkerOptions) {
      window.pdfjsLib.GlobalWorkerOptions.workerSrc = "js/vendor/pdf.worker.min.js";
    }

    var reader = new FileReader();
    reader.onload = function (ev) {
      var data = new Uint8Array(ev.target.result);
      var loadingTask = window.pdfjsLib.getDocument({
        data: data,
        disableWorker: isFileProto,
      });

      loadingTask.promise
        .then(function (pdf) {
          var pagePromises = [];
          for (var p = 1; p <= pdf.numPages; p++) {
            (function (pageNum) {
              pagePromises.push(
                pdf.getPage(pageNum).then(function (page) {
                  return page.getTextContent().then(function (tc) {
                    return extractTextLinesFromPage(tc).join("\n");
                  });
                })
              );
            })(p);
          }
          return Promise.all(pagePromises);
        })
        .then(function (pagesText) {
          // Junta páginas caso uma OS quebre no meio, depois fatia SOMENTE no cabeçalho da OS ("TIPO: ..., Nº: ...")
          // (Cuidado: dentro de PONTO DE ACESSO também existe "TIPO: F", então exigimos início de linha + Nº:!)
          var fullDocText = pagesText.join("\n");
          var chunks = fullDocText.split(/(?=(?:^|\n)\s*TIPO:[^\n]*N[º°]:)/i);
          var allBlocks = [];
          for (var c = 0; c < chunks.length; c++) {
            if (/CLIENTE:/i.test(chunks[c])) {
              allBlocks.push(chunks[c]);
            }
          }

          var orders = [];
          for (var b = 0; b < allBlocks.length; b++) {
            var os = parseOsBlock(allBlocks[b], b);
            if (os) orders.push(os);
          }

          if (!orders.length) {
            callback({
              ok: false,
              error: "Nenhuma OS reconhecida neste PDF. Verifique se é o PDF impresso do MK.",
            });
            return;
          }
          callback({ ok: true, orders: orders });
        })
        .catch(function (err) {
          callback({
            ok: false,
            error: "Erro ao ler PDF: " + (err && err.message ? err.message : "arquivo inválido"),
          });
        });
    };
    reader.readAsArrayBuffer(file);
  }

  return {
    parsePdfFile: parsePdfFile,
    parseOsBlock: parseOsBlock,
    extractPickupAddressFromDesc: extractPickupAddressFromDesc,
  };
})();
