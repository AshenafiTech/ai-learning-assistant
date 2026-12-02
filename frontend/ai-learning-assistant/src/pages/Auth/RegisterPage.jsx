import React, { useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { Trans, useTranslation } from "react-i18next";
import { Mail, Lock, User, AlertCircle } from "lucide-react";
import toast from "react-hot-toast";
import authService from "../../services/authService";
import { useAuth } from "../../context/AuthContext";
import { Button, Field } from "../../components/ui";
import AuthLayout from "./AuthLayout";

const RegisterPage = () => {
  const { t, i18n } = useTranslation("auth");
  const navigate = useNavigate();
  const location = useLocation();
  const { login } = useAuth();

  const [username, setUsername] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (password.length < 6) {
      setError(t("register.passwordTooShort"));
      return;
    }
    setError("");
    setLoading(true);
    try {
      // The UI language becomes the account language (AI study material is written in it)
      const { token, user } = await authService.register(username, email, password, i18n.language);
      if (token && user) {
        login(user, token);
        toast.success(t("register.welcome"));
        navigate(location.state?.from || "/dashboard", { replace: true });
      } else {
        navigate("/login");
      }
    } catch (err) {
      setError(err?.message || t("register.failed"));
      setLoading(false);
    }
  };

  return (
    <AuthLayout
      title={t("register.title")}
      subtitle={t("register.subtitle")}
      footer={
        <>
          {t("register.haveAccount")}{" "}
          <Link to="/login" state={location.state} className="font-medium text-primary-text hover:underline underline-offset-4">
            {t("register.signIn")}
          </Link>
        </>
      }
    >
      <form onSubmit={handleSubmit} noValidate className="space-y-5">
        <Field
          label={t("register.username")}
          icon={User}
          type="text"
          name="username"
          autoComplete="username"
          placeholder={t("register.usernamePlaceholder")}
          hint={t("register.usernameHint")}
          value={username}
          onChange={(e) => setUsername(e.target.value)}
          minLength={3}
          maxLength={30}
          required
          disabled={loading}
        />
        <Field
          label={t("register.email")}
          icon={Mail}
          type="email"
          name="email"
          autoComplete="email"
          placeholder={t("register.emailPlaceholder")}
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          required
          disabled={loading}
        />
        <Field
          label={t("register.password")}
          icon={Lock}
          type="password"
          name="password"
          autoComplete="new-password"
          placeholder={t("register.passwordPlaceholder")}
          hint={t("register.passwordHint")}
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          minLength={6}
          required
          disabled={loading}
        />

        {error && (
          <div role="alert" className="flex items-start gap-2 rounded-lg bg-danger-soft px-3 py-2.5 text-sm text-danger">
            <AlertCircle className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
            <span>{error}</span>
          </div>
        )}

        <Button type="submit" size="lg" fullWidth loading={loading} disabled={!username || !email || !password}>
          {loading ? t("register.submitting") : t("register.submit")}
        </Button>

        <p className="text-center text-xs text-subtle">
          <Trans
            t={t}
            i18nKey="register.privacyNotice"
            components={{ 1: <Link to="/privacy" className="underline underline-offset-2 hover:text-fg" /> }}
          />
        </p>
      </form>
    </AuthLayout>
  );
};

export default RegisterPage;
