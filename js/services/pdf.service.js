// SERVICE: Leitor de PDF do MK Solutions (quem diria que eu ia ler PDF direto no navegador sem pagar API?!)
// Funciona com o PDF.js da Mozilla — se der erro aqui, a culpa é do PDF torto haha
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

  function parseAddressLine(rawAddr) {
    var clean = String(rawAddr || "").trim();
    var ref = "";
    var slashIdx = clean.indexOf("/");
    if (slashIdx !== -1) {
      ref = clean.slice(slashIdx + 1).trim();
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
      num = num.replace(/^N\.?\s*/i, "").trim();
      if (num) rua = rua + ", " + num;
    }
    var bairro = parts[2] || "Sem bairro";
    var cidade = parts[3] || "Coxim";
    var uf = parts[4] || "MS";
    if (ref) {
      rua = rua + " (" + ref + ")";
    }
    return {
      rua: rua,
      bairro: bairro,
      cidade: cidade + "-" + uf,
    };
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
    var rawEndereco = matchOne(/ENDERE[ÇC]O:\s*([^\n]+)/i);
    var addr = parseAddressLine(rawEndereco);

    var plano = matchOne(/PLANO DE ACESSO:\s*([^\n]+)/i) || "Fibra";
    var olt = matchOne(/PONTO DE ACESSO:\s*([^,\n]+)/i) || "-";
    var cto = matchOne(/CTO:\s*([^,\n]+)/i) || "-";
    var porta = matchOne(/PORTA:\s*([^,\n]+)/i) || "-";
    var login = matchOne(/LOGIN:\s*([^,\n]+?)(?:,|\s+MAC:|\n|$)/i) || "-";
    var mac = matchOne(/MAC:\s*([0-9A-Fa-f:]{11,17})/i) || "-";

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
    if (!valorAtraso && proporcional) {
      valorAtraso = proporcional;
    }

    return {
      id: "OS-PDF-" + numeroOs + "-" + index,
      numeroOs: numeroOs,
      protocolo: protocolo,
      aberturaEm: abertura || new Date().toLocaleDateString("pt-BR"),
      operador: operador,
      cliente: cliente,
      cpf: cpf,
      telefone: fone,
      rua: addr.rua,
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
      equipamentosEsperados: [{ tipo: "Equip.", marca: "ONU / Roteador", modelo: "" }],
      equipamentoEsperado: { marca: "ONU / Roteador", modelo: "" },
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
          var allBlocks = [];
          for (var i = 0; i < pagesText.length; i++) {
            var pageTxt = pagesText[i];
            var chunks = pageTxt.split(/(?=TIPO:\s)/i);
            for (var c = 0; c < chunks.length; c++) {
              if (/CLIENTE:/i.test(chunks[c])) {
                allBlocks.push(chunks[c]);
              }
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
  };
})();
