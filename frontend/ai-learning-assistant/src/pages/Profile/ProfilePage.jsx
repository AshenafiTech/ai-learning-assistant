import React, { useState } from "react";
import { Link } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import toast from "react-hot-toast";
import {
  User,
  Mail,
  Lock,
  KeyRound,
  CalendarDays,
  Sparkles,
  MessageSquare,
  ShieldCheck,
  Trash2,
  Sun,
  Moon,
  Monitor,
} from "lucide-react";

import authService from "../../services/authService";
import { useAuth } from "../../context/AuthContext";
import { useTheme } from "../../context/ThemeContext";
import { LANGUAGES } from "../../i18n";
import { queryKeys } from "../../lib/queryClient";
import { formatDate } from "../../lib/format";
import { cn } from "../../lib/cn";
import {
  Avatar,
  Button,
  Card,
  CardHeader,
  ConfirmDialog,
  ErrorState,
  Field,
  PageHeader,
  Progress,
  Skeleton,
} from "../../components/ui";

/** Segmented control built from a native radio group (keyboard + screen reader friendly). */
const Segmented = ({ legend, name, options, value, onChange, hint }) => (
  <fieldset className="space-y-2">
    <legend className="text-sm font-medium text-fg">{legend}</legend>
    <div className="inline-flex flex-wrap gap-1 rounded-xl border border-border bg-surface-2 p-1">
      {options.map((option) => {
        const Icon = option.icon;
        const checked = value === option.value;
        return (
          <label
            key={option.value}
            className={cn(
              "relative inline-flex cursor-pointer items-center gap-2 rounded-lg px-3 py-1.5 text-sm font-medium transition-colors",
              "has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-ring has-[:focus-visible]:outline-offset-2",
              checked ? "bg-surface text-fg shadow-xs" : "text-muted hover:text-fg"
            )}
          >
            <input
              type="radio"
              name={name}
              value={option.value}
              checked={checked}
              onChange={() => onChange(option.value)}
              className="sr-only"
            />
            {Icon && <Icon className="size-4" aria-hidden="true" />}
            {option.label}
          </label>
        );
      })}
    </div>
    {hint && <p className="text-xs text-subtle">{hint}</p>}
  </fieldset>
);

const UsageRow = ({ icon: Icon, label, usage, t }) => {
  if (!usage) return null;
  const pct = usage.limit ? (usage.used / usage.limit) * 100 : 0;
  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
        <span className="inline-flex items-center gap-2 font-medium text-fg">
          <Icon className="size-4 text-primary-text" aria-hidden="true" />
          {label}
        </span>
        <span className="text-muted">{t("usage.remaining", { remaining: usage.remaining, limit: usage.limit })}</span>
      </div>
      <Progress value={usage.used} max={usage.limit} label={label} tone={pct >= 90 ? "danger" : "primary"} />
    </div>
  );
};

const ProfileSkeleton = () => (
  <div className="mx-auto max-w-3xl space-y-6" aria-busy="true">
    <Skeleton className="h-8 w-56" />
    <Skeleton className="h-28 w-full" />
    <Skeleton className="h-64 w-full" />
    <Skeleton className="h-48 w-full" />
  </div>
);

/** Username/email form. Initial values come from props; the parent re-keys it after saves. */
const AccountDetailsCard = ({ currentUsername, currentEmail }) => {
  const { t } = useTranslation("profile");
  const queryClient = useQueryClient();
  const { updateUser } = useAuth();
  const [username, setUsername] = useState(currentUsername);
  const [email, setEmail] = useState(currentEmail);

  const dirty =
    username.trim() !== currentUsername || email.trim().toLowerCase() !== currentEmail.toLowerCase();

  const updateProfile = useMutation({
    mutationFn: (payload) => authService.updateProfile(payload),
    onSuccess: (res) => {
      const data = res?.data;
      if (data) {
        updateUser({ username: data.username, email: data.email });
        queryClient.setQueryData(queryKeys.profile, res);
      }
      toast.success(t("details.saved"));
    },
    onError: (error) => toast.error(error?.message || t("details.failed")),
  });

  const handleSubmit = (e) => {
    e.preventDefault();
    if (!dirty) return;
    const payload = {};
    if (username.trim() !== currentUsername) payload.username = username.trim();
    if (email.trim().toLowerCase() !== currentEmail.toLowerCase()) payload.email = email.trim();
    updateProfile.mutate(payload);
  };

  return (
    <Card as="section" aria-labelledby="details-heading" className="p-6">
      <CardHeader id="details-heading" title={t("details.title")} description={t("details.description")} />
      <form onSubmit={handleSubmit} className="mt-5 space-y-4">
        <div className="grid gap-4 sm:grid-cols-2">
          <Field
            label={t("details.username")}
            icon={User}
            value={username}
            onChange={(e) => setUsername(e.target.value)}
            minLength={3}
            maxLength={30}
            required
            autoComplete="username"
            disabled={updateProfile.isPending}
          />
          <Field
            label={t("details.email")}
            icon={Mail}
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            required
            autoComplete="email"
            disabled={updateProfile.isPending}
          />
        </div>
        <div className="flex justify-end">
          <Button type="submit" loading={updateProfile.isPending} disabled={!dirty}>
            {t("details.save")}
          </Button>
        </div>
      </form>
    </Card>
  );
};

