const mongoose = require('mongoose');

const commentSchema = new mongoose.Schema(
    {
        user: {
            type: mongoose.Schema.Types.ObjectId,
            ref: 'User',
            required: true,
        },
        text: {
            type: String,
            required: [true, 'Comment text is required'],
            trim: true,
        },
    },
    { timestamps: true }
);

const attachmentSchema = new mongoose.Schema(
    {
        filename: {
            type: String,
            required: [true, 'Filename is required'],
            trim: true,
        },
        url: {
            type: String,
            required: [true, 'Attachment URL is required'],
            trim: true,
        },
        uploadedBy: {
            type: mongoose.Schema.Types.ObjectId,
            ref: 'User',
            required: true,
        },
    },
    { timestamps: true }
);

const taskSchema = new mongoose.Schema(
    {
        title: {
            type: String,
            required: [true, 'Title is required'],
            trim: true,
        },
        description: {
            type: String,
            trim: true,
            default: '',
        },
        dueDate: {
            type: Date,
            default: null,
        },
        priority: {
            type: String,
            enum: ['low', 'medium', 'high'],
            default: 'medium',
        },
        completed: {
            type: Boolean,
            default: false,
        },
        tags: {
            type: [String],
            default: [],
        },
        createdBy: {
            type: mongoose.Schema.Types.ObjectId,
            ref: 'User',
            required: true,
        },
        // ── Collaboration fields ──────────────────────────────────────────
        project: {
            type: mongoose.Schema.Types.ObjectId,
            ref: 'Project',
            default: null,
        },
        assignedTo: {
            type: mongoose.Schema.Types.ObjectId,
            ref: 'User',
            default: null,
        },
        comments: {
            type: [commentSchema],
            default: [],
        },
        attachments: {
            type: [attachmentSchema],
            default: [],
        },
    },
    { timestamps: true }
);

// Compound index: faster filtering per-user and per-project
taskSchema.index({ createdBy: 1, completed: 1, priority: 1, dueDate: 1 });
taskSchema.index({ project: 1, assignedTo: 1 });

module.exports = mongoose.model('Task', taskSchema);