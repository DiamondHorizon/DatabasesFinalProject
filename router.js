import express from 'express';
import * as controller from './controller.js';

const router = express.Router();

// Middleware: require logged-in customer
function requireCustomer(req, res, next) {
  if (!req.session?.user || req.session.user.role !== 'customer') {
    return res.redirect('/login');
  }
  next();
}

// Middleware: require logged-in employee and enforce first-login password reset
function requireEmployee(req, res, next) {
  if (!req.session?.user || req.session.user.role !== 'employee') {
    return res.redirect('/emp_login');
  }
  if (req.session.user.mustResetPassword && req.path !== '/emp_reset_password') {
    return res.redirect('/emp_reset_password');
  }
  next();
}

// Customer shop & browsing
router.get('/', controller.getCategories);
router.get('/shop', controller.getProductsByCategory);

// Cart & checkout (protected for customers)
router.get('/cart', requireCustomer, controller.getCart);
router.post('/cart/add', requireCustomer, controller.postAddToCart);
router.post('/cart/update', requireCustomer, controller.postUpdateCart);
router.post('/cart/remove', requireCustomer, controller.postRemoveFromCart);
router.post('/checkout', requireCustomer, controller.postCheckout);

// Customer orders (protected for customers)
router.get('/orders', requireCustomer, controller.getOrders);

// Customer registration, login, logout & change password
router.get('/register', controller.getRegister);
router.post('/register', controller.postRegister);
router.get('/login', controller.getLogin);
router.post('/login', controller.postLogin);
router.get('/logout', controller.getLogoutConfirm);
router.post('/logout', controller.postLogout);
router.get('/change_password', requireCustomer, controller.getChangePassword);
router.post('/change_password', requireCustomer, controller.postChangePassword);

// Employee login & required password reset
router.get('/emp_login', controller.getEmployeeLogin);
router.post('/emp_login', controller.postEmployeeLogin);
router.get('/emp_reset_password', requireEmployee, controller.getEmployeeResetPassword);
router.post('/emp_reset_password', requireEmployee, controller.postEmployeeResetPassword);

// Employee products page
router.get('/emp_main', requireEmployee, controller.getEmployeeMain);
router.post('/emp_main/price', requireEmployee, controller.postEmployeePrice);
router.post('/emp_main/stock', requireEmployee, controller.postEmployeeStock);

// Template examples
router.get('/dbtest', controller.getDatabaseTest);
router.get('/params/:id', controller.getParameter);

export default router;
