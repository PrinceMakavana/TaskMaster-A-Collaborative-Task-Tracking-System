const mongoose = require('mongoose');

const memberSchema = new mongoose.Schema(
    {
        user: {
            type: mongoose.Schema.Types.ObjectId,
            ref: 'User',
            required: true,
        },
        role: {
            type: String,
            enum: ['owner', 'admin', 'member'],
            default: 'member',
        },
    },
    { _id: false }
);

const teamSchema = new mongoose.Schema(
    {
        name: {
            type: String,
            required: [true, 'Team name is required'],
            trim: true,
        },
        description: {
            type: String,
            trim: true,
            default: '',
        },
        createdBy: {
            type: mongoose.Schema.Types.ObjectId,
            ref: 'User',
            required: true,
        },
        members: {
            type: [memberSchema],
            default: [],
        },
    },
    { timestamps: true }
);

// Index for fast membership lookups
teamSchema.index({ 'members.user': 1 });

/**
 * Safely extract string ID from either a plain ObjectId or a populated User doc.
 * @param {ObjectId|Document} userRef
 */
const extractId = (userRef) => {
    if (!userRef) return '';
    return (userRef._id || userRef).toString();
};

/**
 * Check if a userId is a member of this team.
 * Works whether members are populated or not.
 * @param {string|ObjectId} userId
 */
teamSchema.methods.isMember = function (userId) {
    const uid = userId.toString();
    return this.members.some((m) => extractId(m.user) === uid);
};

/**
 * Check if a userId has admin or owner role.
 * @param {string|ObjectId} userId
 */
teamSchema.methods.isAdminOrOwner = function (userId) {
    const uid = userId.toString();
    return this.members.some(
        (m) => extractId(m.user) === uid && ['admin', 'owner'].includes(m.role)
    );
};

/**
 * Get the role of a member, or null if not a member.
 * @param {string|ObjectId} userId
 */
teamSchema.methods.getMemberRole = function (userId) {
    const uid = userId.toString();
    const member = this.members.find((m) => extractId(m.user) === uid);
    return member ? member.role : null;
};

module.exports = mongoose.model('Team', teamSchema);
