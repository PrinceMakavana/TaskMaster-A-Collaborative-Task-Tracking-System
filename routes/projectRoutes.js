const express = require('express');
const router = express.Router();
const projectController = require('../controllers/projectController');
const authMiddleware = require('../middleware/authMiddleware');

// All project routes require authentication

// Team-scoped project routes
router.post('/teams/:teamId/projects', authMiddleware, projectController.createProject);
router.get('/teams/:teamId/projects', authMiddleware, projectController.getProjectsByTeam);

// Project-level routes
router.get('/projects/:id', authMiddleware, projectController.getProjectById);
router.put('/projects/:id', authMiddleware, projectController.updateProject);
router.delete('/projects/:id', authMiddleware, projectController.deleteProject);

module.exports = router;
