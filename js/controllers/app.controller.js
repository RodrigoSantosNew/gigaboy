// CONTROLLER: O maestro do MVC! Liga o Model (dados/login/nuvem) com as Views (telas)
document.addEventListener("DOMContentLoaded", function () {
  var btnReset = document.getElementById("btn-reset-demo");
  var btnSyncCloud = document.getElementById("btn-sync-cloud");
  var btnManageUsers = document.getElementById("btn-manage-users");
  var btnLogout = document.getElementById("btn-logout");
  var userBadge = document.getElementById("header-user-badge");
  var masterSwitcher = document.getElementById("master-view-switcher");
  var btnViewMotoboy = document.getElementById("btn-view-motoboy");
  var btnViewAdmin = document.getElementById("btn-view-admin");
  var loginForm = document.getElementById("login-form");
  var btnLoginSubmit = document.getElementById("btn-login-submit");
  var modalBackdrop = document.getElementById("app-modal-backdrop");
  var animOverlay = document.getElementById("anim-overlay");

  function updateSyncBadge(syncState) {
    if (!btnSyncCloud || !syncState) return;
    btnSyncCloud.classList.remove("sync-pill-ok", "sync-pill-warn", "sync-pill-err");
    if (syncState.status === "online") {
      btnSyncCloud.textContent = "Nuvem OK ↻";
      btnSyncCloud.classList.add("sync-pill-ok");
      btnSyncCloud.title = syncState.message || "Sincronizado com a nuvem";
    } else if (syncState.status === "syncing") {
      btnSyncCloud.textContent = "Sincronizando...";
      btnSyncCloud.title = syncState.message || "Sincronizando...";
    } else if (syncState.status === "pending") {
      btnSyncCloud.textContent = "Pendente envio ↻";
      btnSyncCloud.classList.add("sync-pill-warn");
      btnSyncCloud.title = syncState.message || "Salvo no celular — toque para reenviar quando tiver 4G";
    } else if (syncState.status === "error") {
      btnSyncCloud.textContent = "Erro Nuvem ↻";
      btnSyncCloud.classList.add("sync-pill-err");
      btnSyncCloud.title = syncState.message || "Clique para tentar sincronizar novamente";
    } else {
      btnSyncCloud.textContent = "Modo Local";
      btnSyncCloud.title = "Rodando sem nuvem (arquivo local)";
    }
  }

  if (window.GigaBoySupabase && window.GigaBoySupabase.onStatusChange) {
    window.GigaBoySupabase.onStatusChange(updateSyncBadge);
    updateSyncBadge(window.GigaBoySupabase.getSyncState());
  }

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
      if (btnSyncCloud) btnSyncCloud.classList.add("hidden");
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
    if (btnSyncCloud) btnSyncCloud.classList.remove("hidden");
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

  if (btnSyncCloud) {
    btnSyncCloud.addEventListener("click", function () {
      var stInfo = window.GigaBoySupabase && window.GigaBoySupabase.getSyncState();
      if (stInfo && stInfo.status === "error" && stInfo.message) {
        window.GigaBoyUI.showToast("Detalhe: " + stInfo.message);
      }
      if (window.GigaBoyState.syncFromCloud) {
        window.GigaBoyState.syncFromCloud().then(function (r) {
          if (r && r.ok) {
            window.GigaBoyUI.showToast("Sincronizado! (" + r.count + " OS na nuvem)");
          } else if (r && r.error) {
            window.GigaBoyUI.showToast("Falha ao sincronizar: " + r.error);
          }
        });
      }
    });
  }

  loginForm.addEventListener("submit", function (e) {
    e.preventDefault();
    var u = document.getElementById("login-usuario").value;
    var p = document.getElementById("login-senha").value;
    if (btnLoginSubmit) {
      btnLoginSubmit.disabled = true;
      btnLoginSubmit.textContent = "Entrando...";
    }
    window.GigaBoyAuth.loginAsync(u, p)
      .then(function (res) {
        if (btnLoginSubmit) {
          btnLoginSubmit.disabled = false;
          btnLoginSubmit.textContent = "Entrar";
        }
        if (!res.ok) {
          window.GigaBoyUI.showToast(res.error);
          return;
        }
        document.getElementById("login-senha").value = "";
        window.GigaBoyState.setView(res.session.perfil === "admin" ? "admin" : "motoboy");
        renderAll(window.GigaBoyState.getState());
        if (res.missingProfileRow) {
          window.GigaBoyUI.showToast(
            "Aviso: falta vincular este usuário na tabela profiles do Supabase!"
          );
        }
        if (res.cloud && window.GigaBoyState.syncFromCloud) {
          window.GigaBoyState.syncFromCloud();
        }
      })
      .catch(function () {
        if (btnLoginSubmit) {
          btnLoginSubmit.disabled = false;
          btnLoginSubmit.textContent = "Entrar";
        }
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
    window.GigaBoyUI.showToast("Lista local limpa.");
  });

  modalBackdrop.addEventListener("click", function (e) {
    if (e.target === modalBackdrop) {
      window.GigaBoyUI.closeModal();
    }
  });

  animOverlay.addEventListener("click", function () {
    window.GigaBoyUI.hideShortAnimation();
  });

  function isUserTypingOrModalOpen() {
    if (modalBackdrop && !modalBackdrop.classList.contains("hidden")) return true;
    var act = document.activeElement;
    if (act && (act.tagName === "INPUT" || act.tagName === "TEXTAREA" || act.tagName === "SELECT")) {
      return true;
    }
    return false;
  }

  window.GigaBoyState.subscribe(renderAll);
  if (window.GigaBoyAuth.getSession() && window.GigaBoyState.syncFromCloud) {
    window.GigaBoyState.syncFromCloud();
  }
  renderAll(window.GigaBoyState.getState());

  // Sempre que o motoboy desbloquear o celular ou voltar pro app, puxa as OS novas da nuvem na hora!
  document.addEventListener("visibilitychange", function () {
    if (!document.hidden && window.GigaBoyAuth.getSession() && !isUserTypingOrModalOpen()) {
      window.GigaBoyState.syncFromCloud();
    }
  });

  window.addEventListener("focus", function () {
    if (window.GigaBoyAuth.getSession() && !isUserTypingOrModalOpen()) {
      window.GigaBoyState.syncFromCloud();
    }
  });

  // Feedback tátil global para qualquer botão clicado no sistema!
  document.addEventListener("click", function (e) {
    var btn = e.target && e.target.closest ? e.target.closest(".btn, .switch-btn, .motoboy-tab, .stat-card, .btn-reset") : null;
    if (btn && !btn.disabled && window.GigaBoyUI && window.GigaBoyUI.pulseButton) {
      window.GigaBoyUI.pulseButton(btn);
    }
  });

  // Atualiza automaticamente com a nuvem a cada 15s usando checagem leve (< 1 KB) pra economizar 4G!
  setInterval(function () {
    if (!window.GigaBoyAuth.getSession()) return;
    if (!isUserTypingOrModalOpen() && window.GigaBoyState.syncFromCloud) {
      window.GigaBoyState.syncFromCloud({ checkMetaFirst: true });
    }
  }, 15000);

  if ("serviceWorker" in navigator && window.location.protocol !== "file:") {
    navigator.serviceWorker.register("sw.js").catch(function () {});
  }
});
