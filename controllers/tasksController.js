const Task = require('../models/tasksModel');
const Team = require('../models/teamModel');
const Project = require('../models/projectModel');

/**
 * Normalise a date string to a JS Date object.
 * Accepts: DD/MM/YYYY  |  YYYY-MM-DD  |  any value new Date() can parse.
 * Returns null if the string is falsy, throws if the result is invalid.
 */
const parseDate = (value) => {
    if (!value) return null;

    let iso = value;

    // Detect DD/MM/YYYY and convert to YYYY-MM-DD
    if (/^\d{2}\/\d{2}\/\d{4}$/.test(value)) {
        const [day, month, year] = value.split('/');
        iso = `${year}-${month}-${day}`;
    }

    const date = new Date(iso);
    if (isNaN(date.getTime())) {
        const err = new Error(`Invalid date: "${value}". Use YYYY-MM-DD or DD/MM/YYYY.`);
        err.statusCode = 400;
        throw err;
    }
    return date;
};

/**
 * Safely extract a string ID from either a plain ObjectId or a populated document.
 * @param {ObjectId|Document} ref
 */
const extractId = (ref) => {
    if (!ref) return '';
    return (ref._id || ref).toString();
};

/**
 * Check if the current user can access a task:
 *  - The task creator, OR
 *  - The assigned user, OR
 *  - An admin/owner of the task's project team
 */
const canAccessTask = async (task, userId) => {
    const uid = userId.toString();
    if (extractId(task.createdBy) === uid) return true;
    if (task.assignedTo && extractId(task.assignedTo) === uid) return true;

    if (task.project) {
        const projectId = extractId(task.project) || task.project;
        const project = await Project.findById(projectId);
        if (project) {
            const team = await Team.findById(project.team);
            if (team && team.isAdminOrOwner(userId)) return true;
        }
    }
    return false;
};

// ─────────────────────────────────────────────────────────────────────────────
// GET /tasks
// Returns tasks owned by or assigned to the authenticated user.
//
// Query params:
//   completed    boolean     ?completed=true
//   priority     string      ?priority=high
//   dueBefore    ISO date    ?dueBefore=2025-12-31
//   dueAfter     ISO date    ?dueAfter=2025-01-01
//   search       string      ?search=keyword  (matches title or description)
//   sortBy       string      ?sortBy=dueDate  (dueDate | priority | createdAt | title)
//   order        string      ?order=asc       (asc | desc, default: asc)
//   project      ObjectId    ?project=<projectId>
//   assignedTo   ObjectId    ?assignedTo=<userId>
// ─────────────────────────────────────────────────────────────────────────────
const getAllTasks = async (req, res) => {
    try {
        const { completed, priority, dueBefore, dueAfter, search, sortBy, order, project, assignedTo } = req.query;

        // Base filter: tasks the user created OR is assigned to
        const filter = {
            $or: [{ createdBy: req.user.userId }, { assignedTo: req.user.userId }],
        };

        // Filter: completed status
        if (completed !== undefined) {
            filter.completed = completed === 'true';
        }

        // Filter: priority level
        const validPriorities = ['low', 'medium', 'high'];
        if (priority) {
            if (!validPriorities.includes(priority)) {
                return res.status(400).json({ error: `Invalid priority. Must be one of: ${validPriorities.join(', ')}` });
            }
            filter.priority = priority;
        }

        // Filter: dueDate range
        if (dueBefore || dueAfter) {
            filter.dueDate = {};
            if (dueAfter) filter.dueDate.$gte = new Date(dueAfter);
            if (dueBefore) filter.dueDate.$lte = new Date(dueBefore);
        }

        // Filter: text search on title and description (case-insensitive regex)
        if (search) {
            const regex = new RegExp(search, 'i');
            filter.$or = [{ title: regex }, { description: regex }];
        }

        // Filter: project
        if (project) {
            filter.project = project;
        }

        // Filter: assignedTo
        if (assignedTo) {
            filter.assignedTo = assignedTo;
        }

        // Sort
        const allowedSortFields = ['dueDate', 'priority', 'createdAt', 'title'];
        const sortField = allowedSortFields.includes(sortBy) ? sortBy : 'createdAt';
        const sortOrder = order === 'desc' ? -1 : 1;
        const sort = { [sortField]: sortOrder };

        const tasks = await Task.find(filter)
            .sort(sort)
            .populate('assignedTo', 'name email')
            .populate('project', 'name')
            .populate('createdBy', 'name email');

        res.status(200).json({ count: tasks.length, tasks });
    } catch (err) {
        res.status(500).json({ error: 'Failed to fetch tasks.', details: err.message });
    }
};

