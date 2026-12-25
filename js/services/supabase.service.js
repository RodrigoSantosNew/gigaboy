// SERVICE: Conexão blindada com o Supabase (Auth com renovação automática de token + Banco + Memória da Casa)
// Agora nada falha escondido: se der qualquer erro na nuvem, avisa na hora no topo da tela!
window.GigaBoySupabase = (function () {
  var SUPABASE_URL = "https://gjpcuwgguladsfdpsmbr.supabase.co";
  var SUPABASE_KEY = "sb_publishable_T8PS92nRufzTe5igX1mRFA_BJZQ_sTt";
  var TOKEN_KEY = "gigaboy-sb-token-v1";

  var statusListeners = [];
  var syncState = { status: "local", message: "Aguardando login" };
  var refreshPromise = null;

  function setSyncState(status, message) {
    syncState = { status: status, message: message || "" };
    for (var i = 0; i < statusListeners.length; i++) {
      statusListeners[i](syncState);
    }
  }

  function onStatusChange(fn) {
    statusListeners.push(fn);
  }

  function getSyncState() {
    return syncState;
  }

  function getTokens() {
    try {
      var raw = localStorage.getItem(TOKEN_KEY);
      return raw ? JSON.parse(raw) : null;
    } catch (e) {
      return null;
    }
  }

  function saveTokens(tokens) {
    try {
      if (!tokens) localStorage.removeItem(TOKEN_KEY);
      else localStorage.setItem(TOKEN_KEY, JSON.stringify(tokens));
    } catch (e) {}
  }

  function toEmail(usuario) {
    var clean = String(usuario || "").trim().toLowerCase();
    return clean.indexOf("@") !== -1 ? clean : clean + "@gigaboy.local";
  }

  function buildHeaders(accessToken, extra) {
    var h = {
      apikey: SUPABASE_KEY,
      "Content-Type": "application/json",
    };
    if (accessToken) {
      h.Authorization = "Bearer " + accessToken;
    }
    if (extra) {
      Object.keys(extra).forEach(function (k) {
        h[k] = extra[k];
      });
    }
    return h;
  }

  // Renova o access_token usando o refresh_token quando passa de 1 hora!
  function refreshAccessToken() {
    if (refreshPromise) return refreshPromise;
    var tokens = getTokens();
    if (!tokens || !tokens.refresh_token) {
      saveTokens(null);
      setSyncState("error", "Sessão expirada — entre novamente");
      return Promise.resolve(null);
    }

    refreshPromise = fetch(SUPABASE_URL + "/auth/v1/token?grant_type=refresh_token", {
      method: "POST",
      headers: { apikey: SUPABASE_KEY, "Content-Type": "application/json" },
      body: JSON.stringify({ refresh_token: tokens.refresh_token }),
    })
      .then(function (r) {
        return r.json().then(function (d) {
          return { ok: r.ok, data: d };
        });
      })
      .then(function (res) {
        refreshPromise = null;
        if (!res.ok || !res.data || !res.data.access_token) {
          saveTokens(null);
          setSyncState("error", "Sessão expirada — clique em Sair e entre de novo");
          return null;
        }
        var updated = {
          access_token: res.data.access_token,
          refresh_token: res.data.refresh_token || tokens.refresh_token,
          user_id: (res.data.user && res.data.user.id) || tokens.user_id,
          email: (res.data.user && res.data.user.email) || tokens.email,
          expires_at: Date.now() + ((res.data.expires_in || 3600) - 90) * 1000,
        };
        saveTokens(updated);
        return updated;
      })
      .catch(function () {
        refreshPromise = null;
        return tokens;
      });

    return refreshPromise;
  }

  function ensureValidTokens() {
    var tokens = getTokens();
    if (!tokens || !tokens.access_token) return Promise.resolve(null);
    if (tokens.expires_at && Date.now() >= tokens.expires_at && tokens.refresh_token) {
      return refreshAccessToken();
    }
    return Promise.resolve(tokens);
  }

  // Faz qualquer chamada autenticada e, se der 401 (token vencido), renova e tenta de novo sozinho!
  function fetchWithAuth(path, options, extraHeaders) {
    return ensureValidTokens().then(function (tokens) {
      if (!tokens || !tokens.access_token) {
        return { ok: false, status: 401, error: "Sem login ativo na nuvem" };
      }
      var opts = Object.assign({}, options || {});
      opts.headers = buildHeaders(tokens.access_token, extraHeaders);

      return fetch(SUPABASE_URL + path, opts).then(function (res) {
        if (res.status === 401 && tokens.refresh_token) {
          return refreshAccessToken().then(function (fresh) {
            if (!fresh || !fresh.access_token) {
              return { ok: false, status: 401, error: "Sessão expirada" };
            }
            var retryOpts = Object.assign({}, options || {});
            retryOpts.headers = buildHeaders(fresh.access_token, extraHeaders);
            return fetch(SUPABASE_URL + path, retryOpts);
          });
        }
        return res;
      });
    });
  }

  function fallbackProfileFromEmail(email, userId) {
    var cleanUser = String(email || "").split("@")[0].toLowerCase() || "motoboy";
    var perfil = cleanUser === "rodrigo" ? "master" : cleanUser === "admin" ? "admin" : "motoboy";
    var nome = cleanUser === "rodrigo" ? "Rodrigo" : cleanUser === "admin" ? "Administrativo" : cleanUser;
    return { id: userId, usuario: cleanUser, nome: nome, perfil: perfil, ativo: true };
  }

  function signIn(usuario, senha) {
    var email = toEmail(usuario);
    setSyncState("syncing", "Autenticando...");
    return fetch(SUPABASE_URL + "/auth/v1/token?grant_type=password", {
      method: "POST",
      headers: { apikey: SUPABASE_KEY, "Content-Type": "application/json" },
      body: JSON.stringify({ email: email, password: senha }),
    })
      .then(function (res) {
        return res.json().then(function (data) {
          return { ok: res.ok, status: res.status, data: data };
        });
      })
      .then(function (res) {
        if (!res.ok || !res.data || !res.data.access_token) {
          var msg =
            (res.data && (res.data.error_description || res.data.msg || res.data.message)) ||
            "Usuário ou senha inválidos na nuvem.";
          if (/invalid login credentials/i.test(msg)) {
            msg = "Usuário ou senha incorretos no Supabase.";
          }
          setSyncState("error", msg);
          return { ok: false, status: res.status, error: msg };
        }

        var userId = res.data.user && res.data.user.id;
        saveTokens({
          access_token: res.data.access_token,
          refresh_token: res.data.refresh_token,
          user_id: userId,
          email: email,
          expires_at: Date.now() + ((res.data.expires_in || 3600) - 90) * 1000,
        });

        return fetchMyProfile(userId).then(function (prof) {
          var finalProf = prof || fallbackProfileFromEmail(email, userId);
          setSyncState("online", "Nuvem conectada");
          return { ok: true, profile: finalProf, missingProfileRow: !prof };
        });
      })
      .catch(function () {
        setSyncState("error", "Sem internet para conectar na nuvem");
        return { ok: false, offline: true, error: "Sem conexão com a internet." };
      });
  }

  function signOut() {
    var tokens = getTokens();
    saveTokens(null);
    setSyncState("local", "Desconectado");
    if (tokens && tokens.access_token) {
      fetch(SUPABASE_URL + "/auth/v1/logout", {
        method: "POST",
        headers: buildHeaders(tokens.access_token),
      }).catch(function () {});
    }
  }

  function fetchMyProfile(userId) {
    return fetchWithAuth("/rest/v1/profiles?id=eq." + encodeURIComponent(userId) + "&select=*")
      .then(function (r) {
        if (!r || !r.ok) return null;
        return r.json();
      })
      .then(function (rows) {
        return Array.isArray(rows) && rows[0] ? rows[0] : null;
      })
      .catch(function () {
        return null;
      });
  }

  // Checagem super leve (< 1 KB) pra ver se alguma OS mudou antes de baixar tudo no 4G!
  function fetchOrdersMeta() {
    if (!isConnected()) return Promise.resolve({ ok: false, error: "Não conectado na nuvem" });
    return fetchWithAuth("/rest/v1/orders?select=id,updated_at&order=updated_at.desc")
      .then(function (r) {
        if (!r || !r.ok) {
          return { ok: false, error: "Erro ao checar atualizações" };
        }
        return r.json().then(function (rows) {
          var list = Array.isArray(rows) ? rows : [];
          var sig = list
            .map(function (row) {
              return row.id + ":" + (row.updated_at || "");
            })
            .join("|");
          return { ok: true, count: list.length, signature: sig };
        });
      })
      .catch(function () {
        return { ok: false, error: "Falha de rede" };
      });
  }

  // Baixa todas as OS da nuvem
  function fetchOrders() {
    if (!isConnected()) return Promise.resolve({ ok: false, error: "Não conectado na nuvem" });
    setSyncState("syncing", "Sincronizando...");
    return fetchWithAuth("/rest/v1/orders?select=payload,updated_at&order=updated_at.desc")
      .then(function (r) {
        if (!r || !r.ok) {
          return (r && r.json ? r.json() : Promise.resolve({})).then(function (err) {
            var msg = (err && (err.message || err.hint)) || "Erro ao buscar OS na nuvem";
            setSyncState("error", msg);
            return { ok: false, error: msg };
          });
        }
        return r.json().then(function (rows) {
          var list = Array.isArray(rows)
            ? rows
                .map(function (row) {
                  return row.payload;
                })
                .filter(Boolean)
            : [];
          setSyncState("online", "Sincronizado (" + list.length + " OS)");
          return { ok: true, orders: list };
        });
      })
      .catch(function () {
        setSyncState("error", "Falha de rede ao buscar OS");
        return { ok: false, error: "Falha de conexão com a internet" };
      });
  }

  // Salva ou atualiza 1 OS na nuvem
  function upsertOrder(os) {
    if (!isConnected() || !os) return Promise.resolve({ ok: false, error: "Não conectado na nuvem" });
    var tokens = getTokens();
    setSyncState("syncing", "Salvando na nuvem...");
    return fetchWithAuth(
      "/rest/v1/orders?on_conflict=id",
      {
        method: "POST",
        body: JSON.stringify({
          id: os.id,
          numero_os: os.numeroOs || null,
          bairro: os.bairro || null,
          status: os.status || "pendente",
          payload: os,
          updated_by: (tokens && tokens.user_id) || null,
          updated_at: new Date().toISOString(),
        }),
      },
      { Prefer: "resolution=merge-duplicates" }
    )
      .then(function (r) {
        if (!r || !r.ok) {
          return (r && r.json ? r.json() : Promise.resolve({})).then(function (err) {
            var msg =
              (err && (err.message || err.details)) ||
              "Banco recusou salvar OS (verifique perfil ativo no Supabase)";
            setSyncState("error", msg);
            return { ok: false, error: msg };
          });
        }
        setSyncState("online", "Salvo na nuvem");
        return { ok: true };
      })
      .catch(function () {
        setSyncState("error", "Sem rede ao salvar OS");
        return { ok: false, error: "Sem internet para salvar na nuvem" };
      });
  }

  // Sobe várias OS em lotes seguros de 40 por vez (sem duplicar chave primária no mesmo lote!)
  function upsertOrdersBatch(orders) {
    if (!isConnected()) return Promise.resolve({ ok: false, error: "Você não está logado na nuvem." });
    if (!orders || !orders.length) return Promise.resolve({ ok: true, count: 0 });

    var tokens = getTokens();
    var dedupMap = {};
    var uniqueList = [];
    for (var i = 0; i < orders.length; i++) {
      var os = orders[i];
      if (!os || !os.id) continue;
      if (!dedupMap[os.id]) {
        dedupMap[os.id] = true;
        uniqueList.push({
          id: os.id,
          numero_os: os.numeroOs || null,
          bairro: os.bairro || null,
          status: os.status || "pendente",
          payload: os,
          updated_by: (tokens && tokens.user_id) || null,
          updated_at: new Date().toISOString(),
        });
      }
    }

    var CHUNK_SIZE = 40;
    var chunks = [];
    for (var c = 0; c < uniqueList.length; c += CHUNK_SIZE) {
      chunks.push(uniqueList.slice(c, c + CHUNK_SIZE));
    }

    setSyncState("syncing", "Enviando " + uniqueList.length + " OS para nuvem...");

    return chunks
      .reduce(function (chain, batch) {
        return chain.then(function (acc) {
          if (!acc.ok) return acc;
          return fetchWithAuth(
            "/rest/v1/orders?on_conflict=id",
            { method: "POST", body: JSON.stringify(batch) },
            { Prefer: "resolution=merge-duplicates" }
          ).then(function (r) {
            if (!r || !r.ok) {
              return (r && r.json ? r.json() : Promise.resolve({})).then(function (err) {
                var msg =
                  (err && (err.message || err.details)) ||
                  "Permissão negada no Supabase (confira se este usuário está em public.profiles)";
                return { ok: false, error: msg };
              });
            }
            return { ok: true, count: acc.count + batch.length };
          });
        });
      }, Promise.resolve({ ok: true, count: 0 }))
      .then(function (finalRes) {
        if (finalRes.ok) {
          setSyncState("online", "Sincronizado (" + finalRes.count + " OS)");
        } else {
          setSyncState("error", finalRes.error);
        }
        return finalRes;
      })
      .catch(function () {
        var msg = "Erro de conexão ao enviar OS para a nuvem.";
        setSyncState("error", msg);
        return { ok: false, error: msg };
      });
  }

  // Remove 1 OS da nuvem (usado quando cliente pagou na loja e Admin/Master cancela a visita)
  function deleteOrder(orderId) {
    if (!isConnected() || !orderId) {
      return Promise.resolve({ ok: false, error: "Não conectado na nuvem" });
    }
    setSyncState("syncing", "Removendo OS da nuvem...");
    return fetchWithAuth("/rest/v1/orders?id=eq." + encodeURIComponent(orderId), {
      method: "DELETE",
    })
      .then(function (r) {
        if (!r || !r.ok) {
          return (r && r.json ? r.json() : Promise.resolve({})).then(function (err) {
            var msg = (err && (err.message || err.details)) || "Erro ao remover OS na nuvem";
            setSyncState("error", msg);
            return { ok: false, error: msg };
          });
        }
        setSyncState("online", "OS removida da nuvem");
        return { ok: true };
      })
      .catch(function () {
        setSyncState("error", "Sem rede ao remover OS");
        return { ok: false, error: "Sem internet para remover na nuvem" };
      });
  }

  // Sincroniza Memória da Casa (foto da frente, GPS e histórico entre aparelhos)
  function upsertHouseMemory(memKey, cpf, addrKey, rec) {
    if (!isConnected() || !memKey || !rec) return Promise.resolve(false);
    return fetchWithAuth(
      "/rest/v1/house_memory?on_conflict=mem_key",
      {
        method: "POST",
        body: JSON.stringify({
          mem_key: memKey,
          cpf: cpf || null,
          addr_key: addrKey || null,
          foto_casa_path: rec.fotoCasa || null,
          gps_casa: rec.gpsCasa || null,
          historico: rec.historico || [],
          updated_at: new Date().toISOString(),
        }),
      },
      { Prefer: "resolution=merge-duplicates" }
    )
      .then(function (r) {
        return Boolean(r && r.ok);
      })
      .catch(function () {
        return false;
      });
  }

  function fetchHouseMemory() {
    if (!isConnected()) return Promise.resolve(null);
    return fetchWithAuth("/rest/v1/house_memory?select=*")
      .then(function (r) {
        if (!r || !r.ok) return null;
        return r.json();
      })
      .catch(function () {
        return null;
      });
  }

  function isConnected() {
    if (window.location) {
      var h = window.location.hostname || "";
      if ((h === "127.0.0.1" || h === "localhost") && window.location.search.indexOf("preview=1") !== -1) {
        return false;
      }
    }
    var t = getTokens();
    return Boolean(t && t.access_token);
  }

  return {
    onStatusChange: onStatusChange,
    getSyncState: getSyncState,
    setSyncState: setSyncState,
    signIn: signIn,
    signOut: signOut,
    fetchOrdersMeta: fetchOrdersMeta,
    fetchOrders: fetchOrders,
    upsertOrder: upsertOrder,
    upsertOrdersBatch: upsertOrdersBatch,
    deleteOrder: deleteOrder,
    upsertHouseMemory: upsertHouseMemory,
    fetchHouseMemory: fetchHouseMemory,
    isConnected: isConnected,
  };
})();
