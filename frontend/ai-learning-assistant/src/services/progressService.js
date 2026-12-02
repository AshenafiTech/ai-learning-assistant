import { api } from "../lib/api";
import { API_PATHS } from "../utils/apiPaths";

// { overview, recentActivities }
const getDashboardData = () => api.get(API_PATHS.PROGRESS.GET_DASHBOARD).then((body) => body?.data || body);

const progressService = { getDashboardData };

export default progressService;