// ─────────────────────────────────────────────────────────────────────────────
// POST /tasks
// Create a new task. Supports optional project + assignedTo.
// Body: { title, description?, dueDate?, priority?, tags?, project?, assignedTo? }
// ─────────────────────────────────────────────────────────────────────────────
const createTask = async (req, res) => {
    try {
        const { title, description, dueDate, priority, tags, project, assignedTo } = req.body;

        if (!title) {
            return res.status(400).json({ error: 'Title is required.' });
        }

        // Validate date
        let parsedDate;
        try {
            parsedDate = parseDate(dueDate);
        } catch (dateErr) {
            return res.status(400).json({ error: dateErr.message });
        }

        // If project is provided, validate user is a team member and assignee is also a team member
        if (project) {
            const proj = await Project.findById(project);
            if (!proj) {
                return res.status(404).json({ error: 'Project not found.' });
            }
            const team = await Team.findById(proj.team);
            if (!team || !team.isMember(req.user.userId)) {
                return res.status(403).json({ error: 'Access denied. You are not a member of this project\'s team.' });
            }
            if (assignedTo && !team.isMember(assignedTo)) {
                return res.status(400).json({ error: 'assignedTo user is not a member of the project\'s team.' });
            }
        }

        const task = await Task.create({
            title,
            description,
            dueDate: parsedDate,
            priority,
            tags,
            createdBy: req.user.userId,
            project: project || null,
            assignedTo: assignedTo || null,
        });

        res.status(201).json({ message: 'Task created successfully.', task });
    } catch (err) {
        res.status(500).json({ error: 'Failed to create task.', details: err.message });
    }
};

// ─────────────────────────────────────────────────────────────────────────────
// GET /tasks/:id
// Get a specific task. Accessible by creator, assignee, or team admin/owner.
// ─────────────────────────────────────────────────────────────────────────────
const getTaskById = async (req, res) => {
    try {
        const task = await Task.findById(req.params.id)
            .populate('assignedTo', 'name email')
            .populate('project', 'name')
            .populate('createdBy', 'name email')
            .populate('comments.user', 'name email')
            .populate('attachments.uploadedBy', 'name email');

        if (!task) {
            return res.status(404).json({ error: 'Task not found.' });
        }

        if (!(await canAccessTask(task, req.user.userId))) {
            return res.status(403).json({ error: 'Access denied.' });
        }

        res.status(200).json({ task });
    } catch (err) {
        if (err.kind === 'ObjectId') {
            return res.status(400).json({ error: 'Invalid task ID format.' });
        }
        res.status(500).json({ error: 'Failed to fetch task.', details: err.message });
    }
};

// ─────────────────────────────────────────────────────────────────────────────
// PUT /tasks/:id
// Update a task. Creator or team admin/owner can update.
// Body: { title?, description?, dueDate?, priority?, completed?, tags?, assignedTo? }
// ─────────────────────────────────────────────────────────────────────────────
const updateTaskById = async (req, res) => {
    try {
        const task = await Task.findById(req.params.id);

        if (!task) {
            return res.status(404).json({ error: 'Task not found.' });
        }

        if (!(await canAccessTask(task, req.user.userId))) {
            return res.status(403).json({ error: 'Access denied.' });
        }

        const { title, description, dueDate, priority, completed, tags, assignedTo } = req.body;

        // Build only the provided fields
        const updates = {};
        if (title !== undefined) updates.title = title;
        if (description !== undefined) updates.description = description;
        if (priority !== undefined) updates.priority = priority;
        if (completed !== undefined) updates.completed = completed;
        if (tags !== undefined) updates.tags = tags;
        if (assignedTo !== undefined) updates.assignedTo = assignedTo || null;

        if (dueDate !== undefined) {
            try {
                updates.dueDate = parseDate(dueDate);
            } catch (dateErr) {
                return res.status(400).json({ error: dateErr.message });
            }
        }

        if (Object.keys(updates).length === 0) {
            return res.status(400).json({ error: 'Provide at least one field to update.' });
        }

        const updatedTask = await Task.findByIdAndUpdate(req.params.id, updates, {
            new: true,
            runValidators: true,
        })
            .populate('assignedTo', 'name email')
            .populate('project', 'name');

        res.status(200).json({ message: 'Task updated successfully.', task: updatedTask });
    } catch (err) {
        if (err.kind === 'ObjectId') {
            return res.status(400).json({ error: 'Invalid task ID format.' });
        }
        res.status(500).json({ error: 'Failed to update task.', details: err.message });
    }
};

// ─────────────────────────────────────────────────────────────────────────────
// DELETE /tasks/:id
// Delete a task (creator or team owner only).
// ─────────────────────────────────────────────────────────────────────────────
const deleteTaskById = async (req, res) => {
    try {
        const task = await Task.findById(req.params.id);

        if (!task) {
            return res.status(404).json({ error: 'Task not found.' });
        }

        if (!(await canAccessTask(task, req.user.userId))) {
            return res.status(403).json({ error: 'Access denied.' });
        }

        await task.deleteOne();

        res.status(200).json({ message: 'Task deleted successfully.' });
    } catch (err) {
        if (err.kind === 'ObjectId') {
            return res.status(400).json({ error: 'Invalid task ID format.' });
        }
        res.status(500).json({ error: 'Failed to delete task.', details: err.message });
    }
};

