import { api } from "../lib/api";
import { API_PATHS } from "../utils/apiPaths";

// Login and register historically returned different shapes
// ({ user, token } vs { data: { user, token } }); expose both consistently.
const normalizeAuthResponse = (body) => ({
    ...body,
    token: body?.token ?? body?.data?.token,
    user: body?.user ?? body?.data?.user,
});

const login = (email, password) =>
    api.post(API_PATHS.AUTH.LOGIN, { email, password }).then(normalizeAuthResponse);

const register = (username, email, password, language) =>
    api.post(API_PATHS.AUTH.REGISTER, { username, email, password, language }).then(normalizeAuthResponse);

// { success, data: user }
const getProfile = () => api.get(API_PATHS.AUTH.GET_PROFILE);

// { success, data: user }
const updateProfile = (userData) => api.put(API_PATHS.AUTH.UPDATE_PROFILE, userData);

// { success, data: { token } } — other sessions are signed out
const changePassword = (passwords) => api.post(API_PATHS.AUTH.CHANGE_PASSWORD, passwords);

const deleteAccount = (password) => api.delete(API_PATHS.AUTH.DELETE_ACCOUNT, { data: { password } });

// Today's AI usage: { day, timezone, kinds: { generate, chat, audio: { used, limit, remaining } } }
const getUsage = () => api.get(API_PATHS.USAGE).then((body) => body?.data);

const authService = { login, register, getProfile, updateProfile, changePassword, deleteAccount, getUsage };

export default authService;
