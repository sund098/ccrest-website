// Automatically uses local backend when running on localhost/127.0.0.1, and Render in production
const API_BASE = (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1')
    ? 'http://localhost:5000/api'
    : 'https://ccrest-website.onrender.com/api';

let currentUser = null;
let authToken = null;
let allBooks = [];
let activeFilter = 'all';

// Fallback 14 books (used if MongoDB hasn't been seeded yet)
const FALLBACK_BOOKS = [
    { _id: '1', title: 'CRA Complete Guide', status: 'released', originalPrice: 1000, coverImage: 'assets/images/BOOK COVERS CCREST/Slide1.JPG', description: 'Comprehensive industry manual for Clinical Research Associates covering site monitoring, SDV, protocol compliance, and regulatory documentation.' },
    { _id: '2', title: 'Medical Science Liaison (MSL) Complete Guide', status: 'released', originalPrice: 1000, coverImage: 'assets/images/BOOK COVERS CCREST/Slide2.JPG', description: 'Practical guide to KOL engagement, scientific exchange, medical affairs strategy, and field medical excellence.' },
    { _id: '3', title: 'Regulatory Affairs Complete Guide', status: 'released', originalPrice: 1000, coverImage: 'assets/images/BOOK COVERS CCREST/Slide3.JPG', description: 'End-to-end regulatory submission workflows for CDSCO, USFDA, EMA, CTD dossiers, and clinical trial approvals.' },
    { _id: '4', title: 'Clinical Data Management Complete Guide', status: 'coming_soon', originalPrice: 1000, coverImage: 'assets/images/BOOK COVERS CCREST/Slide4.JPG', description: 'CRF design, EDC systems, database lock, edit checks, and CDISC standards.' },
    { _id: '5', title: 'Pharmacovigilance Complete Guide', status: 'coming_soon', originalPrice: 1000, coverImage: 'assets/images/BOOK COVERS CCREST/Slide5.JPG', description: 'ICSR case processing, MedDRA coding, aggregate safety reports (PSUR/PBRER), and signal detection.' },
    { _id: '6', title: 'Clinical Trial Manager Complete Guide', status: 'coming_soon', originalPrice: 1000, coverImage: 'assets/images/BOOK COVERS CCREST/Slide6.JPG', description: 'Study startup, vendor oversight, budget management, risk-based monitoring, and global trial leadership.' },
    { _id: '7', title: 'Medical and Scientific Writing Complete Guide', status: 'coming_soon', originalPrice: 1000, coverImage: 'assets/images/BOOK COVERS CCREST/Slide7.JPG', description: 'Clinical study reports (CSR), protocols, investigator brochures, manuscripts, and regulatory writing.' },
    { _id: '8', title: 'Medical Affairs Complete Guide', status: 'coming_soon', originalPrice: 1000, coverImage: 'assets/images/BOOK COVERS CCREST/Slide8.JPG', description: 'Evidence generation, publication planning, advisory boards, and medical strategy.' },
    { _id: '9', title: 'HealthTech and Clinical AI Complete Guide', status: 'coming_soon', originalPrice: 1000, coverImage: 'assets/images/BOOK COVERS CCREST/Slide9.JPG', description: 'AI applications in patient recruitment, decentralized trials, digital biomarkers, and clinical analytics.' },
    { _id: '10', title: 'Clinical Research Business Development and Strategy Complete Guide', status: 'coming_soon', originalPrice: 1000, coverImage: 'assets/images/BOOK COVERS CCREST/Slide10.JPG', description: 'CRO proposals, RFP responses, client acquisition, and strategic partnerships in clinical research.' },
    { _id: '11', title: 'Quality Assurance and Auditing Complete Guide', status: 'coming_soon', originalPrice: 1000, coverImage: 'assets/images/BOOK COVERS CCREST/Slide11.JPG', description: 'GCP audits, CAPA management, inspection readiness, and SOP compliance.' },
    { _id: '12', title: 'Medical Device and Diagnostics Specialist Complete Guide', status: 'coming_soon', originalPrice: 1000, coverImage: 'assets/images/BOOK COVERS CCREST/Slide12.JPG', description: 'ISO 14155, materiovigilance, MDR compliance, and clinical investigations for medical devices.' },
    { _id: '13', title: 'RRB Complete Guide', status: 'coming_soon', originalPrice: 1000, coverImage: 'assets/images/BOOK COVERS CCREST/Slide13.JPG', description: 'Focused preparation manual for Railway Recruitment Board healthcare and pharmacy examinations.' },
    { _id: '14', title: 'Drug Inspector UPSC and State Complete Guide', status: 'coming_soon', originalPrice: 1000, coverImage: 'assets/images/BOOK COVERS CCREST/Slide14.JPG', description: 'Complete syllabus coverage, pharmaceutical jurisprudence, and exam strategy for UPSC and State Drug Inspector exams.' }
];

// --- Initialize App ---
document.addEventListener('DOMContentLoaded', () => {
    restoreSession();
    loadBooks();
});

function restoreSession() {
    const savedUser = localStorage.getItem('ccrest_user');
    const savedToken = localStorage.getItem('ccrest_token');
    if (savedUser && savedToken) {
        currentUser = JSON.parse(savedUser);
        authToken = savedToken;
    }
    updateAuthUI();
}

function updateAuthUI() {
    const navAuthArea = document.getElementById('nav-auth-area');
    const navMyBooks = document.getElementById('nav-my-books');
    const navMyProfile = document.getElementById('nav-my-profile');
    const navAdmin = document.getElementById('nav-admin');
    const banner = document.getElementById('pricing-status-banner');

    if (currentUser) {
        const isIndia = String(currentUser.country || '').trim().toLowerCase() === 'india';
        const discountText = isIndia ? '90% Indian User Discount Active' : '25% International User Discount Active';

        navAuthArea.innerHTML = `
            <button type="button" onclick="openProfileModal()" title="View My Profile"
                style="background:#f1f5f9; border:1px solid #cbd5e1; border-radius:999px; padding:6px 14px; font-size:13px; font-weight:700; color:#0F2744; cursor:pointer;">
                <i class="fa-solid fa-user" style="margin-right:6px; color:#b45309;"></i>Hi, ${escapeHTML(currentUser.firstName || currentUser.name)} (${escapeHTML(currentUser.country)})
            </button>
            <button class="btn btn-outline" onclick="logoutUser()">Logout</button>
        `;

       const isAdmin = currentUser.role === 'admin';
        if (isAdmin) {
            navMyBooks.classList.add('hidden');
            navAdmin.classList.remove('hidden');
        } else {
            navMyBooks.classList.remove('hidden');
            navAdmin.classList.add('hidden');
        }
        if (navMyProfile) navMyProfile.classList.remove('hidden');

        if (banner) {
            banner.textContent = `Logged in as ${currentUser.name} (${currentUser.country}) — ${discountText}!`;
        }
    } 
    else {
        navAuthArea.innerHTML = `
            <button class="btn btn-outline" onclick="openAuthModal('login')">Login</button>
            <button class="btn btn-primary" onclick="openAuthModal('register')">Register</button>
        `;
        navMyBooks.classList.add('hidden');
        if (navMyProfile) navMyProfile.classList.add('hidden');
        navAdmin.classList.add('hidden');

        if (banner) {
            banner.textContent = 'Log in or register to see your personalized country discount and purchase released books.';
        }
    }
}


const INR_PER_USD = 83;

// --- Pricing Helper (USD by default; INR only when Indian user logs in) ---
function getDisplayPricing(originalPriceInr) {
    const isLoggedIn = Boolean(currentUser);
    const isIndia = isLoggedIn && String(currentUser.country || '').trim().toLowerCase() === 'india';

    if (isIndia) {
        const discountPercent = 90;
        const finalPrice = Math.max(1, Math.round(originalPriceInr * 0.10));
        return {
            hasDiscount: true,
            symbol: '₹',
            originalPrice: originalPriceInr,
            finalPrice,
            discountPercent,
            isIndia: true
        };
    }

    // Default for guests & international users: USD ($)
    const originalUsd = Math.max(1, Math.round(originalPriceInr / INR_PER_USD));
    if (!isLoggedIn) {
        return {
            hasDiscount: false,
            symbol: '$',
            originalPrice: originalUsd,
            finalPrice: originalUsd,
            discountPercent: 0,
            isIndia: false
        };
    }

    const discountPercent = 25;
    const finalUsd = Math.max(1, Math.round(originalUsd * 0.75));
    return {
        hasDiscount: true,
        symbol: '$',
        originalPrice: originalUsd,
        finalPrice: finalUsd,
        discountPercent,
        isIndia: false
    };
}

// --- Load & Render Books ---
async function loadBooks() {
    // 1. Render fallback books immediately so visitors never wait
    if (!allBooks.length) {
        allBooks = FALLBACK_BOOKS;
        filterBooks();
    }

    // 2. Sync live books from MongoDB in the background
    try {
        const res = await fetch(`${API_BASE}/books`);
        if (!res.ok) throw new Error('Failed to load books');
        const data = await res.json();
        if (data.length > 0) {
            allBooks = data;
            filterBooks();
        }
    } catch (err) {
        console.warn('Using fallback book list:', err.message);
    }
}

function setBookFilter(filter, btn) {
    activeFilter = filter;
    document.querySelectorAll('.filter-btn').forEach(b => b.classList.remove('active'));
    if (btn) btn.classList.add('active');
    filterBooks();
}


function filterBooks() {
    const search = (document.getElementById('book-search').value || '').trim().toLowerCase();
    const filtered = allBooks.filter(book => {
        const matchesStatus = activeFilter === 'all' || book.status === activeFilter;
        const matchesSearch = !search ||
            book.title.toLowerCase().includes(search) ||
            (book.description || '').toLowerCase().includes(search);
        return matchesStatus && matchesSearch;
    });
    renderBooks(filtered);
}

function renderBooks(books) {
    const grid = document.getElementById('books-grid');
    if (!books.length) {
        grid.innerHTML = `<p style="grid-column:1/-1; text-align:center; color:#64748b;">No books match your search.</p>`;
        return;
    }

    grid.innerHTML = books.map(book => {
        const isReleased = book.status === 'released';
        const isAdmin = currentUser && currentUser.role === 'admin';
        const pricing = getDisplayPricing(book.originalPrice);

        const priceHTML = pricing.hasDiscount
         ? `<span class="price-strike">${pricing.symbol}${pricing.originalPrice}</span>
            <span class="price-discounted">${pricing.symbol}${pricing.finalPrice}</span>
            <span class="discount-tag">${pricing.discountPercent}% OFF</span>`
         : `<span class="price-original">${pricing.symbol}${pricing.originalPrice}</span>
            <div style="font-size:12px; color:#64748b; margin-top:2px;">Login for 90% (India) or 25% (Intl) OFF</div>`;

     return `
         <div class="book-card hover-pop">
             <div class="book-cover-wrap">
                 <img src="${escapeHTML(book.coverImage)}" alt="${escapeHTML(book.title)}"
                      onerror="this.onerror=null; this.src='assets/images/course-intro.jpg';">
                 <span class="status-pill status-${book.status}">
                     ${isReleased ? 'Successfully Released' : 'Coming Soon'}
                 </span>
             </div>
             <div class="book-body">
                 <div class="book-title">${escapeHTML(book.title)}</div>
                 <p style="font-size:13px; color:#475569; line-height:1.45; margin:6px 0 10px; display:-webkit-box; -webkit-line-clamp:3; -webkit-box-orient:vertical; overflow:hidden;">
                     ${escapeHTML(book.description || 'Comprehensive CCREST industry guide.')}
                 </p>
                 <div class="book-price-box">${priceHTML}</div>
                 <div style="display:flex; gap:8px; margin-top:auto;">
                     <button class="btn btn-outline" style="flex:1;" onclick="openBookDetails('${book._id}')">View Details</button>
                     ${!isReleased
                         ? `<button class="btn btn-disabled" style="flex:1;" disabled>Coming Soon</button>`
                         : isAdmin
                             ? `<button class="btn btn-disabled" style="flex:1;" disabled>Owner Preview</button>`
                             : `<button class="btn btn-gold" style="flex:1;" onclick="startPurchase('${book._id}')">
                                    ${currentUser ? `Buy (${pricing.symbol}${pricing.finalPrice})` : 'Buy Now'}
                                </button>`
                     }
                 </div>
             </div>
         </div>
     `;
    }).join('');
}

// --- Book Details Modal ---
function openBookDetails(bookId) {
    const book = allBooks.find(b => b._id === bookId);
    if (!book) return;

    const isReleased = book.status === 'released';
    const isAdmin = currentUser && currentUser.role === 'admin';
    const pricing = getDisplayPricing(book.originalPrice);

    const priceSummary = pricing.hasDiscount
     ? `<p><strong>Original Price:</strong> <span class="price-strike">${pricing.symbol}${pricing.originalPrice}</span></p>
        <p><strong>Your Discounted Price (${pricing.discountPercent}% OFF):</strong> <span class="price-discounted">${pricing.symbol}${pricing.finalPrice}</span></p>`
     : `<p><strong>Original Price:</strong> ${pricing.symbol}${pricing.originalPrice}</p>
        <p style="font-size:13px; color:#047857; font-weight:600;">Log in or register to unlock 90% OFF (India) or 25% OFF (International).</p>`;

    const modalContent = document.getElementById('book-modal-content');
    modalContent.innerHTML = `
        <button class="modal-close" onclick="closeModal('book-modal')">&times;</button>
        <div class="detail-grid">
            <img src="${escapeHTML(book.coverImage)}" alt="${escapeHTML(book.title)}" class="detail-cover"
                 onerror="this.onerror=null; this.src='assets/images/course-intro.jpg';">
            <div>
                <span class="status-pill status-${book.status}" style="position:static; display:inline-block; margin-bottom:10px;">
                    ${isReleased ? 'Successfully Released' : 'Coming Soon'}
                </span>
                <h3 style="font-size:22px; color:#0F2744; margin-bottom:10px;">${escapeHTML(book.title)}</h3>
                <p style="font-size:14.5px; color:#475569; margin-bottom:14px;">${escapeHTML(book.description || '')}</p>
                ${priceSummary}

                <div class="contact-enquiry-box">
                    <p><strong>For purchasing the book, contact via any of the below emails:</strong></p>
                    <p><a href="mailto:support@ccrest.in">support@ccrest.in</a></p>
                    <p><a href="mailto:ccrest.support@gmail.com">ccrest.support@gmail.com</a></p>
                    <p style="margin-top:8px;">Follow this link to join the WhatsApp group and enquire:</p>
                    <a href="https://chat.whatsapp.com/FhwsoJjY3Uj0jNZaLRrOyi" target="_blank" rel="noopener" class="whatsapp-btn">
                        Join WhatsApp Group
                    </a>
                </div>

              ${!isReleased
              ? `<button class="btn btn-disabled full-width" disabled>Coming Soon</button>`
              : isAdmin
                  ? `<button class="btn btn-disabled full-width" disabled>Logged in as Owner (Purchasing Disabled)</button>`
                  : `<button class="btn btn-gold full-width" onclick="closeModal('book-modal'); startPurchase('${book._id}')">
                         ${currentUser ? `Buy Online Now (${pricing.symbol}${pricing.finalPrice})` : 'Login / Register to Buy Online'}
                     </button>`
            }
            </div>
        </div>
    `;

    document.getElementById('book-modal').classList.remove('hidden');
}

// --- Razorpay Purchase Flow ---
async function startPurchase(bookId) {
    if (!currentUser || !authToken) {
        showToast('Please register or log in first to buy this book.');
        openAuthModal('login');
        return;
    }

    if (currentUser && currentUser.role === 'admin') {
     showToast('Owner/Admin accounts cannot purchase books.');
     return;
 }

    try {
        showToast('Preparing secure checkout...');
        const res = await fetch(`${API_BASE}/orders/create`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${authToken}`
            },
            body: JSON.stringify({ bookId })
        });

        const data = await res.json();
        if (!res.ok) {
            showToast(data.message || 'Unable to start checkout.');
            return;
        }

        const options = {
            key: data.keyId,
            amount: data.amount,
            currency: data.currency,
            name: 'CCREST',
            description: `${data.pricing.regionLabel}`,
            order_id: data.orderId,
            prefill: {
                name: data.buyer.name,
                email: data.buyer.email,
                contact: data.buyer.phone
            },
            theme: {
                color: '#0F2744'
            },
            handler: async function (response) {
                await verifyRazorpayPayment(response, data.dbOrderId);
            }
        };

        const rzp = new Razorpay(options);
        rzp.on('payment.failed', function () {
            showToast('Payment failed or cancelled. Please try again.');
        });
        rzp.open();
    } catch (err) {
        console.error('Checkout error:', err);
        showToast('Could not connect to payment server.');
    }
}

async function verifyRazorpayPayment(rzpResponse, dbOrderId) {
    try {
        const res = await fetch(`${API_BASE}/orders/verify`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${authToken}`
            },
            body: JSON.stringify({
                razorpay_order_id: rzpResponse.razorpay_order_id,
                razorpay_payment_id: rzpResponse.razorpay_payment_id,
                razorpay_signature: rzpResponse.razorpay_signature,
                dbOrderId
            })
        });

        const data = await res.json();
        if (!res.ok) {
            showToast(data.message || 'Payment verification failed.');
            return;
        }

        showToast('Payment successful! Book unlocked in My Books.');
        openMyBooksModal();
    } catch (err) {
        console.error('Verify error:', err);
        showToast('Error verifying payment. Contact support.');
    }
}

