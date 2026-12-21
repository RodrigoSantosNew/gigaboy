// MODEL: Autenticação e controle de usuários (aqui é onde eu garanto que ninguém me derrube do sistema!)
window.GigaBoyAuth = (function () {
  var USERS_KEY = "gigaboy-users-v1";
  var SESSION_KEY = "gigaboy-session-v1";

  // Usuários padrão (Master é o dono da bola, não pode ser bloqueado haha)
  var DEFAULT_USERS = [
    { usuario: "rodrigo", senha: "1234", nome: "Rodrigo", perfil: "master", ativo: true, protegido: true },
    { usuario: "admin", senha: "1234", nome: "Administrativo", perfil: "admin", ativo: true },
  ];

  // Carrega a galera do localStorage (e se tentarem apagar o Rodrigo, ele renasce das cinzas!)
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
    } catch (e) {
      // Se o navegador reclamar de espaço, vida que segue
    }
  }

  // Vê quem está logado agora (e checa se não foi desativado no meio do caminho)
  function getSession() {
    try {
      var raw = localStorage.getItem(SESSION_KEY);
      if (!raw) return null;
      var s = JSON.parse(raw);
      if (!s || !s.usuario) return null;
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

  // Hora da verdade: confere usuário e senha
  function login(usuario, senha) {
    var u = String(usuario || "").trim().toLowerCase();
    var p = String(senha || "").trim();
    var users = loadUsers();
    for (var i = 0; i < users.length; i++) {
      if (users[i].usuario.toLowerCase() === u && users[i].senha === p) {
        if (!users[i].ativo) {
          return { ok: false, error: "Usuário desativado pelo Administrativo." };
        }
        var session = { usuario: users[i].usuario, nome: users[i].nome, perfil: users[i].perfil };
        try {
          localStorage.setItem(SESSION_KEY, JSON.stringify(session));
        } catch (e) {}
        return { ok: true, session: session };
      }
    }
    return { ok: false, error: "Usuário ou senha inválidos." };
  }

  function loginAsync(usuario, senha) {
    if (window.GigaBoySupabase && window.GigaBoySupabase.signIn) {
      return window.GigaBoySupabase.signIn(usuario, senha).then(function (cloudRes) {
        if (cloudRes.ok && cloudRes.profile) {
          if (!cloudRes.profile.ativo) {
            window.GigaBoySupabase.signOut();
            return { ok: false, error: "Usuário desativado pelo Administrativo." };
          }
          var session = {
            usuario: cloudRes.profile.usuario,
            nome: cloudRes.profile.nome,
            perfil: cloudRes.profile.perfil,
          };
          try {
            localStorage.setItem(SESSION_KEY, JSON.stringify(session));
          } catch (e) {}
          return { ok: true, session: session, cloud: true };
        }
        return login(usuario, senha);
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

  // Cadastra funcionário novo sem precisar chamar programador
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

  // Desativa/reativa funcionário (menos o Master, esse é blindado!)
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

  // Troca a senha (e barra se alguém tentar mexer na senha do Master!)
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
