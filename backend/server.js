require('dotenv').config();

const express = require('express');
const cors = require('cors');
const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');
const crypto = require('crypto');
const Razorpay = require('razorpay');

const User = require('./User');
const Book = require('./Book');
const Order = require('./Order');

const app = express();
const PORT = process.env.PORT || 5000;
const MONGO_URI = process.env.MONGO_URI;
const AUTH_SECRET = process.env.AUTH_SECRET || process.env.RAZORPAY_KEY_SECRET || 'change_this_secret_in_env';

const razorpay = new Razorpay({
    key_id: process.env.RAZORPAY_KEY_ID,
    key_secret: process.env.RAZORPAY_KEY_SECRET
});

// Middleware
app.use(cors({
    origin: true,
    methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization']
}));
app.use(express.json());

// --- Token Helpers (Built-in Node crypto, zero extra packages) ---
function createToken(user) {
    const payload = Buffer.from(JSON.stringify({
        id: user._id.toString(),
        email: user.email,
        role: user.role,
        exp: Date.now() + 7 * 24 * 60 * 60 * 1000 // 7 days
    })).toString('base64url');

    const signature = crypto
        .createHmac('sha256', AUTH_SECRET)
        .update(payload)
        .digest('base64url');

    return `${payload}.${signature}`;
}

function verifyToken(token) {
    if (!token || !token.includes('.')) return null;
    const [payload, signature] = token.split('.');
    const expected = crypto
        .createHmac('sha256', AUTH_SECRET)
        .update(payload)
        .digest('base64url');

    if (signature !== expected) return null;
    const data = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'));
    if (data.exp < Date.now()) return null;
    return data;
}

function requireAuth(req, res, next) {
    const header = req.headers.authorization || '';
    const token = header.startsWith('Bearer ') ? header.slice(7) : null;
    const decoded = verifyToken(token);
    if (!decoded) {
        return res.status(401).json({ message: 'Please log in to continue.' });
    }
    req.user = decoded;
    next();
}

function requireAdmin(req, res, next) {
    requireAuth(req, res, () => {
        if (req.user.role !== 'admin') {
            return res.status(403).json({ message: 'Admin access required.' });
        }
        next();
    });
}

// --- Server-Side Discount Calculator ---
function calculatePricing(originalPrice, country) {
    const isIndia = String(country || '').trim().toLowerCase() === 'india';
    const discountPercent = isIndia ? 90 : 25;
    const finalPrice = Math.max(1, Math.round(originalPrice * (1 - discountPercent / 100)));
    return {
        originalPrice,
        discountPercent,
        finalPrice,
        regionLabel: isIndia ? 'Indian User (90% OFF)' : 'International User (25% OFF)'
    };
}

// --- Seed Owner/Admin Account from ENV on Startup ---
async function ensureOwnerAdmin() {
    const adminEmail = (process.env.ADMIN_EMAIL || '').trim().toLowerCase();
    const adminPassword = process.env.ADMIN_PASSWORD || '';
    if (!adminEmail || !adminPassword) return;

    const existing = await User.findOne({ email: adminEmail });
    if (!existing) {
        const hashedPassword = await bcrypt.hash(adminPassword, 10);
        await User.create({
            firstName: 'CCREST',
            lastName: 'Owner',
            email: adminEmail,
            phone: '0000000000',
            password: hashedPassword,
            country: 'India',
            role: 'admin'
        });
        console.log('Owner admin account initialized from environment variables.');
    } else if (existing.role !== 'admin') {
        existing.role = 'admin';
        await existing.save();
    }
}

// Connect to MongoDB
mongoose.connect(MONGO_URI)
    .then(async () => {
        console.log('MongoDB connected successfully!');
        await ensureOwnerAdmin();
    })
    .catch((error) => {
        console.error('MongoDB connection error:', error);
    });

// Health check
app.get('/', (req, res) => {
    res.send('CCREST Bookstore & Training API is running!');
});

app.get('/api/health', (req, res) => {
    res.json({ status: 'success', message: 'CCREST API is healthy' });
});

function isStrongPassword(password) {
    return (
        typeof password === 'string' &&
        password.length >= 8 &&
        /[A-Z]/.test(password) &&
        /[0-9]/.test(password) &&
        /[^A-Za-z0-9]/.test(password)
    );
}

// ================= AUTH ROUTES =================

