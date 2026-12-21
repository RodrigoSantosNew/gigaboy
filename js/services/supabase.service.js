// SERVICE: Conexão leve com o Supabase (Auth + Banco PostgreSQL + Storage privado de fotos)
// Feito com fetch puro pra não pesar nada no celular do motoboy!
window.GigaBoySupabase = (function () {
  var SUPABASE_URL = "https://qjpcuwqquladsfdpsmbr.supabase.co";
  var SUPABASE_KEY = "sb_publishable_T8PS92nRufzTe5igX1mRFA_BJZQ_sTt";
  var TOKEN_KEY = "gigaboy-sb-token-v1";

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

  function headers(extra) {
    var tokens = getTokens();
    var h = {
      apikey: SUPABASE_KEY,
      "Content-Type": "application/json",
    };
    if (tokens && tokens.access_token) {
      h.Authorization = "Bearer " + tokens.access_token;
    }
    if (extra) {
      Object.keys(extra).forEach(function (k) {
        h[k] = extra[k];
      });
    }
    return h;
  }

  // Login real no Supabase Auth
  function signIn(usuario, senha) {
    return fetch(SUPABASE_URL + "/auth/v1/token?grant_type=password", {
      method: "POST",
      headers: { apikey: SUPABASE_KEY, "Content-Type": "application/json" },
      body: JSON.stringify({ email: toEmail(usuario), password: senha }),
    })
      .then(function (res) {
        return res.json().then(function (data) {
          return { ok: res.ok, data: data };
        });
      })
      .then(function (res) {
        if (!res.ok || !res.data.access_token) {
          return { ok: false, error: (res.data && (res.data.error_description || res.data.msg)) || "Falha no login nuvem" };
        }
        saveTokens({
          access_token: res.data.access_token,
          refresh_token: res.data.refresh_token,
          user_id: res.data.user && res.data.user.id,
        });
        return fetchMyProfile(res.data.user.id).then(function (prof) {
          return { ok: true, profile: prof };
        });
      })
      .catch(function () {
        return { ok: false, offline: true };
      });
  }

  function signOut() {
    var tokens = getTokens();
    saveTokens(null);
    if (tokens && tokens.access_token) {
      fetch(SUPABASE_URL + "/auth/v1/logout", {
        method: "POST",
        headers: headers(),
      }).catch(function () {});
    }
  }

  function fetchMyProfile(userId) {
    return fetch(SUPABASE_URL + "/rest/v1/profiles?id=eq." + encodeURIComponent(userId) + "&select=*", {
      headers: headers(),
    })
      .then(function (r) {
        return r.json();
      })
      .then(function (rows) {
        return Array.isArray(rows) && rows[0] ? rows[0] : null;
      })
      .catch(function () {
        return null;
      });
  }

  // Baixa todas as OS da nuvem (protegido por RLS!)
  function fetchOrders() {
    var tokens = getTokens();
    if (!tokens || !tokens.access_token) return Promise.resolve(null);
    return fetch(SUPABASE_URL + "/rest/v1/orders?select=payload&order=updated_at.desc", {
      headers: headers(),
    })
      .then(function (r) {
        if (!r.ok) return null;
        return r.json();
      })
      .then(function (rows) {
        if (!Array.isArray(rows)) return null;
        return rows.map(function (row) {
          return row.payload;
        });
      })
      .catch(function () {
        return null;
      });
  }

  // Salva ou atualiza 1 OS na nuvem
  function upsertOrder(os) {
    var tokens = getTokens();
    if (!tokens || !tokens.access_token || !os) return Promise.resolve(false);
    return fetch(SUPABASE_URL + "/rest/v1/orders", {
      method: "POST",
      headers: headers({ Prefer: "resolution=merge-duplicates" }),
      body: JSON.stringify({
        id: os.id,
        numero_os: os.numeroOs || null,
        bairro: os.bairro || null,
        status: os.status || "pendente",
        payload: os,
        updated_by: tokens.user_id || null,
        updated_at: new Date().toISOString(),
      }),
    })
      .then(function (r) {
        return r.ok;
      })
      .catch(function () {
        return false;
      });
  }

  // Sobe várias OS de uma vez (ex: quando importar PDF do MK!)
  function upsertOrdersBatch(orders) {
    var tokens = getTokens();
    if (!tokens || !tokens.access_token || !orders || !orders.length) return Promise.resolve(false);
    var rows = orders.map(function (os) {
      return {
        id: os.id,
        numero_os: os.numeroOs || null,
        bairro: os.bairro || null,
        status: os.status || "pendente",
        payload: os,
        updated_by: tokens.user_id || null,
        updated_at: new Date().toISOString(),
      };
    });
    return fetch(SUPABASE_URL + "/rest/v1/orders", {
      method: "POST",
      headers: headers({ Prefer: "resolution=merge-duplicates" }),
      body: JSON.stringify(rows),
    })
      .then(function (r) {
        return r.ok;
      })
      .catch(function () {
        return false;
      });
  }

  // Sobe foto comprimida para o bucket privado gigaboy-photos
  function uploadPhoto(pathName, dataUrl) {
    var tokens = getTokens();
    if (!tokens || !tokens.access_token || !dataUrl) return Promise.resolve(null);
    return fetch(dataUrl)
      .then(function (r) {
        return r.blob();
      })
      .then(function (blob) {
        return fetch(SUPABASE_URL + "/storage/v1/object/gigaboy-photos/" + pathName, {
          method: "POST",
          headers: {
            apikey: SUPABASE_KEY,
            Authorization: "Bearer " + tokens.access_token,
            "Content-Type": "image/jpeg",
            "x-upsert": "true",
          },
          body: blob,
        });
      })
      .then(function (r) {
        return r.ok ? pathName : null;
      })
      .catch(function () {
        return null;
      });
  }

  function isConnected() {
    var t = getTokens();
    return Boolean(t && t.access_token);
  }

  return {
    signIn: signIn,
    signOut: signOut,
    fetchOrders: fetchOrders,
    upsertOrder: upsertOrder,
    upsertOrdersBatch: upsertOrdersBatch,
    uploadPhoto: uploadPhoto,
    isConnected: isConnected,
  };
})();