// ─────────────────────────────────────────────────────────────────────────────
// POST /tasks/:id/comments
// Add a comment to a task. Any user who can access the task can comment.
// Body: { text }
// ─────────────────────────────────────────────────────────────────────────────
const addComment = async (req, res) => {
    try {
        const task = await Task.findById(req.params.id);

        if (!task) {
            return res.status(404).json({ error: 'Task not found.' });
        }

        if (!(await canAccessTask(task, req.user.userId))) {
            return res.status(403).json({ error: 'Access denied.' });
        }

        const { text } = req.body;
        if (!text || !text.trim()) {
            return res.status(400).json({ error: 'Comment text is required.' });
        }

        task.comments.push({ user: req.user.userId, text: text.trim() });
        await task.save();

        // Return the newly added comment
        const newComment = task.comments[task.comments.length - 1];
        res.status(201).json({ message: 'Comment added successfully.', comment: newComment });
    } catch (err) {
        res.status(500).json({ error: 'Failed to add comment.', details: err.message });
    }
};

// ─────────────────────────────────────────────────────────────────────────────
// DELETE /tasks/:id/comments/:commentId
// Delete a comment. Only the comment author or task creator can delete.
// ─────────────────────────────────────────────────────────────────────────────
const deleteComment = async (req, res) => {
    try {
        const task = await Task.findById(req.params.id);

        if (!task) {
            return res.status(404).json({ error: 'Task not found.' });
        }

        const comment = task.comments.id(req.params.commentId);
        if (!comment) {
            return res.status(404).json({ error: 'Comment not found.' });
        }

        const isCommentAuthor = comment.user.toString() === req.user.userId.toString();
        const isTaskOwner = task.createdBy.toString() === req.user.userId.toString();

        if (!isCommentAuthor && !isTaskOwner) {
            return res.status(403).json({ error: 'Access denied. You can only delete your own comments.' });
        }

        comment.deleteOne();
        await task.save();

        res.status(200).json({ message: 'Comment deleted successfully.' });
    } catch (err) {
        res.status(500).json({ error: 'Failed to delete comment.', details: err.message });
    }
};

// ─────────────────────────────────────────────────────────────────────────────
// POST /tasks/:id/attachments
// Add an attachment (metadata only) to a task.
// Body: { filename, url }
// ─────────────────────────────────────────────────────────────────────────────
const addAttachment = async (req, res) => {
    try {
        const task = await Task.findById(req.params.id);

        if (!task) {
            return res.status(404).json({ error: 'Task not found.' });
        }

        if (!(await canAccessTask(task, req.user.userId))) {
            return res.status(403).json({ error: 'Access denied.' });
        }

        const { filename, url } = req.body;
        if (!filename || !url) {
            return res.status(400).json({ error: 'Both filename and url are required.' });
        }

        task.attachments.push({ filename, url, uploadedBy: req.user.userId });
        await task.save();

        const newAttachment = task.attachments[task.attachments.length - 1];
        res.status(201).json({ message: 'Attachment added successfully.', attachment: newAttachment });
    } catch (err) {
        res.status(500).json({ error: 'Failed to add attachment.', details: err.message });
    }
};

// ─────────────────────────────────────────────────────────────────────────────
// DELETE /tasks/:id/attachments/:attachmentId
// Delete an attachment. Only the uploader or task creator can delete.
// ─────────────────────────────────────────────────────────────────────────────
const deleteAttachment = async (req, res) => {
    try {
        const task = await Task.findById(req.params.id);

        if (!task) {
            return res.status(404).json({ error: 'Task not found.' });
        }

        const attachment = task.attachments.id(req.params.attachmentId);
        if (!attachment) {
            return res.status(404).json({ error: 'Attachment not found.' });
        }

        const isUploader = attachment.uploadedBy.toString() === req.user.userId.toString();
        const isTaskOwner = task.createdBy.toString() === req.user.userId.toString();

        if (!isUploader && !isTaskOwner) {
            return res.status(403).json({ error: 'Access denied. You can only delete your own attachments.' });
        }

        attachment.deleteOne();
        await task.save();

        res.status(200).json({ message: 'Attachment deleted successfully.' });
    } catch (err) {
        res.status(500).json({ error: 'Failed to delete attachment.', details: err.message });
    }
};

module.exports = {
    getAllTasks,
    createTask,
    getTaskById,
    updateTaskById,
    deleteTaskById,
    addComment,
    deleteComment,
    addAttachment,
    deleteAttachment,
};
