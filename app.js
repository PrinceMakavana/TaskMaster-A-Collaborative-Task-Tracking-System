const express = require('express');
const mongoose = require('mongoose');
const dotenv = require('dotenv');
dotenv.config();

const app = express();
const port = process.env.PORT || 3000;

// Middleware
const logger = require('./middleware/loggerMiddleware');
app.use(express.json());
app.use(logger);
app.use(express.urlencoded({ extended: true }));

// Routes
const taskRoutes = require('./routes/tasksRoutes');
const userRoutes = require('./routes/userRoutes');
const teamRoutes = require('./routes/teamRoutes');
const projectRoutes = require('./routes/projectRoutes');
app.use(taskRoutes);
app.use(userRoutes);
app.use(teamRoutes);
app.use(projectRoutes);

// Start server — only when run directly (not during tests)
if (require.main === module) {
    app.listen(port, () => {
        console.log(`🚀 TaskMaster API listening at http://localhost:${port}`);
    });
}

// MongoDB Connection (non-fatal — auth routes require DB, task routes work without it)
const MONGODB_URI = process.env.MONGODB_URI || '';

if (MONGODB_URI) {
    mongoose
        .connect(MONGODB_URI , {
            dbName: 'task-manager'
        })
        .then(() => {
            console.log('✅ Connected to MongoDB');
        })
        .catch((err) => {
            console.error('❌ MongoDB connection error:', err.message);
        });
} else {
    console.warn('⚠️  MONGODB_URI not set — auth routes unavailable.');
}

module.exports = app;