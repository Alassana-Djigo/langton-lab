// The Account panel: sign in, create an account and sign out. It works on its own, so the
// simulator keeps working if anything here goes wrong. The rest of the page can listen for the
// "account:change" event on `document`; its `detail.user` is `{ id, username }` or null.

import { api, describeError } from "./api.js";

const MODES = {
  login: { submit: "Sign in", autocomplete: "current-password" },
  register: { submit: "Create account", autocomplete: "new-password" },
};

export function initAccount() {
  const byId = (id) => document.getElementById(id);
  const els = {
    open: byId("account-open"),
    panel: byId("account"),
    signedOut: byId("account-out"),
    signedIn: byId("account-in"),
    modeLogin: byId("mode-login"),
    modeRegister: byId("mode-register"),
    form: byId("account-form"),
    username: byId("account-username"),
    password: byId("account-password"),
    help: byId("account-help"),
    error: byId("account-error"),
    submit: byId("account-submit"),
    name: byId("account-name"),
    signOut: byId("account-signout"),
  };
  const state = { user: null, mode: "login", pending: false };

  function showError(message) {
    els.error.textContent = message;
    for (const input of [els.username, els.password]) {
      input.setAttribute("aria-invalid", message ? "true" : "false");
    }
  }

  function setUser(user) {
    state.user = user;
    els.signedOut.hidden = user !== null;
    els.signedIn.hidden = user === null;
    els.name.textContent = user === null ? "" : user.username;
    els.open.textContent = user === null ? "Sign in" : user.username;
    els.open.setAttribute("aria-label", user === null ? "Sign in" : `Account: ${user.username}`);
    document.dispatchEvent(new CustomEvent("account:change", { detail: { user } }));
  }

  function setMode(mode) {
    state.mode = mode;
    els.modeLogin.setAttribute("aria-pressed", String(mode === "login"));
    els.modeRegister.setAttribute("aria-pressed", String(mode === "register"));
    els.submit.textContent = MODES[mode].submit;
    els.password.autocomplete = MODES[mode].autocomplete;
    els.help.hidden = mode !== "register";
    showError("");
  }

  async function onSubmit(event) {
    event.preventDefault();
    if (state.pending) return;
    const username = els.username.value.trim();
    const password = els.password.value;
    if (username === "") return showError("Enter a username.");
    if (password === "") return showError("Enter a password.");

    state.pending = true;
    els.submit.disabled = true;
    showError("");
    try {
      const call = state.mode === "login" ? api.login : api.register;
      const user = await call(username, password);
      els.password.value = "";
      setUser(user);
      els.signedIn.focus();
    } catch (error) {
      showError(describeError(error));
    } finally {
      state.pending = false;
      els.submit.disabled = false;
    }
  }

  async function onSignOut() {
    els.signOut.disabled = true;
    try {
      await api.logout();
      setUser(null);
      els.username.focus();
    } catch (error) {
      showError(describeError(error));
    } finally {
      els.signOut.disabled = false;
    }
  }

  /** The header link takes you to the panel, ready to type or to sign out. */
  function openPanel() {
    const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    els.panel.scrollIntoView({ behavior: calm ? "auto" : "smooth", block: "start" });
    (state.user === null ? els.username : els.signOut).focus({ preventScroll: true });
  }

  els.form.addEventListener("submit", onSubmit);
  els.modeLogin.addEventListener("click", () => setMode("login"));
  els.modeRegister.addEventListener("click", () => setMode("register"));
  els.signOut.addEventListener("click", onSignOut);
  els.open.addEventListener("click", openPanel);

  setMode("login");
  setUser(null);

  // Ask the server whether the visitor is already signed in (the session cookie survives reloads).
  api
    .session()
    .then(({ user }) => setUser(user))
    .catch((error) => {
      describeError(error); // a network or server problem just leaves the visitor signed out
    });

  return state;
}

initAccount();
