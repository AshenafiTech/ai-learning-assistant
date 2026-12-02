import React, { useEffect, useState } from "react";
import { User, Mail, Lock, CalendarDays, Save, KeyRound, Trash2, Sparkles, MessageSquare, ShieldCheck } from "lucide-react";
import { Link } from "react-router-dom";
import toast from "react-hot-toast";
import moment from "moment";

import authService from "../../services/authService";
import { useAuth } from "../../context/AuthContext";
import Spinner from "../../components/common/Spinner";
import Modal from "../../components/common/Modal";
import { getErrorMessage } from "../../utils/errorMessage";

const inputClass =
  "w-full h-12 pl-11 pr-4 border-2 border-indigo-100 rounded-xl bg-indigo-50/30 text-slate-900 placeholder-indigo-400 text-sm font-medium transition-all duration-200 focus:outline-none focus:border-indigo-500 focus:bg-white focus:shadow-lg focus:shadow-indigo-500/10 disabled:opacity-60";
const labelClass = "block text-xs font-semibold text-indigo-700 uppercase tracking-wide mb-2";
const cardClass =
  "bg-white/90 backdrop-blur-xl border border-indigo-100/60 rounded-2xl shadow-xl shadow-indigo-200/30 p-8";
const primaryBtn =
  "inline-flex items-center justify-center gap-2 h-11 px-6 bg-gradient-to-r from-indigo-500 to-purple-600 hover:from-indigo-600 hover:to-purple-700 text-white text-sm font-semibold rounded-xl shadow-lg shadow-indigo-500/30 transition-all duration-200 disabled:opacity-50 disabled:cursor-not-allowed";

const Field = ({ label, icon: Icon, id, ...props }) => {
  const inputId = id || `field-${label.toLowerCase().replace(/[^a-z0-9]+/g, "-")}`;
  return (
    <div>
      <label htmlFor={inputId} className={labelClass}>{label}</label>
      <div className="relative">
        <Icon className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-indigo-400" strokeWidth={2} aria-hidden="true" />
        <input id={inputId} className={inputClass} {...props} />
      </div>
    </div>
  );
};

const UsageBar = ({ icon: Icon, label, usage }) => {
  if (!usage) return null;
  const pct = usage.limit ? Math.min(100, Math.round((usage.used / usage.limit) * 100)) : 0;
  return (
    <div>
      <div className="flex items-center justify-between text-sm mb-1.5">
        <span className="inline-flex items-center gap-2 font-medium text-slate-800">
          <Icon className="w-4 h-4 text-indigo-500" aria-hidden="true" />
          {label}
        </span>
        <span className="text-slate-600">{usage.remaining} of {usage.limit} left</span>
      </div>
      <div className="h-2 rounded-full bg-indigo-100 overflow-hidden" role="progressbar" aria-label={label} aria-valuenow={usage.used} aria-valuemin={0} aria-valuemax={usage.limit}>
        <div className={`h-full rounded-full ${pct >= 90 ? "bg-rose-500" : "bg-indigo-500"}`} style={{ width: `${pct}%` }} />
      </div>
    </div>
  );
};

