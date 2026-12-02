import React, { useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { Mail, Lock, AlertCircle } from "lucide-react";
import { useAuth } from "../../context/AuthContext";
import authService from "../../services/authService";
import { Button, Field } from "../../components/ui";
import AuthLayout from "./AuthLayout";

const LoginPage = () => {
  const { t } = useTranslation("auth");
  const navigate = useNavigate();
  const location = useLocation();
  const { login } = useAuth();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");
    setLoading(true);
    try {
      const { token, user } = await authService.login(email, password);
      if (!token || !user) throw new Error(t("login.failed"));
      login(user, token);
      navigate(location.state?.from || "/dashboard", { replace: true });
    } catch (err) {
      setError(err?.message || t("login.failed"));
      setLoading(false);
    }
  };

  return (
    <AuthLayout
      title={t("login.title")}
      subtitle={t("login.subtitle")}
      footer={
        <>
          {t("login.noAccount")}{" "}
          <Link to="/register" state={location.state} className="font-medium text-primary-text hover:underline underline-offset-4">
            {t("login.createAccount")}
          </Link>
        </>
      }
    >
      <form onSubmit={handleSubmit} noValidate className="space-y-5">
        <Field
          label={t("login.email")}
          icon={Mail}
          type="email"
          name="email"
          autoComplete="email"
          placeholder={t("login.emailPlaceholder")}
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          required
          disabled={loading}
        />
        <Field
          label={t("login.password")}
          icon={Lock}
          type="password"
          name="password"
          autoComplete="current-password"
          placeholder={t("login.passwordPlaceholder")}
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          required
          disabled={loading}
        />

        {error && (
          <div role="alert" className="flex items-start gap-2 rounded-lg bg-danger-soft px-3 py-2.5 text-sm text-danger">
            <AlertCircle className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
            <span>{error}</span>
          </div>
        )}

        <Button type="submit" size="lg" fullWidth loading={loading} disabled={!email || !password}>
          {loading ? t("login.submitting") : t("login.submit")}
        </Button>
      </form>
    </AuthLayout>
  );
};

export default LoginPage;