// --- My Books Modal ---
async function openMyBooksModal(event) {
    if (event) event.preventDefault();
    if (!currentUser || !authToken) {
        openAuthModal('login');
        return;
    }

    const modal = document.getElementById('my-books-modal');
    const listEl = document.getElementById('my-books-list');
    modal.classList.remove('hidden');
    listEl.innerHTML = '<p>Loading your purchased books...</p>';

    try {
        const res = await fetch(`${API_BASE}/my-books`, {
            headers: { 'Authorization': `Bearer ${authToken}` }
        });
        const orders = await res.json();

        if (!res.ok) throw new Error(orders.message || 'Failed to load');

        if (!orders.length) {
            listEl.innerHTML = '<p style="color:#64748b; margin-top:12px;">You have not purchased any books yet.</p>';
            return;
        }

        listEl.innerHTML = orders.map(order => {
            const fileUrl = order.bookId && order.bookId.bookFileUrl;
            return `
                <div class="my-book-item">
                    <div>
                        <strong style="color:#0F2744; font-size:16px;">${escapeHTML(order.bookTitle)}</strong>
                        <div style="font-size:12.5px; color:#64748b; margin-top:4px;">
                            Paid: <strong>₹${order.finalPrice}</strong> (${order.discountPercent}% OFF) •
                            Payment ID: <code>${escapeHTML(order.razorpayPaymentId || 'Verified')}</code>
                        </div>
                    </div>
                    <div>
                     ${fileUrl
                         ? `<a href="${escapeHTML(fileUrl)}" target="_blank" rel="noopener" class="btn btn-gold">Read / Download</a>`
                         : `<a href="mailto:support@ccrest.in?subject=Book%20Access:%20${encodeURIComponent(order.bookTitle)}" class="btn btn-outline" style="font-size:12px;">Request PDF Link</a>`
                     }
                 </div>
                </div>
            `;
        }).join('');
    } catch (err) {
        listEl.innerHTML = `<p style="color:#dc2626;">${escapeHTML(err.message)}</p>`;
    }
}


