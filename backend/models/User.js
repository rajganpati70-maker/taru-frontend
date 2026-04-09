const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');

const certificateSchema = new mongoose.Schema({
    certificateId: {
        type: String,
        default: () => 'CERT-' + Date.now() + '-' + Math.random().toString(36).substr(2, 9)
    },
    certificateName: { type: String, required: true },
    description: { type: String, default: '' },
    issueDate: { type: Date, default: Date.now },
    filePath: { type: String },
    fileUrl: { type: String }
});

const formSubmissionSchema = new mongoose.Schema({
    formType: { type: String, required: true },
    formData: { type: mongoose.Schema.Types.Mixed },
    submittedAt: { type: Date, default: Date.now },
    status: {
        type: String,
        enum: ['pending', 'reviewed', 'approved', 'rejected'],
        default: 'pending'
    }
});

const userSchema = new mongoose.Schema({
    name: {
        type: String,
        required: true,
        trim: true,
        maxlength: 100
    },
    email: {
        type: String,
        required: true,
        unique: true,
        trim: true,
        lowercase: true
    },
    password: {
        type: String,
        minlength: 6,
        select: false
    },
    phone: {
        type: String,
        trim: true
    },
    college: {
        type: String,
        trim: true
    },
    year: {
        type: String,
        trim: true
    },
    profilePicture: {
        type: String,
        default: ''
    },
    bio: {
        type: String,
        default: '',
        maxlength: 500
    },
    role: {
        type: String,
        enum: ['user', 'admin'],
        default: 'user'
    },
    googleId: {
        type: String,
        sparse: true
    },
    firebaseUid: {
        type: String,
        sparse: true
    },
    authProvider: {
        type: String,
        enum: ['local', 'google', 'firebase'],
        default: 'local'
    },
    certificates: [certificateSchema],
    formSubmissions: [formSubmissionSchema],
    events: [{ type: String }],
    isActive: {
        type: Boolean,
        default: true
    },
    lastLogin: {
        type: Date
    },
    refreshToken: {
        type: String,
        select: false
    }
}, {
    timestamps: true
});

// Remove duplicate indexes - unique:true is already in field definition
userSchema.index({ role: 1 });

userSchema.pre('save', async function (next) {
    if (!this.isModified('password') || !this.password) return next();
    try {
        const salt = await bcrypt.genSalt(12);
        this.password = await bcrypt.hash(this.password, salt);
        next();
    } catch (error) {
        next(error);
    }
});

userSchema.methods.comparePassword = async function (candidatePassword) {
    if (!this.password) return false;
    return bcrypt.compare(candidatePassword, this.password);
};

userSchema.methods.toPublicJSON = function () {
    const obj = this.toObject();
    delete obj.password;
    delete obj.refreshToken;
    delete obj.__v;
    return obj;
};

const User = mongoose.model('User', userSchema);

module.exports = User;
