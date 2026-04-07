const mongoose = require('mongoose');

const recruitmentSchema = new mongoose.Schema({
    userId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User',
        required: false
    },
    name: {
        type: String,
        required: true,
        trim: true
    },
    email: {
        type: String,
        required: true,
        trim: true,
        lowercase: true
    },
    phone: {
        type: String,
        required: true,
        trim: true
    },
    whatsapp: {
        type: String,
        required: true,
        trim: true
    },
    classRoll: {
        type: String,
        required: true,
        trim: true
    },
    department: {
        type: String,
        required: true,
        trim: true
    },
    year: {
        type: String,
        required: true,
        enum: ['1st', '2nd', '3rd', '4th']
    },
    position: {
        type: String,
        required: true,
        enum: ['Public Relation', 'Photographer/Videographer', 'Web/App Developer', 'Graphics Designer', 'Content Writer', 'Video Editor']
    },
    whyJoin: {
        type: String,
        required: true
    },
    otherInterests: [{
        type: String,
        enum: ['Public Relation', 'Photographer/Videographer', 'Web/App Developer', 'Graphics Designer', 'Content Writer', 'Video Editor']
    }],
    roleSpecificData: {
        type: mongoose.Schema.Types.Mixed,
        default: {}
    },
    files: {
        samplePdf: { type: String },
        certificate: { type: String }
    },
    status: {
        type: String,
        enum: ['pending', 'reviewed', 'approved', 'rejected'],
        default: 'pending'
    },
    submittedAt: {
        type: Date,
        default: Date.now
    }
}, {
    timestamps: true
});

recruitmentSchema.index({ email: 1 });
recruitmentSchema.index({ position: 1 });
recruitmentSchema.index({ status: 1 });

const Recruitment = mongoose.model('Recruitment', recruitmentSchema);

module.exports = Recruitment;