// --- My Profile Modal ---
async function openProfileModal(event) {
    if (event) event.preventDefault();
    if (!currentUser || !authToken) {
        openAuthModal('login');
        return;
    }

    const modal = document.getElementById('profile-modal');
    const container = document.getElementById('profile-details-content');
    modal.classList.remove('hidden');

    const profileBooksBtn = document.getElementById('profile-my-books-btn');
    if (profileBooksBtn) {
        profileBooksBtn.classList.toggle('hidden', currentUser.role === 'admin');
    }

    const renderProfile = (user) => {
        const fullName = user.name || `${user.firstName || ''} ${user.lastName || ''}`.trim() || 'User';
        const isIndia = String(user.country || '').trim().toLowerCase() === 'india';
        const discountLabel = isIndia ? '90% OFF (Indian User)' : '25% OFF (International User)';

        container.innerHTML = `
            <div style="background:#f8fafc; border:1px solid #e2e8f0; border-radius:10px; padding:12px 14px;">
                <div style="font-size:11.5px; text-transform:uppercase; color:#64748b; font-weight:700;">Full Name</div>
                <div style="font-size:15px; font-weight:700; color:#0F2744; margin-top:2px;">${escapeHTML(fullName)}</div>
            </div>
            <div style="background:#f8fafc; border:1px solid #e2e8f0; border-radius:10px; padding:12px 14px;">
                <div style="font-size:11.5px; text-transform:uppercase; color:#64748b; font-weight:700;">Registered Email</div>
                <div style="font-size:15px; font-weight:600; color:#0F2744; margin-top:2px;">${escapeHTML(user.email || 'Not available')}</div>
            </div>
            <div style="background:#f8fafc; border:1px solid #e2e8f0; border-radius:10px; padding:12px 14px;">
                <div style="font-size:11.5px; text-transform:uppercase; color:#64748b; font-weight:700;">Registered Phone Number</div>
                <div style="font-size:15px; font-weight:600; color:#0F2744; margin-top:2px;">${escapeHTML(user.phone || 'Not provided')}</div>
            </div>
            <div style="display:grid; grid-template-columns:1fr 1fr; gap:10px;">
                <div style="background:#f8fafc; border:1px solid #e2e8f0; border-radius:10px; padding:12px 14px;">
                    <div style="font-size:11.5px; text-transform:uppercase; color:#64748b; font-weight:700;">Country</div>
                    <div style="font-size:14.5px; font-weight:700; color:#0F2744; margin-top:2px;">${escapeHTML(user.country || 'Not set')}</div>
                </div>
                <div style="background:#ecfdf5; border:1px solid #a7f3d0; border-radius:10px; padding:12px 14px;">
                    <div style="font-size:11.5px; text-transform:uppercase; color:#047857; font-weight:700;">Active Discount</div>
                    <div style="font-size:14.5px; font-weight:700; color:#047857; margin-top:2px;">${discountLabel}</div>
                </div>
            </div>
        `;
    };

    // Show cached user immediately, then refresh from backend if /me exists
    renderProfile(currentUser);

    try {
        const res = await fetch(`${API_BASE}/me`, {
            headers: { 'Authorization': `Bearer ${authToken}` }
        });
        if (res.ok) {
            const freshUser = await res.json();
            if (freshUser && freshUser.email) {
                currentUser = { ...currentUser, ...freshUser };
                localStorage.setItem('ccrest_user', JSON.stringify(currentUser));
                renderProfile(currentUser);
            }
        }
    } catch (_) {
        // Keep cached user details if offline
    }
}


