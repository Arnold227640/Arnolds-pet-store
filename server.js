const express = require('express');
const app = express();
const multer = require('multer');
const bodyParser = require('body-parser');
const session = require('express-session');
const fs = require('fs');
const path = require('path');

// Middleware Setup
app.use(bodyParser.urlencoded({ extended: true }));
app.use(express.static('public'));
app.use('/uploads', express.static('uploads'));
app.set('view engine', 'ejs');
app.use(session({
    secret: 'petstore-secret-key',
    resave: false,
    saveUninitialized: true
}));

// Multer Setup
const storage = multer.diskStorage({
    destination: (req, file, cb) => cb(null, 'uploads/'),
    filename: (req, file, cb) => cb(null, Date.now() + path.extname(file.originalname))
});
const upload = multer({ storage });

// Helper Functions
function loadPets() {
    try { return JSON.parse(fs.readFileSync('pets.json', 'utf-8')); } catch { return []; }
}
function savePets(pets) {
    fs.writeFileSync('pets.json', JSON.stringify(pets, null, 2));
}
function loadUsers() {
    try { return JSON.parse(fs.readFileSync('users.json', 'utf-8')); } catch { return []; }
}
function saveUsers(users) {
    fs.writeFileSync('users.json', JSON.stringify(users, null, 2));
}
function loadPurchases() {
    try { return JSON.parse(fs.readFileSync('purchases.json', 'utf-8')); } catch { return []; }
}
function savePurchases(purchases) {
    fs.writeFileSync('purchases.json', JSON.stringify(purchases, null, 2));
}

// Admin Credentials
const adminAccount = { username: 'admin', password: 'admin123' };

// Global Middleware for Session Variables
app.use((req, res, next) => {
    res.locals.alert = req.session.alert || null;
    res.locals.user = req.session.user || null;
    res.locals.admin = req.session.admin || null;
    req.session.alert = null;
    next();
});

// Middleware Guards
function requireUserLogin(req, res, next) {
    if (!req.session.user) {
        req.session.alert = "You must be logged in!";
        return res.redirect('/login');
    }
    next();
}
function requireAdminLogin(req, res, next) {
    if (!req.session.admin) {
        req.session.alert = "Admin login required!";
        return res.redirect('/admin/login');
    }
    next();
}

// Routes
app.get('/', (req, res) => {
    const pets = loadPets();
    res.render('index', { pets });
});

app.get('/about', (req, res) => res.render('about'));
app.get('/contact', (req, res) => res.render('contact'));

// User Auth Routes
app.get('/signup', (req, res) => res.render('signup'));
app.post('/signup', (req, res) => {
    const users = loadUsers();
    const { username, password } = req.body;
    if (users.find(u => u.username === username)) {
        req.session.alert = 'Username already exists!';
        return res.redirect('/signup');
    }
    users.push({ username, password });
    saveUsers(users);
    req.session.alert = 'Account created successfully!';
    res.redirect('/login');
});
app.get('/login', (req, res) => res.render('login'));
app.post('/login', (req, res) => {
    const users = loadUsers();
    const { username, password } = req.body;
    const user = users.find(u => u.username === username && u.password === password);
    if (!user) {
        req.session.alert = 'Invalid credentials!';
        return res.redirect('/login');
    }
    req.session.user = user;
    req.session.admin = null;
    res.redirect('/');
});
app.get('/logout', (req, res) => {
    req.session.destroy();
    res.redirect('/');
});

// Admin Auth Routes
app.get('/admin/login', (req, res) => res.render('admin-login'));
app.post('/admin/login', (req, res) => {
    const { username, password } = req.body;
    if (username === adminAccount.username && password === adminAccount.password) {
        req.session.admin = true;
        req.session.user = null;
        return res.redirect('/admin/dashboard');
    } else {
        req.session.alert = 'Invalid admin credentials!';
        return res.redirect('/admin/login');
    }
});
app.get('/admin/logout', (req, res) => {
    req.session.admin = null;
    res.redirect('/admin/login');
});

