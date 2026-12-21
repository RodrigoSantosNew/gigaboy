// CONTROLLER: O maestro do MVC! Liga o Model (dados/login) com as Views (telas)
document.addEventListener("DOMContentLoaded", function () {
  var btnReset = document.getElementById("btn-reset-demo");
  var btnManageUsers = document.getElementById("btn-manage-users");
  var btnLogout = document.getElementById("btn-logout");
  var userBadge = document.getElementById("header-user-badge");
  var masterSwitcher = document.getElementById("master-view-switcher");
  var btnViewMotoboy = document.getElementById("btn-view-motoboy");
  var btnViewAdmin = document.getElementById("btn-view-admin");
  var loginForm = document.getElementById("login-form");
  var modalBackdrop = document.getElementById("app-modal-backdrop");
  var animOverlay = document.getElementById("anim-overlay");

  // Decide qual tela mostrar dependendo de quem logou (Master vê tudo!)
  function renderAll(state) {
    var session = window.GigaBoyAuth.getSession();
    var loginSec = document.getElementById("view-login");
    var adminSec = document.getElementById("view-admin");
    var motoboySec = document.getElementById("view-motoboy");

    if (!session) {
      loginSec.classList.add("active");
      adminSec.classList.remove("active");
      motoboySec.classList.remove("active");
      masterSwitcher.classList.add("hidden");
      userBadge.classList.add("hidden");
      btnManageUsers.classList.add("hidden");
      btnReset.classList.add("hidden");
      btnLogout.classList.add("hidden");
      return;
    }

    var isMaster = session.perfil === "master";
    var isAdminOnly = session.perfil === "admin";
    var showAdmin = isAdminOnly || (isMaster && state.activeView === "admin");

    loginSec.classList.remove("active");
    adminSec.classList.toggle("active", showAdmin);
    motoboySec.classList.toggle("active", !showAdmin);

    masterSwitcher.classList.toggle("hidden", !isMaster);
    if (isMaster) {
      btnViewAdmin.classList.toggle("active", showAdmin);
      btnViewMotoboy.classList.toggle("active", !showAdmin);
    }

    var roleLabel = isMaster ? " (Master)" : isAdminOnly ? " (Admin)" : " (Motoboy)";
    userBadge.textContent = session.nome + roleLabel;
    userBadge.classList.remove("hidden");
    btnManageUsers.classList.toggle("hidden", !(isAdminOnly || isMaster));
    btnReset.classList.add("hidden");
    btnLogout.classList.remove("hidden");

    if (showAdmin) {
      window.GigaBoyAdmin.render(adminSec, state);
    } else {
      window.GigaBoyMotoboy.render(motoboySec, state);
    }
  }

  btnViewMotoboy.addEventListener("click", function () {
    window.GigaBoyState.setView("motoboy");
  });

  btnViewAdmin.addEventListener("click", function () {
    window.GigaBoyState.setView("admin");
  });

  // Tentativa de login (tenta nuvem Supabase primeiro e cai pro local se precisar)
  loginForm.addEventListener("submit", function (e) {
    e.preventDefault();
    var u = document.getElementById("login-usuario").value;
    var p = document.getElementById("login-senha").value;
    window.GigaBoyAuth.loginAsync(u, p).then(function (res) {
      if (!res.ok) {
        window.GigaBoyUI.showToast(res.error);
        return;
      }
      document.getElementById("login-senha").value = "";
      window.GigaBoyState.setView(res.session.perfil === "admin" ? "admin" : "motoboy");
      if (res.cloud && window.GigaBoyState.syncFromCloud) {
        window.GigaBoyState.syncFromCloud();
      }
      renderAll(window.GigaBoyState.getState());
    });
  });

  btnLogout.addEventListener("click", function () {
    window.GigaBoyAuth.logout();
    window.GigaBoyUI.closeModal();
    renderAll(window.GigaBoyState.getState());
  });

  btnManageUsers.addEventListener("click", function () {
    if (window.GigaBoyAdmin.openUsersModal) {
      window.GigaBoyAdmin.openUsersModal();
    }
  });

  btnReset.addEventListener("click", function () {
    window.GigaBoyState.resetDemo();
    window.GigaBoyUI.closeModal();
    window.GigaBoyUI.showToast("Dados de demonstração restaurados (8 OS).");
  });

  modalBackdrop.addEventListener("click", function (e) {
    if (e.target === modalBackdrop) {
      window.GigaBoyUI.closeModal();
    }
  });

  animOverlay.addEventListener("click", function () {
    window.GigaBoyUI.hideShortAnimation();
  });

  // Se o Model mudar qualquer OS, o Controller manda redesenhar tudo!
  window.GigaBoyState.subscribe(renderAll);
  if (window.GigaBoyAuth.getSession() && window.GigaBoyState.syncFromCloud) {
    window.GigaBoyState.syncFromCloud();
  }
  renderAll(window.GigaBoyState.getState());

  // Registra o Service Worker do PWA (só funciona em http/https, ignora no file://)
  if ("serviceWorker" in navigator && window.location.protocol !== "file:") {
    navigator.serviceWorker.register("sw.js").catch(function () {});
  }

  // Relógio preguiçoso: a cada 30s atualiza "a caminho há X min" se tiver alguém na rua
  setInterval(function () {
    if (!window.GigaBoyAuth.getSession()) return;
    var st = window.GigaBoyState.getState();
    var hasOnTheWay = st.orders.some(function (os) {
      return os.status === "a_caminho";
    });
    if (hasOnTheWay) {
      renderAll(st);
    }
  }, 30000);
});
