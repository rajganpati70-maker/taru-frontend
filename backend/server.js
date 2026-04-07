require('dotenv').config();
const express = require('express');
const cors = require('cors');
const path = require('path');
const connectDB = require('./config/db');

const authRoutes = require('./routes/auth');
const userRoutes = require('./routes/user');
const adminRoutes = require('./routes/admin');
const recruitmentRoutes = require('./routes/recruitment');

const app = express();

// Connect to MongoDB
connectDB();

// CORS Configuration - Allow all origins for development
app.use(cors({
    origin: true, // Allow all origins in development
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'DELETE', 'PATCH', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization', 'X-Requested-With']
}));

// Body parsers
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true, limit: '10mb' }));

// Static files
app.use('/uploads', express.static(path.join(__dirname, '../uploads')));

// Serve frontend static files
app.use(express.static(path.join(__dirname, '..')));

// API Routes
app.use('/api/auth', authRoutes);
app.use('/api/users', userRoutes);
app.use('/api/admin', adminRoutes);
app.use('/api/recruitment', recruitmentRoutes);

// Health check
app.get('/api/health', (req, res) => {
    res.json({
        success: true,
        message: 'TaruGuardians API is running',
        timestamp: new Date().toISOString()
    });
});

// Public config endpoint (exposes non-secret configuration to the frontend)
app.get('/api/config', (req, res) => {
    res.json({
        success: true,
        googleClientId: process.env.GOOGLE_CLIENT_ID || ''
    });
});

// Seed admin user on first run
const User = require('./models/User');
const seedAdmin = async () => {
    try {
        const adminEmail = process.env.ADMIN_EMAIL || 'admin@taruguardians.club';
        const existingAdmin = await User.findOne({ email: adminEmail });
        if (!existingAdmin) {
            const admin = new User({
                name: 'Admin',
                email: adminEmail,
                password: process.env.ADMIN_PASSWORD || 'admin123456',
                role: 'admin',
                authProvider: 'local',
                isActive: true
            });
            await admin.save();
            console.log('Admin user seeded successfully');
        }
    } catch (error) {
        console.error('Admin seed error:', error.message);
    }
};
seedAdmin();

// Error handling middleware
app.use((err, req, res, next) => {
    console.error('Server Error:', err);
    if (err.name === 'MulterError') {
        return res.status(400).json({
            success: false,
            message: err.code === 'LIMIT_FILE_SIZE'
                ? 'File too large. Maximum size is 5MB'
                : err.message
        });
    }
    res.status(500).json({
        success: false,
        message: 'Internal server error'
    });
});

// 404 handler for API routes
app.use('/api/*', (req, res) => {
    res.status(404).json({
        success: false,
        message: 'API endpoint not found'
    });
});

const PORT = process.env.PORT || 5000;
app.listen(PORT, () => {
    console.log(`TaruGuardians Server running on port ${PORT}`);
    console.log(`Environment: ${process.env.NODE_ENV || 'development'}`);
});

module.exports = app;
