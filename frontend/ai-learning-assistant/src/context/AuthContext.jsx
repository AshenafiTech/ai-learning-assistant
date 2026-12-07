import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useQueryClient } from "@tanstack/react-query";
import toast from "react-hot-toast";
import i18n, { setLanguage as setUiLanguage } from "../i18n";
import authService from "../services/authService";

const AuthContext = createContext(null);

const readStoredUser = () => {
  try {
    const token = localStorage.getItem("token");
    const user = JSON.parse(localStorage.getItem("user") || "null");
    return token && user ? user : null;
  } catch {
    return null;
  }
};

const storeUser = (user) => localStorage.setItem("user", JSON.stringify(user));

export const AuthProvider = ({ children }) => {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [user, setUser] = useState(readStoredUser);

  const logout = useCallback(
    ({ expired = false } = {}) => {
      localStorage.removeItem("token");
      localStorage.removeItem("user");
      setUser(null);
      queryClient.clear();
      if (expired) toast.error(i18n.t("common:auth.sessionExpired"), { id: "session-expired" });
      navigate(expired ? "/login" : "/", { replace: true });
    },
    [navigate, queryClient]
  );

  // Make the UI follow the language saved on the account
  const syncLanguage = (account) => {
    if (account?.language && account.language !== i18n.language) setUiLanguage(account.language);
  };

  // Validate the stored session in the background and refresh the user record
  useEffect(() => {
    if (!localStorage.getItem("token")) return;
    authService
      .getProfile()
      .then((res) => {
        if (!res?.data) return;
        storeUser(res.data);
        setUser(res.data);
        syncLanguage(res.data);
      })
      .catch(() => {
        // 401s are handled by the auth:unauthorized listener; keep the session on network errors
      });
  }, []);

  // Any API call that comes back 401 (expired or revoked token) signs the user out
  useEffect(() => {
    const onUnauthorized = () => logout({ expired: true });
    window.addEventListener("auth:unauthorized", onUnauthorized);
    return () => window.removeEventListener("auth:unauthorized", onUnauthorized);
  }, [logout]);

  const login = useCallback((userData, token) => {
    localStorage.setItem("token", token);
    storeUser(userData);
    setUser(userData);
    syncLanguage(userData);
  }, []);

  const updateUser = useCallback((updatedData) => {
    setUser((prev) => {
      const next = { ...prev, ...updatedData };
      storeUser(next);
      return next;
    });
  }, []);

  /** Change the UI language; when signed in, also save it so AI output uses it. */
  const changeLanguage = useCallback(
    async (code) => {
      const lng = await setUiLanguage(code);
      if (localStorage.getItem("token")) {
        try {
          const res = await authService.updateProfile({ language: lng });
          if (res?.data) updateUser({ language: res.data.language });
          // Exam prep titles (and the driving questions) come from the server in the account's language
          queryClient.invalidateQueries({ queryKey: ["prep"] });
        } catch {
          // The UI still switches; the server keeps the previous language
        }
      }
    },
    [updateUser, queryClient]
  );

  const value = useMemo(
    () => ({
      user,
      isAuthenticated: Boolean(user),
      loading: false,
      login,
      logout,
      updateUser,
      changeLanguage,
    }),
    [user, login, logout, updateUser, changeLanguage]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
};

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) throw new Error("useAuth must be used within an AuthProvider");
  return context;
};