// --- Auth Modal & API Calls ---
function openAuthModal(tab = 'login') {
    document.getElementById('auth-modal').classList.remove('hidden');
    switchAuthTab(tab);
}

function switchAuthTab(tab) {
    const loginForm = document.getElementById('login-form');
    const registerForm = document.getElementById('register-form');
    const forgotForm = document.getElementById('forgot-form');
    const loginTab = document.getElementById('tab-login-btn');
    const registerTab = document.getElementById('tab-register-btn');

    document.getElementById('login-error').textContent = '';
    document.getElementById('register-error').textContent = '';
    if (document.getElementById('forgot-error')) {
        document.getElementById('forgot-error').textContent = '';
    }

    loginForm.classList.add('hidden');
    registerForm.classList.add('hidden');
    if (forgotForm) forgotForm.classList.add('hidden');
    loginTab.classList.remove('active');
    registerTab.classList.remove('active');

    if (tab === 'login') {
        loginForm.classList.remove('hidden');
        loginTab.classList.add('active');
    } else if (tab === 'register') {
        registerForm.classList.remove('hidden');
        registerTab.classList.add('active');
    } else if (tab === 'forgot' && forgotForm) {
        forgotForm.classList.remove('hidden');
    }
}

function validateStrongPassword(password) {
    if (!password || password.length < 8) {
        return 'Password must be at least 8 characters long.';
    }
    if (!/[A-Z]/.test(password)) {
        return 'Password must include at least one uppercase letter (A-Z).';
    }
    if (!/[0-9]/.test(password)) {
        return 'Password must include at least one number (0-9).';
    }
    if (!/[^A-Za-z0-9]/.test(password)) {
        return 'Password must include at least one special symbol (e.g., @, #, $, !).';
    }
    return null;
}