const ProfilePage = () => {
  const { user, updateUser, logout } = useAuth();

  const [usage, setUsage] = useState(null);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deletePassword, setDeletePassword] = useState("");
  const [deleting, setDeleting] = useState(false);

  const [profile, setProfile] = useState(null);
  const [loading, setLoading] = useState(true);

  const [username, setUsername] = useState(user?.username || "");
  const [email, setEmail] = useState(user?.email || "");
  const [saving, setSaving] = useState(false);

  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [changingPassword, setChangingPassword] = useState(false);

  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      try {
        const res = await authService.getProfile();
        const data = res?.data;
        if (cancelled || !data) return;
        setProfile(data);
        setUsername(data.username || "");
        setEmail(data.email || "");
      } catch (error) {
        if (!cancelled) toast.error(getErrorMessage(error, "Failed to load profile."));
      } finally {
        if (!cancelled) setLoading(false);
      }
    };
    load();
    authService.getUsage()
      .then((data) => { if (!cancelled) setUsage(data); })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, []);

  const currentUsername = profile?.username ?? user?.username ?? "";
  const currentEmail = profile?.email ?? user?.email ?? "";
  const isDirty =
    username.trim() !== currentUsername || email.trim().toLowerCase() !== currentEmail.toLowerCase();

  const handleSaveProfile = async (e) => {
    e.preventDefault();
    const trimmedUsername = username.trim();
    const trimmedEmail = email.trim();
    if (trimmedUsername.length < 3) {
      toast.error("Username must be at least 3 characters long.");
      return;
    }
    if (!/^\S+@\S+\.\S+$/.test(trimmedEmail)) {
      toast.error("Please enter a valid email address.");
      return;
    }

    setSaving(true);
    try {
      const res = await authService.updateProfile({ username: trimmedUsername, email: trimmedEmail });
      const updated = res?.data || { username: trimmedUsername, email: trimmedEmail };
      setProfile((prev) => ({ ...(prev || {}), ...updated }));
      updateUser({ username: updated.username, email: updated.email });
      toast.success("Profile updated.");
    } catch (error) {
      toast.error(getErrorMessage(error, "Failed to update profile."));
    } finally {
      setSaving(false);
    }
  };

  const handleChangePassword = async (e) => {
    e.preventDefault();
    if (newPassword.length < 6) {
      toast.error("New password must be at least 6 characters long.");
      return;
    }
    if (newPassword !== confirmPassword) {
      toast.error("New passwords do not match.");
      return;
    }
    if (newPassword === currentPassword) {
      toast.error("New password must be different from the current one.");
      return;
    }

    setChangingPassword(true);
    try {
      const res = await authService.changePassword({ currentPassword, newPassword });
      // Other sessions are signed out; keep this one signed in with the fresh token
      if (res?.data?.token) localStorage.setItem("token", res.data.token);
      toast.success("Password changed. Other devices have been signed out.");
      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
    } catch (error) {
      toast.error(getErrorMessage(error, "Failed to change password."));
    } finally {
      setChangingPassword(false);
    }
  };

  const handleDeleteAccount = async (e) => {
    e.preventDefault();
    if (!deletePassword) return;
    setDeleting(true);
    try {
      await authService.deleteAccount(deletePassword);
      toast.success("Your account has been deleted.");
      logout();
    } catch (error) {
      toast.error(getErrorMessage(error, "Failed to delete account."));
      setDeleting(false);
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-[60vh]">
        <Spinner />
      </div>
    );
  }

  const initial = (currentUsername || "U").charAt(0).toUpperCase();

  return (
    <div className="max-w-3xl mx-auto space-y-8">
      <div>
        <h1 className="text-2xl font-medium text-slate-900 tracking-tight mb-2">Profile</h1>
        <p className="text-indigo-600/80 text-sm">Manage your account details and password.</p>
      </div>

      {/* Account summary */}
      <div className={`${cardClass} flex flex-col sm:flex-row sm:items-center gap-6`}>
        <div className="w-20 h-20 rounded-2xl bg-gradient-to-br from-indigo-500 to-purple-600 shadow-lg shadow-indigo-500/30 flex items-center justify-center text-white text-3xl font-bold shrink-0">
          {initial}
        </div>
        <div className="min-w-0">
          <h2 className="text-xl font-semibold text-slate-900 truncate">{currentUsername}</h2>
          <p className="text-sm text-indigo-600/80 truncate">{currentEmail}</p>
          {profile?.createdAt && (
            <p className="mt-2 inline-flex items-center gap-1.5 text-xs text-indigo-600/70">
              <CalendarDays className="w-3.5 h-3.5" />
              Member since {moment(profile.createdAt).format("MMMM D, YYYY")}
            </p>
          )}
        </div>
      </div>

      {/* Edit profile */}
      <form onSubmit={handleSaveProfile} className={`${cardClass} space-y-5`}>
        <div>
          <h3 className="text-lg font-semibold text-slate-900">Account details</h3>
          <p className="text-sm text-indigo-600/70 mt-1">Update your username and email address.</p>
        </div>
        <Field
          label="Username"
          icon={User}
          type="text"
          value={username}
          onChange={(e) => setUsername(e.target.value)}
          minLength={3}
          required
          disabled={saving}
          autoComplete="username"
        />
        <Field
          label="Email"
          icon={Mail}
          type="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          required
          disabled={saving}
          autoComplete="email"
        />
        <div className="flex justify-end">
          <button type="submit" disabled={saving || !isDirty} className={primaryBtn}>
            <Save className="w-4 h-4" />
            {saving ? "Saving..." : "Save changes"}
          </button>
        </div>
      </form>

      {/* Change password */}
      <form onSubmit={handleChangePassword} className={`${cardClass} space-y-5`}>
        <div>
          <h3 className="text-lg font-semibold text-slate-900">Change password</h3>
          <p className="text-sm text-indigo-600/70 mt-1">Use at least 6 characters.</p>
        </div>
        <Field
          label="Current password"
          icon={Lock}
          type="password"
          value={currentPassword}
          onChange={(e) => setCurrentPassword(e.target.value)}
          required
          disabled={changingPassword}
          autoComplete="current-password"
        />
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
          <Field
            label="New password"
            icon={KeyRound}
            type="password"
            value={newPassword}
            onChange={(e) => setNewPassword(e.target.value)}
            minLength={6}
            required
            disabled={changingPassword}
            autoComplete="new-password"
          />
          <Field
            label="Confirm new password"
            icon={KeyRound}
            type="password"
            value={confirmPassword}
            onChange={(e) => setConfirmPassword(e.target.value)}
            minLength={6}
            required
            disabled={changingPassword}
            autoComplete="new-password"
          />
        </div>
        <div className="flex justify-end">
          <button
            type="submit"
            disabled={changingPassword || !currentPassword || !newPassword || !confirmPassword}
            className={primaryBtn}
          >
            <Lock className="w-4 h-4" />
            {changingPassword ? "Updating..." : "Change password"}
          </button>
        </div>
      </form>

      {/* AI usage */}
      {usage?.kinds && (
        <section className={`${cardClass} space-y-5`} aria-labelledby="usage-heading">
          <div>
            <h3 id="usage-heading" className="text-lg font-semibold text-slate-900">AI usage today</h3>
            <p className="text-sm text-slate-600 mt-1">Daily allowances reset at midnight in your time zone ({usage.timezone}).</p>
          </div>
          <UsageBar icon={Sparkles} label="Generations (flashcards, quizzes, summaries)" usage={usage.kinds.generate} />
          <UsageBar icon={MessageSquare} label="Chat messages and explanations" usage={usage.kinds.chat} />
        </section>
      )}

      {/* Danger zone */}
      <section className={`${cardClass} border-rose-200 space-y-4`} aria-labelledby="danger-heading">
        <div>
          <h3 id="danger-heading" className="text-lg font-semibold text-slate-900">Delete account</h3>
          <p className="text-sm text-slate-600 mt-1">
            Permanently deletes your account, documents, flashcards, quizzes and chat history. This can't be undone.{" "}
            <Link to="/privacy" className="inline-flex items-center gap-1 text-indigo-700 underline underline-offset-2">
              <ShieldCheck className="w-3.5 h-3.5" aria-hidden="true" />How we handle your data
            </Link>
          </p>
        </div>
        <div className="flex justify-end">
          <button
            type="button"
            onClick={() => { setDeletePassword(""); setDeleteOpen(true); }}
            className="inline-flex items-center justify-center gap-2 h-11 px-6 rounded-xl border-2 border-rose-200 text-rose-700 text-sm font-semibold hover:bg-rose-50 focus-visible:outline-2 focus-visible:outline-rose-500"
          >
            <Trash2 className="w-4 h-4" aria-hidden="true" />
            Delete my account
          </button>
        </div>
      </section>

      <Modal isOpen={deleteOpen} onClose={() => !deleting && setDeleteOpen(false)} title="Delete your account?" size="md" centered>
        <form onSubmit={handleDeleteAccount} className="space-y-5">
          <p className="text-sm text-slate-700">
            Everything you've created in Q Study will be deleted, including your uploaded PDFs. Enter your password to confirm.
          </p>
          <Field
            label="Password"
            id="delete-password"
            icon={Lock}
            type="password"
            value={deletePassword}
            onChange={(e) => setDeletePassword(e.target.value)}
            required
            disabled={deleting}
            autoComplete="current-password"
          />
          <div className="flex justify-end gap-3">
            <button type="button" onClick={() => setDeleteOpen(false)} disabled={deleting} className="h-11 px-5 rounded-xl border-2 border-slate-200 text-slate-700 text-sm font-semibold hover:bg-slate-50">
              Cancel
            </button>
            <button type="submit" disabled={deleting || !deletePassword} className="inline-flex items-center gap-2 h-11 px-5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-sm font-semibold disabled:opacity-50">
              <Trash2 className="w-4 h-4" aria-hidden="true" />
              {deleting ? "Deleting..." : "Delete everything"}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
};

export default ProfilePage;
