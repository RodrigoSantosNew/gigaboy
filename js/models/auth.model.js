// MODEL: Autenticação e controle de usuários (conectado de verdade na nuvem quando online!)
window.GigaBoyAuth = (function () {
  var USERS_KEY = "gigaboy-users-v1";
  var SESSION_KEY = "gigaboy-session-v1";

  var DEFAULT_USERS = [
    { usuario: "rodrigo", senha: "1234", nome: "Rodrigo", perfil: "master", ativo: true, protegido: true },
    { usuario: "admin", senha: "1234", nome: "Administrativo", perfil: "admin", ativo: true },
  ];

  function isFileMode() {
    if (!window.location) return false;
    if (window.location.protocol === "file:") return true;
    var host = window.location.hostname || "";
    var isLocalHost = host === "127.0.0.1" || host === "localhost";
    return Boolean(isLocalHost && window.location.search.indexOf("preview=1") !== -1);
  }

  function loadUsers() {
    try {
      var raw = localStorage.getItem(USERS_KEY);
      if (!raw) return DEFAULT_USERS.slice();
      var parsed = JSON.parse(raw);
      if (!Array.isArray(parsed) || !parsed.length) return DEFAULT_USERS.slice();

      var foundMaster = false;
      for (var i = 0; i < parsed.length; i++) {
        if (parsed[i].usuario === "rodrigo") {
          parsed[i].perfil = "master";
          parsed[i].ativo = true;
          parsed[i].protegido = true;
          foundMaster = true;
        }
      }
      if (!foundMaster) {
        parsed.unshift(DEFAULT_USERS[0]);
      }
      return parsed;
    } catch (e) {
      return DEFAULT_USERS.slice();
    }
  }

  function saveUsers(users) {
    try {
      localStorage.setItem(USERS_KEY, JSON.stringify(users));
    } catch (e) {}
  }

  // No site publicado (https), exige token real do Supabase pra ninguém ficar preso em modo local sem saber!
  function getSession() {
    try {
      var raw = localStorage.getItem(SESSION_KEY);
      if (!raw) return null;
      var s = JSON.parse(raw);
      if (!s || !s.usuario) return null;

      if (!isFileMode() && window.GigaBoySupabase && !window.GigaBoySupabase.isConnected()) {
        localStorage.removeItem(SESSION_KEY);
        return null;
      }

      if (s.cloud) {
        return { usuario: s.usuario, nome: s.nome, perfil: s.perfil, cloud: true };
      }

      var users = loadUsers();
      for (var i = 0; i < users.length; i++) {
        if (users[i].usuario === s.usuario && users[i].ativo) {
          return { usuario: users[i].usuario, nome: users[i].nome, perfil: users[i].perfil };
        }
      }
      return null;
    } catch (e) {
      return null;
    }
  }

  // Login local (usado somente se abrir o arquivo index.html offline via file://)
  function login(usuario, senha) {
    var u = String(usuario || "").trim().toLowerCase();
    var p = String(senha || "").trim();
    var users = loadUsers();
    for (var i = 0; i < users.length; i++) {
      if (users[i].usuario.toLowerCase() === u && users[i].senha === p) {
        if (!users[i].ativo) {
          return { ok: false, error: "Usuário desativado pelo Administrativo." };
        }
        var session = { usuario: users[i].usuario, nome: users[i].nome, perfil: users[i].perfil, cloud: false };
        try {
          localStorage.setItem(SESSION_KEY, JSON.stringify(session));
        } catch (e) {}
        return { ok: true, session: session, cloud: false };
      }
    }
    return { ok: false, error: "Usuário ou senha inválidos." };
  }

  // Login oficial: no site online autentica direto no Supabase (sem cair escondido no login local!)
  function loginAsync(usuario, senha) {
    if (!isFileMode() && window.GigaBoySupabase && window.GigaBoySupabase.signIn) {
      return window.GigaBoySupabase.signIn(usuario, senha).then(function (cloudRes) {
        if (cloudRes.ok && cloudRes.profile) {
          if (cloudRes.profile.ativo === false) {
            window.GigaBoySupabase.signOut();
            return { ok: false, error: "Usuário desativado pelo Administrativo." };
          }
          var session = {
            usuario: cloudRes.profile.usuario,
            nome: cloudRes.profile.nome,
            perfil: cloudRes.profile.perfil,
            cloud: true,
          };
          try {
            localStorage.setItem(SESSION_KEY, JSON.stringify(session));
          } catch (e) {}
          return {
            ok: true,
            session: session,
            cloud: true,
            missingProfileRow: Boolean(cloudRes.missingProfileRow),
          };
        }
        return {
          ok: false,
          error: cloudRes.error || "Não foi possível autenticar na nuvem.",
        };
      });
    }
    return Promise.resolve(login(usuario, senha));
  }

  function logout() {
    if (window.GigaBoySupabase && window.GigaBoySupabase.signOut) {
      window.GigaBoySupabase.signOut();
    }
    try {
      localStorage.removeItem(SESSION_KEY);
    } catch (e) {}
  }

  function listUsers() {
    return loadUsers();
  }

  function addUser(data) {
    var usuario = String(data.usuario || "").trim().toLowerCase();
    var nome = String(data.nome || "").trim();
    var senha = String(data.senha || "").trim();
    var perfil = data.perfil === "admin" ? "admin" : "motoboy";
    if (!usuario || !nome || !senha) {
      return { ok: false, error: "Preencha nome, usuário e senha." };
    }
    var users = loadUsers();
    for (var i = 0; i < users.length; i++) {
      if (users[i].usuario.toLowerCase() === usuario) {
        return { ok: false, error: "Já existe um funcionário com esse usuário." };
      }
    }
    users.push({ usuario: usuario, nome: nome, senha: senha, perfil: perfil, ativo: true });
    saveUsers(users);
    return { ok: true };
  }

  function toggleUserActive(usuario) {
    var users = loadUsers();
    for (var i = 0; i < users.length; i++) {
      if (users[i].usuario === usuario) {
        if (users[i].perfil === "master" || users[i].protegido) {
          return { ok: false, error: "O usuário Master não pode ser desativado." };
        }
        if (users[i].usuario === "admin" && users[i].ativo) {
          return { ok: false, error: "O usuário admin principal não pode ser desativado." };
        }
        users[i].ativo = !users[i].ativo;
        saveUsers(users);
        return { ok: true, ativo: users[i].ativo };
      }
    }
    return { ok: false, error: "Usuário não encontrado." };
  }

  function changePassword(usuario, novaSenha) {
    var p = String(novaSenha || "").trim();
    if (!p) return { ok: false, error: "Digite a nova senha." };
    var session = getSession();
    var users = loadUsers();
    for (var i = 0; i < users.length; i++) {
      if (users[i].usuario === usuario) {
        if ((users[i].perfil === "master" || users[i].protegido) && (!session || session.usuario !== users[i].usuario)) {
          return { ok: false, error: "Apenas o próprio Master pode alterar esta senha." };
        }
        users[i].senha = p;
        saveUsers(users);
        return { ok: true };
      }
    }
    return { ok: false, error: "Usuário não encontrado." };
  }

  return {
    getSession: getSession,
    login: login,
    loginAsync: loginAsync,
    logout: logout,
    listUsers: listUsers,
    addUser: addUser,
    toggleUserActive: toggleUserActive,
    changePassword: changePassword,
  };
})();