// Register (Always creates role: 'user')
app.post('/api/register', async (req, res) => {
    try {
        const { firstName, lastName, email, phone, password, country } = req.body;

        if (!firstName || !lastName || !email || !phone || !password || !country) {
            return res.status(400).json({ message: 'Please fill in all required fields.' });
        }

        if (!isStrongPassword(password)) {
         return res.status(400).json({
             message: 'Password must be at least 8 characters and include 1 uppercase letter, 1 number, and 1 symbol (e.g., @, #, $).'
         });
     }

        const normalizedEmail = email.trim().toLowerCase();
        const existingUser = await User.findOne({ email: normalizedEmail });
        if (existingUser) {
            return res.status(409).json({ message: 'An account with this email already exists.' });
        }

        const hashedPassword = await bcrypt.hash(password, 10);
        const user = await User.create({
            firstName: firstName.trim(),
            lastName: lastName.trim(),
            email: normalizedEmail,
            phone: phone.trim(),
            password: hashedPassword,
            country: country.trim(),
            role: 'user'
        });

        const token = createToken(user);

        res.status(201).json({
            message: 'Registration successful!',
            token,
            user: {
                id: user._id,
                firstName: user.firstName,
                lastName: user.lastName,
                name: `${user.firstName} ${user.lastName}`,
                email: user.email,
                phone: user.phone,
                country: user.country,
                role: user.role
            }
        });
    } catch (error) {
        console.error('Registration error:', error);
        res.status(500).json({ message: 'Registration failed. Please try again.' });
    }
});

// Login
app.post('/api/login', async (req, res) => {
    try {
        const { email, password } = req.body;
        if (!email || !password) {
            return res.status(400).json({ message: 'Email and password are required.' });
        }

        const user = await User.findOne({ email: email.trim().toLowerCase() });
        if (!user) {
            return res.status(401).json({ message: 'Invalid email or password.' });
        }

        const isMatch = await bcrypt.compare(password, user.password);
        if (!isMatch) {
            return res.status(401).json({ message: 'Invalid email or password.' });
        }

        const token = createToken(user);

        res.json({
            message: 'Login successful!',
            token,
            user: {
                id: user._id,
                firstName: user.firstName,
                lastName: user.lastName,
                name: `${user.firstName} ${user.lastName}`,
                email: user.email,
                phone: user.phone,
                country: user.country,
                role: user.role
            }
        });
    } catch (error) {
        console.error('Login error:', error);
        res.status(500).json({ message: 'Login failed. Please try again.' });
    }
});


// Get Current Logged-in User Profile
app.get('/api/me', requireAuth, async (req, res) => {
    try {
        const user = await User.findById(req.user.id).select('-password');
        if (!user) return res.status(404).json({ message: 'User not found.' });
        res.json({
            id: user._id,
            firstName: user.firstName,
            lastName: user.lastName,
            name: `${user.firstName} ${user.lastName}`,
            email: user.email,
            phone: user.phone,
            country: user.country,
            role: user.role
        });
    } catch (error) {
        res.status(500).json({ message: 'Failed to fetch profile.' });
    }
});

// Forgot Password (Verify Email + Registered Phone Number)
app.post('/api/forgot-password', async (req, res) => {
    try {
        const { email, phone, newPassword } = req.body;

        if (!email || !phone || !newPassword) {
            return res.status(400).json({ message: 'Please enter your email, phone number, and new password.' });
        }

        if (!isStrongPassword(newPassword)) {
         return res.status(400).json({
             message: 'New password must be at least 8 characters and include 1 uppercase letter, 1 number, and 1 symbol (e.g., @, #, $).'
         });
     }

        const user = await User.findOne({ email: email.trim().toLowerCase() });
        if (!user) {
            return res.status(404).json({ message: 'No account found with this email address.' });
        }

        // Prevent resetting the owner/admin password via public form
        if (user.role === 'admin') {
            return res.status(403).json({ message: 'Owner password cannot be reset here.' });
        }

        // Normalize digits so "+91 9876543210" and "9876543210" both match cleanly
        const storedDigits = String(user.phone || '').replace(/\D/g, '');
        const inputDigits = String(phone || '').replace(/\D/g, '');

        const phoneMatches =
            storedDigits.length >= 7 &&
            inputDigits.length >= 7 &&
            (storedDigits === inputDigits ||
             storedDigits.endsWith(inputDigits) ||
             inputDigits.endsWith(storedDigits));

        if (!phoneMatches) {
            return res.status(400).json({ message: 'The phone number does not match this registered account.' });
        }

        user.password = await bcrypt.hash(newPassword, 10);
        await user.save();

        res.json({ message: 'Password reset successful! You can now log in.' });
    } catch (error) {
        console.error('Forgot password error:', error);
        res.status(500).json({ message: 'Failed to reset password. Please try again.' });
    }
});

