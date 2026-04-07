const express = require('express');
const multer = require('multer');
const path = require('path');
const fs = require('fs');
const Recruitment = require('../models/Recruitment');
const { protect, adminOnly } = require('../middleware/auth');

const router = express.Router();

const uploadsDir = path.join(__dirname, '../../uploads/recruitment');
if (!fs.existsSync(uploadsDir)) {
    fs.mkdirSync(uploadsDir, { recursive: true });
}

const storage = multer.diskStorage({
    destination: (req, file, cb) => {
        cb(null, uploadsDir);
    },
    filename: (req, file, cb) => {
        const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1E9);
        cb(null, file.fieldname + '-' + uniqueSuffix + path.extname(file.originalname));
    }
});

const fileFilter = (req, file, cb) => {
    const allowedTypes = /pdf|jpg|jpeg|png|webp/;
    const extname = allowedTypes.test(path.extname(file.originalname).toLowerCase());
    const mimetype = allowedTypes.test(file.mimetype);
    
    if (extname && mimetype) {
        cb(null, true);
    } else {
        cb(new Error('Only PDF and image files are allowed'));
    }
};

const upload = multer({
    storage: storage,
    limits: { fileSize: 100 * 1024 * 1024 },
    fileFilter: fileFilter
});

// Public - anyone can apply (no auth required)
router.post('/apply', upload.fields([
    { name: 'samplePdf', maxCount: 1 },
    { name: 'certificate', maxCount: 1 }
]), async (req, res) => {
    try {
        const { name, email, phone, whatsapp, classRoll, department, year, position, whyJoin, otherInterests, roleSpecificData } = req.body;

        if (!name || !email || !phone || !whatsapp || !classRoll || !department || !year || !position || !whyJoin) {
            return res.status(400).json({
                success: false,
                message: 'All required fields must be filled'
            });
        }

        const existingApplication = await Recruitment.findOne({ email, position });
        if (existingApplication) {
            return res.status(400).json({
                success: false,
                message: `You have already applied for ${position}. You can apply for different positions.`
            });
        }

        const recruitmentData = {
            name,
            email,
            phone,
            whatsapp,
            classRoll,
            department,
            year,
            position,
            whyJoin,
            otherInterests: otherInterests ? (Array.isArray(otherInterests) ? otherInterests : [otherInterests]) : [],
            roleSpecificData: (() => {
                if (!roleSpecificData) return {};
                if (typeof roleSpecificData === 'object') return roleSpecificData;
                try {
                    return JSON.parse(roleSpecificData);
                } catch (e) {
                    console.log('roleSpecificData parse error:', e.message);
                    return {};
                }
            })()
        };

        // If user is authenticated, store their ID
        if (req.user) {
            recruitmentData.userId = req.user._id;
        }

        if (req.files) {
            if (req.files.samplePdf) {
                recruitmentData.files = {
                    ...recruitmentData.files,
                    samplePdf: '/uploads/recruitment/' + req.files.samplePdf[0].filename
                };
            }
            if (req.files.certificate) {
                recruitmentData.files = {
                    ...recruitmentData.files,
                    certificate: '/uploads/recruitment/' + req.files.certificate[0].filename
                };
            }
        }

        const application = new Recruitment(recruitmentData);
        await application.save();

        res.status(201).json({
            success: true,
            message: 'Application submitted successfully!',
            data: application
        });
    } catch (error) {
        console.error('Recruitment apply error:', error);
        res.status(500).json({
            success: false,
            message: error.message || 'Error submitting application'
        });
    }
});

