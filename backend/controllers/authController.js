import jwt from "jsonwebtoken";
import User from "../models/User.js";
import Document from "../models/Document.js";
import Flashcard from "../models/Flashcard.js";
import Quiz from "../models/Quiz.js";
import ChatHistory from "../models/ChatHistory.js";
import StudyAsset, { audioUrls } from "../models/StudyAsset.js";
import QuizAttempt from "../models/QuizAttempt.js";
import Usage from "../models/Usage.js";
import ReviewLog from "../models/ReviewLog.js";
import PrepReport from "../models/PrepReport.js";
import { deleteBlobsQuietly } from "../utils/blob.js";
import { isValidTimezone } from "../utils/day.js";
import { isAdmin } from "../middleware/admin.js";

// Tokens carry the user's tokenVersion so they can be revoked by bumping it
const generateToken = (user) =>
    jwt.sign({ id: user._id, v: user.tokenVersion || 0 }, process.env.JWT_SECRET, {
        expiresIn: process.env.JWT_EXPIRE || '7d',
    });

const publicUser = (user) => ({
    id: user._id,
    username: user.username,
    email: user.email,
    profileImage: user.profileImage,
    language: user.language || 'en',
    timezone: user.timezone || 'UTC',
    studyGoal: user.studyGoal || null,
    examDepartment: user.examDepartment || null,
    // Shows the admin pages in the app; the API checks ADMIN_EMAILS on every admin request
    isAdmin: isAdmin(user),
    createdAt: user.createdAt,
    updatedAt: user.updatedAt,
});

const fail = (res, statusCode, message) =>
    res.status(statusCode).json({ success: false, error: message, message, statusCode });

// @desc Register a new user
// @route POST /api/auth/register
// @access Public
export const register = async (req, res, next) => {
    try {
        const { username, email, password, language } = req.body;
        const timezone = req.body.timezone || req.headers['x-timezone'];

        const userExists = await User.findOne({ $or: [{ email }, { username }] }).lean();
        if (userExists) {
            return fail(res, 400, userExists.email === email ? 'Email already registered' : 'Username already taken');
        }

        const user = await User.create({
            username,
            email,
            password,
            language: language === 'am' ? 'am' : 'en',
            timezone: isValidTimezone(timezone) ? timezone : 'UTC',
        });

        res.status(201).json({
            success: true,
            data: { user: publicUser(user), token: generateToken(user) },
            message: 'User registered successfully',
        });
    } catch (error) {
        next(error);
    }
};

// @desc Login user
// @route POST /api/auth/login
// @access Public
export const login = async (req, res, next) => {
    try {
        const { email, password } = req.body;

        const user = await User.findOne({ email }).select("+password");
        if (!user || !(await user.matchPassword(password))) {
            return fail(res, 401, "Invalid email or password");
        }

        const timezone = req.headers['x-timezone'];
        if (timezone && timezone !== user.timezone && isValidTimezone(timezone)) {
            user.timezone = timezone;
            await User.updateOne({ _id: user._id }, { timezone });
        }

        const payload = { user: publicUser(user), token: generateToken(user) };
        res.status(200).json({
            success: true,
            ...payload,       // legacy top-level shape used by the current frontend
            data: payload,
            message: 'User logged in successfully',
        });
    } catch (error) {
        next(error);
    }
};

// @desc Get user profile
// @route GET /api/auth/profile
// @access Private
export const getProfile = async (req, res) => {
    res.status(200).json({ success: true, data: publicUser(req.user) });
};

// @desc Update user profile
// @route PUT /api/auth/profile
// @access Private
export const updateProfile = async (req, res, next) => {
    try {
        const { username, email, profileImage, language, timezone, studyGoal, examDepartment } = req.body;
        const user = await User.findById(req.user._id);

        if ((username && username !== user.username) || (email && email !== user.email)) {
            const conflict = await User.findOne({
                _id: { $ne: user._id },
                $or: [
                    ...(username ? [{ username }] : []),
                    ...(email ? [{ email }] : []),
                ],
            }).lean();
            if (conflict) {
                return fail(res, 400, conflict.email === email ? 'Email already registered' : 'Username already taken');
            }
        }

        if (username) user.username = username;
        if (email) user.email = email;
        if (profileImage) user.profileImage = profileImage;
        if (language === 'en' || language === 'am') user.language = language;
        if (timezone && isValidTimezone(timezone)) user.timezone = timezone;
        if (studyGoal !== undefined) user.studyGoal = studyGoal || null;
        if (examDepartment !== undefined) user.examDepartment = examDepartment || null;

        await user.save();

        res.status(200).json({
            success: true,
            data: publicUser(user),
            message: 'Profile updated successfully',
        });
    } catch (error) {
        next(error);
    }
};

// @desc Change user password (signs out other sessions)
// @route POST /api/auth/change-password
// @access Private
export const changePassword = async (req, res, next) => {
    try {
        const { currentPassword, newPassword } = req.body;
        const user = await User.findById(req.user._id).select("+password");

        if (!(await user.matchPassword(currentPassword))) {
            return fail(res, 400, "Current password is incorrect");
        }

        user.password = newPassword;
        user.tokenVersion = (user.tokenVersion || 0) + 1; // invalidates every existing token
        await user.save();

        // Give this session a fresh token so it stays signed in
        res.status(200).json({
            success: true,
            data: { token: generateToken(user) },
            message: 'Password changed successfully',
        });
    } catch (error) {
        next(error);
    }
};

// @desc Permanently delete the account and all of its data and files
// @route DELETE /api/auth/account
// @access Private
export const deleteAccount = async (req, res, next) => {
    try {
        const user = await User.findById(req.user._id).select("+password");
        if (!(await user.matchPassword(req.body?.password || ''))) {
            return fail(res, 400, "Password is incorrect");
        }

        const userId = user._id;
        const documents = await Document.find({ userId }).select('filePath').lean();

        await deleteBlobsQuietly([...documents.map(d => d.filePath), ...(await audioUrls({ userId }))]);
        await Promise.all([
            Document.deleteMany({ userId }),
            Flashcard.deleteMany({ userId }),
            Quiz.deleteMany({ userId }),
            ChatHistory.deleteMany({ userId }),
            StudyAsset.deleteMany({ userId }),
            QuizAttempt.deleteMany({ userId }),
            Usage.deleteMany({ key: `u:${userId}` }),
            ReviewLog.deleteMany({ userId }),
            PrepReport.deleteMany({ userId }),
        ]);
        await User.deleteOne({ _id: userId });

        res.status(200).json({ success: true, message: 'Your account and all of its data have been deleted' });
    } catch (error) {
        next(error);
    }
};
