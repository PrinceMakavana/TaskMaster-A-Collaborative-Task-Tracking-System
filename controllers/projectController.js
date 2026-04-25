const Project = require('../models/projectModel');
const Team = require('../models/teamModel');

// ─────────────────────────────────────────────────────────────────────────────
// POST /teams/:teamId/projects
// Create a project under a team (admin or owner only).
// ─────────────────────────────────────────────────────────────────────────────
const createProject = async (req, res) => {
    try {
        const team = await Team.findById(req.params.teamId);

        if (!team) {
            return res.status(404).json({ error: 'Team not found.' });
        }

        if (!team.isAdminOrOwner(req.user.userId)) {
            return res.status(403).json({ error: 'Access denied. Only admins or owners can create projects.' });
        }

        const { name, description } = req.body;

        if (!name) {
            return res.status(400).json({ error: 'Project name is required.' });
        }

        const project = await Project.create({
            name,
            description,
            team: team._id,
            createdBy: req.user.userId,
        });

        res.status(201).json({ message: 'Project created successfully.', project });
    } catch (err) {
        res.status(500).json({ error: 'Failed to create project.', details: err.message });
    }
};

// ─────────────────────────────────────────────────────────────────────────────
// GET /teams/:teamId/projects
// List all projects for a team (team members only).
// ─────────────────────────────────────────────────────────────────────────────
const getProjectsByTeam = async (req, res) => {
    try {
        const team = await Team.findById(req.params.teamId);

        if (!team) {
            return res.status(404).json({ error: 'Team not found.' });
        }

        if (!team.isMember(req.user.userId)) {
            return res.status(403).json({ error: 'Access denied. You are not a member of this team.' });
        }

        const projects = await Project.find({ team: team._id }).populate('createdBy', 'name email');

        res.status(200).json({ count: projects.length, projects });
    } catch (err) {
        res.status(500).json({ error: 'Failed to fetch projects.', details: err.message });
    }
};

// ─────────────────────────────────────────────────────────────────────────────
// GET /projects/:id
// Get a single project by ID (team members only).
// ─────────────────────────────────────────────────────────────────────────────
const getProjectById = async (req, res) => {
    try {
        const project = await Project.findById(req.params.id)
            .populate('team', 'name members')
            .populate('createdBy', 'name email');

        if (!project) {
            return res.status(404).json({ error: 'Project not found.' });
        }

        // Check the user is a member of the project's team
        const team = await Team.findById(project.team._id);
        if (!team || !team.isMember(req.user.userId)) {
            return res.status(403).json({ error: 'Access denied. You are not a member of this team.' });
        }

        res.status(200).json({ project });
    } catch (err) {
        res.status(500).json({ error: 'Failed to fetch project.', details: err.message });
    }
};

// ─────────────────────────────────────────────────────────────────────────────
// PUT /projects/:id
// Update project name/description (admin or owner only).
// ─────────────────────────────────────────────────────────────────────────────
const updateProject = async (req, res) => {
    try {
        const project = await Project.findById(req.params.id);

        if (!project) {
            return res.status(404).json({ error: 'Project not found.' });
        }

        const team = await Team.findById(project.team);
        if (!team || !team.isAdminOrOwner(req.user.userId)) {
            return res.status(403).json({ error: 'Access denied. Only admins or owners can update projects.' });
        }

        const { name, description } = req.body;
        if (name !== undefined) project.name = name;
        if (description !== undefined) project.description = description;

        await project.save();

        res.status(200).json({ message: 'Project updated successfully.', project });
    } catch (err) {
        res.status(500).json({ error: 'Failed to update project.', details: err.message });
    }
};

// ─────────────────────────────────────────────────────────────────────────────
// DELETE /projects/:id
// Delete a project (owner only).
// ─────────────────────────────────────────────────────────────────────────────
const deleteProject = async (req, res) => {
    try {
        const project = await Project.findById(req.params.id);

        if (!project) {
            return res.status(404).json({ error: 'Project not found.' });
        }

        const team = await Team.findById(project.team);
        if (!team || team.getMemberRole(req.user.userId) !== 'owner') {
            return res.status(403).json({ error: 'Access denied. Only the team owner can delete projects.' });
        }

        await project.deleteOne();

        res.status(200).json({ message: 'Project deleted successfully.' });
    } catch (err) {
        res.status(500).json({ error: 'Failed to delete project.', details: err.message });
    }
};

module.exports = {
    createProject,
    getProjectsByTeam,
    getProjectById,
    updateProject,
    deleteProject,
};