// ================= BOOK ROUTES =================

// Public: Get all books (hides bookFileUrl until purchased)
app.get('/api/books', async (req, res) => {
    try {
        const books = await Book.find()
            .select('-bookFileUrl')
            .sort({ displayOrder: 1, createdAt: 1 });
        res.json(books);
    } catch (error) {
        res.status(500).json({ message: 'Failed to fetch books' });
    }
});

// Admin: Get all books including file URLs
app.get('/api/admin/books', requireAdmin, async (req, res) => {
    try {
        const books = await Book.find().sort({ displayOrder: 1, createdAt: 1 });
        res.json(books);
    } catch (error) {
        res.status(500).json({ message: 'Failed to fetch books' });
    }
});

// Admin: Create book
app.post('/api/books', requireAdmin, async (req, res) => {
    try {
        const { title, description, coverImage, originalPrice, category, status, featured, bookFileUrl, displayOrder } = req.body;
        if (!title || originalPrice === undefined) {
            return res.status(400).json({ message: 'Title and original price are required.' });
        }

        const book = await Book.create({
            title: title.trim(),
            description: description || '',
            coverImage: coverImage || 'assets/images/BOOK COVERS CCREST/Slide1.JPG',
            originalPrice: Number(originalPrice),
            category: category || 'Clinical Research',
            status: status || 'released',
            featured: Boolean(featured),
            bookFileUrl: bookFileUrl || '',
            displayOrder: Number(displayOrder) || 0
        });

        res.status(201).json({ message: 'Book added successfully', book });
    } catch (error) {
        res.status(500).json({ message: 'Failed to create book', error: error.message });
    }
});

// Admin: Update book
app.put('/api/books/:id', requireAdmin, async (req, res) => {
    try {
        const allowedFields = ['title', 'description', 'coverImage', 'originalPrice', 'category', 'status', 'featured', 'bookFileUrl', 'displayOrder'];
        const updates = {};
        for (const key of allowedFields) {
            if (req.body[key] !== undefined) updates[key] = req.body[key];
        }

        const updated = await Book.findByIdAndUpdate(req.params.id, { $set: updates }, { new: true, runValidators: true });
        if (!updated) return res.status(404).json({ message: 'Book not found' });

        res.json({ message: 'Book updated successfully', book: updated });
    } catch (error) {
        res.status(500).json({ message: 'Failed to update book', error: error.message });
    }
});

// Admin: Delete book
app.delete('/api/books/:id', requireAdmin, async (req, res) => {
    try {
        const deleted = await Book.findByIdAndDelete(req.params.id);
        if (!deleted) return res.status(404).json({ message: 'Book not found' });
        res.json({ message: 'Book deleted successfully' });
    } catch (error) {
        res.status(500).json({ message: 'Failed to delete book' });
    }
});

