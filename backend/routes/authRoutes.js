import express from 'express';
import { body, validationResult } from 'express-validator';
import {
    register,
    login,
    getProfile,
    updateProfile,
    changePassword,
    deleteAccount,
} from '../controllers/authController.js';
import protect from '../middleware/auth.js';
import { loginLimiter, registerLimiter, passwordLimiter } from '../middleware/rateLimit.js';

const router = express.Router();

// Return the first validation error in the API's standard error shape
const validate = (req, res, next) => {
    const errors = validationResult(req);
    if (errors.isEmpty()) return next();
    const message = errors.array()[0].msg;
    return res.status(400).json({ success: false, error: message, message, statusCode: 400 });
};

const emailField = (field = 'email') =>
    body(field)
        .trim()
        .toLowerCase()
        .isEmail()
        .withMessage('Please provide a valid email address');

const registerValidation = [
    body('username')
        .trim()
        .isLength({ min: 3, max: 30 })
        .withMessage('Username must be 3-30 characters long'),
    emailField(),
    body('password')
        .isLength({ min: 6, max: 128 })
        .withMessage('Password must be 6-128 characters long'),
    body('language').optional().isIn(['en', 'am']).withMessage('Unsupported language'),
    validate,
];

const loginValidation = [
    emailField(),
    body('password')
        .notEmpty()
        .withMessage('Password is required'),
    validate,
];

const updateProfileValidation = [
    body('username')
        .optional({ values: 'falsy' })
        .trim()
        .isLength({ min: 3, max: 30 })
        .withMessage('Username must be 3-30 characters long'),
    emailField().optional({ values: 'falsy' }),
    body('language').optional().isIn(['en', 'am']).withMessage('Unsupported language'),
    body('studyGoal').optional({ values: 'null' }).isIn(['driving', 'exit', 'notes', 'library']).withMessage('Unknown study goal'),
    body('examDepartment')
        .optional({ values: 'null' })
        .matches(/^[a-z0-9-]{1,80}$/)
        .withMessage('Unknown department'),
    validate,
];

const changePasswordValidation = [
    body('currentPassword').notEmpty().withMessage('Current password is required'),
    body('newPassword')
        .isLength({ min: 6, max: 128 })
        .withMessage('New password must be 6-128 characters long'),
    validate,
];

const deleteAccountValidation = [
    body('password').notEmpty().withMessage('Please enter your password to confirm'),
    validate,
];

// Public Routes
router.post('/register', registerLimiter, registerValidation, register);
router.post('/login', loginLimiter, loginValidation, login);

// Protected Routes
router.get('/profile', protect, getProfile);
router.put('/profile', protect, updateProfileValidation, updateProfile);
router.post('/change-password', protect, passwordLimiter, changePasswordValidation, changePassword);
router.delete('/account', protect, passwordLimiter, deleteAccountValidation, deleteAccount);

export default router;
