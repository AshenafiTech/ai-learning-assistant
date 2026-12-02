import axios from 'axios';
import { BASE_URL, API_PATHS } from './apiPaths';

// Requests where a 401 means "wrong credentials", not "session expired"
const AUTH_ATTEMPT_PATHS = [
    API_PATHS.AUTH.LOGIN,
    API_PATHS.AUTH.REGISTER,
    API_PATHS.AUTH.CHANGE_PASSWORD,
];

const axiosInstance = axios.create({
    baseURL: BASE_URL,
    timeout: 120000, // AI generation can take a while
    headers: {
        'Content-Type': 'application/json',
        Accept: "application/json",
    },
});

// request interceptor to add auth token
axiosInstance.interceptors.request.use(
    (config) => {
        const accesToken = localStorage.getItem('token');
        if (accesToken) {
            config.headers['Authorization'] = `Bearer ${accesToken}`;
        }
        // Lets the server count daily limits and streaks in the user's own day
        try {
            config.headers['X-Timezone'] = Intl.DateTimeFormat().resolvedOptions().timeZone;
        } catch {
            // Older browsers: the server falls back to UTC
        }
        return config;
    },
    (error) => {
        return Promise.reject(error);
    }
);

// response interceptor to handle responses globally
axiosInstance.interceptors.response.use(
    (response) => {
        return response;
    },
    (error) => {
        if (error.response) {
            const requestUrl = error.config?.url || '';
            const isAuthAttempt = AUTH_ATTEMPT_PATHS.some((p) => requestUrl.includes(p));

            // Expired/invalid session: clear it and send the user to log in again
            if (error.response.status === 401 && !isAuthAttempt) {
                localStorage.removeItem('token');
                localStorage.removeItem('user');
                if (window.location.pathname !== '/login') {
                    window.location.href = '/login';
                }
            }

            if (error.response.status === 500) {
                console.log('Server error occurred. Please try again later.');
            }
        } else if (error.code === 'ECONNABORTED') {
            console.log('Request timeout. Please try again.');
        }
        return Promise.reject(error);
    }
);

export default axiosInstance;