// Admin: Seed initial 14 CCREST books
app.post('/api/admin/seed-books', requireAdmin, async (req, res) => {
    try {
        const existingCount = await Book.countDocuments();
        if (existingCount > 0) {
            return res.status(400).json({ message: 'Books already exist in the database.' });
        }

        const initialBooks = [
            { title: 'CRA Complete Guide', status: 'released', originalPrice: 1000, coverImage: 'assets/images/BOOK COVERS CCREST/Slide1.JPG', displayOrder: 1, featured: true, description: 'Comprehensive industry manual for Clinical Research Associates covering site monitoring, SDV, protocol compliance, and regulatory documentation.' },
            { title: 'Medical Science Liaison (MSL) Complete Guide', status: 'released', originalPrice: 1000, coverImage: 'assets/images/BOOK COVERS CCREST/Slide2.JPG', displayOrder: 2, featured: true, description: 'Practical guide to KOL engagement, scientific exchange, medical affairs strategy, and field medical excellence.' },
            { title: 'Regulatory Affairs Complete Guide', status: 'released', originalPrice: 1000, coverImage: 'assets/images/BOOK COVERS CCREST/Slide3.JPG', displayOrder: 3, featured: true, description: 'End-to-end regulatory submission workflows for CDSCO, USFDA, EMA, CTD dossiers, and clinical trial approvals.' },
            { title: 'Clinical Data Management Complete Guide', status: 'coming_soon', originalPrice: 1000, coverImage: 'assets/images/BOOK COVERS CCREST/Slide4.JPG', displayOrder: 4, description: 'CRF design, EDC systems, database lock, edit checks, and CDISC standards.' },
            { title: 'Pharmacovigilance Complete Guide', status: 'coming_soon', originalPrice: 1000, coverImage: 'assets/images/BOOK COVERS CCREST/Slide5.JPG', displayOrder: 5, description: 'ICSR case processing, MedDRA coding, aggregate safety reports (PSUR/PBRER), and signal detection.' },
            { title: 'Clinical Trial Manager Complete Guide', status: 'coming_soon', originalPrice: 1000, coverImage: 'assets/images/BOOK COVERS CCREST/Slide6.JPG', displayOrder: 6, description: 'Study startup, vendor oversight, budget management, risk-based monitoring, and global trial leadership.' },
            { title: 'Medical and Scientific Writing Complete Guide', status: 'coming_soon', originalPrice: 1000, coverImage: 'assets/images/BOOK COVERS CCREST/Slide7.JPG', displayOrder: 7, description: 'Clinical study reports (CSR), protocols, investigator brochures, manuscripts, and regulatory writing.' },
            { title: 'Medical Affairs Complete Guide', status: 'coming_soon', originalPrice: 1000, coverImage: 'assets/images/BOOK COVERS CCREST/Slide8.JPG', displayOrder: 8, description: 'Evidence generation, publication planning, advisory boards, and medical strategy.' },
            { title: 'HealthTech and Clinical AI Complete Guide', status: 'coming_soon', originalPrice: 1000, coverImage: 'assets/images/BOOK COVERS CCREST/Slide9.JPG', displayOrder: 9, description: 'AI applications in patient recruitment, decentralized trials, digital biomarkers, and clinical analytics.' },
            { title: 'Clinical Research Business Development and Strategy Complete Guide', status: 'coming_soon', originalPrice: 1000, coverImage: 'assets/images/BOOK COVERS CCREST/Slide10.JPG', displayOrder: 10, description: 'CRO proposals, RFP responses, client acquisition, and strategic partnerships in clinical research.' },
            { title: 'Quality Assurance and Auditing Complete Guide', status: 'coming_soon', originalPrice: 1000, coverImage: 'assets/images/BOOK COVERS CCREST/Slide11.JPG', displayOrder: 11, description: 'GCP audits, CAPA management, inspection readiness, and SOP compliance.' },
            { title: 'Medical Device and Diagnostics Specialist Complete Guide', status: 'coming_soon', originalPrice: 1000, coverImage: 'assets/images/BOOK COVERS CCREST/Slide12.JPG', displayOrder: 12, description: 'ISO 14155, materiovigilance, MDR compliance, and clinical investigations for medical devices.' },
            { title: 'RRB Complete Guide', status: 'coming_soon', originalPrice: 1000, coverImage: 'assets/images/BOOK COVERS CCREST/Slide13.JPG', displayOrder: 13, description: 'Focused preparation manual for Railway Recruitment Board healthcare and pharmacy examinations.' },
            { title: 'Drug Inspector UPSC and State Complete Guide', status: 'coming_soon', originalPrice: 1000, coverImage: 'assets/images/BOOK COVERS CCREST/Slide14.JPG', displayOrder: 14, description: 'Complete syllabus coverage, pharmaceutical jurisprudence, and exam strategy for UPSC and State Drug Inspector exams.' }
        ];

        await Book.insertMany(initialBooks);
        res.status(201).json({ message: '14 CCREST books seeded successfully!' });
    } catch (error) {
        res.status(500).json({ message: 'Failed to seed books', error: error.message });
    }
});

// ================= PURCHASE & PAYMENT ROUTES =================

