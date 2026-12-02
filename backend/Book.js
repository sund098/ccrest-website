const mongoose = require('mongoose');

const bookSchema = new mongoose.Schema({
    title: {
        type: String,
        required: true,
        trim: true
    },
    description: {
        type: String,
        default: ''
    },
    coverImage: {
        type: String,
        default: 'assets/images/BOOK COVERS CCREST/Slide1.JPG'
    },
    originalPrice: {
        type: Number,
        required: true,
        min: 0
    },
    category: {
        type: String,
        default: 'Clinical Research'
    },
    status: {
        type: String,
        enum: ['released', 'coming_soon'],
        default: 'released'
    },
    featured: {
        type: Boolean,
        default: false
    },
    bookFileUrl: {
        type: String,
        default: ''
    },
    displayOrder: {
        type: Number,
        default: 0
    }
}, {
    timestamps: true
});

module.exports = mongoose.model('Book', bookSchema);