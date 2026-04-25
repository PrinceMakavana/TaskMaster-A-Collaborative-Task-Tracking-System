const jwt = require('jsonwebtoken');
const User = require('../models/userModel');

// Helper — generate a signed JWT for a user document
const generateToken = (user) => {
    return jwt.sign(
        { userId: user._id, email: user.email, role: user.role },
        process.env.JWT_SECRET,
        { expiresIn: process.env.JWT_EXPIRES_IN || '7d' }
    );
};

/**
 * POST /users/register
 * Register a new user account.
 * Body: { name, email, password }
 */
const registerUser = async (req, res) => {
    try {
        const { name, email, password } = req.body;

        // Validate required fields
        if (!name || !email || !password) {
            return res.status(400).json({ error: 'Name, email, and password are required.' });
        }

        // Check for duplicate email
        const existing = await User.findOne({ email: email.toLowerCase() });
        if (existing) {
            return res.status(409).json({ error: 'An account with this email already exists.' });
        }

        // Create user — password is hashed by the pre-save hook
        const user = await User.create({ name, email, password });

        const token = generateToken(user);

        res.status(201).json({
            message: 'User registered successfully.',
            token,
            user: {
                id: user._id,
                name: user.name,
                email: user.email,
                role: user.role,
            },
        });
    } catch (err) {
        res.status(500).json({ error: 'Registration failed.', details: err.message });
    }
};

/**
 * POST /users/login
 * Authenticate a user and return a JWT.
 * Body: { email, password }
 */
const loginUser = async (req, res) => {
    try {
        const { email, password } = req.body;

        if (!email || !password) {
            return res.status(400).json({ error: 'Email and password are required.' });
        }

        // Find user — include password field for comparison (excluded by default)
        const user = await User.findOne({ email: email.toLowerCase() }).select('+password');
        if (!user) {
            return res.status(401).json({ error: 'Invalid email or password.' });
        }

        const isMatch = await user.comparePassword(password);
        if (!isMatch) {
            return res.status(401).json({ error: 'Invalid email or password.' });
        }

        const token = generateToken(user);

        res.status(200).json({
            message: 'Login successful.',
            token,
            user: {
                id: user._id,
                name: user.name,
                email: user.email,
                role: user.role,
            },
        });
    } catch (err) {
        res.status(500).json({ error: 'Login failed.', details: err.message });
    }
};

/**
 * GET /users/profile
 * Get the authenticated user's profile.
 * Requires: Authorization: Bearer <token>
 */
const getProfile = async (req, res) => {
    try {
        const user = await User.findById(req.user.userId).select('-password');
        if (!user) {
            return res.status(404).json({ error: 'User not found.' });
        }

        res.status(200).json({ user });
    } catch (err) {
        res.status(500).json({ error: 'Could not fetch profile.', details: err.message });
    }
};

/**
 * PUT /users/profile
 * Update the authenticated user's name and/or email.
 * Requires: Authorization: Bearer <token>
 * Body: { name?, email? }
 */
const updateProfile = async (req, res) => {
    try {
        const { name, email } = req.body;

        // Build update object with only allowed fields
        const updates = {};
        if (name) updates.name = name.trim();
        if (email) {
            // Check new email is not already taken by another user
            const emailTaken = await User.findOne({
                email: email.toLowerCase(),
                _id: { $ne: req.user.userId },
            });
            if (emailTaken) {
                return res.status(409).json({ error: 'Email is already in use by another account.' });
            }
            updates.email = email.toLowerCase().trim();
        }

        if (Object.keys(updates).length === 0) {
            return res.status(400).json({ error: 'Provide at least one field to update (name or email).' });
        }

        const user = await User.findByIdAndUpdate(req.user.userId, updates, {
            new: true,
            runValidators: true,
        }).select('-password');

        if (!user) {
            return res.status(404).json({ error: 'User not found.' });
        }

        res.status(200).json({ message: 'Profile updated successfully.', user });
    } catch (err) {
        res.status(500).json({ error: 'Could not update profile.', details: err.message });
    }
};

module.exports = {
    registerUser,
    loginUser,
    getProfile,
    updateProfile,
};