async function handleLogin(event) {
    event.preventDefault();
    const errorEl = document.getElementById('login-error');
    const btn = document.getElementById('login-submit-btn');
    errorEl.textContent = '';
    btn.disabled = true;
    btn.textContent = 'Logging in...';

    try {
        const email = document.getElementById('login-email').value.trim();
        const password = document.getElementById('login-password').value;
        if (email.toLowerCase() !== 'owner@ccrest.in') {
    const pwdError = validateStrongPassword(password);
    if (pwdError) {
        errorEl.textContent = 'Invalid password format. Passwords require 8+ chars, 1 capital letter, 1 number & 1 symbol.';
        return;
    }
}

        const res = await fetch(`${API_BASE}/login`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ email, password })
        });
        const data = await res.json();

        if (!res.ok) {
            errorEl.textContent = data.message || 'Login failed.';
            return;
        }

        currentUser = data.user;
        authToken = data.token;
        localStorage.setItem('ccrest_user', JSON.stringify(currentUser));
        localStorage.setItem('ccrest_token', authToken);

        closeModal('auth-modal');
        updateAuthUI();
        filterBooks();
        showToast(`Welcome back, ${currentUser.firstName}!`);

        if (currentUser.role === 'admin') {
            setTimeout(() => { window.location.href = 'admin.html'; }, 700);
        }
    } catch (err) {
        errorEl.textContent = 'Unable to connect to server.';
    } finally {
        btn.disabled = false;
        btn.textContent = 'Login';
    }
}

