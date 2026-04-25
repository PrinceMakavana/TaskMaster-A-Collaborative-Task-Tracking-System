const Team = require('../models/teamModel');

// ─────────────────────────────────────────────────────────────────────────────
// POST /teams
// Create a new team. Creator is automatically added as 'owner'.
// ─────────────────────────────────────────────────────────────────────────────
const createTeam = async (req, res) => {
    try {
        const { name, description } = req.body;

        if (!name) {
            return res.status(400).json({ error: 'Team name is required.' });
        }

        const team = await Team.create({
            name,
            description,
            createdBy: req.user.userId,
            members: [{ user: req.user.userId, role: 'owner' }],
        });

        res.status(201).json({ message: 'Team created successfully.', team });
    } catch (err) {
        res.status(500).json({ error: 'Failed to create team.', details: err.message });
    }
};

// ─────────────────────────────────────────────────────────────────────────────
// GET /teams
// List all teams the current user is a member of.
// ─────────────────────────────────────────────────────────────────────────────
const getMyTeams = async (req, res) => {
    try {
        const teams = await Team.find({ 'members.user': req.user.userId })
            .populate('createdBy', 'name email')
            .populate('members.user', 'name email');

        res.status(200).json({ count: teams.length, teams });
    } catch (err) {
        res.status(500).json({ error: 'Failed to fetch teams.', details: err.message });
    }
};

// ─────────────────────────────────────────────────────────────────────────────
// GET /teams/:id
// Get a single team by ID (caller must be a member).
// ─────────────────────────────────────────────────────────────────────────────
const getTeamById = async (req, res) => {
    try {
        const team = await Team.findById(req.params.id)
            .populate('createdBy', 'name email')
            .populate('members.user', 'name email');

        if (!team) {
            return res.status(404).json({ error: 'Team not found.' });
        }

        if (!team.isMember(req.user.userId)) {
            return res.status(403).json({ error: 'Access denied. You are not a member of this team.' });
        }

        res.status(200).json({ team });
    } catch (err) {
        res.status(500).json({ error: 'Failed to fetch team.', details: err.message });
    }
};

// ─────────────────────────────────────────────────────────────────────────────
// PUT /teams/:id
// Update team name/description (admin or owner only).
// ─────────────────────────────────────────────────────────────────────────────
const updateTeam = async (req, res) => {
    try {
        const team = await Team.findById(req.params.id);

        if (!team) {
            return res.status(404).json({ error: 'Team not found.' });
        }

        if (!team.isAdminOrOwner(req.user.userId)) {
            return res.status(403).json({ error: 'Access denied. Only admins or owners can update team details.' });
        }

        const { name, description } = req.body;
        if (name !== undefined) team.name = name;
        if (description !== undefined) team.description = description;

        await team.save();

        res.status(200).json({ message: 'Team updated successfully.', team });
    } catch (err) {
        res.status(500).json({ error: 'Failed to update team.', details: err.message });
    }
};

// ─────────────────────────────────────────────────────────────────────────────
// POST /teams/:id/join
// Join a team as a 'member' using the teamId (simple join flow).
// ─────────────────────────────────────────────────────────────────────────────
const joinTeam = async (req, res) => {
    try {
        const team = await Team.findById(req.params.id);

        if (!team) {
            return res.status(404).json({ error: 'Team not found.' });
        }

        if (team.isMember(req.user.userId)) {
            return res.status(409).json({ error: 'You are already a member of this team.' });
        }

        team.members.push({ user: req.user.userId, role: 'member' });
        await team.save();

        res.status(200).json({ message: 'Successfully joined the team.', team });
    } catch (err) {
        res.status(500).json({ error: 'Failed to join team.', details: err.message });
    }
};

// ─────────────────────────────────────────────────────────────────────────────
// POST /teams/:id/leave
// Leave a team. The owner cannot leave (must transfer ownership or delete team).
// ─────────────────────────────────────────────────────────────────────────────
const leaveTeam = async (req, res) => {
    try {
        const team = await Team.findById(req.params.id);

        if (!team) {
            return res.status(404).json({ error: 'Team not found.' });
        }

        if (!team.isMember(req.user.userId)) {
            return res.status(400).json({ error: 'You are not a member of this team.' });
        }

        if (team.getMemberRole(req.user.userId) === 'owner') {
            return res.status(400).json({
                error: 'Owners cannot leave their team. Transfer ownership or delete the team.',
            });
        }

        team.members = team.members.filter((m) => m.user.toString() !== req.user.userId.toString());
        await team.save();

        res.status(200).json({ message: 'You have left the team.' });
    } catch (err) {
        res.status(500).json({ error: 'Failed to leave team.', details: err.message });
    }
};

// ─────────────────────────────────────────────────────────────────────────────
// DELETE /teams/:id/members/:userId
// Remove a member from the team (admin or owner only).
// ─────────────────────────────────────────────────────────────────────────────
const removeMember = async (req, res) => {
    try {
        const team = await Team.findById(req.params.id);

        if (!team) {
            return res.status(404).json({ error: 'Team not found.' });
        }

        if (!team.isAdminOrOwner(req.user.userId)) {
            return res.status(403).json({ error: 'Access denied. Only admins or owners can remove members.' });
        }

        const targetUserId = req.params.userId;

        if (!team.isMember(targetUserId)) {
            return res.status(404).json({ error: 'User is not a member of this team.' });
        }

        // Prevent removing the owner
        if (team.getMemberRole(targetUserId) === 'owner') {
            return res.status(400).json({ error: 'The team owner cannot be removed.' });
        }

        team.members = team.members.filter((m) => m.user.toString() !== targetUserId.toString());
        await team.save();

        res.status(200).json({ message: 'Member removed successfully.' });
    } catch (err) {
        res.status(500).json({ error: 'Failed to remove member.', details: err.message });
    }
};

// ─────────────────────────────────────────────────────────────────────────────
// PUT /teams/:id/members/:userId/role
// Update a member's role (owner only).
// ─────────────────────────────────────────────────────────────────────────────
const updateMemberRole = async (req, res) => {
    try {
        const team = await Team.findById(req.params.id);

        if (!team) {
            return res.status(404).json({ error: 'Team not found.' });
        }

        // Only the owner can change roles
        if (team.getMemberRole(req.user.userId) !== 'owner') {
            return res.status(403).json({ error: 'Access denied. Only the team owner can update roles.' });
        }

        const { role } = req.body;
        const validRoles = ['admin', 'member'];
        if (!validRoles.includes(role)) {
            return res.status(400).json({ error: `Invalid role. Must be one of: ${validRoles.join(', ')}` });
        }

        const targetUserId = req.params.userId;
        const member = team.members.find((m) => (m.user._id || m.user).toString() === targetUserId.toString());

        if (!member) {
            return res.status(404).json({ error: 'User is not a member of this team.' });
        }

        // Prevent changing the owner's own role
        if (member.role === 'owner') {
            return res.status(400).json({ error: 'The owner role cannot be changed.' });
        }

        member.role = role;
        await team.save();

        res.status(200).json({ message: 'Member role updated successfully.', team });
    } catch (err) {
        res.status(500).json({ error: 'Failed to update member role.', details: err.message });
    }
};

module.exports = {
    createTeam,
    getMyTeams,
    getTeamById,
    updateTeam,
    joinTeam,
    leaveTeam,
    removeMember,
    updateMemberRole,
};