// Pet Management
app.get('/add-pet', requireAdminLogin, (req, res) => {
    res.render('add-pet');
});
app.post('/add-pet', requireAdminLogin, upload.single('image'), (req, res) => {
    const pets = loadPets();
    const newPet = {
        id: Date.now(),
        name: req.body.name,
        price: req.body.price,
        description: req.body.description,
        image: req.file ? req.file.filename : null
    };
    pets.push(newPet);
    savePets(pets);
    req.session.alert = 'Pet added successfully!';
    res.redirect('/admin/dashboard');
});

app.post('/admin/delete-pet/:id', requireAdminLogin, (req, res) => {
    let pets = loadPets();
    pets = pets.filter(p => p.id != req.params.id);
    savePets(pets);
    req.session.alert = 'Pet deleted successfully!';
    res.redirect('/admin/dashboard');
});

app.get('/pet/:id', (req, res) => {
    const pets = loadPets();
    const pet = pets.find(p => p.id == req.params.id);
    if (!pet) {
        req.session.alert = 'Pet not found!';
        return res.redirect('/');
    }
    res.render('pet-details', { pet });
});

app.post('/buy/:id', (req, res) => {
    const pets = loadPets();
    const purchases = loadPurchases();
    const pet = pets.find(p => p.id == req.params.id);
    if (!pet) {
        req.session.alert = 'Pet not found!';
        return res.redirect('/');
    }
    purchases.push({ id: Date.now(), petName: pet.name, buyer: req.session.user ? req.session.user.username : 'Guest' });
    savePurchases(purchases);
    req.session.alert = `You have added ${pet.name} to your cart!`;
    res.redirect('/');
});

// Cart & Purchases
app.get('/my-orders', (req, res) => {
    const purchases = loadPurchases();
    const userPurchases = purchases.filter(p => p.buyer === (req.session.user ? req.session.user.username : 'Guest'));
    res.render('my-orders', { purchases: userPurchases });
});

app.post('/remove-purchase/:id', (req, res) => {
    let purchases = loadPurchases();
    purchases = purchases.filter(p => p.id != req.params.id);
    savePurchases(purchases);
    req.session.alert = 'Item removed from cart!';
    res.redirect('/my-orders');
});

// Admin Dashboard & User Management
app.get('/admin/dashboard', requireAdminLogin, (req, res) => {
    const pets = loadPets();
    const users = loadUsers();
    res.render('admin-dashboard', { pets, users });
});

app.get('/admin/edit-user/:username', requireAdminLogin, (req, res) => {
    const users = loadUsers();
    const user = users.find(u => u.username === req.params.username);
    if (!user) {
        req.session.alert = 'User not found!';
        return res.redirect('/admin/dashboard');
    }
    res.render('admin-edit-user', { user });
});

app.post('/admin/edit-user/:username', requireAdminLogin, (req, res) => {
    const users = loadUsers();
    const index = users.findIndex(u => u.username === req.params.username);
    if (index === -1) {
        req.session.alert = 'User not found!';
        return res.redirect('/admin/dashboard');
    }
    users[index].username = req.body.username;
    users[index].password = req.body.password;
    saveUsers(users);
    req.session.alert = 'User updated successfully!';
    res.redirect('/admin/dashboard');
});

app.post('/admin/delete-user/:username', requireAdminLogin, (req, res) => {
    let users = loadUsers();
    users = users.filter(u => u.username !== req.params.username);
    saveUsers(users);
    req.session.alert = 'User deleted successfully!';
    res.redirect('/admin/dashboard');
});

// Load Contact Messages Helper
function loadMessages() {
    try { return JSON.parse(fs.readFileSync('messages.json', 'utf-8')); } catch { return []; }
}

// Admin View Contact Messages Route
app.get('/admin/messages', requireAdminLogin, (req, res) => {
    const messages = loadMessages();
    res.render('admin-messages', { messages });
});

// Start Server
const PORT = 3000;
app.listen(PORT, () => {
    console.log(`Server is running at http://localhost:${PORT}`);
});