const ProfilePage = () => {
  const { t, i18n } = useTranslation("profile");
  const { t: tc } = useTranslation("common");
  const queryClient = useQueryClient();
  const { user, logout, changeLanguage } = useAuth();
  const { theme, setTheme } = useTheme();

  const profileQuery = useQuery({ queryKey: queryKeys.profile, queryFn: authService.getProfile });
  const usageQuery = useQuery({ queryKey: queryKeys.usage, queryFn: authService.getUsage });
  const profile = profileQuery.data?.data;

  const currentUsername = profile?.username ?? user?.username ?? "";
  const currentEmail = profile?.email ?? user?.email ?? "";

  // Change password form
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [passwordError, setPasswordError] = useState("");

  const changePassword = useMutation({
    mutationFn: (payload) => authService.changePassword(payload),
    onSuccess: (res) => {
      // Other sessions are signed out; keep this one signed in with the fresh token
      if (res?.data?.token) localStorage.setItem("token", res.data.token);
      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
      toast.success(t("password.changed"));
    },
    onError: (error) => setPasswordError(error?.message || t("password.failed")),
  });

  const handleChangePassword = (e) => {
    e.preventDefault();
    setPasswordError("");
    if (newPassword.length < 6) return setPasswordError(t("password.tooShort"));
    if (newPassword !== confirmPassword) return setPasswordError(t("password.mismatch"));
    if (newPassword === currentPassword) return setPasswordError(t("password.same"));
    changePassword.mutate({ currentPassword, newPassword });
  };

  // Delete account
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deletePassword, setDeletePassword] = useState("");
  const [deleteError, setDeleteError] = useState("");

  const deleteAccount = useMutation({
    mutationFn: (password) => authService.deleteAccount(password),
    onSuccess: () => {
      toast.success(t("delete.deleted"));
      logout();
    },
    onError: (error) => setDeleteError(error?.message || t("delete.failed")),
  });

  const confirmDelete = (e) => {
    e?.preventDefault();
    if (!deletePassword || deleteAccount.isPending) return;
    setDeleteError("");
    deleteAccount.mutate(deletePassword);
  };

  // Show the chosen language immediately while its translations load
  const [pendingLanguage, setPendingLanguage] = useState(null);
  const handleLanguage = async (code) => {
    setPendingLanguage(code);
    try {
      await changeLanguage(code);
      queryClient.invalidateQueries({ queryKey: queryKeys.profile });
      toast.success(i18n.t("profile:preferences.languageSaved"));
    } finally {
      setPendingLanguage(null);
    }
  };

  if (profileQuery.isPending && !user) return <ProfileSkeleton />;
  if (profileQuery.isError && !user) {
    return <ErrorState message={t("loadFailed")} onRetry={() => profileQuery.refetch()} />;
  }

  const usage = usageQuery.data;

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <PageHeader title={t("title")} description={t("description")} className="mb-2" />

      {/* Account summary */}
      <Card className="flex flex-col gap-4 p-6 sm:flex-row sm:items-center">
        <Avatar name={currentUsername} size="lg" />
        <div className="min-w-0">
          <h2 className="truncate text-lg font-semibold text-fg">{currentUsername}</h2>
          <p className="truncate text-sm text-muted">{currentEmail}</p>
          {profile?.createdAt && (
            <p className="mt-1.5 inline-flex items-center gap-1.5 text-xs text-subtle">
              <CalendarDays className="size-3.5" aria-hidden="true" />
              {t("memberSince", { date: formatDate(profile.createdAt, "long") })}
            </p>
          )}
        </div>
      </Card>

      {/* Account details (re-keyed so the form resets when the saved values change) */}
      <AccountDetailsCard
        key={`${currentUsername}|${currentEmail}`}
        currentUsername={currentUsername}
        currentEmail={currentEmail}
      />

      {/* Preferences */}
      <Card as="section" aria-labelledby="prefs-heading" className="p-6">
        <CardHeader id="prefs-heading" title={t("preferences.title")} description={t("preferences.description")} />
        <div className="mt-5 space-y-5">
          <Segmented
            legend={t("preferences.theme")}
            name="theme"
            value={theme}
            onChange={setTheme}
            options={[
              { value: "light", label: tc("theme.light"), icon: Sun },
              { value: "dark", label: tc("theme.dark"), icon: Moon },
              { value: "system", label: tc("theme.system"), icon: Monitor },
            ]}
          />
          <Segmented
            legend={t("preferences.language")}
            name="language"
            value={pendingLanguage ?? i18n.language}
            onChange={handleLanguage}
            hint={t("preferences.languageHint")}
            options={LANGUAGES.map((lang) => ({ value: lang.code, label: lang.label }))}
          />
        </div>
      </Card>

      {/* Change password */}
      <Card as="section" aria-labelledby="password-heading" className="p-6">
        <CardHeader id="password-heading" title={t("password.title")} description={t("password.description")} />
        <form onSubmit={handleChangePassword} className="mt-5 space-y-4">
          <Field
            label={t("password.current")}
            icon={Lock}
            type="password"
            value={currentPassword}
            onChange={(e) => setCurrentPassword(e.target.value)}
            required
            autoComplete="current-password"
            disabled={changePassword.isPending}
          />
          <div className="grid gap-4 sm:grid-cols-2">
            <Field
              label={t("password.new")}
              icon={KeyRound}
              type="password"
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              minLength={6}
              required
              autoComplete="new-password"
              disabled={changePassword.isPending}
            />
            <Field
              label={t("password.confirm")}
              icon={KeyRound}
              type="password"
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              minLength={6}
              required
              autoComplete="new-password"
              disabled={changePassword.isPending}
            />
          </div>
          {passwordError && (
            <p role="alert" className="rounded-lg bg-danger-soft px-3 py-2.5 text-sm text-danger">
              {passwordError}
            </p>
          )}
          <div className="flex justify-end">
            <Button
              type="submit"
              loading={changePassword.isPending}
              disabled={!currentPassword || !newPassword || !confirmPassword}
            >
              {t("password.submit")}
            </Button>
          </div>
        </form>
      </Card>

      {/* AI usage */}
      <Card as="section" aria-labelledby="usage-heading" className="p-6">
        <CardHeader
          id="usage-heading"
          title={t("usage.title")}
          description={usage ? t("usage.description", { timezone: usage.timezone }) : undefined}
        />
        <div className="mt-5 space-y-5">
          {usageQuery.isPending ? (
            <>
              <Skeleton className="h-8 w-full" />
              <Skeleton className="h-8 w-full" />
            </>
          ) : usage?.kinds ? (
            <>
              <UsageRow icon={Sparkles} label={t("usage.generate")} usage={usage.kinds.generate} t={t} />
              <UsageRow icon={MessageSquare} label={t("usage.chat")} usage={usage.kinds.chat} t={t} />
            </>
          ) : (
            <p className="text-sm text-muted">{t("usage.unavailable")}</p>
          )}
        </div>
      </Card>

      {/* Danger zone */}
      <Card as="section" aria-labelledby="delete-heading" className="border-danger/30 p-6">
        <CardHeader id="delete-heading" title={t("delete.title")} description={t("delete.description")} />
        <div className="mt-5 flex flex-col-reverse items-start justify-between gap-4 sm:flex-row sm:items-center">
          <Link
            to="/privacy"
            className="inline-flex items-center gap-1.5 text-sm text-primary-text underline-offset-4 hover:underline"
          >
            <ShieldCheck className="size-4" aria-hidden="true" />
            {t("delete.privacyLink")}
          </Link>
          <Button
            variant="danger-soft"
            leftIcon={Trash2}
            onClick={() => {
              setDeletePassword("");
              setDeleteError("");
              setDeleteOpen(true);
            }}
          >
            {t("delete.trigger")}
          </Button>
        </div>
      </Card>

      <ConfirmDialog
        open={deleteOpen}
        onClose={() => setDeleteOpen(false)}
        onConfirm={confirmDelete}
        title={t("delete.dialogTitle")}
        description={t("delete.dialogBody")}
        confirmLabel={t("delete.confirm")}
        loading={deleteAccount.isPending}
        confirmDisabled={!deletePassword}
      >
        <form onSubmit={confirmDelete}>
          <Field
            id="delete-password"
            data-autofocus
            label={t("delete.password")}
            icon={Lock}
            type="password"
            value={deletePassword}
            onChange={(e) => setDeletePassword(e.target.value)}
            autoComplete="current-password"
            required
            disabled={deleteAccount.isPending}
            error={deleteError || undefined}
          />
        </form>
      </ConfirmDialog>
    </div>
  );
};

export default ProfilePage;
