const express = require('express');
const router = express.Router();
const taskController = require('../controllers/tasksController');
const authMiddleware = require('../middleware/authMiddleware');

// All task routes require authentication (middleware applied per route)
router.post('/tasks', authMiddleware, taskController.createTask);
router.get('/tasks', authMiddleware, taskController.getAllTasks);
router.get('/tasks/:id', authMiddleware, taskController.getTaskById);
router.put('/tasks/:id', authMiddleware, taskController.updateTaskById);
router.delete('/tasks/:id', authMiddleware, taskController.deleteTaskById);

// Comments sub-resource
router.post('/tasks/:id/comments', authMiddleware, taskController.addComment);
router.delete('/tasks/:id/comments/:commentId', authMiddleware, taskController.deleteComment);

// Attachments sub-resource
router.post('/tasks/:id/attachments', authMiddleware, taskController.addAttachment);
router.delete('/tasks/:id/attachments/:attachmentId', authMiddleware, taskController.deleteAttachment);

module.exports = router;
