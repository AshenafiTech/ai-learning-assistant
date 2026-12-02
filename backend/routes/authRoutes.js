import express from 'express';
import { body, validationResult } from 'express-validator';
import {
    register,
    login,
    getProfile,
    updateProfile,
    changePassword
} from '../controllers/authController.js';
import protect from '../middleware/auth.js';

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
        .isLength({ min: 6 })
        .withMessage('Password must be at least 6 characters long'),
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
    validate,
];

const changePasswordValidation = [
    body('currentPassword').notEmpty().withMessage('Current password is required'),
    body('newPassword')
        .isLength({ min: 6 })
        .withMessage('New password must be at least 6 characters long'),
    validate,
];

// Public Routes
router.post('/register', registerValidation, register);
router.post('/login', loginValidation, login);

// Protected Routes
router.get('/profile', protect, getProfile);
router.put('/profile', protect, updateProfileValidation, updateProfile);
router.post('/change-password', protect, changePasswordValidation, changePassword);

export default router;