router.get('/all', protect, adminOnly, async (req, res) => {
    try {
        const { position, status, search } = req.query;
        
        let query = {};
        
        if (position && position !== 'all') {
            query.position = position;
        }
        
        if (status && status !== 'all') {
            query.status = status;
        }
        
        if (search) {
            query.$or = [
                { name: { $regex: search, $options: 'i' } },
                { email: { $regex: search, $options: 'i' } },
                { classRoll: { $regex: search, $options: 'i' } },
                { department: { $regex: search, $options: 'i' } }
            ];
        }

        const applications = await Recruitment.find(query).sort({ submittedAt: -1 });
        
        const total = await Recruitment.countDocuments(query);
        
        const positionStats = await Recruitment.aggregate([
            { $group: { _id: '$position', count: { $sum: 1 } } }
        ]);

        res.json({
            success: true,
            data: applications,
            total,
            positionStats: positionStats.reduce((acc, curr) => {
                acc[curr._id] = curr.count;
                return acc;
            }, {})
        });
    } catch (error) {
        console.error('Get all applications error:', error);
        res.status(500).json({
            success: false,
            message: 'Error fetching applications'
        });
    }
});

router.get('/stats', protect, adminOnly, async (req, res) => {
    try {
        const total = await Recruitment.countDocuments();
        const byPosition = await Recruitment.aggregate([
            { $group: { _id: '$position', count: { $sum: 1 } } }
        ]);
        const byStatus = await Recruitment.aggregate([
            { $group: { _id: '$status', count: { $sum: 1 } } }
        ]);

        res.json({
            success: true,
            data: {
                total,
                byPosition: byPosition.reduce((acc, curr) => {
                    acc[curr._id] = curr.count;
                    return acc;
                }, {}),
                byStatus: byStatus.reduce((acc, curr) => {
                    acc[curr._id] = curr.count;
                    return acc;
                }, {})
            }
        });
    } catch (error) {
        console.error('Get stats error:', error);
        res.status(500).json({
            success: false,
            message: 'Error fetching stats'
        });
    }
});

router.get('/user/:email', protect, async (req, res) => {
    try {
        // Users can only view their own applications
        const user = req.user;
        if (user.email.toLowerCase() !== req.params.email.toLowerCase()) {
            return res.status(403).json({
                success: false,
                message: 'You can only view your own applications'
            });
        }
        
        const applications = await Recruitment.find({ email: req.params.email }).sort({ submittedAt: -1 });
        
        res.json({
            success: true,
            data: applications
        });
    } catch (error) {
        console.error('Get user applications error:', error);
        res.status(500).json({
            success: false,
            message: 'Error fetching applications'
        });
    }
});

router.get('/:id', async (req, res) => {
    try {
        const application = await Recruitment.findById(req.params.id);
        
        if (!application) {
            return res.status(404).json({
                success: false,
                message: 'Application not found'
            });
        }

        res.json({
            success: true,
            data: application
        });
    } catch (error) {
        console.error('Get application error:', error);
        res.status(500).json({
            success: false,
            message: 'Error fetching application'
        });
    }
});

router.put('/:id/status', protect, adminOnly, async (req, res) => {
    try {
        const { status } = req.body;
        
        if (!['pending', 'reviewed', 'approved', 'rejected'].includes(status)) {
            return res.status(400).json({
                success: false,
                message: 'Invalid status'
            });
        }

        const application = await Recruitment.findByIdAndUpdate(
            req.params.id,
            { status },
            { new: true }
        );

        if (!application) {
            return res.status(404).json({
                success: false,
                message: 'Application not found'
            });
        }

        res.json({
            success: true,
            message: 'Status updated',
            data: application
        });
    } catch (error) {
        console.error('Update status error:', error);
        res.status(500).json({
            success: false,
            message: 'Error updating status'
        });
    }
});

router.delete('/:id', async (req, res) => {
    try {
        const application = await Recruitment.findByIdAndDelete(req.params.id);
        
        if (!application) {
            return res.status(404).json({
                success: false,
                message: 'Application not found'
            });
        }

        res.json({
            success: true,
            message: 'Application deleted'
        });
    } catch (error) {
        console.error('Delete application error:', error);
        res.status(500).json({
            success: false,
            message: 'Error deleting application'
        });
    }
});

module.exports = router;