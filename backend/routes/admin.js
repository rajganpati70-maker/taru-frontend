const express = require('express');
const router = express.Router();
const User = require('../models/User');
const Recruitment = require('../models/Recruitment');
const { protect, adminOnly } = require('../middleware/auth');

// All admin routes require authentication + admin role
router.use(protect);
router.use(adminOnly);

// GET /api/admin/stats
router.get('/stats', async (req, res) => {
    try {
        const totalUsers = await User.countDocuments();
        const activeUsers = await User.countDocuments({ isActive: true });
        const googleUsers = await User.countDocuments({ authProvider: 'google' });
        const localUsers = await User.countDocuments({ authProvider: 'local' });

        const totalRecruitment = await Recruitment.countDocuments();
        const recruitmentStats = await Recruitment.aggregate([
            { $group: { _id: '$status', count: { $sum: 1 } } }
        ]);
        const recByStatus = recruitmentStats.reduce((acc, curr) => {
            acc[curr._id] = curr.count;
            return acc;
        }, {});

        const recentUsers = await User.find()
            .sort({ createdAt: -1 })
            .limit(5)
            .select('name email profilePicture createdAt authProvider');

        res.json({
            success: true,
            stats: {
                totalUsers,
                activeUsers,
                inactiveUsers: totalUsers - activeUsers,
                googleUsers,
                localUsers,
                totalRecruitment,
                recruitmentPending: recByStatus.pending || 0,
                recruitmentReviewed: recByStatus.reviewed || 0,
                recruitmentApproved: recByStatus.approved || 0,
                recentUsers
            }
        });
    } catch (error) {
        console.error('Admin stats error:', error);
        res.status(500).json({ success: false, message: 'Server error' });
    }
});

// GET /api/admin/users
router.get('/users', async (req, res) => {
    try {
        const { page = 1, limit = 20, search, role, status } = req.query;
        const query = {};

        if (search) {
            query.$or = [
                { name: { $regex: search, $options: 'i' } },
                { email: { $regex: search, $options: 'i' } },
                { college: { $regex: search, $options: 'i' } }
            ];
        }

        if (role) query.role = role;
        if (status === 'active') query.isActive = true;
        if (status === 'inactive') query.isActive = false;

        const total = await User.countDocuments(query);
        const users = await User.find(query)
            .sort({ createdAt: -1 })
            .skip((page - 1) * limit)
            .limit(parseInt(limit))
            .select('-__v');

        res.json({
            success: true,
            users,
            pagination: {
                total,
                page: parseInt(page),
                pages: Math.ceil(total / limit),
                limit: parseInt(limit)
            }
        });
    } catch (error) {
        res.status(500).json({ success: false, message: 'Server error' });
    }
});

// GET /api/admin/users/:id
router.get('/users/:id', async (req, res) => {
    try {
        const user = await User.findById(req.params.id);
        if (!user) {
            return res.status(404).json({ success: false, message: 'User not found' });
        }
        res.json({ success: true, user: user.toPublicJSON() });
    } catch (error) {
        res.status(500).json({ success: false, message: 'Server error' });
    }
});

// PUT /api/admin/users/:id
router.put('/users/:id', async (req, res) => {
    try {
        const { role, isActive } = req.body;
        const updateData = {};

        if (role && ['user', 'admin'].includes(role)) updateData.role = role;
        if (typeof isActive === 'boolean') updateData.isActive = isActive;

        const user = await User.findByIdAndUpdate(
            req.params.id,
            { $set: updateData },
            { new: true }
        );

        if (!user) {
            return res.status(404).json({ success: false, message: 'User not found' });
        }

        res.json({
            success: true,
            message: 'User updated successfully',
            user: user.toPublicJSON()
        });
    } catch (error) {
        res.status(500).json({ success: false, message: 'Server error' });
    }
});

// DELETE /api/admin/users/:id
router.delete('/users/:id', async (req, res) => {
    try {
        if (req.params.id === req.user._id.toString()) {
            return res.status(400).json({
                success: false,
                message: 'You cannot delete your own account'
            });
        }

        const user = await User.findByIdAndDelete(req.params.id);
        if (!user) {
            return res.status(404).json({ success: false, message: 'User not found' });
        }

        res.json({
            success: true,
            message: 'User deleted successfully'
        });
    } catch (error) {
        res.status(500).json({ success: false, message: 'Server error' });
    }
});

// GET /api/admin/submissions
router.get('/submissions', async (req, res) => {
    try {
        const { page = 1, limit = 20, status } = req.query;

        const users = await User.find(
            { 'formSubmissions.0': { $exists: true } }
        ).select('name email formSubmissions');

        let allSubmissions = [];
        users.forEach(user => {
            user.formSubmissions.forEach(sub => {
                allSubmissions.push({
                    _id: sub._id,
                    userId: user._id,
                    userName: user.name,
                    userEmail: user.email,
                    formType: sub.formType,
                    formData: sub.formData,
                    submittedAt: sub.submittedAt,
                    status: sub.status
                });
            });
        });

        if (status) {
            allSubmissions = allSubmissions.filter(s => s.status === status);
        }

        allSubmissions.sort((a, b) => new Date(b.submittedAt) - new Date(a.submittedAt));

        const total = allSubmissions.length;
        const start = (page - 1) * limit;
        const paginatedSubmissions = allSubmissions.slice(start, start + parseInt(limit));

        res.json({
            success: true,
            submissions: paginatedSubmissions,
            pagination: {
                total,
                page: parseInt(page),
                pages: Math.ceil(total / limit),
                limit: parseInt(limit)
            }
        });
    } catch (error) {
        res.status(500).json({ success: false, message: 'Server error' });
    }
});

// PUT /api/admin/submissions/:userId/:submissionId
router.put('/submissions/:userId/:submissionId', async (req, res) => {
    try {
        const { status } = req.body;
        if (!['pending', 'reviewed', 'approved', 'rejected'].includes(status)) {
            return res.status(400).json({
                success: false,
                message: 'Invalid status'
            });
        }

        const user = await User.findById(req.params.userId);
        if (!user) {
            return res.status(404).json({ success: false, message: 'User not found' });
        }

        const submission = user.formSubmissions.id(req.params.submissionId);
        if (!submission) {
            return res.status(404).json({ success: false, message: 'Submission not found' });
        }

        submission.status = status;
        await user.save();

        res.json({
            success: true,
            message: 'Submission status updated',
            submission
        });
    } catch (error) {
        res.status(500).json({ success: false, message: 'Server error' });
    }
});

module.exports = router;
