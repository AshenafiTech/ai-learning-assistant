import React, { useEffect, useState } from "react";
import { User, Mail, Lock, CalendarDays, Save, KeyRound } from "lucide-react";
import toast from "react-hot-toast";
import moment from "moment";

import authService from "../../services/authService";
import { useAuth } from "../../context/AuthContext";
import Spinner from "../../components/common/Spinner";
import { getErrorMessage } from "../../utils/errorMessage";

const inputClass =
  "w-full h-12 pl-11 pr-4 border-2 border-indigo-100 rounded-xl bg-indigo-50/30 text-slate-900 placeholder-indigo-400 text-sm font-medium transition-all duration-200 focus:outline-none focus:border-indigo-500 focus:bg-white focus:shadow-lg focus:shadow-indigo-500/10 disabled:opacity-60";
const labelClass = "block text-xs font-semibold text-indigo-700 uppercase tracking-wide mb-2";
const cardClass =
  "bg-white/90 backdrop-blur-xl border border-indigo-100/60 rounded-2xl shadow-xl shadow-indigo-200/30 p-8";
const primaryBtn =
  "inline-flex items-center justify-center gap-2 h-11 px-6 bg-gradient-to-r from-indigo-500 to-purple-600 hover:from-indigo-600 hover:to-purple-700 text-white text-sm font-semibold rounded-xl shadow-lg shadow-indigo-500/30 transition-all duration-200 disabled:opacity-50 disabled:cursor-not-allowed";

const Field = ({ label, icon: Icon, ...props }) => (
  <div>
    <label className={labelClass}>{label}</label>
    <div className="relative">
      <Icon className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-indigo-400" strokeWidth={2} />
      <input className={inputClass} {...props} />
    </div>
  </div>
);

const ProfilePage = () => {
  const { user, updateUser } = useAuth();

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
      await authService.changePassword({ currentPassword, newPassword });
      toast.success("Password changed.");
      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
    } catch (error) {
      toast.error(getErrorMessage(error, "Failed to change password."));
    } finally {
      setChangingPassword(false);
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
    </div>
  );
};

export default ProfilePage;