async function handleRegister(event) {
    event.preventDefault();
    const errorEl = document.getElementById('register-error');
    const btn = document.getElementById('register-submit-btn');
    errorEl.textContent = '';
    const passwordVal = document.getElementById('reg-password').value;
const pwdError = validateStrongPassword(passwordVal);
if (pwdError) {
    errorEl.textContent = pwdError;
    return;
}
    btn.disabled = true;
    btn.textContent = 'Creating account...';

    try {
       const rawPhone = document.getElementById('reg-phone').value.trim();
        const phoneCode = document.getElementById('reg-phone-code')?.value || '';
        const fullPhone = rawPhone.startsWith('+') ? rawPhone : `${phoneCode} ${rawPhone}`.trim();

        const payload = {
            firstName: document.getElementById('reg-first-name').value.trim(),
            lastName: document.getElementById('reg-last-name').value.trim(),
            email: document.getElementById('reg-email').value.trim(),
            phone: fullPhone,
            country: document.getElementById('reg-country').value,
            password: document.getElementById('reg-password').value
        };

        const res = await fetch(`${API_BASE}/register`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload)
        });
        const data = await res.json();

        if (!res.ok) {
            errorEl.textContent = data.message || 'Registration failed.';
            return;
        }

        currentUser = data.user;
        authToken = data.token;
        localStorage.setItem('ccrest_user', JSON.stringify(currentUser));
        localStorage.setItem('ccrest_token', authToken);

        closeModal('auth-modal');
        updateAuthUI();
        filterBooks();
        showToast(`Welcome, ${currentUser.firstName}! Your discount is now active.`);
    } catch (err) {
        errorEl.textContent = 'Unable to connect to server.';
    } finally {
        btn.disabled = false;
        btn.textContent = 'Register Account';
    }
}



