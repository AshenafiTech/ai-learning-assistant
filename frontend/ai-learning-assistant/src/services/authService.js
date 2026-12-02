import axiosInstance from "../utils/axiosInstance";
import { API_PATHS } from "../utils/apiPaths";

// Login and register historically returned different shapes
// ({ user, token } vs { data: { user, token } }); expose both consistently.
const normalizeAuthResponse = (body) => ({
    ...body,
    token: body?.token ?? body?.data?.token,
    user: body?.user ?? body?.data?.user,
});

const login = async (email, password) => {
    try {
        const response = await axiosInstance.post(API_PATHS.AUTH.LOGIN, {
            email,
            password,
        });
        return normalizeAuthResponse(response.data);
    } catch (error) {
        throw error.response?.data || { message: "An unknown error occurred" };
    }
};

const register = async (username, email, password) => {
    try {
        const response = await axiosInstance.post(API_PATHS.AUTH.REGISTER, {
            username,
            email,
            password,
        });
        return normalizeAuthResponse(response.data);
    } catch (error) {
        throw error.response?.data || { message: "An unknown error occurred" };
    }

};

const getProfile = async () => {
    try {
        const response = await axiosInstance.get(API_PATHS.AUTH.GET_PROFILE);
        return response.data;
    } catch (error) {
        throw error.response?.data || { message: "An unknown error occurred" };
    }
};

const updateProfile = async (userData) => {
    try {
        const response = await axiosInstance.put(API_PATHS.AUTH.UPDATE_PROFILE, userData);
        return response.data;
    } catch (error) {
        throw error.response?.data || { message: "An unknown error occurred" };
    }
};

const changePassword = async (passwords) => {
    try {
        const response = await axiosInstance.post(API_PATHS.AUTH.CHANGE_PASSWORD, passwords);
        return response.data;
    } catch (error) {
        throw error.response?.data || { message: "An unknown error occurred" };
    }
};

const deleteAccount = async (password) => {
    try {
        const response = await axiosInstance.delete(API_PATHS.AUTH.DELETE_ACCOUNT, { data: { password } });
        return response.data;
    } catch (error) {
        throw error.response?.data || { message: "Failed to delete account" };
    }
};

// Today's AI usage: { day, kinds: { generate: {used, limit, remaining}, chat: {...}, audio: {...} } }
const getUsage = async () => {
    try {
        const response = await axiosInstance.get(API_PATHS.USAGE);
        return response.data?.data;
    } catch (error) {
        throw error.response?.data || { message: "Failed to load usage" };
    }
};

const authService = {
    login,
    register,
    getProfile,
    updateProfile,
    changePassword,
    deleteAccount,
    getUsage,
};

export default authService;