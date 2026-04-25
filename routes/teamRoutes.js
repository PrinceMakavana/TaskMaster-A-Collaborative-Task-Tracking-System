const express = require('express');
const router = express.Router();
const teamController = require('../controllers/teamController');
const authMiddleware = require('../middleware/authMiddleware');

// All team routes require authentication
router.post('/teams', authMiddleware, teamController.createTeam);
router.get('/teams', authMiddleware, teamController.getMyTeams);
router.get('/teams/:id', authMiddleware, teamController.getTeamById);
router.put('/teams/:id', authMiddleware, teamController.updateTeam);
router.post('/teams/:id/join', authMiddleware, teamController.joinTeam);
router.post('/teams/:id/leave', authMiddleware, teamController.leaveTeam);
router.delete('/teams/:id/members/:userId', authMiddleware, teamController.removeMember);
router.put('/teams/:id/members/:userId/role', authMiddleware, teamController.updateMemberRole);

module.exports = router;