async function handleForgotPassword(event) {
    event.preventDefault();
    const errorEl = document.getElementById('forgot-error');
    const btn = document.getElementById('forgot-submit-btn');
    errorEl.textContent = '';
    const newPwdVal = document.getElementById('forgot-new-password').value;
const pwdError = validateStrongPassword(newPwdVal);
if (pwdError) {
    errorEl.textContent = pwdError;
    return;
}
    btn.disabled = true;
    btn.textContent = 'Resetting...';

    try {
        const rawForgotPhone = document.getElementById('forgot-phone').value.trim();
        const forgotCode = document.getElementById('forgot-phone-code')?.value || '';
        const fullForgotPhone = rawForgotPhone.startsWith('+') ? rawForgotPhone : `${forgotCode} ${rawForgotPhone}`.trim();

        const payload = {
            email: document.getElementById('forgot-email').value.trim(),
            phone: fullForgotPhone,
            newPassword: document.getElementById('forgot-new-password').value
        };

        const res = await fetch(`${API_BASE}/forgot-password`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload)
        });
        const data = await res.json();

        if (!res.ok) {
            errorEl.textContent = data.message || 'Password reset failed.';
            return;
        }

        showToast('Password updated! Please log in with your new password.');
        document.getElementById('forgot-form').reset();
        switchAuthTab('login');
    } catch (err) {
        errorEl.textContent = 'Unable to connect to server.';
    } finally {
        btn.disabled = false;
        btn.textContent = 'Reset Password';
    }
}

function logoutUser() {
    localStorage.removeItem('ccrest_user');
    localStorage.removeItem('ccrest_token');
    currentUser = null;
    authToken = null;
    updateAuthUI();
    filterBooks();
    showToast('Logged out successfully.');
}

// --- Modal & Utility Helpers ---
function closeModal(id) {
    document.getElementById(id).classList.add('hidden');
}

function closeModalOnBackdrop(event, id) {
    if (event.target.id === id) {
        closeModal(id);
    }
}

function showToast(msg) {
    const container = document.getElementById('toast-container');
    const toast = document.createElement('div');
    toast.className = 'toast';
    toast.textContent = msg;
    container.appendChild(toast);
    setTimeout(() => toast.remove(), 3200);
}

function escapeHTML(str) {
    return String(str ?? '').replace(/[&<>"']/g, ch => ({
        '&': '&amp;',
        '<': '&lt;',
        '>': '&gt;',
        '"': '&quot;',
        "'": '&#39;'
    }[ch]));
}