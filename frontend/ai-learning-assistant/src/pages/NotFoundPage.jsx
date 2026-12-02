import React from "react";
import { Link, useNavigate } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { Compass, ArrowLeft, Home } from "lucide-react";
import { useAuth } from "../context/AuthContext";
import { Button } from "../components/ui";

const NotFoundPage = () => {
  const { t } = useTranslation("legal");
  const navigate = useNavigate();
  const { isAuthenticated } = useAuth();

  return (
    <main className="flex min-h-dvh items-center justify-center bg-bg px-6">
      <div className="max-w-md text-center">
        <div className="mx-auto mb-6 flex size-14 items-center justify-center rounded-2xl bg-primary-soft text-primary-text">
          <Compass className="size-7" aria-hidden="true" />
        </div>
        <p className="text-sm font-medium text-primary-text">{t("notFound.code")}</p>
        <h1 className="mt-2 text-3xl font-semibold tracking-tight text-fg">{t("notFound.title")}</h1>
        <p className="mt-3 text-muted">{t("notFound.body")}</p>
        <div className="mt-8 flex flex-col items-center justify-center gap-3 sm:flex-row">
          <Button variant="secondary" leftIcon={ArrowLeft} onClick={() => navigate(-1)}>
            {t("notFound.goBack")}
          </Button>
          <Button as={Link} to={isAuthenticated ? "/dashboard" : "/"} leftIcon={Home}>
            {isAuthenticated ? t("notFound.goDashboard") : t("notFound.goHome")}
          </Button>
        </div>
      </div>
    </main>
  );
};

export default NotFoundPage;