// Step 1: Create Order & Razorpay Order (Logged-in users only, server calculates discount)
app.post('/api/orders/create', requireAuth, async (req, res) => {
    try {
        const { bookId } = req.body;
        const user = await User.findById(req.user.id);
        if (!user) return res.status(404).json({ message: 'User account not found.' });

        const book = await Book.findById(bookId);
        if (!book) return res.status(404).json({ message: 'Book not found.' });
        if (book.status !== 'released') {
            return res.status(400).json({ message: 'This book is coming soon and not available for purchase yet.' });
        }

        // Prevent duplicate purchase
        const alreadyPurchased = await Order.findOne({
            userId: user._id,
            bookId: book._id,
            paymentStatus: 'Paid'
        });
        if (alreadyPurchased) {
            return res.status(400).json({ message: 'You have already purchased this book. Check My Books.' });
        }

        const pricing = calculatePricing(book.originalPrice, user.country);

        const order = await Order.create({
            userId: user._id,
            buyerName: `${user.firstName} ${user.lastName}`,
            buyerEmail: user.email,
            buyerPhone: user.phone,
            buyerCountry: user.country,
            bookId: book._id,
            bookTitle: book.title,
            originalPrice: pricing.originalPrice,
            discountPercent: pricing.discountPercent,
            finalPrice: pricing.finalPrice,
            paymentMethod: 'Razorpay',
            paymentStatus: 'Pending'
        });

        const rzpOrder = await razorpay.orders.create({
            amount: pricing.finalPrice * 100, // paise
            currency: 'INR',
            receipt: `order_${order._id}`
        });

        order.razorpayOrderId = rzpOrder.id;
        await order.save();

        res.status(201).json({
            orderId: rzpOrder.id,
            amount: rzpOrder.amount,
            currency: rzpOrder.currency,
            keyId: process.env.RAZORPAY_KEY_ID,
            dbOrderId: order._id,
            pricing,
            buyer: {
                name: order.buyerName,
                email: order.buyerEmail,
                phone: order.buyerPhone,
                country: order.buyerCountry
            }
        });
    } catch (error) {
        console.error('Create order error:', error);
        res.status(500).json({ message: 'Unable to initiate checkout. Please try again.' });
    }
});

// Step 2: Verify Razorpay Payment
app.post('/api/orders/verify', requireAuth, async (req, res) => {
    try {
        const { razorpay_order_id, razorpay_payment_id, razorpay_signature, dbOrderId } = req.body;

        const generatedSignature = crypto
            .createHmac('sha256', process.env.RAZORPAY_KEY_SECRET)
            .update(`${razorpay_order_id}|${razorpay_payment_id}`)
            .digest('hex');

        if (generatedSignature !== razorpay_signature) {
            return res.status(400).json({ message: 'Payment signature verification failed.' });
        }

        const order = await Order.findById(dbOrderId);
        if (!order) return res.status(404).json({ message: 'Order record not found.' });

        if (order.paymentStatus === 'Paid') {
            return res.json({ message: 'Payment already verified.', order });
        }

        order.paymentStatus = 'Paid';
        order.razorpayPaymentId = razorpay_payment_id;
        order.razorpayOrderId = razorpay_order_id;
        await order.save();

        res.json({ message: 'Payment verified! Book unlocked in My Books.', order });
    } catch (error) {
        console.error('Verify payment error:', error);
        res.status(500).json({ message: 'Payment verification failed.' });
    }
});

// Logged-in User: Get My Purchased Books
app.get('/api/my-books', requireAuth, async (req, res) => {
    try {
        const orders = await Order.find({
            userId: req.user.id,
            paymentStatus: 'Paid'
        })
            .populate('bookId', 'title description coverImage bookFileUrl category')
            .sort({ createdAt: -1 });

        res.json(orders);
    } catch (error) {
        res.status(500).json({ message: 'Failed to load your books.' });
    }
});

// ================= OWNER / ADMIN REPORTING ROUTES =================

// Admin: View all registered buyers/users
app.get('/api/admin/users', requireAdmin, async (req, res) => {
    try {
        const users = await User.find()
            .select('-password')
            .sort({ createdAt: -1 });
        res.json(users);
    } catch (error) {
        res.status(500).json({ message: 'Failed to fetch users.' });
    }
});

// Admin: View all orders & payment records
app.get('/api/admin/orders', requireAdmin, async (req, res) => {
    try {
        const orders = await Order.find().sort({ createdAt: -1 });
        res.json(orders);
    } catch (error) {
        res.status(500).json({ message: 'Failed to fetch orders.' });
    }
});

app.listen(PORT, '0.0.0.0', () => {
    console.log(`Server running on port ${PORT}`);
});