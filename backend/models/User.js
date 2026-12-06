import mongoose from "mongoose";
import bcrypt from "bcryptjs";

const userSchema = new mongoose.Schema({
    username: {
        type: String,
        required: [true, 'Please provide a username'],
        unique: true,
        trim: true,
        minlength: [3, 'Username must be at least 3 characters long'],
    },
    email: {
        type: String,
        required: [true, 'Please provide an email address'],
        unique: true,
        lowercase: true,
        match: [/^\S+@\S+\.\S+$/, 'Please provide a valid email address'],
    },
    password : {
        type: String,
        required: [true, 'Please provide a password'],
        minlength: [6, 'Password must be at least 6 characters long'],
        select: false,
    },
    profileImage: {
        type: String,
        default: null,
    },
    // Language for the UI and for AI-generated study material
    language: {
        type: String,
        enum: ['en', 'am'],
        default: 'en',
    },
    // IANA time zone (e.g. "Africa/Addis_Ababa"); defines the user's "day" for quotas and streaks
    // What they chose on "What are you preparing for?" (null until they choose)
    studyGoal: {
        type: String,
        enum: ['driving', 'exit', 'notes', 'library', null],
        default: null,
    },
    // University department for the exit exam (a key from the app's department list)
    examDepartment: {
        type: String,
        default: null,
        maxlength: 80,
    },
    timezone: {
        type: String,
        default: 'UTC',
    },
    // Incremented to invalidate all existing login tokens (e.g. after a password change)
    tokenVersion: {
        type: Number,
        default: 0,
    },
}, {
    timestamps: true,
});

userSchema.methods.matchPassword = async function(enteredPassword) {
    return await bcrypt.compare(enteredPassword, this.password);
};

// Hash password when it is newly set or modified
// Use async middleware without `next` per Mongoose >=6 conventions
userSchema.pre('save', async function() {
    if (!this.isModified('password')) return;

    const salt = await bcrypt.genSalt(10);
    this.password = await bcrypt.hash(this.password, salt);
});

const User = mongoose.model('User', userSchema);

export default User;
